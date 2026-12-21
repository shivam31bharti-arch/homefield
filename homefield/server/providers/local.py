"""Run a job on this computer: ComfyUI templates, voice engines or Mac MLX."""
from __future__ import annotations

from pathlib import Path

from ... import catalog, comfy, local_engines


def run(job: dict, files: dict[str, Path], job_dir: Path, report) -> list[Path]:
    m = catalog.model(job["model"])
    prof = catalog.read_state("profile", {}) or {}
    params = job.get("params", {})

    if m.get("engine") in ("kokoro", "voxcpm"):
        report(0.05, "Generating voice…")
        return local_engines.voice_job(m["id"], params, files, job_dir)

    if prof.get("runtime") == "mps" and (m.get("mac") or {}).get("engine") == "mflux":
        report(0.05, "Generating on Apple Silicon (first run downloads the model)…")
        return local_engines.mac_image_job(m["id"], params, job_dir)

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
