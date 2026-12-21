"""Install the engines and download models.

  install()          ComfyUI (via the official comfy-cli) for this PC's GPU, plus the voice engine
  download_models()  every file the chosen models' official templates list, with resume
  validate_catalog() check that every catalog slot exists in its template
"""
from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import sys
import time
from pathlib import Path

import httpx

from . import ENGINES, STATE, catalog, comfy, settings

COMFY_CLI_VERSION = "1.32.0"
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


def run(cmd: list[str], **kw) -> None:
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


def install(cuda: str | None = None, force: bool = False, voice: bool = True) -> None:
    prof = profile()
    runtime = prof["runtime"]
    plan = catalog.read_state("plan", {}) or {}
    say(f"Installing Homefield engines for: {runtime.upper()} ({(prof.get('primary_gpu') or {}).get('name', 'CPU only')})")

    # 1. comfy-cli (ComfyUI's official installer/runner) in its own small venv
    py = ensure_venv(comfy.TOOLS_VENV)
    if force or not comfy.comfy_cli().exists():
        run([uv(), "pip", "install", "--python", str(py), "--quiet", f"comfy-cli=={COMFY_CLI_VERSION}"])
    subprocess.run([str(comfy.comfy_cli()), "--skip-prompt", "tracking", "disable"], capture_output=True, env=comfy.ENV)

    # 2. ComfyUI itself, with the right PyTorch for this GPU
    if comfy.COMFY_DIR.exists() and not comfy.comfy_python().exists():
        models = comfy.COMFY_DIR / "models"
        big = sum(f.stat().st_size for f in models.rglob("*") if f.is_file()) if models.exists() else 0
        if big < 1e9:
            say("  Found an unfinished ComfyUI install; starting it again.")
            rmtree(comfy.COMFY_DIR)
    if force or not comfy.comfy_python().exists():
        flags = {"cuda": ["--nvidia"], "rocm": ["--amd"], "mps": ["--m-series"], "cpu": ["--cpu"]}[runtime]
        if runtime == "cuda":
            cv = cuda or prof.get("cuda_version_for_install") or "12.8"
            flags += ["--cuda-version", cv]
        # cwd=ENGINES: comfy-cli writes override.txt / requirements.compiled into the current folder
        run([comfy.comfy_cli(), "--workspace", comfy.COMFY_DIR, "--skip-prompt", "install", "--version", "latest",
             "--fast-deps", "--skip-manager", *flags], cwd=str(ENGINES))
    else:
        say("  ComfyUI already installed (use --force to reinstall).")

    # 3. voice engines (separate venv so they can't break ComfyUI's packages)
    if voice:
        install_voice(runtime, want_voxcpm="voxcpm2" in plan.get("local_models", []))

    # 4. Apple Silicon: MLX image engine
    if runtime == "mps" and "z-image-turbo" in plan.get("local_models", []):
        mpy = ensure_venv(MLX_VENV)
        run([uv(), "pip", "install", "--python", str(mpy), "--quiet", "mflux"])

    catalog.write_state("engine", {"installed_at": time.time(), "runtime": runtime, "comfy_dir": str(comfy.COMFY_DIR),
                                   "comfy_cli": COMFY_CLI_VERSION})
    say("Engines installed. Next: homefield download   (then: homefield test)")


def install_voice(runtime: str, want_voxcpm: bool) -> None:
    vpy = ensure_venv(VOICE_VENV)
    run([uv(), "pip", "install", "--python", str(vpy), "--quiet", "kokoro-onnx", "numpy"])
    if want_voxcpm:
        # uv picks the right PyTorch build (CUDA/ROCm/CPU/Metal) for this machine.
        run([uv(), "pip", "install", "--python", str(vpy), "--quiet", "--torch-backend", "auto", "voxcpm", "soundfile"])


# --------------------------------------------------------------------------- downloads

