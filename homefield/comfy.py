"""Run official ComfyUI workflow templates with Homefield's simple inputs.

Used by the studio server, the smoke tests and the Kaggle worker. The flow for one job:
  1. copy the template (frontend format) into the job folder,
  2. apply node switches / UI widget edits from the catalog,
  3. `comfy workflow set-slot` the user's prompt, size, seed, files...,
  4. `comfy run --wait --json-stream --output-node-ids ...` and stream progress,
  5. copy the outputs into the job folder.
"""
from __future__ import annotations

import json
import math
import os
import platform
import random
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path
from typing import Callable, Iterator

import httpx

from . import ENGINES, ROOT, STATE, catalog, settings

settings.load_env()   # .env may set HOMEFIELD_COMFY_PORT: load it before PORT is read (the CLI does not load it first)

IS_WIN = platform.system() == "Windows"
COMFY_DIR = Path(os.environ.get("HOMEFIELD_COMFY_DIR", ENGINES / "ComfyUI"))
TOOLS_VENV = Path(os.environ.get("HOMEFIELD_TOOLS_VENV", ENGINES / "tools"))
TEMPLATES_DIR = ENGINES / "templates"
PINNED_TEMPLATES = ROOT / "catalog" / "templates"
HOST = "127.0.0.1"


def _port_owner(port: int) -> str:
    """'free', 'mine' (this install's ComfyUI) or 'other' (another program, often another ComfyUI install)."""
    with socket.socket() as s:
        if not IS_WIN:   # Linux/Mac: a just-closed port waits in TIME_WAIT; on Windows this flag would steal the port
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind((HOST, port))
            return "free"
        except OSError:
            pass
    try:
        paths = httpx.get(f"http://{HOST}:{port}/internal/folder_paths", timeout=3).json().get("checkpoints") or []
    except (httpx.HTTPError, ValueError, AttributeError):
        return "other"
    mine = str(COMFY_DIR.resolve()).lower()
    return "mine" if any(str(Path(p).resolve()).lower().startswith(mine) for p in paths) else "other"


def _pick_port() -> int:
    """HOMEFIELD_COMFY_PORT if set. Otherwise the port our ComfyUI already runs on, else 8188, or the next free port
    when another program (often the user's own ComfyUI) has 8188: setup then never clashes with it."""
    if os.environ.get("HOMEFIELD_COMFY_PORT"):
        return int(os.environ["HOMEFIELD_COMFY_PORT"])
    last = (catalog.read_state("comfyui_pid") or {}).get("port")
    if last and _port_owner(int(last)) == "mine":
        return int(last)
    for port in range(8188, 8200):
        if _port_owner(port) in ("free", "mine"):
            return port
    return 8188


PORT = _pick_port()

# comfy-cli must not see Homefield's own Python env (it would install ComfyUI into it): give it a clean environment.
# Kaggle sets UV_SYSTEM_PYTHON: uv then installs ComfyUI's packages (torch…) into the system Python instead of
# ComfyUI's own .venv, and ComfyUI exits at start ("ComfyUI stopped while starting (exit 1)"). Drop those too.
ENV = {k: v for k, v in os.environ.items()
       if k not in ("VIRTUAL_ENV", "CONDA_PREFIX", "CONDA_DEFAULT_ENV", "PYTHONHOME", "PYTHONPATH", "UV_PROJECT_ENVIRONMENT",
                    "UV_SYSTEM_PYTHON", "UV_PIP_SYSTEM_PYTHON", "UV_BREAK_SYSTEM_PACKAGES", "PIP_TARGET", "PIP_PREFIX")}
ENV.update({"DO_NOT_TRACK": "1", "COMFY_NO_TELEMETRY": "1", "PYTHONIOENCODING": "utf-8"})
if platform.system() == "Linux":
    # Linux system Pythons (Kaggle, Debian/Ubuntu) often lack `venv`/ensurepip, which comfy-cli needs.
    ENV["UV_PYTHON_PREFERENCE"] = "only-managed"
