"""Run a job on this computer: ComfyUI templates, voice engines or Mac MLX."""
from __future__ import annotations

import re
from pathlib import Path

from ... import catalog, comfy, local_engines

_PCT = re.compile(r"(\d{1,3})%")
_STEP = re.compile(r"(\d+)\s*/\s*(\d+)")
_ETA = re.compile(r"<(\d+(?::\d{2}){1,2})")   # tqdm's "elapsed<remaining"


def _time_left(hms: str) -> str:
    secs = 0
    for part in hms.split(":"):
        secs = secs * 60 + int(part)
    return f"{secs}s left" if secs < 60 else f"{round(secs / 60)} min left"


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
        # A raw progress-bar line ("14%▌ | 16/118 [00:01<00:12, 8.32it/s]") becomes "Generating voice… 14% · 12s left"
        msg = f"{what}…"
        if frac is not None:
            msg += f" {round(frac * 100)}%"
            eta = _ETA.search(line)
            if eta and frac < 1:
                msg += f" · {_time_left(eta.group(1))}"
        report(lo + (hi - lo) * frac if frac is not None else None, msg)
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
    return comfy.run_job(m["id"], job["mode"], params, files, job_dir, engine_reporter(report))


def engine_reporter(report, lo: float = 0.1, hi: float = 0.95, name: str | None = None):
    """Turn the engine's events into card progress + message. `name` is what the card says when this is one step of a longer job."""
    state = {"phase": name or "Generating", **({"name": name} if name else {})}
    span = [lo, hi]        # the part of the progress bar this step fills

    def on_event(ev: dict):
        t = ev.get("type")
        if t == "stage":          # a job of two steps, e.g. restyle: first the look, then the video
            span[:] = ev["from"], ev["to"]
            state["phase"] = state["name"] = ev["label"]
            report(ev["from"], f"{ev['label']}…")
        elif t == "queued":
            report(None if state.get("name") else 0.05, f"{state.get('name') or 'Queued in ComfyUI'}…")
        elif t == "executing":
            phase = _phase(ev.get("class_type") or "", ev.get("title") or "")
            if phase:
                state["phase"] = state.get("name", phase) if phase == "Generating" else phase
                report(None, f"{phase}…")
        elif t == "progress" and ev.get("total"):
            frac = ev["completed"] / ev["total"]
            report(span[0] + (span[1] - span[0]) * frac, f"{state['phase']}… {round(frac * 100)}%")
    return on_event


def _phase(class_type: str, title: str) -> str | None:
    """Plain words for what ComfyUI is doing, instead of node names like 'KSampler'. None = keep the last message."""
    c = class_type.lower()
    if "load" in c or "load" in title.lower():
        return "Loading the model"
    if "textencode" in c or "clip" in c and "encode" in c:
        return "Reading your prompt"
    if "sampler" in c or "sample" in c:
        return "Generating"
    if "vsr" in c or "seedvr2" in c or "upscale" in c:
        return "Upscaling"            # RelayVSR's VSRDecode does most of the work: not "finishing up"
    if "decode" in c:
        return "Finishing up"
    if c.startswith("save") or "combine" in c:
        return "Saving"
    return None
