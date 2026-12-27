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
import threading
import time
from pathlib import Path
from typing import Callable, Iterator

import httpx

from . import ENGINES, ROOT, STATE, catalog, settings, tied
from .awake import awake

settings.load_env()   # .env may set HOMEFIELD_COMFY_PORT: load it before PORT is read (the CLI does not load it first)

IS_WIN = platform.system() == "Windows"
COMFY_DIR = Path(os.environ.get("HOMEFIELD_COMFY_DIR", ENGINES / "ComfyUI"))
TOOLS_VENV = Path(os.environ.get("HOMEFIELD_TOOLS_VENV", ENGINES / "tools"))
UNFINISHED = COMFY_DIR.with_name(COMFY_DIR.name + "-unfinished")   # there while the engine is being installed, and after a stop halfway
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
    return not UNFINISHED.exists() and (COMFY_DIR / "main.py").exists() and comfy_python().exists() and comfy_cli().exists()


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


def _answers(secs: float) -> bool:
    """Does a ComfyUI of ours answer within this time?"""
    t0 = time.time()
    while time.time() - t0 < secs:
        if is_running():
            return other_install() is None
        time.sleep(1)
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


def add_guard() -> None:
    """Before every start: the engine only answers to this PC's own addresses (see workers/engine_guard.py). It is copied each time,
    so an update of ComfyUI or of Homefield never leaves an old one or none."""
    src, dest = Path(__file__).parent / "workers" / "engine_guard.py", COMFY_DIR / "custom_nodes" / "homefield_guard.py"
    dest.parent.mkdir(exist_ok=True)
    if not dest.exists() or dest.read_bytes() != src.read_bytes():
        shutil.copyfile(src, dest)


def _log_tail(path: Path, lines: int = 25) -> str:
    try:
        text = path.read_bytes()[-20000:].decode("utf-8", errors="replace")
    except OSError:
        return "(no log)"
    return "\n".join(text.splitlines()[-lines:])


_start_lock = threading.Lock()
_proc: subprocess.Popen | None = None      # the ComfyUI this program started itself


def start(wait: int = 180) -> bool:
    """Start ComfyUI in the background if it is not running. Returns True when ready.
    The studio starts it on opening, and a job asks for it too: whoever comes second waits for the first."""
    with _start_lock:
        return _start(wait)


def _start(wait: int) -> bool:
    global _proc
    if is_running():
        other = other_install()
        if other:
            raise RuntimeError(f"Another ComfyUI ({other}) is already using port {PORT}. Close it, or add "
                               "HOMEFIELD_COMFY_PORT=8189 to the .env file, then try again.")
        return True
    if not is_installed():
        raise RuntimeError("The engine (ComfyUI) is not installed yet. Run: homefield install")
    add_guard()
    log = open(STATE / "comfyui.log", "ab")
    kwargs = {}
    if IS_WIN:
        kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP | getattr(subprocess, "CREATE_NO_WINDOW", 0)
    else:
        kwargs["start_new_session"] = True
    proc = tied.popen([str(comfy_python()), *launch_args()], cwd=COMFY_DIR, stdout=log, stderr=log, env=ENV, **kwargs)
    _proc = proc
    before = catalog.read_state("comfyui_pid") or {}
    catalog.write_state("comfyui_pid", {"pid": proc.pid, "port": PORT, "started": time.time()})
    t0 = time.time()
    while time.time() - t0 < wait:
        if proc.poll() is not None:
            log.close()
            catalog.write_state("comfyui_pid", before)      # keep the one that runs, or stop() could never end it
            if _answers(20):        # it was there all along, only too busy to answer the first question
                return True
            raise RuntimeError(f"ComfyUI stopped while starting (exit {proc.returncode}). Last lines of state/comfyui.log:\n"
                               + _log_tail(STATE / "comfyui.log"))
        if is_running():
            return True
        time.sleep(2)
    return False


