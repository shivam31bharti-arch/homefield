"""Job queue. One lane per backend:
  local   one job at a time (the GPU)
  kaggle  queued jobs are batched into one Kaggle notebook run
  fal / gemini  up to 3 at once
Jobs are saved as data/jobs/<id>/job.json so the gallery survives restarts.
"""
from __future__ import annotations

import asyncio
import contextlib
import json
import math
import os
import re
import secrets
import threading
import time
import traceback
from collections.abc import Callable
from pathlib import Path

from .. import DATA, catalog, comfy, engine, local_engines, safety
from .providers import kaggle as kaggle_p
from .providers import local as local_p
from .providers import paid as paid_p

JOBS_DIR = DATA / "jobs"
UPLOADS = DATA / "uploads"
JOBS_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS.mkdir(parents=True, exist_ok=True)

KIND = {".png": "image", ".jpg": "image", ".jpeg": "image", ".webp": "image", ".mp4": "video", ".webm": "video",
        ".mov": "video", ".wav": "audio", ".mp3": "audio", ".flac": "audio", ".ogg": "audio", ".m4a": "audio"}


def kind_of(p: Path | str) -> str:
    return KIND.get(Path(p).suffix.lower(), "file")


FILE_REF = re.compile(r"[0-9a-f]{16}|job:[0-9a-f-]{8,40}:\d{1,3}")   # an upload id, or output n of an earlier job
MAX_TEXT = 20_000
LIMITS = {"duration": (0.1, 600), "multiplier": (1, 16), "speed": (0.1, 10), "seed": (-1, 2**64 - 1)}


def check_spec(spec: dict) -> None:
    """Refuse a job request with wrong types or impossible values now, instead of a job that fails or gets stuck later."""
    for key in ("model", "mode", "backend", "tool"):
        if not isinstance(spec.get(key), str) and (key == "model" or spec.get(key) is not None):
            raise ValueError(f"'{key}' must be text.")
    params, files = spec.get("params") or {}, spec.get("files") or {}
    if not isinstance(params, dict) or not isinstance(files, dict):
        raise ValueError("'params' and 'files' must be objects.")
    for k, v in params.items():
        if isinstance(v, str) and len(v) > MAX_TEXT:
            raise ValueError(f"'{k}' is too long ({len(v):,} characters; the limit is {MAX_TEXT:,}).")
        if not (v is None or isinstance(v, (str, int, float))) or k in ("prompt", "aspect", "quality") and not isinstance(v, (str, type(None))):
            raise ValueError(f"'{k}' has the wrong type.")
        if isinstance(v, (int, float)) and not (math.isfinite(v) and abs(v) < 2**64):
            raise ValueError(f"'{k}' is out of range.")
        if k in LIMITS and v not in (None, ""):
            lo, hi = LIMITS[k]
            try:
                n = int(v) if k == "seed" else float(v)
            except (ValueError, OverflowError):
                raise ValueError(f"'{k}' must be a number.") from None
            if not lo <= n <= hi:
                raise ValueError(f"'{k}' must be between {lo} and {hi}.")
    if params.get("aspect") and not re.fullmatch(r"[1-9]\d?:[1-9]\d?", params["aspect"]):
        raise ValueError("'aspect' must look like 16:9.")
    for k, ref in files.items():
        if ref and not (isinstance(ref, str) and FILE_REF.fullmatch(ref)):
            raise ValueError(f"Uploaded file for '{k}' is missing; upload it again.")


SLOT_KIND = {"image": "image", "image2": "image", "video": "video", "audio": "audio", "audio2": "audio"}
KIND_NAME = {"image": "a picture", "video": "a video", "audio": "a sound file"}
NO_WORDS = "Type a description first."
WORDS = {"voice": "Type the text to speak first.", "music": "Describe the music first.", "edit": "Say what should change first."}


