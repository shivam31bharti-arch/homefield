"""Run a job on this computer: ComfyUI templates, voice engines or Mac MLX."""
from __future__ import annotations

import re
from pathlib import Path

from ... import catalog, comfy, local_engines

_PCT = re.compile(r"(\d{1,3})%")
_STEP = re.compile(r"(\d+)\s*/\s*(\d+)")


def _worker_reporter(report, lo: float, hi: float, prefix: str):
    """Turn worker log lines (HF download %, mflux 'x/9' steps) into card progress + message."""
    def on_event(ev: dict):
        if ev.get("type") != "log":
            return
        line = ev.get("message", "")
        frac = None
        m = _PCT.search(line)
        if m:
            frac = min(int(m.group(1)), 100) / 100
        else:
            s = _STEP.search(line)
            if s and int(s.group(2)) > 0:
                frac = min(int(s.group(1)) / int(s.group(2)), 1.0)
        low = line.lower()
        what = "Downloading the model (first time only)" if ("download" in low or "fetching" in low or ".safetensors" in low) else prefix
        report(lo + (hi - lo) * frac if frac is not None else None, f"{what}… {line[-70:]}")
    return on_event


def run(job: dict, files: dict[str, Path], job_dir: Path, report) -> list[Path]:
    m = catalog.model(job["model"])
    prof = catalog.read_state("profile", {}) or {}
    params = job.get("params", {})

    if m.get("engine") in ("kokoro", "voxcpm"):
        report(0.05, "Generating voice…")
        return local_engines.voice_job(m["id"], params, files, job_dir, _worker_reporter(report, 0.05, 0.95, "Generating voice"))

    if prof.get("runtime") == "mps" and (m.get("mac") or {}).get("engine") == "mflux":
        report(0.05, "Generating on Apple Silicon (the first run downloads the model, about 6 GB)…")
        return local_engines.mac_image_job(m["id"], params, job_dir, _worker_reporter(report, 0.05, 0.95, "Generating"))

    report(0.02, "Starting the engine…")
    state = {"nodes_done": 0}

    def on_event(ev: dict):
        t = ev.get("type")
        if t == "queued":
            report(0.05, "Queued in ComfyUI…")
        elif t == "executing":
            state["nodes_done"] += 1
            title = ev.get("title") or ev.get("class_type") or ""
            if "Load" in title or "Loader" in (ev.get("class_type") or ""):
                report(None, f"Loading {title.replace('Load ', '').lower()}…")
            else:
                report(None, title)
        elif t == "progress" and ev.get("total"):
            frac = ev["completed"] / ev["total"]
            report(0.1 + 0.85 * frac, f"{ev.get('completed')}/{ev.get('total')} steps")

    return comfy.run_job(m["id"], job["mode"], params, files, job_dir, on_event)