def adopt() -> None:
    """The studio found the engine already running (left over from an older Homefield): from now on it ends with the studio."""
    if last := (catalog.read_state("comfyui_pid") or {}).get("pid"):
        tied.tie(int(last), str(comfy_python()))


def stop() -> None:
    """Stop the ComfyUI that Homefield started (never another one)."""
    info = catalog.read_state("comfyui_pid")
    if not info or not info.get("pid"):
        return
    ours = _proc is not None and _proc.pid == info["pid"] and _proc.poll() is None   # also while it still warms up
    if ours or is_running():   # a stale pid may belong to another program by now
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


def image_dims(name: str) -> tuple[int, int] | None:
    """Width and height of a picture in ComfyUI's input folder (turned the way the camera held it), None if unreadable."""
    from PIL import Image, ImageOps
    try:
        with Image.open(COMFY_DIR / "input" / name) as im:
            return ImageOps.exif_transpose(im).size
    except (OSError, ValueError):
        return None


def enlarge_by(name: str, rule: dict) -> float | None:
    """How many times to enlarge this picture: `times`, or less when the result would pass `max_mp` megapixels. The upscaler
    templates always do 4x, which turns a phone photo into 190 megapixels: out of memory on every card."""
    wh = image_dims(name)
    if not wh:
        return None
    mp = wh[0] * wh[1] / 1e6
    if mp > rule["max_mp"]:
        raise RuntimeError(f"This picture is already {mp:.0f} megapixels. On this graphics card this model can make pictures of up to "
                           f"{rule['max_mp']} megapixels, so there is nothing left to enlarge.")
    return math.floor(min(rule["times"], math.sqrt(rule["max_mp"] / mp)) * 100) / 100


def image_ratio(name: str) -> str | None:
    """'1.7778:1' for a picture in ComfyUI's input folder, None if unreadable."""
    wh = image_dims(name)
    if not wh:
        return None
    w, h = wh
    r = min(max(w / h, 0.4), 2.5)      # a very long panorama would make an unusable sliver
    return f"{r:.4f}:1"


def read_clip(path: Path) -> tuple[float, float, float, float] | None:
    """(width, height, seconds, frames per second) of a clip, the way it plays. Read with ComfyUI's Python, which has a
    video reader (PyAV); None if it can't be read."""
    code = ("import av,sys\nc=av.open(sys.argv[1]);s=c.streams.video[0];f=next(c.decode(s));w,h=f.width,f.height\n"
            "if abs(int(getattr(f,'rotation',0) or 0))%180==90: w,h=h,w\nprint(w,h,float(c.duration or 0)/1e6,float(s.average_rate or 24))")
    try:
        out = subprocess.run([str(comfy_python()), "-I", "-c", code, str(path)],
                             capture_output=True, text=True, timeout=40, env=ENV).stdout.split()
        w, h, secs, fps = (float(x) for x in out[:4])
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    return w, h, secs, fps


def video_info(name: str) -> tuple[str, float] | None:
    """('0.5625:1', 12.4) = shape and seconds of a clip in ComfyUI's input folder, or None."""
    clip = read_clip(COMFY_DIR / "input" / name)
    return (f"{min(max(clip[0] / clip[1], 0.4), 2.5):.4f}:1", clip[2]) if clip else None


def first_frame(video: Path, dest: Path) -> Path | None:
    """The clip's first picture as a PNG, turned the way it plays. None if the clip can't be read."""
    code = ("import av,sys\nf=next(av.open(sys.argv[1]).decode(video=0));i=f.to_image()\n"
            "r=int(getattr(f,'rotation',0) or 0)%360\n(i.rotate(r,expand=True) if r else i).save(sys.argv[2])")
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        subprocess.run([str(comfy_python()), "-I", "-c", code, str(video), str(dest)], capture_output=True, timeout=60,
                       env=ENV, check=True)
    except (OSError, subprocess.SubprocessError):
        return None
    return dest if dest.exists() else None


