"""Engines that run outside ComfyUI: voice (Kokoro, VoxCPM2) and Mac images (mflux)."""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import threading
from pathlib import Path
from typing import Callable

from . import ENGINES, catalog, comfy, tied
from .engine import MLX_VENV, VOICE_MODELS, VOICE_VENV, voice_models

WORKERS = Path(__file__).resolve().parent / "workers"
HF_CACHE = ENGINES / "hf-cache"      # Mac mflux models stay inside the Homefield folder


def _friendly(err: str) -> str:
    # Ctrl+C in the studio's window reaches the worker too: "control-C event" is how its maths library says it
    if any(x in err for x in ("StopImageGenerationException", "Stopping image generation", "KeyboardInterrupt", "control-C event")):
        return "Homefield was closed before this finished. Run it again."
    return err


_workers: dict[str, subprocess.Popen] = {}      # job id -> the worker that makes it now
_asked_to_stop: set[str] = set()


def stop(job_id: str) -> None:
    """The studio's Stop button for a voice or a Mac picture: end the worker of this job, or the moment it starts."""
    _asked_to_stop.add(job_id)
    if proc := _workers.get(job_id):
        proc.kill()


def _run_worker(python: Path, script: str, args: list[str], timeout: int = 3600,
                on_line: Callable[[str], None] | None = None, env_extra: dict | None = None, job_id: str | None = None) -> dict:
    """Run a worker in its own Python env. Streams its output lines (download %, steps) to `on_line`."""
    if not python.exists():
        raise RuntimeError("This engine is not installed yet. Run: homefield install")
    env = {**comfy.ENV, "PYTHONUNBUFFERED": "1", **(env_extra or {})}
    proc = tied.popen([str(python), str(WORKERS / script), *args], stdout=subprocess.PIPE,
                      stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", env=env)
    if job_id:
        _workers[job_id] = proc
        if job_id in _asked_to_stop:
            proc.kill()
    timer = threading.Timer(timeout, proc.kill)
    timer.start()
    result, tail = None, []
    try:
        assert proc.stdout
        for raw in proc.stdout:           # text mode: tqdm's \r updates arrive as separate lines
            line = raw.strip()
            if not line:
                continue
            if line.startswith("{"):
                try:
                    result = json.loads(line)
                    continue
                except json.JSONDecodeError:
                    pass
            tail = (tail + [line])[-30:]
            if on_line:
                on_line(line[-160:])
        proc.wait()
    finally:
        timer.cancel()
        _workers.pop(job_id or "", None)
    if not result:
        raise RuntimeError(_friendly("\n".join(tail)[-1200:] or "worker produced no output"))
    if not result.get("ok"):
        # full detail goes to the log (studio console / Kaggle log); the card gets the short message
        print(f"--- {script} failed. Last output lines:\n" + "\n".join(tail[-15:]) +
              "\n--- traceback:\n" + result.get("trace", "(none)"), file=sys.stderr, flush=True)
        raise RuntimeError(_friendly(result.get("error", "worker failed")))
    return result


def _line_reporter(on_event):
    if not on_event:
        return None
    return lambda line: on_event({"type": "log", "message": line})


# Pictures in the text: Kokoro would read them out ("waving hand"). The digit of a keycap such as 1️⃣ stays, and so does the
# invisible joiner (200D) of Hindi words: it only belongs to an emoji right behind one.
_EMOJI = re.compile("(?:[\U0001F000-\U0001FAFF\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF][\uFE0E\uFE0F\u200D\U000E0020-\U000E007F]*)+|[\uFE0E\uFE0F\u20E3]+")
KOKORO_CANT = {"j": "Japanese", "z": "Chinese"}      # its pronouncer spells these out instead of reading them (26 Dec 2026)


def without_emoji(text: str) -> str:
    return re.sub(r"\s+([,.!?;:])", r"\1", re.sub(r"[ \t]{2,}", " ", _EMOJI.sub(" ", text))).strip()


def film_job(spec: Path, on_line: Callable[[str], None], job_id: str) -> None:
    """Join the shots of a film. It needs the video library that comes with ComfyUI, not the graphics card."""
    _run_worker(comfy.comfy_python(), "film_worker.py", [str(spec)], on_line=on_line, job_id=job_id)


def voice_job(model_id: str, params: dict, files: dict[str, Path], job_dir: Path,
              on_event: Callable[[dict], None] | None = None, job_id: str | None = None) -> list[Path]:
    job_dir.mkdir(parents=True, exist_ok=True)
    out = job_dir / "output_0.wav"
    py = comfy._venv_bin(VOICE_VENV, "python")
    text = (params.get("prompt") or "").strip()
    if not text:
        raise ValueError("Type the words you want spoken.")
    if on_event:
        on_event({"type": "progress", "completed": 0, "total": 1})
    models = str(voice_models("kokoro" if model_id == "kokoro" else "voxcpm") or VOICE_MODELS)
    if model_id == "kokoro":
        voice = params.get("voice") or "af_heart"
        if voice[0] in KOKORO_CANT:
            raise ValueError(f"Kokoro can't read {KOKORO_CANT[voice[0]]} aloud. Pick VoxCPM2 for that, it speaks 30 languages.")
        if not (text := without_emoji(text)):
            raise ValueError("There are only emoji in the text. Type the words you want spoken.")
        args = ["kokoro", "--models", models, "--text", text, "--voice", voice,
                "--speed", str(params.get("speed") or 1.0), "--out", str(out)]
    elif model_id == "voxcpm2":
        args = ["voxcpm", "--models", models, "--text", text, "--out", str(out)]
        if files.get("audio"):
            args += ["--reference", str(files["audio"])]
            if params.get("reference_text"):
                args += ["--reference-text", params["reference_text"]]
    else:
        raise ValueError(f"{model_id} is not a voice model")
    _run_worker(py, "voice_worker.py", args, on_line=_line_reporter(on_event), job_id=job_id or job_dir.name)
    if on_event:
        on_event({"type": "progress", "completed": 1, "total": 1})
    return [out]


def kokoro_voices() -> list[str]:
    py = comfy._venv_bin(VOICE_VENV, "python")
    try:
        found = _run_worker(py, "voice_worker.py", ["voices", "--models", str(voice_models("kokoro") or VOICE_MODELS)], timeout=120)["voices"]
        return [v for v in found if v[0] not in KOKORO_CANT]
    except Exception:
        return ["af_heart", "af_bella", "af_sarah", "am_adam", "am_michael", "bf_emma", "bm_george"]


def mflux_env() -> dict:
    return {} if os.environ.get("HF_HOME") else {"HF_HOME": str(HF_CACHE)}


def mac_image_job(model_id: str, params: dict, job_dir: Path, on_event=None) -> list[Path]:
    m = catalog.model(model_id)
    mac = m.get("mac") or {}
    prof = catalog.read_state("profile", {}) or {}
    unified = float((prof.get("primary_gpu") or {}).get("unified_memory_gb") or 8)
    q = 4 if unified < 15 else 8
    size = m["modes"]["t2i"].get("size", {})
    mp = float(size.get(params.get("quality") or "standard", 1.0))
    if unified < 15:
        mp = min(mp, 0.6)   # keep 8 GB Macs safe
        comfy.stop()        # free ComfyUI's memory on small Macs
    w, h = comfy.dims(params.get("aspect") or "1:1", mp, 16)
    job_dir.mkdir(parents=True, exist_ok=True)
    out = job_dir / "output_0.png"
    import random
    seed = params.get("seed") or random.randint(1, 2**31 - 1)
    if on_event:
        on_event({"type": "progress", "completed": 0, "total": 1})
    _run_worker(comfy._venv_bin(MLX_VENV, "python"), "mac_image_worker.py",
                ["--prompt", params.get("prompt") or "", "--width", str(w), "--height", str(h), "--seed", str(seed),
                 "--steps", str(mac.get("steps", 9)), "--quantize", str(q), "--out", str(out)],
                on_line=_line_reporter(on_event), env_extra=mflux_env(), job_id=job_dir.name)
    return [out]
