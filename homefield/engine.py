"""Install the engines and download models.

  install()          ComfyUI (via the official comfy-cli) for this PC's GPU, plus the voice engine
  download_models()  every file the chosen models' official templates list, with resume
  validate_catalog() check that every catalog slot exists in its template
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

import httpx

from . import ENGINES, catalog, comfy, settings
from .awake import awake

COMFY_CLI_VERSION = "1.32.0"
# The ComfyUI release this Homefield version was tested with (catalog/templates/ match it).
# Only `homefield install --force` / `/update-homefield` change it. HOMEFIELD_COMFY_VERSION overrides it.
COMFYUI_VERSION = os.environ.get("HOMEFIELD_COMFY_VERSION", "0.49.3")
# One engine install at a time in this process (the studio can start several downloads at once).
INSTALL_LOCK = threading.RLock()
VOICE_VENV = ENGINES / "voice"
MLX_VENV = ENGINES / "mlx"
VOICE_MODELS = ENGINES / "voice-models"
KOKORO_FILES = {
    "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
    "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
}


def say(msg: str) -> None:
    try:
        print(msg, flush=True)
    except UnicodeEncodeError:   # old Windows consoles
        print(msg.encode("ascii", "replace").decode(), flush=True)


def uv() -> str:
    found = shutil.which("uv")
    if found:
        return found
    for p in (Path.home() / ".local" / "bin" / ("uv.exe" if os.name == "nt" else "uv"),
              Path.home() / ".cargo" / "bin" / ("uv.exe" if os.name == "nt" else "uv")):
        if p.exists():
            return str(p)
    raise RuntimeError("uv is missing. Run the bootstrap script first (scripts/bootstrap.ps1 or scripts/bootstrap.sh).")


def rmtree(path: Path) -> None:
    """Delete a folder, including read-only files (git objects on Windows)."""
    import stat

    def onerror(func, p, _exc):
        os.chmod(p, stat.S_IWRITE)
        func(p)
    if Path(path).exists():
        shutil.rmtree(path, onerror=onerror)


def run(cmd: list[str | Path], **kw) -> None:
    say("  $ " + " ".join(str(c) for c in cmd))
    r = subprocess.run([str(c) for c in cmd], env={**comfy.ENV, **kw.pop("env", {})}, **kw)
    if r.returncode != 0:
        raise RuntimeError(f"Command failed (exit {r.returncode}): {' '.join(str(c) for c in cmd[:4])} ...")


def profile() -> dict:
    p = catalog.read_state("profile")
    if not p:
        from . import detect, ROOT
        p = detect.build_profile(ROOT)
        catalog.write_state("profile", p)
    return p


# --------------------------------------------------------------------------- install

def ensure_venv(venv: Path, python: str = "3.12") -> Path:
    py = comfy._venv_bin(venv, "python")
    if not py.exists():
        run([uv(), "venv", str(venv), "--python", python, "--quiet"])
    return py


def plan_needs_comfy(plan: dict) -> bool:
    """Does the plan have any local model that runs in ComfyUI? (Voice engines and Mac MLX images don't.)"""
    if not plan:
        return True          # no plan yet: install the full engine
    prof = catalog.read_state("profile", {}) or {}
    for mid in plan.get("local_models", []):
        m = catalog.model(mid)
        if m.get("engine"):
            continue
        if prof.get("runtime") == "mps" and (m.get("mac") or {}).get("engine"):
            continue
        return True
    return False


def install(cuda: str | None = None, force: bool = False, voice: bool = True, with_comfy: bool | None = None) -> None:
    with INSTALL_LOCK, awake():      # two installs into the same folders at once would break each other
        _install(cuda=cuda, force=force, voice=voice, with_comfy=with_comfy)


def _install(cuda: str | None = None, force: bool = False, voice: bool = True, with_comfy: bool | None = None) -> None:
    prof = profile()
    runtime = prof["runtime"]
    plan = catalog.read_state("plan", {}) or {}
    say(f"Installing Homefield engines for: {runtime.upper()} ({(prof.get('primary_gpu') or {}).get('name', 'CPU only')})")
    if with_comfy is None:
        with_comfy = force or comfy.COMFY_DIR.exists() or plan_needs_comfy(plan)

    if with_comfy:
        half = comfy.UNFINISHED.exists() or ((comfy.COMFY_DIR / ".venv").exists() and not comfy.comfy_python().exists())
        if half:
            # The last install was stopped halfway (window closed, PC off): its Python folders are there but incomplete.
            say("  Found an unfinished ComfyUI install; setting up its Python environment again.")
            rmtree(comfy.TOOLS_VENV)
            rmtree(comfy.COMFY_DIR / ".venv")
            if not (comfy.COMFY_DIR / "main.py").exists() and not (comfy.COMFY_DIR / "models").exists():
                rmtree(comfy.COMFY_DIR)      # stopped while ComfyUI itself was downloading; a folder with models always stays
        if force or not comfy.comfy_cli().exists() or not comfy.comfy_python().exists():
            comfy.UNFINISHED.parent.mkdir(parents=True, exist_ok=True)
            comfy.UNFINISHED.touch()

        # 1. comfy-cli (ComfyUI's official installer/runner) in its own small venv
        py = ensure_venv(comfy.TOOLS_VENV)
        if force or not comfy.comfy_cli().exists():
            run([uv(), "pip", "install", "--python", str(py), "--quiet", f"comfy-cli=={COMFY_CLI_VERSION}"])
        subprocess.run([str(comfy.comfy_cli()), "--skip-prompt", "tracking", "disable"], capture_output=True, env=comfy.ENV)

        # 2. ComfyUI itself (pinned version), with the right PyTorch for this GPU
        if force or not comfy.comfy_python().exists():
            flags = {"cuda": ["--nvidia"], "rocm": ["--amd"], "mps": ["--m-series"], "cpu": ["--cpu"]}[runtime]
            if runtime == "cuda":
                cv = cuda or prof.get("cuda_version_for_install") or "12.8"
                flags += ["--cuda-version", cv]
            if comfy.COMFY_DIR.exists():
                flags.append("--restore")      # without it comfy-cli stops with "already installed" (after a stop halfway, or for an update)
            say(f"  ComfyUI {COMFYUI_VERSION} (the version Homefield is tested with)")
            # cwd=ENGINES: comfy-cli writes override.txt / requirements.compiled into the current folder
            run([comfy.comfy_cli(), "--workspace", comfy.COMFY_DIR, "--skip-prompt", "install", "--version",
                 COMFYUI_VERSION, "--fast-deps", "--skip-manager", *flags], cwd=str(ENGINES))
        else:
            say("  ComfyUI already installed (use --force to reinstall).")
        comfy.UNFINISHED.unlink(missing_ok=True)
        link_existing_models(quiet=True)
    else:
        say("  Your plan runs its image/video models on Kaggle, so the big local engine (ComfyUI) is skipped.\n"
            "  (Run `homefield install --comfy` if you want it later.)")

    # 3. voice engines (separate venv so they can't break ComfyUI's packages)
    if voice:
        install_voice(runtime, want_voxcpm="voxcpm2" in plan.get("local_models", []))

    # 4. Apple Silicon: MLX image engine
    if runtime == "mps" and "z-image-turbo" in plan.get("local_models", []):
        mpy = ensure_venv(MLX_VENV)
        run([uv(), "pip", "install", "--python", str(mpy), "--quiet", "mflux"])

    catalog.write_state("engine", {"installed_at": time.time(), "runtime": runtime, "comfy_dir": str(comfy.COMFY_DIR),
                                   "comfy_cli": COMFY_CLI_VERSION, "comfyui": COMFYUI_VERSION if with_comfy else None,
                                   "has_comfy": bool(with_comfy)})
    say("Engines installed. Next: homefield download --quick   (then: homefield test)")


def install_voice(runtime: str, want_voxcpm: bool) -> None:
    vpy = ensure_venv(VOICE_VENV)
    run([uv(), "pip", "install", "--python", str(vpy), "--quiet", "kokoro-onnx", "numpy", "soundfile"])
    if want_voxcpm:
        # uv picks the right PyTorch build (CUDA/ROCm/CPU/Metal) for this machine. Versions are pinned to the tested
        # set: on 22 Dec 2026 a fresh install got a newer PyTorch and VoxCPM failed at import with
        # "module 'torch.jit' has no attribute 'script'" (it worked with torch 2.14.1).
        run([uv(), "pip", "install", "--python", str(vpy), "--quiet", "--torch-backend", "auto",
             "voxcpm==2.0.3", "torch==2.14.1", "soundfile"])


def _venv_can_import(py: Path, module: str) -> bool:
    if not py.exists():
        return False
    return subprocess.run([str(py), "-c", f"import {module}"], capture_output=True, env=comfy.ENV).returncode == 0


def ensure_engine_for(m: dict, prof: dict) -> None:
    """Install the engine this model runs on if it's missing. The studio's Download button can fetch any model,
    not only the ones in the setup plan, so the engine is decided by the model, not by the plan."""
    runtime = prof["runtime"]
    mac_engine = (m.get("mac") or {}).get("engine") if runtime == "mps" else None
    eng = mac_engine or m.get("engine")
    vpy = comfy._venv_bin(VOICE_VENV, "python")
    with INSTALL_LOCK:
        if eng == "kokoro":
            if not _venv_can_import(vpy, "kokoro_onnx"):
                say("  Installing the voice engine first (one time, 1-3 min)…")
                install_voice(runtime, want_voxcpm=False)
        elif eng == "voxcpm":
            if not _venv_can_import(vpy, "voxcpm"):
                say("  Installing the VoxCPM2 voice engine first (one time, a few minutes)…")
                install_voice(runtime, want_voxcpm=True)
        elif eng == "mflux":
            if not _venv_can_import(comfy._venv_bin(MLX_VENV, "python"), "mflux"):
                say("  Installing the Mac image engine first (one time)…")
                mpy = ensure_venv(MLX_VENV)
                run([uv(), "pip", "install", "--python", str(mpy), "--quiet", "mflux"])
        elif not comfy.is_installed():
            say("  Installing the engine (ComfyUI) first (one time, 5-15 min)…")
            install(with_comfy=True, voice=False)


def mac_prefetch_mflux(m: dict) -> None:
    """Mac: download the MLX image model now (with progress), into engines/hf-cache, not on the first Generate."""
    from . import local_engines
    py = comfy._venv_bin(MLX_VENV, "python")
    if not py.exists():
        raise RuntimeError("The Mac image engine isn't installed yet. Run: homefield install")
    check_disk(ENGINES / "hf-cache" / "x", int(float((m.get("mac") or {}).get("disk", 6)) * 1e9), m["name"])
    say(f"  Downloading {m['name']} for Apple Silicon (about {(m.get('mac') or {}).get('disk', 6)} GB, once)…")
    last = [0.0]

    def line(text):
        if time.time() - last[0] > 5:
            say("    " + text[-100:])
            last[0] = time.time()
    local_engines._run_worker(py, "mac_image_worker.py", ["--prefetch", "--quantize", "4", "--out", "-"],
                              on_line=line, env_extra=local_engines.mflux_env())
    say(f"  ✓ {m['name']}")


# --------------------------------------------------------------------------- reuse an existing ComfyUI's models

def find_existing_comfy() -> list[Path]:
    """Common places people already have ComfyUI models (Desktop app, portable, manual installs, Stability Matrix)."""
    home = Path.home()
    cands = [home / "Documents" / "ComfyUI", home / "ComfyUI", home / "AppData" / "Local" / "Programs" / "ComfyUI",
             home / "ComfyUI_windows_portable" / "ComfyUI", home / "Desktop" / "ComfyUI_windows_portable" / "ComfyUI",
             home / "Downloads" / "ComfyUI_windows_portable" / "ComfyUI", home / "StabilityMatrix" / "Packages" / "ComfyUI",
             home / "AI" / "ComfyUI", home / "openjutsu" / "ComfyUI"]
    if os.name == "nt":
        for d in "CDEFG":
            for sub in ("ComfyUI", "ComfyUI_windows_portable/ComfyUI", "AI/ComfyUI", "AI/ComfyUI_windows_portable/ComfyUI",
                        "openjutsu/ComfyUI", "Local_AI/ComfyUI"):
                cands.append(Path(f"{d}:/") / sub)
    out = []
    mine = comfy.COMFY_DIR.resolve()
    for c in cands:
        try:
            models = c / "models"
            if models.is_dir() and c.resolve() != mine and any(models.rglob("*.safetensors")):
                out.append(c)
        except OSError:
            continue
    return list(dict.fromkeys(out))


def _folder_gb(p: Path) -> float:
    try:
        return sum(f.stat().st_size for f in p.rglob("*") if f.is_file() and f.suffix in (".safetensors", ".gguf", ".pth", ".ckpt", ".bin", ".pt")) / 1e9
    except OSError:
        return 0.0


def link_existing_models(path: str | None = None, quiet: bool = False) -> Path | None:
    """Let Homefield's ComfyUI read the models of a ComfyUI the user already has (extra_model_paths.yaml).
    Nothing is copied or deleted. With quiet=True only re-applies a link the user already accepted."""
    saved = (catalog.read_state("linked_models", {}) or {}).get("path")
    if quiet:
        target = Path(saved) if saved else None
    else:
        target = Path(path) if path else next(iter(find_existing_comfy()), None)
    if not target:
        if not quiet:
            say("No other ComfyUI with models was found. (Use --path to point at one.)")
        return None
    if (target / "ComfyUI" / "models").is_dir():
        target = target / "ComfyUI"
    if not (target / "models").is_dir():
        if not quiet:
            say(f"{target} has no 'models' folder.")
        return None
    if not comfy.COMFY_DIR.exists():
        catalog.write_state("linked_models", {"path": str(target)})
        if not quiet:
            say(f"Saved. Homefield will use the models in {target} once the engine is installed.")
        return target
    dirs = sorted(d.name for d in (target / "models").iterdir() if d.is_dir())
    lines = ["# Written by Homefield: also look for models in an existing ComfyUI (nothing is copied).",
             "homefield_existing:", f"    base_path: {json.dumps(str(target).replace(chr(92), '/'))}"]
    lines += [f"    {d}: models/{d}/" for d in dirs]
    (comfy.COMFY_DIR / "extra_model_paths.yaml").write_text("\n".join(lines) + "\n", encoding="utf-8")
    catalog.write_state("linked_models", {"path": str(target), "at": time.time()})
    if not quiet:
        say(f"Linked {target / 'models'} ({_folder_gb(target / 'models'):.0f} GB). Models already there won't be downloaded again.")
        voices = [name for eng, name in (("kokoro", "Kokoro"), ("voxcpm", "VoxCPM2")) if voice_models(eng) == linked_voices()]
        say(f"Voices there are used too: {', '.join(voices)}." if voices else
            "Voice models are not part of a ComfyUI, so Homefield downloads its own the first time you use them: Kokoro 0.4 GB, VoxCPM2 5 GB.")
    return target


def linked_model_file(directory: str, name: str) -> Path | None:
    saved = (catalog.read_state("linked_models", {}) or {}).get("path")
    if not saved:
        return None
    p = Path(saved) / "models" / directory / name
    return p if p.exists() and p.stat().st_size > 0 else None


def model_file(directory: str, name: str) -> Path | None:
    """A model file of the engine: in Homefield's own folder, or in the ComfyUI the user linked."""
    own = comfy.COMFY_DIR / "models" / directory / name
    return own if own.exists() and own.stat().st_size > 0 else linked_model_file(directory, name)


VOICE_FILES = {"kokoro": [f"kokoro/{name}" for name in KOKORO_FILES],
               "voxcpm": ["VoxCPM2/config.json", "VoxCPM2/model.safetensors", "VoxCPM2/audiovae.pth", "VoxCPM2/tokenizer.json"]}


def linked_voices() -> Path | None:
    """The voice models next to a linked ComfyUI. Only another copy of Homefield has them."""
    saved = (catalog.read_state("linked_models", {}) or {}).get("path")
    return Path(saved).parent / VOICE_MODELS.name if saved else None


def voice_models(eng: str) -> Path | None:
    """The folder that holds all files of this voice engine, or None when they still have to be downloaded."""
    return next((d for d in (VOICE_MODELS, linked_voices()) if d and all((d / f).exists() for f in VOICE_FILES[eng])), None)


def engine_of(m: dict) -> str | None:
    """'kokoro', 'voxcpm' or 'mflux' for a model with its own engine on this computer, None for a ComfyUI model."""
    on_mac = (catalog.read_state("profile", {}) or {}).get("runtime") == "mps"
    return (m.get("mac") or {}).get("engine") if on_mac and (m.get("mac") or {}).get("engine") else m.get("engine")


def left_gb(model_id: str, seen: dict[str, int] | None = None) -> float:
    """GB still to download for this model: 0 when every file is here, also when the files came with another model or lie in a
    linked ComfyUI. `seen` keeps the sizes between calls (models share files)."""
    m, size, seen = catalog.model(model_id), model_disk_gb(model_id), {} if seen is None else seen
    eng = engine_of(m)
    if eng:
        return 0.0 if eng in VOICE_FILES and voice_models(eng) or model_id in (catalog.read_state("installed", {}) or {}) else size
    have, missing = 0, False
    try:
        files = files_for_model(model_id)
        for f in files:
            key = f"{f['directory']}/{f['name']}"
            if key not in seen:
                p = model_file(f["directory"], f["name"])
                seen[key] = p.stat().st_size if p else 0
            have += seen[key]
            missing = missing or not seen[key]
    except (OSError, RuntimeError, ValueError, KeyError):
        return size
    return round(max(0.1, size - have / 1e9), 1) if missing or not files else 0.0


def is_here(model_id: str, seen: dict[str, int] | None = None) -> bool:
    """Can this model run without another download?"""
    if model_id in (catalog.read_state("installed", {}) or {}):
        return True
    eng = engine_of(catalog.model(model_id))
    ready = comfy._venv_bin(VOICE_VENV, "python").exists() if eng in VOICE_FILES else comfy.is_installed()
    return ready and left_gb(model_id, seen) == 0


# --------------------------------------------------------------------------- downloads

def _hf_headers(url: str) -> dict:
    tok = settings.get("HF_TOKEN")
    return {"Authorization": f"Bearer {tok}"} if tok and "huggingface.co" in url else {}


class DiskFullError(RuntimeError):
    pass


def free_gb(path: Path) -> float:
    p = path
    while not p.exists() and p.parent != p:
        p = p.parent
    return shutil.disk_usage(p).free / 1e9


def check_disk(dest: Path, need_bytes: int, label: str) -> None:
    """Stop before a download that would fill the disk (keep 2 GB spare)."""
    if need_bytes <= 0:
        return
    free = free_gb(dest.parent)
    need = need_bytes / 1e9
    if free - need < 2.0:
        raise DiskFullError(
            f"Not enough disk space for {label}: it needs {need:.1f} GB more and the disk has {free:.1f} GB free. "
            "Free up space (or pick fewer / lighter models) and run the download again.")


def download_file(url: str, dest: Path, label: str = "") -> None:
    """Resumable download with progress lines and a free-space check. Raises a friendly error for gated repos."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        say(f"  ✓ {label or dest.name} (already downloaded)")
        return
    part = dest.with_name(dest.name + ".part")
    headers = {"User-Agent": "homefield/0.1", **_hf_headers(url)}
    for attempt in range(1, 6):
        have = part.stat().st_size if part.exists() else 0
        h = dict(headers)
        if have:
            h["Range"] = f"bytes={have}-"
        try:
            with httpx.stream("GET", url, headers=h, follow_redirects=True, timeout=httpx.Timeout(60, read=120)) as r:
                if r.status_code in (401, 403):
                    repo = url.split("huggingface.co/")[-1].split("/resolve")[0] if "huggingface.co" in url else url
                    if r.status_code == 403 and h.get("Authorization"):   # token works; this account hasn't agreed yet
                        raise PermissionError(
                            f"'{label or dest.name}' is gated. Your Hugging Face token works, but this account hasn't "
                            f"accepted the licence yet: open https://huggingface.co/{repo} while logged in, press the "
                            "agree button, then try again.")
                    raise PermissionError(
                        f"'{label or dest.name}' is gated. 1) Log in at https://huggingface.co and accept the licence at "
                        f"https://huggingface.co/{repo}  2) Create a read token at https://huggingface.co/settings/tokens "
                        "3) Put it in Homefield (Settings, or HF_TOKEN=... in the .env file) and try again.")
                if r.status_code == 416:  # already complete
                    break
                r.raise_for_status()
                total = int(r.headers.get("content-length", 0)) + (have if r.status_code == 206 else 0)
                if r.status_code == 200 and have:
                    have = 0
                    part.unlink(missing_ok=True)
                check_disk(dest, total - have, label or dest.name)
                mode = "ab" if have else "wb"
                done, t0, last = have, time.time(), 0.0
                with open(part, mode) as f:
                    for chunk in r.iter_bytes(1024 * 1024):
                        f.write(chunk)
                        done += len(chunk)
                        now = time.time()
                        if now - last > 5:
                            speed = (done - have) / max(now - t0, 0.1) / 1e6
                            pct = f"{done * 100 / total:5.1f}%" if total else ""
                            say(f"    {label or dest.name}: {pct} {done / 1e9:.2f}/{total / 1e9:.2f} GB at {speed:.1f} MB/s")
                            last = now
            break
        except (PermissionError, DiskFullError):
            raise
        except (httpx.HTTPError, OSError) as e:
            if attempt == 5:
                raise RuntimeError(f"Download failed for {label or dest.name}: {e}") from e
            say(f"    network problem ({e}); retrying in {attempt * 5}s…")
            time.sleep(attempt * 5)
    part.replace(dest)
    say(f"  ✓ {label or dest.name}")


def files_for_model(model_id: str, modes: list[str] | None = None, kaggle: bool | None = None) -> list[dict]:
    """Every file the model's templates need. `modes` limits it to those modes (Kaggle downloads only what a batch uses)."""
    m = catalog.model(model_id)
    files: dict[tuple, dict] = {}
    for name in m["modes"]:
        if modes and name not in modes:
            continue
        mode = catalog.effective_mode(m, name, kaggle)
        if not mode.get("template"):
            continue
        wf = json.loads(comfy.fetch_template(mode["template"]).read_text(encoding="utf-8"))
        for f in comfy.template_models(wf):
            files[(f["directory"], f["name"])] = f
        for f in mode.get("models", []):       # extra files a mode adds (e.g. a speed-up LoRA)
            files[(f["directory"], f["name"])] = f
    return list(files.values())


def model_disk_gb(model_id: str) -> float:
    m = catalog.model(model_id)
    if (profile().get("runtime") == "mps") and (m.get("mac") or {}).get("disk"):
        return float(m["mac"]["disk"])
    return float(m["needs"]["disk"])


def quick_pack(plan: dict | None = None) -> list[str]:
    """The first models to download: one image model, one voice model and the image clarity layer, so the
    viewer gets a first result in ~30-60 minutes. Everything else downloads when first used."""
    plan = plan if plan is not None else (catalog.read_state("plan", {}) or {})
    assert plan is not None
    local = [p for p in plan.get("picks", []) if p.get("where") == "local" and p.get("model")]
    pack: list[str] = []

    def lightest(tool=None, use_case=None):
        cands = [p["model"] for p in local if (tool and p["tool"] == tool) or (use_case and p["use_case"] == use_case)]
        cands = sorted(set(cands), key=lambda mid: catalog.model(mid)["needs"]["disk"])
        return cands[0] if cands else None

    for pick in (lightest(tool="image"), lightest(tool="voice"), lightest(use_case="upscale_image")):
        if pick and pick not in pack:
            pack.append(pick)
    if not pack:   # e.g. a Kaggle-only plan: at least a local voice
        pack = ["kokoro"]
    return pack


def download_models(model_ids: list[str], hf_token: str | None = None, modes: dict[str, list[str]] | None = None) -> dict:
    with awake():
        return _download_models(model_ids, hf_token, modes)


def _download_models(model_ids: list[str], hf_token: str | None, modes: dict[str, list[str]] | None) -> dict:
    if hf_token:
        settings.set_values({"HF_TOKEN": hf_token})
    prof = profile()
    problems: dict[str, str] = {}

    def mark_installed(mid: str) -> None:
        # Re-read before writing: a second download (CLI + the studio's Download button) may have added models meanwhile.
        cur = catalog.read_state("installed", {}) or {}
        cur[mid] = {"at": time.time()}
        catalog.write_state("installed", cur)

    for mid in model_ids:
        m = catalog.model(mid)
        say(f"\n== {m['name']} (about {model_disk_gb(mid):g} GB) ==")
        try:
            ensure_engine_for(m, prof)
            if m.get("engine") == "kokoro" or (prof["runtime"] == "mps" and (m.get("mac") or {}).get("engine") == "kokoro"):
                if voice_models("kokoro") == linked_voices() is not None:
                    say("  ✓ Kokoro (already in the folder you linked)")
                else:
                    for name, u in KOKORO_FILES.items():
                        download_file(u, VOICE_MODELS / "kokoro" / name, name)
            elif m.get("engine") == "voxcpm":
                if voice_models("voxcpm") == linked_voices() is not None:
                    say("  ✓ VoxCPM2 (already in the folder you linked)")
                else:
                    from huggingface_hub import snapshot_download
                    target = VOICE_MODELS / "VoxCPM2"
                    if not (target / "config.json").exists():
                        check_disk(target / "x", int(m["needs"]["disk"] * 1e9), m["name"])
                    say("  downloading VoxCPM2 from Hugging Face…")
                    snapshot_download(m["hf_repo"], local_dir=str(target), token=settings.get("HF_TOKEN"))
                    say("  ✓ VoxCPM2")
            elif prof["runtime"] == "mps" and (m.get("mac") or {}).get("engine") == "mflux":
                mac_prefetch_mflux(m)
            else:
                for f in files_for_model(mid, (modes or {}).get(mid)):
                    if linked_model_file(f["directory"], f["name"]):
                        say(f"  ✓ {f['name']} (already in your existing ComfyUI)")
                        continue
                    if not f.get("url"):
                        say(f"  ! {f['name']} has no download link in the template; skipping")
                        continue
                    download_file(f["url"], comfy.COMFY_DIR / "models" / f["directory"] / f["name"], f["name"])
            mark_installed(mid)
        except DiskFullError as e:
            problems[mid] = str(e)
            say(f"  ✗ {e}")
            break                      # every later download would fail too
        except Exception as e:  # keep going with the other models
            problems[mid] = str(e)
            say(f"  ✗ {m['name']}: {e}")
    if problems:
        say("\nSome downloads need attention:")
        for k, v in problems.items():
            say(f"  - {k}: {v}")
    else:
        say("\nAll downloads finished. Next: homefield test")
    return problems


# --------------------------------------------------------------------------- catalog check

def _addresses(target) -> list[str]:
    if target is None:
        return []
    if isinstance(target, str):
        return [target]
    if isinstance(target, list):
        return target
    if isinstance(target, dict) and "addr" in target:
        return [target["addr"]]
    return []


def validate_catalog(verbose: bool = True) -> bool:
    ok = True
    cat = catalog.load()
    ids = {m["id"]: m for m in cat["models"]}
    for uc, picks in (cat.get("kaggle_menu") or {}).items():
        for mid in ([picks] if isinstance(picks, str) else picks):
            if mid not in ids:
                print(f"  ✗ kaggle_menu.{uc}: unknown model {mid}")
                ok = False
            elif not ids[mid].get("kaggle"):
                print(f"  ✗ kaggle_menu.{uc}: {mid} is not marked kaggle: true")
                ok = False
    if verbose and ok:
        print("  ✓ kaggle_menu: every pick exists and is marked kaggle: true")
    if not comfy.is_installed():
        print("ComfyUI is not installed yet, so the template slots can't be checked. Run: homefield install")
        return False
    was_running = comfy.is_running()
    try:
        started = comfy.start()
    except RuntimeError as e:   # e.g. another ComfyUI already holds the port
        print(f"ComfyUI could not start, so the template slots can't be checked: {e}")
        return False
    if not started:
        print("ComfyUI is not running; cannot validate.")
        return False
    cache: dict[str, set] = {}
    for mid, mode_name, kag, mode in comfy.iter_catalog_modes():
        tpl = mode.get("template")
        label = f"{mid}/{mode_name}" + (" (Kaggle)" if kag else "")
        if not tpl:
            continue
        if not comfy.pinned_template(tpl).exists():
            print(f"  ! {label}: template {tpl} is not pinned in catalog/templates/ (fetched live)")
        if tpl not in cache:
            p = comfy.fetch_template(tpl)
            env = comfy.cli("workflow", "slots", str(p), timeout=180)
            if not env.get("ok"):
                print(f"  ✗ {tpl}: {env.get('error')}")
                ok = False
                cache[tpl] = set()
                continue
            cache[tpl] = {s["address"] for s in env["data"]["slots"]}
        missing = []
        for key, target in {**mode.get("inputs", {}), **{k: k for k in mode.get("fixed", {})}}.items():
            for addr in _addresses(target):
                if addr not in cache[tpl]:
                    missing.append(f"{key}->{addr}")
        if missing:
            ok = False
            print(f"  ✗ {label} ({tpl}): missing {', '.join(missing)}")
        elif verbose:
            print(f"  ✓ {label}")
    if not was_running:
        comfy.stop()   # don't leave a ComfyUI we started holding memory after a check
    return ok


if __name__ == "__main__":
    sys.exit(0 if validate_catalog() else 1)