def ready_model(model_ids: list[str]) -> str | None:
    """The first of these models that is downloaded and fits this GPU."""
    from .engine import is_here
    vram = float(((catalog.read_state("profile", {}) or {}).get("primary_gpu") or {}).get("vram_gb") or 0)
    return next((m for m in model_ids if vram + 0.4 >= catalog.model(m)["needs"]["vram"] and is_here(m)), None)


def fill_prompt(template: str, prompt: str, duration: float) -> str:
    """A model's own prompt layout (`prompt_template` in models.yaml). {end} = the time of the last frame in seconds."""
    if "integrated_multimodal_description" in prompt:      # already written in the model's layout
        return prompt
    n = max(5, round(duration * 24))
    n += (5 - n % 17) % 17
    return template.replace("{end}", f"{n / 24:.2f}").replace("{prompt}", prompt.strip())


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
    if mode.get("prompt_template") and (prompt or "").strip():
        prompt = fill_prompt(mode["prompt_template"], prompt or "", float(params.get("duration") or 5))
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
    clip = video_info(files["video"]) if size.get("shape_of") == "video" and files.get("video") else None
    if clip:
        aspect = clip[0]
    elif size.get("shape_of") == "image" and files.get("image"):    # keep the photo's own shape, at a size that fits the GPU
        aspect = image_ratio(files["image"]) or aspect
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
        if clip and clip[1] > 0.5:
            dur = min(dur, clip[1])      # never ask for more seconds than the clip has
        put("duration", int(dur) if dur.is_integer() else dur)   # ints are fine for FLOAT slots too
        put("frames", dur)
    elif "duration" in ins and isinstance(ins["duration"], str) and ins["duration"].endswith("202.duration"):
        put("duration", 600.0)   # upscalers: process the whole clip

    for key in ("image", "image2", "video", "audio", "audio2"):
        if files.get(key):
            put(key, files[key])
    grow = mode.get("enlarge")
    if grow and files.get("image") and (times := enlarge_by(files["image"], grow)):
        slots[grow["slot"]] = times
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


def free_size(wf: dict, rule: dict, canvas: tuple[int, int]) -> None:
    """Photo editors draw on a canvas the size of the photo. With `free_size` in models.yaml the canvas gets its own width and height:
    a new picture of a saved character is wide or tall as asked, not the shape of the character's photo."""
    graphs = [wf, *((wf.get("definitions") or {}).get("subgraphs") or [])]
    cut, feed = set(rule.get("cut") or []), rule.get("feed") or {}      # links that carry the photo's size; link id -> node that takes over
    for g in graphs:
        nodes = {n["id"]: n for n in g.get("nodes") or []}
        links = {ln[0]: ln for ln in g.get("links") or [] if isinstance(ln, list)}
        for n in nodes.values():
            for i in n.get("inputs") or []:
                if i.get("link") in cut:
                    i["link"] = None
            if n["id"] in (rule.get("widgets") or {}):
                n.pop("widgets_values_named", None)       # newer templates keep a second copy by name, and that one would win
                n["widgets_values"] = [canvas["wh".index(v)] if v in ("w", "h") else v for v in rule["widgets"][n["id"]]]
        for o in [o for n in nodes.values() for o in n.get("outputs") or []]:
            o["links"] = [x for x in o.get("links") or [] if x not in cut and x not in feed]
        g["links"] = [ln for ln in g.get("links") or [] if (ln[0] if isinstance(ln, list) else ln["id"]) not in cut]
        for link, node in feed.items():
            if link in links and node in nodes:
                links[link][1:3] = [node, 0]
                nodes[node]["outputs"][0]["links"] = [link]