if os.environ.get("VIRTUAL_ENV"):
    _vbin = str(Path(os.environ["VIRTUAL_ENV"]) / ("Scripts" if platform.system() == "Windows" else "bin"))
    ENV["PATH"] = os.pathsep.join(p for p in ENV.get("PATH", "").split(os.pathsep) if p and p != _vbin)


def _venv_bin(venv: Path, name: str) -> Path:
    return venv / ("Scripts" if IS_WIN else "bin") / (name + (".exe" if IS_WIN else ""))


def comfy_cli() -> Path:
    return _venv_bin(TOOLS_VENV, "comfy")


def comfy_python() -> Path:
    return _venv_bin(COMFY_DIR / ".venv", "python")


def is_installed() -> bool:
    return (COMFY_DIR / "main.py").exists() and comfy_python().exists() and comfy_cli().exists()


def cli(*args: str, timeout: int | None = 600, json_out: bool = True) -> dict:
    """Run comfy-cli and return its JSON envelope."""
    cmd = [str(comfy_cli()), "--workspace", str(COMFY_DIR)]
    if json_out:
        cmd.append("--json")
    cmd += list(args)
    out = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                         timeout=timeout, env=ENV)
    text = out.stdout.strip()
    if not text:
        return {"ok": False, "error": {"message": out.stderr[-800:]}}
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    # the envelope is the first line that starts a JSON object and parses
    dec = json.JSONDecoder()
    i = text.find('{"schema"')
    while i != -1:
        try:
            obj, _ = dec.raw_decode(text[i:])
            return obj
        except json.JSONDecodeError:
            i = text.find('{"schema"', i + 1)
    return {"ok": False, "error": {"message": (out.stdout + out.stderr)[-800:]}}


# --------------------------------------------------------------------------- server lifecycle

def url(path: str = "") -> str:
    return f"http://{HOST}:{PORT}{path}"


def is_running() -> bool:
    try:
        return httpx.get(url("/system_stats"), timeout=2).status_code == 200
    except httpx.HTTPError:
        return False


def other_install() -> str | None:
    """If the ComfyUI answering on our port belongs to another install, return its folder (else None).
    Without this check Homefield would send jobs to the user's other ComfyUI, which lacks our models."""
    try:
        paths = httpx.get(url("/internal/folder_paths"), timeout=3).json().get("checkpoints") or []
    except (httpx.HTTPError, ValueError, AttributeError):
        return None   # older/unknown ComfyUI: don't block
    mine = str(COMFY_DIR.resolve()).lower()
    if not paths or any(str(Path(p).resolve()).lower().startswith(mine) for p in paths):
        return None
    return str(Path(paths[0]).parent.parent)


def interrupt() -> None:
    """Stop the generation ComfyUI is running now (the studio's Stop button)."""
    try:
        httpx.post(url("/interrupt"), timeout=5)
    except httpx.HTTPError:
        pass


def launch_args() -> list[str]:
    prof = catalog.read_state("profile", {}) or {}
    args = ["main.py", "--port", str(PORT), "--listen", HOST, "--disable-auto-launch"]
    if prof.get("runtime") == "cpu":
        args.append("--cpu")
    extra = os.environ.get("HOMEFIELD_COMFY_ARGS", "")
    args += [a for a in extra.split() if a]
    return args


def _log_tail(path: Path, lines: int = 25) -> str:
    try:
        text = path.read_bytes()[-20000:].decode("utf-8", errors="replace")
    except OSError:
        return "(no log)"
    return "\n".join(text.splitlines()[-lines:])


