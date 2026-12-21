"""Runs INSIDE a Kaggle notebook (2x T4). Installs ComfyUI, downloads the models the jobs need,
runs each job with the same code Homefield uses locally, and writes results to /kaggle/working.

  python -m homefield.workers.kaggle_worker /kaggle/working/jobs.json
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import time
import traceback
from pathlib import Path

WORK = Path("/kaggle/working")
SCRATCH = Path("/kaggle/temp") if Path("/kaggle/temp").exists() else Path("/tmp/homefield")
os.environ.setdefault("HOMEFIELD_COMFY_DIR", str(SCRATCH / "ComfyUI"))
os.environ.setdefault("HOMEFIELD_TOOLS_VENV", str(SCRATCH / "tools"))
os.environ["HOMEFIELD_ON_KAGGLE"] = "1"   # catalog modes switch to their `on_kaggle:` variants (T4-friendly)


def log(msg: str) -> None:
    print(f"[homefield {time.strftime('%H:%M:%S')}] {msg}", flush=True)


def main(jobs_file: str) -> int:
    from homefield import catalog, comfy, engine, local_engines

    jobs = json.loads(Path(jobs_file).read_text())
    out_dir = WORK / "outputs"
    out_dir.mkdir(parents=True, exist_ok=True)
    results: dict = {"started": time.time(), "jobs": {}}

    catalog.write_state("profile", {"runtime": "cuda", "tier": 3, "primary_gpu": {"name": "Kaggle T4", "vram_gb": 15}})
    needs_comfy = any(not catalog.model(j["model"]).get("engine") for j in jobs)
    needs_voice = any(catalog.model(j["model"]).get("engine") for j in jobs)

    try:
        if needs_comfy:
            log("Installing ComfyUI (about 3-5 minutes on Kaggle)…")
            engine.install(cuda="12.8", voice=False, with_comfy=True)
        if needs_voice:
            want_vox = any(j["model"] == "voxcpm2" for j in jobs)
            engine.install_voice("cuda", want_voxcpm=want_vox)
        model_ids = sorted({j["model"] for j in jobs})
        modes: dict[str, list[str]] = {}
        for j in jobs:
            modes.setdefault(j["model"], [])
            if j.get("mode") and j["mode"] not in modes[j["model"]]:
                modes[j["model"]].append(j["mode"])
        log(f"Downloading models: {', '.join(model_ids)}")
        problems = engine.download_models(model_ids, modes={k: v for k, v in modes.items() if v})
        if problems:
            log(f"Download problems: {problems}")
        if needs_comfy:
            log("Starting ComfyUI…")
            if not comfy.start(wait=600):
                raise RuntimeError("ComfyUI did not start")
    except Exception as e:
        results["setup_error"] = f"{type(e).__name__}: {e}"
        traceback.print_exc()
        (WORK / "results.json").write_text(json.dumps(results, indent=1))
        return 1

    for j in jobs:
        jid = j["id"]
        t0 = time.time()
        job_dir = out_dir / jid
        files = {k: Path(v) for k, v in (j.get("files") or {}).items() if v}
        log(f"Job {jid}: {j['model']}/{j['mode']}")
        try:
            m = catalog.model(j["model"])
            if m.get("engine") in ("kokoro", "voxcpm"):
                outs = local_engines.voice_job(m["id"], j.get("params", {}), files, job_dir)
            else:
                def on_event(ev):
                    if ev.get("type") == "progress":
                        log(f"  {ev.get('completed')}/{ev.get('total')}")
                outs = comfy.run_job(j["model"], j["mode"], j.get("params", {}), files, job_dir, on_event)
            keep = []
            for p in outs:
                if p.parent != job_dir:
                    shutil.copy2(p, job_dir / p.name)
                keep.append(p.name)
            for extra in job_dir.iterdir():
                if extra.name not in keep and extra.is_file() and extra.suffix in (".json",):
                    extra.unlink()
            results["jobs"][jid] = {"ok": True, "files": keep, "took": round(time.time() - t0, 1)}
        except Exception as e:
            traceback.print_exc()
            results["jobs"][jid] = {"ok": False, "error": f"{type(e).__name__}: {e}"[:1500]}
        (WORK / "results.json").write_text(json.dumps(results, indent=1))

    comfy.stop()
    results["finished"] = time.time()
    (WORK / "results.json").write_text(json.dumps(results, indent=1))
    # keep /kaggle/working small: Kaggle saves at most 20 GB of output
    for p in WORK.iterdir():
        if p.name not in ("outputs", "results.json", "jobs.json"):
            shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)
    log("Done.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else str(WORK / "jobs.json")))