def prepare_workflow(model: dict, mode_name: str, params: dict, files: dict[str, str], job_dir: Path,
                     fixed: dict | None = None, canvas: tuple[int, int] | None = None) -> Path:
    mode = catalog.effective_mode(model, mode_name)
    if fixed:
        mode["fixed"] = {**mode.get("fixed", {}), **fixed}
    src = fetch_template(mode["template"])
    wf = json.loads(src.read_text(encoding="utf-8"))
    slots, ui_edits = build_slots(model, mode, params, files)

    unlink = set(mode.get("unlink", []))      # links to cut, e.g. the optional last frame of a first/last-frame template
    if unlink:
        wf["links"] = [ln for ln in wf.get("links", []) if ln[0] not in unlink]
        for n in wf.get("nodes", []):
            for i in n.get("inputs") or []:
                if i.get("link") in unlink:
                    i["link"] = None
            for o in n.get("outputs") or []:
                o["links"] = [x for x in o.get("links") or [] if x not in unlink]
    drop = set(mode.get("drop_nodes", []))    # nodes that would load the template's example files
    wf["nodes"] = [n for n in wf.get("nodes", []) if n["id"] not in drop]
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

    if canvas and mode.get("free_size"):
        free_size(wf, mode["free_size"], canvas)

    # `node_widgets: {224: [cpu, int8]}` in models.yaml: other settings for a node, also one inside a subgraph (no slot reaches those)
    own = mode.get("node_widgets") or {}
    for nodes in [wf["nodes"], *(sg.get("nodes") or [] for sg in (wf.get("definitions") or {}).get("subgraphs") or [])]:
        for n in nodes:
            if n["id"] in own:
                n["widgets_values"] = list(own[n["id"]])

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


def steady_clip(name: str, frames: dict, duration) -> str:
    """For a mode with `follows_clip`: the staged clip at the speed the model plays its result, so the moves keep the clip's own
    speed. The name of the new file, or the clip as it was when it can't be rewritten."""
    fps, folder = int(frames.get("fps", 24)), COMFY_DIR / "input"
    dest = folder / f"{Path(name).stem}_{fps}.mp4"
    most = frames_for(float(duration or 5), fps, frames.get("rule", ""))
    try:
        subprocess.run([str(comfy_python()), "-I", str(Path(__file__).parent / "workers" / "steady_clip.py"), str(folder / name),
                        str(dest), str(fps), str(most)], capture_output=True, timeout=600, env=ENV, check=True)
    except (OSError, subprocess.SubprocessError):
        dest.unlink(missing_ok=True)
        return name
    (folder / name).unlink(missing_ok=True)       # only Homefield's own copy, the user's file stays where it is
    return dest.name


# --------------------------------------------------------------------------- run

def run_workflow(wf_path: Path, output_nodes: list[int] | None, on_event: Callable[[dict], None] | None = None,
                 timeout: int = 1800) -> list[Path]:
    """Run a prepared workflow on the local ComfyUI and return output files."""
    cmd = [str(comfy_cli()), "--workspace", str(COMFY_DIR), "--json-stream", "run", "--workflow", str(wf_path),
           "--wait", "--port", str(PORT), "--host", HOST, "--timeout", str(timeout), "--no-notify"]
    if output_nodes:
        cmd += ["--output-node-ids", ",".join(str(n) for n in output_nodes)]
    proc = tied.popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace", env=ENV)
    outputs: list[Path] = []
    last_error = None
    envelope = None
    pid = None
    assert proc.stdout
    for line in proc.stdout:
        line = line.strip()
        if not line:
            continue
        try:
            ev = json.loads(line)
        except json.JSONDecodeError:
            continue
        pid = ev.get("prompt_id") or pid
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
        problem = envelope.get("error")
        if pid and isinstance(problem, dict) and problem.get("code") == "ws_timeout":
            return _follow(pid, output_nodes)
        raise RuntimeError(_explain_error(problem, err))
    if last_error and not outputs:
        raise RuntimeError(_explain_error(last_error, err))
    if proc.returncode != 0 and not outputs:
        raise RuntimeError(_explain_error(None, err))
    return [p for p in outputs if p.exists()]