def start(wait: int = 180) -> bool:
    """Start ComfyUI in the background if it is not running. Returns True when ready."""
    if is_running():
        other = other_install()
        if other:
            raise RuntimeError(f"Another ComfyUI ({other}) is already using port {PORT}. Close it, or add "
                               "HOMEFIELD_COMFY_PORT=8189 to the .env file, then try again.")
        return True
    if not is_installed():
        raise RuntimeError("The engine (ComfyUI) is not installed yet. Run: homefield install")
    log = open(STATE / "comfyui.log", "ab")
    kwargs = {}
    if IS_WIN:
        kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP | getattr(subprocess, "CREATE_NO_WINDOW", 0)
    else:
        kwargs["start_new_session"] = True
    proc = subprocess.Popen([str(comfy_python()), *launch_args()], cwd=COMFY_DIR, stdout=log, stderr=log,
                            env=ENV, **kwargs)
    catalog.write_state("comfyui_pid", {"pid": proc.pid, "port": PORT, "started": time.time()})
    t0 = time.time()
    while time.time() - t0 < wait:
        if proc.poll() is not None:
            log.close()
            raise RuntimeError(f"ComfyUI stopped while starting (exit {proc.returncode}). Last lines of state/comfyui.log:\n"
                               + _log_tail(STATE / "comfyui.log"))
        if is_running():
            return True
        time.sleep(2)
    return False


def stop() -> None:
    """Stop the ComfyUI that Homefield started (never another one)."""
    info = catalog.read_state("comfyui_pid")
    if not info or not info.get("pid"):
        return
    if is_running():   # a stale pid may belong to another program by now
        try:
            if IS_WIN:
                subprocess.run(["taskkill", "/PID", str(info["pid"]), "/T", "/F"], capture_output=True)
            elif sys.platform != "win32":
                os.killpg(info["pid"], 15)
        except OSError:
            pass
    catalog.write_state("comfyui_pid", {})


# --------------------------------------------------------------------------- templates

def template_path(name: str) -> Path:
    return TEMPLATES_DIR / f"{name}.json"


def pinned_template(name: str) -> Path:
    """The copy shipped with Homefield (catalog/templates/), tested with the pinned ComfyUI version."""
    return PINNED_TEMPLATES / f"{name}.json"


def fetch_template(name: str, refresh: bool = False) -> Path:
    """Path to a template. Uses the pinned copy in catalog/templates/ (so upstream changes can't break the
    catalog's slot addresses); only fetches from ComfyUI's template gallery if no pinned copy exists."""
    pinned = pinned_template(name)
    if pinned.exists() and not refresh:
        return pinned
    p = template_path(name)
    if p.exists() and not refresh:
        return p
    TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)
    env = cli("templates", "fetch", name, "-o", str(p), timeout=180)
    if not env.get("ok") or not p.exists():
        raise RuntimeError(f"Could not fetch template {name}: {env.get('error')}")
    return p


def pin_templates(names: list[str] | None = None) -> list[str]:
    """Maintainers: copy the current upstream templates into catalog/templates/ (run after testing a new ComfyUI)."""
    names = names or sorted({t for _, _, t in iter_catalog_templates()})
    PINNED_TEMPLATES.mkdir(parents=True, exist_ok=True)
    done = []
    for n in names:
        p = fetch_template(n, refresh=True)
        shutil.copy2(p, pinned_template(n))
        done.append(n)
    return done


def template_models(workflow: dict) -> list[dict]:
    """Every model file a template needs: [{name, directory, url}] (from node properties)."""
    seen: dict[tuple, dict] = {}

    def walk(nodes):
        for n in nodes or []:
            for m in (n.get("properties") or {}).get("models") or []:
                if m.get("name") and m.get("directory"):
                    seen.setdefault((m["directory"], m["name"]), {"name": m["name"], "directory": m["directory"],
                                                                  "url": m.get("url")})
    walk(workflow.get("nodes"))
    for sg in (workflow.get("definitions") or {}).get("subgraphs") or []:
        walk(sg.get("nodes"))
    return list(seen.values())


# --------------------------------------------------------------------------- inputs -> slots

