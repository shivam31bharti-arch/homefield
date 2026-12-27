"""Kaggle free-GPU backend (2x T4, ~30 GPU hours a week).

Design (lowest ban risk, see research/04-kaggle-path.md): no web UI or tunnel on Kaggle.
Homefield packs queued jobs into ONE private notebook, pushes it with the Kaggle CLI, polls its
status and downloads the outputs. The notebook carries Homefield's own code inside it, so it runs
the exact same workflows as your PC.
"""
from __future__ import annotations

import base64
import io
import json
import os
import re
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

from ... import DATA, ROOT, catalog, settings

KERNEL_SLUG = "homefield-worker"
INPUTS_SLUG = "homefield-inputs"   # private dataset that carries photos/videos too big to put in the notebook
INLINE_LIMIT = 400 * 1024          # Kaggle rejects notebooks over about 1 MB ("400 Bad Request"), so inline only small inputs
MAX_INPUT_MB = 500
CODE_PATHS = ["homefield", "catalog"]


def _env() -> dict:
    settings.load_env()
    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
    return env


def kaggle_bin() -> list[str]:
    local = Path(sys.executable).parent / ("kaggle.exe" if os.name == "nt" else "kaggle")
    if local.exists():
        return [str(local)]
    exe = shutil.which("kaggle")
    if exe:
        return [exe]
    return [sys.executable, "-m", "kaggle.cli"]


def _run(args: list[str], timeout: int = 300) -> subprocess.CompletedProcess:
    return subprocess.run([*kaggle_bin(), *args], capture_output=True, text=True, encoding="utf-8",
                          errors="replace", timeout=timeout, env=_env())


def username() -> str | None:
    u = settings.get("KAGGLE_USERNAME")
    if u:
        return u
    r = _run(["config", "view"], timeout=60)
    for line in r.stdout.splitlines():
        if "username" in line.lower():
            val = line.split(":", 1)[-1].strip()
            if val and val.lower() not in ("none", "null"):
                settings.set_values({"KAGGLE_USERNAME": val})
                return val
    return None


def configured() -> bool:
    kdir = Path.home() / ".kaggle"
    return bool(settings.get("KAGGLE_API_TOKEN") or (kdir / "kaggle.json").exists() or (kdir / "access_token").exists())


def status() -> dict:
    if not configured():
        return {"configured": False, "message": "Add your Kaggle API token in Settings (kaggle.com → Settings → API → Create New Token)."}
    import importlib.util
    if importlib.util.find_spec("kaggle") is None:
        return {"configured": True, "installed": False, "message": "Kaggle support not installed. Run: uv sync --extra kaggle"}
    user = username()
    q = _run(["quota"], timeout=60)
    res = {"configured": True, "installed": True, "username": user, "quota": (q.stdout or q.stderr).strip()[:600]}
    if user:
        s = _run(["kernels", "status", f"{user}/{KERNEL_SLUG}"], timeout=60)
        res["last_run"] = (s.stdout or s.stderr).strip()[:300]
    return res


# --------------------------------------------------------------------------- notebook

def _templates_for(jobs: list[dict]) -> set[str]:
    """Pinned template files the batch needs, as they run on Kaggle."""
    names: set[str] = set()
    for j in jobs:
        m = catalog.model(j["model"])
        if j.get("mode") in m.get("modes", {}):
            tpl = catalog.effective_mode(m, j["mode"], kaggle=True).get("template")
            if tpl:
                names.add(tpl)
    return names


def _code_zip(templates: set[str] | None = None) -> str:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for top in CODE_PATHS:
            for p in (ROOT / top).rglob("*"):
                if p.is_file() and "__pycache__" not in p.parts and p.suffix in (".py", ".yaml"):
                    z.write(p, p.relative_to(ROOT).as_posix())
        for name in sorted(templates or ()):
            p = ROOT / "catalog" / "templates" / f"{name}.json"
            if p.exists():
                z.write(p, p.relative_to(ROOT).as_posix())
    return base64.b64encode(buf.getvalue()).decode()


def _input_name(jid: str, key: str, p: Path) -> str:
    return f"{jid}_{key}{Path(p).suffix.lower()}"


def _input_bytes(files: dict[str, dict[str, Path]]) -> int:
    return sum(Path(p).stat().st_size for fs in files.values() for p in fs.values())