class JobManager:
    def __init__(self):
        self.jobs: dict[str, dict] = {}
        self.subscribers: set[asyncio.Queue] = set()
        self.loop: asyncio.AbstractEventLoop | None = None
        self.lanes: dict[str, asyncio.Queue] = {}
        self.cancelled: set[str] = set()
        # asyncio keeps only weak references to tasks: hold every queue worker and running job task here
        self.tasks: set[asyncio.Task] = set()
        self._lock = threading.Lock()
        # set by the server: raises ValueError when a free model can't run on this computer (or on Kaggle)
        self.runs_here: Callable[[dict, str, str, dict], None] | None = None
        self._load()

    # ------------------------------------------------------------------ persistence
    def _load(self):
        for f in JOBS_DIR.glob("*/job.json"):
            try:
                j = json.loads(f.read_text(encoding="utf-8"), parse_constant=lambda _: None)   # NaN would break /api/jobs
            except (ValueError, OSError):
                continue
            if not isinstance(j, dict) or j.get("id") != f.parent.name or "created" not in j:
                continue
            if j.get("status") in ("queued", "running"):
                j["status"] = "failed"
                j["error"] = "Homefield was closed before this finished. Run it again."
            self.jobs[j["id"]] = j

    def _save(self, j: dict):
        """Best-effort, atomic save. A failed write (full disk, file locked) must never stop a job or the queue,
        and a half-written job.json must never replace a good one."""
        tmp = None
        try:
            d = JOBS_DIR / j["id"]
            d.mkdir(parents=True, exist_ok=True)
            tmp = d / f".job.{threading.get_ident()}.{time.monotonic_ns()}.tmp"
            tmp.write_text(json.dumps(j, indent=1), encoding="utf-8")
            os.replace(tmp, d / "job.json")
        except OSError as e:
            print(f"  (could not save job {j.get('id')}: {e})", flush=True)
            if tmp is not None:
                with contextlib.suppress(OSError):
                    tmp.unlink(missing_ok=True)

    def list(self, limit: int = 200) -> list[dict]:
        return sorted(list(self.jobs.values()), key=lambda j: j["created"], reverse=True)[:limit]

    # ------------------------------------------------------------------ events
    def _publish(self, j: dict):
        self._save(j)
        if not self.loop:
            return
        msg = json.dumps({"type": "job", "job": j})
        for q in list(self.subscribers):
            self.loop.call_soon_threadsafe(q.put_nowait, msg)

    def update(self, jid: str, **fields):
        with self._lock:
            j = self.jobs.get(jid)
            if j is None:          # deleted meanwhile: nothing to update
                return
            if fields.get("progress") is None:
                fields.pop("progress", None)
            j.update(fields)
            j["updated"] = time.time()
        self._publish(j)

    # ------------------------------------------------------------------ create
    def create(self, spec: dict) -> dict:
        backend = spec.get("backend") or "local"
        model_id = spec["model"]
        if backend in ("local", "kaggle"):
            m = catalog.model(model_id)
            mode = spec.get("mode") or next(iter(m["modes"]))
            if mode not in m["modes"]:
                raise ValueError(f"{m['name']} has no mode '{mode}'")
            if self.runs_here:
                self.runs_here(m, backend, mode, spec.get("params") or {})
            name = m["name"]
            # The page asks for words too, but a script can come straight here. Moves come from the clip and enlarging needs none.
            if "prompt" in (m["modes"][mode].get("inputs") or {}) and m["tool"] not in ("motion", "upscale") and not str((spec.get("params") or {}).get("prompt") or "").strip():
                raise ValueError(WORDS.get(spec.get("tool") or m["tool"], NO_WORDS))
        else:
            provider, tool, item = paid_p.find(model_id)
            if backend != provider:
                raise ValueError(f"{item['name']} does not run on '{backend}'.")
            takes_words = provider != "fal" or "{prompt}" in json.dumps(item.get("args", {}))
            if takes_words and tool not in ("motion", "upscale") and not str((spec.get("params") or {}).get("prompt") or "").strip():
                raise ValueError(WORDS.get(tool, NO_WORDS))
            mode = spec.get("mode") or "default"
            name = item["name"]
        for slot, path in self._files(spec).items():
            if slot in SLOT_KIND and kind_of(path) != SLOT_KIND[slot]:
                raise ValueError(f"That box needs {KIND_NAME[SLOT_KIND[slot]]}, but the file is {KIND_NAME.get(kind_of(path), 'something else')}.")
        params = spec.get("params") or {}
        reason = safety.check(params.get("prompt"), backend)
        if reason:
            raise ValueError(reason)
        jid = time.strftime("%Y%m%d-%H%M%S-") + secrets.token_hex(3)
        j = {"id": jid, "created": time.time(), "updated": time.time(), "tool": spec.get("tool"), "model": model_id,
             "model_name": name, "mode": mode, "backend": backend, "params": params, "files": spec.get("files") or {},
             "status": "queued", "progress": 0.0, "message": "Waiting…", "outputs": [], "error": None}
        self.jobs[jid] = j
        self._publish(j)
        lane = backend if backend in ("local", "kaggle") else "paid"
        self.lanes[lane].put_nowait(jid)
        return j

    def gpu_busy(self) -> bool:
        return any(j["backend"] == "local" and j["status"] in ("queued", "running") for j in list(self.jobs.values()))

    def cancel(self, jid: str):
        j = self.jobs.get(jid)
        if not j:
            return
        if j["status"] == "queued":
            self.cancelled.add(jid)
            self.update(jid, status="cancelled", message="Cancelled")
        elif j["status"] == "running" and j["backend"] == "local":
            # _run_one sees the id in self.cancelled and keeps "Stopped" instead of "failed".
            self.cancelled.add(jid)
            if engine.engine_of(catalog.model(j["model"])):       # a voice, or a picture on a Mac: its own program
                local_engines.stop(jid)
            else:
                comfy.interrupt()
            self.update(jid, status="cancelled", message="Stopped")

    def delete(self, jid: str):
        import shutil
        j = self.jobs.pop(jid, None)
        if j:
            shutil.rmtree(JOBS_DIR / jid, ignore_errors=True)
            if self.loop:
                msg = json.dumps({"type": "deleted", "id": jid})
                for q in list(self.subscribers):
                    self.loop.call_soon_threadsafe(q.put_nowait, msg)

    # ------------------------------------------------------------------ running
    def _files(self, j: dict) -> dict[str, Path]:
        out = {}
        for k, fid in (j.get("files") or {}).items():
            if not fid:
                continue
            if not FILE_REF.fullmatch(str(fid)):      # it goes into a glob below: "../x" would leave the uploads folder
                raise ValueError(f"Uploaded file for '{k}' is missing; upload it again.")
            matches = list(UPLOADS.glob(f"{fid}.*"))
            if not matches:
                # allow re-using an earlier output: "job:<id>:<n>"
                if str(fid).startswith("job:"):
                    _, src_id, n = str(fid).split(":")
                    src = self.jobs.get(src_id, {}).get("outputs", [])
                    if int(n) < len(src):
                        out[k] = JOBS_DIR / src_id / src[int(n)]["name"]
                        continue
                raise ValueError(f"Uploaded file for '{k}' is missing; upload it again.")
            out[k] = matches[0]
        return out

    def _finish(self, j: dict, paths: list[Path], t0: float):
        outs = [{"name": p.name, "kind": kind_of(p), "url": f"/files/{j['id']}/{p.name}"} for p in paths]
        self.update(j["id"], status="done", progress=1.0, message="Done", outputs=outs, took=round(time.time() - t0, 1))
        if j["backend"] == "local":
            tested = catalog.read_state("tested", {}) or {}
            p = j.get("params") or {}
            tested.setdefault(j["model"], {})[j["mode"]] = {      # the size and length let the studio estimate other settings
                "ok": True, "secs": round(time.time() - t0, 1), "at": time.time(),
                "quality": p.get("quality"), "duration": p.get("duration")}
            catalog.write_state("tested", tested)

    def _run_one(self, jid: str):
        j = self.jobs.get(jid)
        if j is None:              # deleted while it waited in the queue
            return
        t0 = time.time()
        job_dir = JOBS_DIR / jid

        def report(progress, message):
            if jid not in self.cancelled:
                self.update(jid, progress=progress, message=message)
        try:
            self.update(jid, status="running", progress=0.01, message="Starting…", started=t0)
            files = self._files(j)
            if j["backend"] == "local":
                paths = local_p.run(j, files, job_dir, report)
            else:
                provider, _, _ = paid_p.find(j["model"])
                paths = (paid_p.run_fal if provider == "fal" else paid_p.run_gemini)(j, files, job_dir, report)
            if jid in self.cancelled:
                return
            if not paths:
                raise RuntimeError("The model finished but produced no file.")
            self._finish(j, paths, t0)
        except Exception as e:
            if jid in self.cancelled:      # stopped by the user: the interrupt makes the run fail, that's expected
                return
            traceback.print_exc()
            self.update(jid, status="failed", message="Failed", error=str(e)[:2000], took=round(time.time() - t0, 1))

    async def _lane_worker(self, lane: str, concurrency: int = 1):
        q = self.lanes[lane]
        sem = asyncio.Semaphore(concurrency)

        async def handle(jid):
            async with sem:
                if jid in self.cancelled:
                    return
                try:
                    await asyncio.to_thread(self._run_one, jid)
                except Exception as e:  # noqa: BLE001 - one bad job must never stop the queue
                    traceback.print_exc()
                    with contextlib.suppress(Exception):
                        self.update(jid, status="failed", message="Failed", error=str(e)[:2000])
        while True:
            jid = await q.get()
            if concurrency == 1:
                await handle(jid)
            else:
                self._keep(asyncio.create_task(handle(jid)))

    async def _kaggle_worker(self):
        q = self.lanes["kaggle"]
        while True:
            first = await q.get()
            await asyncio.sleep(8)      # collect a few more jobs into the same Kaggle run
            batch = [first]
            while not q.empty() and len(batch) < 8:
                batch.append(q.get_nowait())
            batch = [b for b in batch if b not in self.cancelled and b in self.jobs]
            if batch:
                try:
                    await asyncio.to_thread(self._run_kaggle, batch)
                except Exception as e:  # noqa: BLE001 - keep the Kaggle queue alive
                    traceback.print_exc()
                    for jid in batch:
                        with contextlib.suppress(Exception):
                            self.update(jid, status="failed", message="Failed", error=str(e)[:2000])

    def _run_kaggle(self, ids: list[str]):
        t0 = time.time()
        jobs = [self.jobs[i] for i in ids if i in self.jobs]
        if not jobs:
            return
        for j in jobs:
            self.update(j["id"], status="running", progress=0.01, message="Preparing Kaggle run…", started=t0)
        try:
            files = {j["id"]: self._files(j) for j in jobs}
            res = kaggle_p.run_batch(jobs, files, {j["id"]: JOBS_DIR / j["id"] for j in jobs},
                                     lambda jid, p, m: self.update(jid, progress=p, message=m))
            for j in jobs:
                r = res.get(j["id"])
                if isinstance(r, list) and r:
                    self._finish(j, r, t0)
                else:
                    self.update(j["id"], status="failed", message="Failed", error=str(r)[:2000])
        except Exception as e:
            traceback.print_exc()
            for j in jobs:
                self.update(j["id"], status="failed", message="Failed", error=str(e)[:2000])

    def _keep(self, task: asyncio.Task) -> asyncio.Task:
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)
        return task

    def start(self, loop: asyncio.AbstractEventLoop):
        self.loop = loop
        for lane in ("local", "kaggle", "paid"):
            self.lanes[lane] = asyncio.Queue()
        self._keep(loop.create_task(self._lane_worker("local", 1)))
        self._keep(loop.create_task(self._lane_worker("paid", 3)))
        self._keep(loop.create_task(self._kaggle_worker()))