def _hf_headers(url: str) -> dict:
    tok = settings.get("HF_TOKEN")
    return {"Authorization": f"Bearer {tok}"} if tok and "huggingface.co" in url else {}


def download_file(url: str, dest: Path, label: str = "") -> None:
    """Resumable download with progress lines. Raises a friendly error for gated repos."""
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
        except PermissionError:
            raise
        except (httpx.HTTPError, OSError) as e:
            if attempt == 5:
                raise RuntimeError(f"Download failed for {label or dest.name}: {e}")
            say(f"    network problem ({e}); retrying in {attempt * 5}s…")
            time.sleep(attempt * 5)
    part.replace(dest)
    say(f"  ✓ {label or dest.name}")


def files_for_model(model_id: str) -> list[dict]:
    m = catalog.model(model_id)
    files: dict[tuple, dict] = {}
    for mode in m["modes"].values():
        if not mode.get("template"):
            continue
        wf = json.loads(comfy.fetch_template(mode["template"]).read_text(encoding="utf-8"))
        for f in comfy.template_models(wf):
            files[(f["directory"], f["name"])] = f
    return list(files.values())


def download_models(model_ids: list[str], hf_token: str | None = None) -> dict:
    if hf_token:
        settings.set_values({"HF_TOKEN": hf_token})
    prof = profile()
    installed = catalog.read_state("installed", {}) or {}
    problems: dict[str, str] = {}
    for mid in model_ids:
        m = catalog.model(mid)
        say(f"\n== {m['name']} ==")
        try:
            if m.get("engine") == "kokoro" or (prof["runtime"] == "mps" and (m.get("mac") or {}).get("engine") == "kokoro"):
                for name, u in KOKORO_FILES.items():
                    download_file(u, VOICE_MODELS / "kokoro" / name, name)
            elif m.get("engine") == "voxcpm":
                from huggingface_hub import snapshot_download
                say("  downloading VoxCPM2 from Hugging Face…")
                snapshot_download(m["hf_repo"], local_dir=str(VOICE_MODELS / "VoxCPM2"), token=settings.get("HF_TOKEN"))
                say("  ✓ VoxCPM2")
            elif prof["runtime"] == "mps" and (m.get("mac") or {}).get("engine") == "mflux":
                say("  On Mac this model downloads automatically the first time you generate (mflux).")
            else:
                for f in files_for_model(mid):
                    if not f.get("url"):
                        say(f"  ! {f['name']} has no download link in the template; skipping")
                        continue
                    download_file(f["url"], comfy.COMFY_DIR / "models" / f["directory"] / f["name"], f["name"])
            installed[mid] = {"at": time.time()}
        except Exception as e:  # keep going with the other models
            problems[mid] = str(e)
            say(f"  ✗ {m['name']}: {e}")
        catalog.write_state("installed", installed)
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
    if not comfy.start():
        print("ComfyUI is not running; cannot validate.")
        return False
    ok = True
    cache: dict[str, set] = {}
    for mid, mode_name, tpl in comfy.iter_catalog_templates():
        if tpl not in cache:
            p = comfy.fetch_template(tpl)
            env = comfy.cli("workflow", "slots", str(p), timeout=180)
            if not env.get("ok"):
                print(f"  ✗ {tpl}: {env.get('error')}")
                ok = False
                cache[tpl] = set()
                continue
            cache[tpl] = {s["address"] for s in env["data"]["slots"]}
        mode = catalog.model(mid)["modes"][mode_name]
        missing = []
        for key, target in {**mode.get("inputs", {}), **{k: k for k in mode.get("fixed", {})}}.items():
            for addr in _addresses(target):
                if addr not in cache[tpl]:
                    missing.append(f"{key}->{addr}")
        if missing:
            ok = False
            print(f"  ✗ {mid}/{mode_name} ({tpl}): missing {', '.join(missing)}")
        elif verbose:
            print(f"  ✓ {mid}/{mode_name}")
    return ok


if __name__ == "__main__":
    sys.exit(0 if validate_catalog() else 1)