def dims(aspect: str, megapixels: float, multiple: int = 16) -> tuple[int, int]:
    a, b = (float(x) for x in aspect.split(":"))
    px = megapixels * 1_000_000
    w = math.sqrt(px * a / b)
    h = px / w
    return max(multiple, int(round(w / multiple)) * multiple), max(multiple, int(round(h / multiple)) * multiple)


def frames_for(duration: float, fps: int, rule: str) -> int:
    n = duration * fps
    if rule == "4n+1":
        return int(round(n / 4)) * 4 + 1
    if rule == "8n+1":
        return int(round(n / 8)) * 8 + 1
    return int(round(n))


def build_slots(model: dict, mode: dict, params: dict, files: dict[str, str]) -> tuple[dict, list]:
    """Turn simple params into {slot_address: value} plus UI-widget edits [(node, index, value)]."""
    cat = catalog.load()
    ins = mode.get("inputs", {})
    size = mode.get("size", {})
    slots: dict[str, object] = dict(mode.get("fixed", {}))
    ui_edits: list[tuple[int, int, object]] = []

    def put(key, value):
        target = ins.get(key)
        if target is None or value is None:
            return
        if isinstance(target, dict) and "ui_widget" in target:
            node, idx = target["ui_widget"]
            ui_edits.append((node, idx, value))
            return
        if isinstance(target, dict) and "addr" in target:     # frames from seconds
            slots[target["addr"]] = frames_for(float(value), target.get("fps", 24), target.get("rule", ""))
            return
        for addr in (target if isinstance(target, list) else [target]):
            slots[str(addr)] = value

    prompt = params.get("prompt")
    if mode.get("prompt_suffix"):   # e.g. keep LTX image-to-video in one shot (it cuts away when the prompt is vague)
        prompt = f"{(prompt or '').strip().rstrip('.')}. {mode['prompt_suffix']}".lstrip(". ")
    put("prompt", prompt)
    put("negative", params.get("negative"))
    put("lyrics", params.get("lyrics"))
    put("pose_prompt", params.get("pose_prompt") or params.get("prompt"))
    put("target", params.get("target"))
    put("multiplier", params.get("multiplier"))
    seed = params.get("seed")
    if seed in (None, "", -1):
        seed = random.randint(1, 2**31 - 1)
    put("seed", int(seed))

    aspect = params.get("aspect") or "16:9"
    quality = params.get("quality") or "standard"
    mp = float(size.get(quality, size.get("standard", 1.0))) if size else None
    if "aspect" in ins:
        put("aspect", cat["aspect_enum"].get(aspect, cat["aspect_enum"]["16:9"]))
        put("megapixels", mp)
    elif "megapixels" in ins and mp:
        put("megapixels", mp)
    if "width" in ins and mp:
        w, h = dims(aspect, mp, size.get("multiple", 16))
        put("width", w)
        put("height", h)

    if "duration" in params and params["duration"] not in (None, ""):
        dur = float(params["duration"])
        put("duration", int(dur) if dur.is_integer() else dur)   # ints are fine for FLOAT slots too
        put("frames", dur)
    elif "duration" in ins and isinstance(ins["duration"], str) and ins["duration"].endswith("202.duration"):
        put("duration", 600.0)   # upscalers: process the whole clip

    for key in ("image", "image2", "video", "audio", "audio2"):
        if files.get(key):
            put(key, files[key])
    # any other input the mode lists (e.g. `camera` for Fun Camera), only if it is one of the mode's choices
    handled = {"prompt", "negative", "lyrics", "pose_prompt", "target", "multiplier", "seed", "aspect", "megapixels",
               "width", "height", "duration", "frames", "image", "image2", "video", "audio", "audio2"}
    for key in ins:
        if key in handled or params.get(key) in (None, ""):
            continue
        allowed = [c["value"] if isinstance(c, dict) else c for c in (mode.get("choices") or {}).get(key, [])]
        if allowed and params[key] not in allowed:
            continue
        put(key, params[key])
    return slots, ui_edits