def _follow(pid: str, output_nodes: list[int] | None, hours: float = 3) -> list[Path]:
    """The watcher gave up after a long silence (usually because the computer slept), but ComfyUI may still be working on
    the job: wait for it here instead of calling it failed while the GPU is still busy with it."""
    def ask(path: str) -> dict:
        try:
            return httpx.get(url(path), timeout=30).json()
        except (httpx.HTTPError, ValueError):
            return {}
    end = time.time() + hours * 3600
    missing = 0
    while time.time() < end:
        done = ask(f"/history/{pid}").get(pid)
        if done:
            status = done.get("status") or {}
            if status.get("status_str") == "error":
                bad = [m[1] for m in status.get("messages") or [] if len(m) > 1 and m[0] in ("execution_error", "execution_interrupted")]
                raise RuntimeError(_explain_error(bad[-1] if bad else None, "ComfyUI stopped this job."))
            return [p for node, out in (done.get("outputs") or {}).items() if not output_nodes or node in {str(n) for n in output_nodes}
                    for files in out.values() if isinstance(files, list)
                    for o in files if isinstance(o, dict) and o.get("type") == "output" and o.get("filename")
                    if (p := COMFY_DIR / "output" / (o.get("subfolder") or "") / o["filename"]).exists()]
        queue = ask("/queue")
        here = any(len(q) > 1 and q[1] == pid for k in ("queue_running", "queue_pending") for q in queue.get(k) or [])
        missing = 0 if here else missing + 1
        if missing > 15:      # about half a minute: neither finished, running nor waiting
            break
        time.sleep(2)
    raise RuntimeError("The computer went to sleep or the engine restarted, and this job was lost. Run it again.")


MEMORY_SLIP = "memory compile error"      # ComfyUI's memory manager: the card was still full of the model before this one


def free_memory() -> None:
    """Ask the engine to let go of every model, and give the card a moment to become free."""
    try:
        httpx.post(url("/free"), json={"unload_models": True, "free_memory": True}, timeout=10)
        time.sleep(3)
    except httpx.HTTPError:
        pass


def _explain_error(ev, stderr: str) -> str:
    text = json.dumps(ev)[:1500] if ev else (stderr or "")[-1500:]
    low = text.lower()
    # the last one is what RelayVSR says after its decoder ran out of memory (ComfyUI then tries a way it can't use)
    if "out of memory" in low or "outofmemory" in low or "allocation on device" in low or MEMORY_SLIP in low or "decoder needs the low-quality frames" in low:
        return ("The GPU ran out of memory. Try a smaller size or shorter clip ('Draft' quality), close other apps, "
                "or pick a lighter model. Details: " + text[:400])
    # ComfyUI 0.49 says "'x.safetensors' is unavailable: the server reports 0 installed options" (code
    # no_options_available) for a missing model file; older versions said "Value not in list".
    if ("value not in list" in low or "no_options_available" in low or "installed options" in low
            or ("not found" in low and "safetensors" in low)):
        import re
        m = re.search(r"'([^'\\]+\.(?:safetensors|pt|pth|ckpt|gguf|bin))'", text)
        name = f" ({m.group(1)})" if m else ""
        return (f"A model file is missing{name}. Ask your AI helper to fix Homefield (in OpenCode, type /fix), "
                "or run: uv run homefield download <model>. Details: " + text[:400])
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


def check_voice_length(model: dict, mode: dict, quality: str, secs: float, typed: bool = False) -> None:
    """A talking photo is as long as its voice clip: say so at once when that needs more GPU memory than this card has."""
    size, limit = mode.get("size") or {}, catalog.max_work(model)
    if not size or not limit or catalog.on_kaggle():
        return
    most = {q: int(limit / float(size[q]) + 0.01) for q in ("draft", "standard", "high") if q in size}
    if secs <= most.get(quality, most["standard"]) + 0.5:
        return
    draft = f" Draft can do up to {most['draft']} seconds." if quality != "draft" and most["draft"] > most.get(quality, 0) else ""
    raise RuntimeError((f"Your words take {secs:.0f} seconds to say. " if typed else f"This voice clip is {secs:.0f} seconds long. ")
                       + f"On this graphics card a talking photo in {quality.title()} can be up to {most.get(quality, most['standard'])} seconds.{draft} "
                       + ("Use fewer words." if typed else "Use a shorter clip, or cut it into parts."))


