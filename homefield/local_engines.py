"""Engines that run outside ComfyUI: voice (Kokoro, VoxCPM2) and Mac images (mflux)."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Callable

from . import catalog, comfy
from .engine import MLX_VENV, VOICE_MODELS, VOICE_VENV

WORKERS = Path(__file__).resolve().parent / "workers"


def _run_worker(python: Path, script: str, args: list[str], timeout: int = 3600) -> dict:
    if not python.exists():
        raise RuntimeError("This engine is not installed yet. Run: homefield install")
    out = subprocess.run([str(python), str(WORKERS / script), *args], capture_output=True, text=True,
                         encoding="utf-8", errors="replace", timeout=timeout, env=comfy.ENV)
    lines = [l for l in out.stdout.strip().splitlines() if l.startswith("{")]
    if not lines:
        raise RuntimeError((out.stderr or out.stdout)[-1200:] or "worker produced no output")
    res = json.loads(lines[-1])
    if not res.get("ok"):
        raise RuntimeError(res.get("error", "worker failed"))
    return res


def voice_job(model_id: str, params: dict, files: dict[str, Path], job_dir: Path,
              on_event: Callable[[dict], None] | None = None) -> list[Path]:
    job_dir.mkdir(parents=True, exist_ok=True)
    out = job_dir / "output_0.wav"
    py = comfy._venv_bin(VOICE_VENV, "python")
    text = (params.get("prompt") or "").strip()
    if not text:
        raise ValueError("Type the words you want spoken.")
    if on_event:
        on_event({"type": "progress", "completed": 0, "total": 1})
    if model_id == "kokoro":
        args = ["kokoro", "--models", str(VOICE_MODELS), "--text", text, "--voice", params.get("voice") or "af_heart",
                "--speed", str(params.get("speed") or 1.0), "--out", str(out)]
    elif model_id == "voxcpm2":
        args = ["voxcpm", "--models", str(VOICE_MODELS), "--text", text, "--out", str(out)]
        if files.get("audio"):
            args += ["--reference", str(files["audio"])]
    else:
        raise ValueError(f"{model_id} is not a voice model")
    _run_worker(py, "voice_worker.py", args)
    if on_event:
        on_event({"type": "progress", "completed": 1, "total": 1})
    return [out]


def kokoro_voices() -> list[str]:
    py = comfy._venv_bin(VOICE_VENV, "python")
    try:
        return _run_worker(py, "voice_worker.py", ["voices", "--models", str(VOICE_MODELS)], timeout=120)["voices"]
    except Exception:
        return ["af_heart", "af_bella", "af_sarah", "am_adam", "am_michael", "bf_emma", "bm_george"]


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
    w, h = comfy.dims(params.get("aspect") or "1:1", mp, 16)
    job_dir.mkdir(parents=True, exist_ok=True)
    out = job_dir / "output_0.png"
    import random
    seed = params.get("seed") or random.randint(1, 2**31 - 1)
    if on_event:
        on_event({"type": "progress", "completed": 0, "total": 1})
    _run_worker(comfy._venv_bin(MLX_VENV, "python"), "mac_image_worker.py",
                ["--prompt", params.get("prompt") or "", "--width", str(w), "--height", str(h), "--seed", str(seed),
                 "--steps", str(mac.get("steps", 9)), "--quantize", str(q), "--out", str(out)])
    return [out]