def prepare_workflow(model: dict, mode_name: str, params: dict, files: dict[str, str], job_dir: Path) -> Path:
    mode = catalog.effective_mode(model, mode_name)
    src = fetch_template(mode["template"])
    wf = json.loads(src.read_text(encoding="utf-8"))
    slots, ui_edits = build_slots(model, mode, params, files)

    enable = set(mode.get("enable_nodes", []))
    bypass = set(mode.get("bypass_nodes", []))
    for n in wf.get("nodes", []):
        if n["id"] in enable:
            n["mode"] = 0
        if n["id"] in bypass:
            n["mode"] = 4
        for node_id, idx, value in ui_edits:
            if n["id"] == node_id and isinstance(n.get("widgets_values"), list) and idx < len(n["widgets_values"]):
                n["widgets_values"][idx] = value

    job_dir.mkdir(parents=True, exist_ok=True)
    wf_path = job_dir / "workflow.json"
    wf_path.write_text(json.dumps(wf), encoding="utf-8")
    if slots:
        pairs = [f"{k}={json.dumps(v)}" for k, v in slots.items()]
        env = cli("workflow", "set-slot", str(wf_path), *pairs, timeout=120)
        if not env.get("ok"):
            raise RuntimeError(f"Could not fill in the workflow: {env.get('error')}")
        (job_dir / "slots.json").write_text(json.dumps(slots, indent=1), encoding="utf-8")
    return wf_path


def stage_input(src: Path, job_id: str, key: str) -> str:
    """Copy an uploaded file into ComfyUI's input folder and return the name to put in the slot."""
    dest_dir = COMFY_DIR / "input"
    dest_dir.mkdir(parents=True, exist_ok=True)
    name = f"hf_{job_id}_{key}{src.suffix.lower()}"
    shutil.copy2(src, dest_dir / name)
    return name


# --------------------------------------------------------------------------- run

def run_workflow(wf_path: Path, output_nodes: list[int] | None, on_event: Callable[[dict], None] | None = None,
                 timeout: int = 1800) -> list[Path]:
    """Run a prepared workflow on the local ComfyUI and return output files."""
    cmd = [str(comfy_cli()), "--workspace", str(COMFY_DIR), "--json-stream", "run", "--workflow", str(wf_path),
           "--wait", "--port", str(PORT), "--host", HOST, "--timeout", str(timeout), "--no-notify"]
    if output_nodes:
        cmd += ["--output-node-ids", ",".join(str(n) for n in output_nodes)]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8",
                            errors="replace", env=ENV)
    outputs: list[Path] = []
    last_error = None
    envelope = None
    assert proc.stdout
    for line in proc.stdout:
        line = line.strip()
        if not line:
            continue
        try:
            ev = json.loads(line)
        except json.JSONDecodeError:
            continue
        if ev.get("type") == "executed":
            for o in ev.get("outputs") or []:
                if o.get("type") == "output" and o.get("filename"):
                    p = COMFY_DIR / "output" / (o.get("subfolder") or "") / o["filename"]
                    if p not in outputs:
                        outputs.append(p)
        if ev.get("type") in ("execution_error", "error"):
            last_error = ev
        if ev.get("type") == "envelope":
            envelope = ev
        if on_event:
            on_event(ev)
    proc.wait()
    err = proc.stderr.read() if proc.stderr else ""
    if envelope and not envelope.get("ok"):
        raise RuntimeError(_explain_error(envelope.get("error"), err))
    if last_error and not outputs:
        raise RuntimeError(_explain_error(last_error, err))
    if proc.returncode != 0 and not outputs:
        raise RuntimeError(_explain_error(None, err))
    return [p for p in outputs if p.exists()]