def check_clip_size(mode: dict, video: Path) -> None:
    """Enlarging works on the whole clip: say so at once when it is too big or too long for this card (measured per GPU size)."""
    limit = catalog.max_work(mode)
    clip = read_clip(video) if limit and not catalog.on_kaggle() else None
    if not limit or not clip:
        return
    w, h, secs, fps = clip
    most = limit * 24 / (w * h / 1e6 * max(fps, 1))
    if secs <= most + 0.25:
        return
    size = f"{w:.0f}×{h:.0f}, {fps:.0f} frames a second"
    if most < 1:
        raise RuntimeError(f"This clip ({size}) is too big for this graphics card. Make it smaller first, for example 720p.")
    raise RuntimeError(f"This clip is {secs:.0f} seconds long ({size}). At that size this graphics card can take up to {int(most)} "
                       f"second{'s' if int(most) > 1 else ''}. Use a shorter or smaller clip, or cut it into parts.")


def run_job(model_id: str, mode_name: str, params: dict, files: dict[str, Path], job_dir: Path,
            on_event: Callable[[dict], None] | None = None, canvas: tuple[int, int] | None = None) -> list[Path]:
    """Full local job: stage inputs, prepare the workflow, run it, collect outputs into job_dir."""
    model = catalog.model(model_id)
    mode = catalog.effective_mode(model, mode_name)
    if "duration" in mode.get("inputs", {}) and params.get("duration") in (None, "") and files.get("audio"):
        secs = audio_seconds(Path(files["audio"]))     # lip sync: the video is as long as the voice clip
        if secs:
            params = {**params, "duration": max(1, math.ceil(secs))}
            check_voice_length(model, mode, str(params.get("quality") or "standard"), secs, typed=bool(params.get("say")))
    if mode.get("gpu_limit") and files.get("video"):
        check_clip_size(mode, Path(files["video"]))
    start()
    fixed = None
    look = mode.get("first_look")
    if look and files.get("video") and not files.get("image") and (editor := ready_model(look["edit_with"])):
        # restyle: a photo editor draws the clip's first picture in the new look, then the video follows that picture
        tell = on_event or (lambda ev: None)
        tell({"type": "stage", "from": 0.04, "to": 0.34, "label": "Drawing the new look"})
        if frame := first_frame(Path(files["video"]), job_dir / "first.png"):
            words = look["prompt"].replace("{prompt}", (params.get("prompt") or "").strip().rstrip("."))
            made = run_job(editor, "edit", {"prompt": words, "seed": params.get("seed")}, {"image": frame},
                           job_dir / f"{job_dir.name}-look", on_event)
            if made:
                files = {**files, "image": made[0]}
                fixed = mode.get("fixed")        # the restyle's own outlines and "avoid" list, also for the step that follows
                if look.get("follow"):
                    params = {**params, "prompt": look["follow"].replace("{prompt}", (params.get("prompt") or "").strip().rstrip("."))}
                mode = catalog.effective_mode(model, mode_name := look["then"])
        tell({"type": "stage", "from": 0.36, "to": 0.96, "label": "Generating"})
    job_id = job_dir.name
    staged = {k: stage_input(Path(v), job_id, k) for k, v in files.items() if v}
    if mode.get("follows_clip") and staged.get("video"):
        staged["video"] = steady_clip(staged["video"], mode["inputs"]["frames"], params.get("duration"))
    wf = prepare_workflow(model, mode_name, params, staged, job_dir, fixed, canvas)
    def go() -> list[Path]:
        with awake():
            return run_workflow(wf, mode.get("outputs"), on_event)
    try:
        try:
            outs = go()
        except RuntimeError as e:       # it stops in the first seconds and goes away once the card is empty: try once more
            if MEMORY_SLIP not in str(e).lower():
                raise
            free_memory()
            outs = go()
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