def build_notebook(jobs: list[dict], files: dict[str, dict[str, Path]], inline: bool = True) -> dict:
    """inline=False: the input files come from the attached private dataset (see _upload_inputs), not the notebook."""
    inputs: dict[str, str] = {}
    job_specs = []
    for j in jobs:
        spec = {"id": j["id"], "model": j["model"], "mode": j["mode"], "params": j.get("params", {}), "files": {}}
        for k, p in (files.get(j["id"]) or {}).items():
            name = _input_name(j["id"], k, p)
            if inline:
                inputs[name] = base64.b64encode(Path(p).read_bytes()).decode()
            spec["files"][k] = f"__INPUTS__/{name}"
        job_specs.append(spec)

    setup = '''import base64, io, json, os, subprocess, sys, zipfile, pathlib
SCRATCH = pathlib.Path("/kaggle/temp") if pathlib.Path("/kaggle/temp").exists() else pathlib.Path("/tmp/homefield")
CODE = SCRATCH / "code"; INPUTS = SCRATCH / "inputs"
CODE.mkdir(parents=True, exist_ok=True); INPUTS.mkdir(parents=True, exist_ok=True)
zipfile.ZipFile(io.BytesIO(base64.b64decode(CODE_ZIP))).extractall(CODE)
for name, b64 in INPUT_FILES.items():
    (INPUTS / name).write_bytes(base64.b64decode(b64))
jobs = JOBS
for j in jobs:
    for k, v in j["files"].items():
        p = pathlib.Path(v.replace("__INPUTS__", str(INPUTS)))
        if not p.exists():   # bigger inputs arrive through the attached private dataset under /kaggle/input
            p = next(pathlib.Path("/kaggle/input").rglob(p.name), p)
        j["files"][k] = str(p)
pathlib.Path("/kaggle/working/jobs.json").write_text(json.dumps(jobs))
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "uv", "pyyaml", "httpx", "huggingface_hub"], check=True)
r = subprocess.run([sys.executable, "-m", "homefield.workers.kaggle_worker", "/kaggle/working/jobs.json"], cwd=CODE)
print("worker exit code", r.returncode)'''
    cells = [
        {"cell_type": "markdown", "metadata": {}, "source": ["# Homefield worker\n",
                                                             "Made by Homefield on your PC. Runs your queued jobs on Kaggle's free GPU and saves the results. ",
                                                             "No web UI, no tunnel."]},
        {"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [],
         "source": [f"JOBS = {json.dumps(job_specs)}\n", f"CODE_ZIP = {json.dumps(_code_zip(_templates_for(jobs)))}\n",
                    f"INPUT_FILES = {json.dumps(inputs)}\n"]},
        {"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [], "source": [setup]},
    ]
    return {"cells": cells, "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
                                         "language_info": {"name": "python"}}, "nbformat": 4, "nbformat_minor": 5}