def _explain_error(ev, stderr: str) -> str:
    text = json.dumps(ev)[:1500] if ev else (stderr or "")[-1500:]
    low = text.lower()
    if "out of memory" in low or "outofmemory" in low or "allocation on device" in low:
        return ("The GPU ran out of memory. Try a smaller size or shorter clip ('Draft' quality), close other apps, "
                "or pick a lighter model. Details: " + text[:400])
    # ComfyUI 0.49 says "'x.safetensors' is unavailable: the server reports 0 installed options" (code
    # no_options_available) for a missing model file; older versions said "Value not in list".
    if ("value not in list" in low or "no_options_available" in low or "installed options" in low
            or ("not found" in low and "safetensors" in low)):
        import re
        m = re.search(r"'([^'\\]+\.(?:safetensors|pt|pth|ckpt|gguf|bin))'", text)
        name = f" ({m.group(1)})" if m else ""
        return (f"A model file is missing{name}. Type /fix in OpenCode to download it again "
                "(or run: uv run homefield download <model>). Details: " + text[:400])
    return text


def audio_seconds(path: Path) -> float | None:
    """Length of an audio file: WAV with the standard library, anything else with ffprobe if it is installed."""
    import wave
    try:
        with wave.open(str(path)) as w:
            return w.getnframes() / float(w.getframerate())
    except (wave.Error, EOFError, OSError):
        pass
    probe = shutil.which("ffprobe")
    if probe:
        try:
            out = subprocess.run([probe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                                 capture_output=True, text=True, timeout=30).stdout.strip()
            return float(out)
        except (ValueError, subprocess.SubprocessError, OSError):
            return None
    return None


def run_job(model_id: str, mode_name: str, params: dict, files: dict[str, Path], job_dir: Path,
            on_event: Callable[[dict], None] | None = None) -> list[Path]:
    """Full local job: stage inputs, prepare the workflow, run it, collect outputs into job_dir."""
    model = catalog.model(model_id)
    mode = catalog.effective_mode(model, mode_name)
    if "duration" in mode.get("inputs", {}) and params.get("duration") in (None, "") and files.get("audio"):
        secs = audio_seconds(Path(files["audio"]))     # lip sync: the video is as long as the voice clip
        if secs:
            params = {**params, "duration": max(1, math.ceil(secs))}
    start()
    job_id = job_dir.name
    staged = {k: stage_input(Path(v), job_id, k) for k, v in files.items() if v}
    wf = prepare_workflow(model, mode_name, params, staged, job_dir)
    try:
        outs = run_workflow(wf, mode.get("outputs"), on_event)
    except RuntimeError as e:   # name the model in "homefield download <model>" so /fix and the user know what to run
        raise RuntimeError(str(e).replace("download <model>", f"download {model_id}")) from None
    final = []
    for i, p in enumerate(outs):
        dest = job_dir / f"output_{i}{p.suffix}"
        shutil.copy2(p, dest)
        final.append(dest)
    return final


def object_info() -> dict:
    return httpx.get(url("/object_info"), timeout=60).json()


def iter_catalog_modes() -> Iterator[tuple[str, str, bool, dict]]:
    """(model id, mode name, kaggle?, effective mode) for every ComfyUI mode, plus its Kaggle variant if it has one."""
    for m in catalog.load()["models"]:
        for mode_name, mode in m["modes"].items():
            if mode.get("template"):
                yield m["id"], mode_name, False, catalog.effective_mode(m, mode_name, kaggle=False)
            if isinstance(mode.get("on_kaggle"), dict):
                yield m["id"], mode_name, True, catalog.effective_mode(m, mode_name, kaggle=True)


def iter_catalog_templates() -> Iterator[tuple[str, str, str]]:
    for mid, mode_name, _k, mode in iter_catalog_modes():
        if mode.get("template"):
            yield mid, mode_name, mode["template"]


if __name__ == "__main__":
    print(json.dumps({"installed": is_installed(), "running": is_running(), "dir": str(COMFY_DIR)}, indent=2))
    sys.exit(0)