def push(jobs: list[dict], files: dict[str, dict[str, Path]], on_step=None) -> dict:
    on_step = on_step or (lambda msg: None)
    user = username()
    if not user:
        raise RuntimeError("Kaggle username unknown. Add KAGGLE_USERNAME in Settings (your kaggle.com profile name).")
    total = _input_bytes(files)
    if total > MAX_INPUT_MB * 1024 * 1024:
        raise RuntimeError(f"Your input files are {total / 1e6:.0f} MB; Kaggle jobs take up to {MAX_INPUT_MB} MB. Use a shorter clip or smaller image.")
    batch = f"batch_{int(time.time())}"
    folder = DATA / "kaggle" / batch
    folder.mkdir(parents=True, exist_ok=True)
    inline = total <= INLINE_LIMIT
    if not inline:
        on_step(f"Uploading your files to Kaggle ({total / 1e6:.1f} MB)…")
    sources = [] if inline else [_upload_inputs(user, jobs, files, folder)]
    (folder / "job.ipynb").write_text(json.dumps(build_notebook(jobs, files, inline=inline)), encoding="utf-8")
    meta = {"id": f"{user}/{KERNEL_SLUG}", "title": KERNEL_SLUG, "code_file": "job.ipynb", "language": "python",
            "kernel_type": "notebook", "is_private": "true", "enable_gpu": "true", "enable_internet": "true",
            "machine_shape": "NvidiaTeslaT4", "dataset_sources": sources, "competition_sources": [], "kernel_sources": [],
            "model_sources": []}
    (folder / "kernel-metadata.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    on_step("Sending the job to Kaggle. This can take a few minutes while Kaggle finds a free GPU…")
    # 22 Dec 2026 test: a push took about 2 minutes to return; leave room for a busy Kaggle
    r = _run(["kernels", "push", "-p", str(folder), "--accelerator", "NvidiaTeslaT4"], timeout=900)
    if r.returncode != 0 or "error" in (r.stdout + r.stderr).lower() and "successfully" not in (r.stdout + r.stderr).lower():
        raise RuntimeError("Kaggle push failed: " + (r.stderr or r.stdout)[-800:])
    return {"batch": batch, "kernel": meta["id"], "folder": str(folder), "pushed_at": time.time()}


def _upload_inputs(user: str, jobs: list[dict], files: dict[str, dict[str, Path]], folder: Path) -> str:
    """Put this batch's photos/videos in the user's PRIVATE dataset <user>/homefield-inputs (a new version per batch)
    and wait until Kaggle has processed it, so the notebook can attach it."""
    ds = f"{user}/{INPUTS_SLUG}"
    d = folder / "inputs"
    d.mkdir(exist_ok=True)
    for j in jobs:
        for k, p in (files.get(j["id"]) or {}).items():
            shutil.copy2(p, d / _input_name(j["id"], k, p))
    (d / "dataset-metadata.json").write_text(json.dumps({"title": INPUTS_SLUG, "id": ds, "licenses": [{"name": "CC0-1.0"}]}),
                                             encoding="utf-8")
    exists = _run(["datasets", "status", ds], timeout=60)
    known = exists.returncode == 0 and not any(w in (exists.stdout + exists.stderr).lower() for w in ("404", "not found", "error"))
    args = ["datasets", "version", "-p", str(d), "-m", folder.name, "-r", "skip"] if known else ["datasets", "create", "-p", str(d), "-r", "skip"]
    r = _run(args, timeout=1800)
    if r.returncode != 0:
        raise RuntimeError("Uploading your files to Kaggle failed: " + (r.stderr or r.stdout)[-600:])
    for _ in range(90):   # up to ~15 min; usually under a minute
        try:
            rs = _run(["datasets", "status", ds], timeout=60)
        except (subprocess.TimeoutExpired, OSError):
            time.sleep(10)
            continue
        lines = [ln.strip().lower() for ln in (rs.stdout or "").splitlines() if ln.strip()]
        s = lines[-1] if lines else ""                # the CLI may print a version warning first
        if rs.returncode == 0 and s == "ready":
            return ds
        if rs.returncode == 0 and s == "error":     # Kaggle's own status word, not a CLI/network error
            raise RuntimeError(f"Kaggle could not process your uploaded files (dataset {ds}).")
        time.sleep(10)
    raise RuntimeError("Kaggle is still processing your uploaded files after 15 minutes. Try again later.")


_STATUS_RE = re.compile(r'has status "([^"]+)"', re.I)
_FAILURE_RE = re.compile(r'failure message:\s*"?(.*?)"?\s*$', re.I | re.M)


def poll_detail(kernel: str) -> tuple[str, str]:
    """(status, failure message). Reads only Kaggle's own status line. Anything else (no network, rate limit,
    a timeout, a CLI error) is "unknown": the kernel may well still be running, so the caller keeps waiting."""
    try:
        r = _run(["kernels", "status", kernel], timeout=60)
    except (subprocess.TimeoutExpired, OSError):
        return "unknown", ""
    if r.returncode != 0:
        return "unknown", ""
    m = _STATUS_RE.search(r.stdout or "")
    if not m:
        return "unknown", ""
    raw = m.group(1).split(".")[-1].lower()          # "KernelWorkerStatus.COMPLETE" or "complete"
    fail = _FAILURE_RE.search(r.stdout or "")
    if raw == "complete":
        return "complete", ""
    if raw == "error":
        return "error", (fail.group(1).strip() if fail else "")
    if raw.startswith("cancel"):
        return "cancel", ""
    if raw == "running":
        return "running", ""
    if raw in ("queued", "new_script"):
        return "queued", ""
    return "unknown", ""


def poll(kernel: str) -> str:
    return poll_detail(kernel)[0]


def fetch(kernel: str, folder: Path) -> dict:
    out = folder / "output"
    out.mkdir(exist_ok=True)
    _run(["kernels", "output", kernel, "-p", str(out), "-o"], timeout=1800)
    res_file = next(out.rglob("results.json"), None)
    results = json.loads(res_file.read_text()) if res_file else {}
    results["_dir"] = str(res_file.parent if res_file else out)
    return results


def result_name(name) -> str | None:
    """The plain file name of a result, or None. The list of results comes from outside this PC, so it must never choose a folder
    here or bring anything that isn't a picture, a video or a sound."""
    from ..jobs import kind_of      # jobs.py imports this file
    name = str(name).replace("\\", "/").rsplit("/", 1)[-1]
    return name if re.fullmatch(r"\w[\w .-]*", name) and kind_of(name) != "file" else None


def run_batch(jobs: list[dict], files: dict[str, dict[str, Path]], job_dirs: dict[str, Path], report) -> dict[str, list[Path] | str]:
    """Push one notebook for these jobs, wait, and return {job_id: [files] or error}."""
    t0 = time.time()

    def step(msg: str) -> None:
        for j in jobs:
            report(j["id"], 0.02, msg)

    step("Packing your job for Kaggle…")
    # uploading inputs and `kernels push` take a few minutes, so say what we are waiting for
    info = push(jobs, files, on_step=step)
    last = ""
    failure = ""
    while True:
        time.sleep(30)
        st, failure = poll_detail(info["kernel"])
        mins = int((time.time() - t0) / 60)
        msg = {"queued": f"Waiting for a free Kaggle GPU ({mins} min)…",
               "running": f"Running on Kaggle's T4 GPU ({mins} min). First run installs ComfyUI and downloads models.",
               "unknown": f"Can't reach Kaggle right now; still checking ({mins} min). Keep this PC awake.",
               }.get(st, f"Kaggle status: {st} ({mins} min)")
        if msg != last:
            for j in jobs:
                report(j["id"], min(0.9, 0.05 + mins / 60), msg)
            last = msg
        if st in ("complete", "error", "cancel"):
            break
        if time.time() - t0 > 12 * 3600:
            raise RuntimeError("Kaggle run took more than 12 hours.")
    results = fetch(info["kernel"], Path(info["folder"]))
    base = Path(results.get("_dir", info["folder"]))
    out: dict[str, list[Path] | str] = {}
    if results.get("setup_error"):
        for j in jobs:
            out[j["id"]] = "Kaggle setup failed: " + results["setup_error"]
        return out
    for j in jobs:
        r = (results.get("jobs") or {}).get(j["id"])
        if not r:
            why = f" Kaggle says: {failure[:300]}" if failure else ""
            out[j["id"]] = (f"Kaggle run ended ({st}) without a result.{why} "
                            f"Open kaggle.com → Your Work → {KERNEL_SLUG} → Logs.")
            continue
        if not r.get("ok"):
            out[j["id"]] = r.get("error", "failed on Kaggle")
            continue
        paths = []
        for name in filter(None, map(result_name, r.get("files", []))):
            src = next(base.rglob(f"outputs/{j['id']}/{name}"), None) or next(base.rglob(name), None)
            if src:
                dest = job_dirs[j["id"]] / name
                shutil.copy2(src, dest)
                paths.append(dest)
        out[j["id"]] = paths or "Kaggle finished but the output files were missing."
    return out


def setup_interactive() -> None:
    print("Kaggle setup:\n 1. Sign in at https://www.kaggle.com and verify your phone (Settings → Phone verification).\n"
          " 2. Settings → API → 'Create New Token'. Copy the token.\n"
          " 3. Paste it into Homefield → Settings → Kaggle (or KAGGLE_API_TOKEN=... in .env).\n"
          " 4. Run: homefield kaggle status")
    print(json.dumps(status(), indent=2))


def self_test() -> None:
    print(json.dumps(status(), indent=2))
    nb = build_notebook([{"id": "selftest", "model": "z-image-turbo", "mode": "t2i",
                          "params": {"prompt": "test", "aspect": "1:1", "quality": "draft"}}], {})
    print("notebook builds OK:", len(json.dumps(nb)) // 1024, "KB")
