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

from .. import DATA, catalog, characters, comfy, engine, film, local_engines, safety, talk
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


FILE_REF = re.compile(r"[0-9a-f]{16}|job:[0-9a-f-]{8,40}:\d{1,3}|char:[0-9a-f]{16}")   # an upload, output n of an earlier job, a saved character
MAX_TEXT = 20_000
TEXTS = ("prompt", "aspect", "quality", "say", "say_voice", "character", "music_style", "join")
LIMITS = {"still": (1, 30), "duration": (0.1, 600), "multiplier": (1, 16), "speed": (0.1, 10), "seed": (-1, 2**64 - 1)}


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
        if not (v is None or isinstance(v, (str, int, float))) or k in TEXTS and not isinstance(v, (str, type(None))):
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
    if params.get("say_voice") and not re.fullmatch(r"[a-z]{2}_[a-z]{2,20}|voxcpm2", params["say_voice"]):
        raise ValueError("Unknown voice.")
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
        params, files = dict(spec.get("params") or {}), {k: v for k, v in (spec.get("files") or {}).items() if v}
        spec = {**spec, "params": params, "files": files}
        for words in (params.get("prompt"), params.get("say"), params.get("music_style")):
            if reason := safety.check(words, spec.get("backend") or "local"):
                raise ValueError(reason)
        if film.is_film(spec):
            return self._queue(self._film(spec), "Short film", "film")
        if params.get("character"):
            spec = self._with_character(spec)
        if params.get("say"):
            self._typed_words(spec)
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
        return self._queue(spec, name, mode)

    def _film(self, spec: dict) -> dict:
        if not comfy.is_installed():
            raise ValueError("A film is put together with Homefield's engine. Download a picture or video model first, the engine comes with it.")
        params = film.check(spec["params"], spec["files"])
        for slot, path in self._files(spec, waiting=True).items():
            want = ("audio",) if slot == "music" else ("video", "image")
            if kind_of(path) not in want:
                raise ValueError("Music must be a sound file." if slot == "music" else f"Shot {slot[4:]} must be a video or a picture.")
        return {**spec, "model": "film", "backend": "local", "params": params}

    def _with_character(self, spec: dict) -> dict:
        """A saved character in a new picture or video: the job runs with a model that starts from a photo."""
        cid = spec["params"]["character"]
        characters.photo(cid)
        if (spec.get("backend") or "local") != "local":
            raise ValueError("Saved characters work with the models on this computer only. Pick one of those, or take the character out.")
        editor, m = characters.editor(), catalog.model(spec["model"])
        tool = spec.get("tool") or m["tool"]
        if tool in ("image", "edit"):
            return {**spec, "tool": "image", "model": editor, "mode": "edit", "files": {"image": f"char:{cid}"}}
        if tool != "video" or "i2v" not in m["modes"]:
            raise ValueError(f"{m['name']} can't start from a picture, and a saved character needs that. Pick another model.")
        return {**spec, "mode": "i2v", "files": {}}

    def _typed_words(self, spec: dict) -> None:
        """A talking photo from typed words: check now that there is a voice for them and that they can fit."""
        params, files = spec["params"], spec["files"]
        if files.get("audio"):          # a voice clip was added after all: that one is used
            params.pop("say")
            return
        backend = spec.get("backend") or "local"
        if backend == "kaggle":
            raise ValueError("Typed words work on this computer only. For Kaggle, add a voice clip.")
        params["say"] = params["say"].strip()
        if not params["say"]:
            raise ValueError(WORDS["voice"])
        talk.voice_model(params.get("say_voice"))
        if backend == "local":
            talk.check_words(params["say"], catalog.model(spec["model"]), str(params.get("quality") or "standard"))
        if not str(params.get("prompt") or "").strip():
            params["prompt"] = "A person looks into the camera and talks. The camera stands still, the whole head stays in the picture."

    def _queue(self, spec: dict, name: str, mode: str) -> dict:
        backend, params = spec.get("backend") or "local", spec.get("params") or {}
        jid = time.strftime("%Y%m%d-%H%M%S-") + secrets.token_hex(3)
        j = {"id": jid, "created": time.time(), "updated": time.time(), "tool": spec.get("tool"), "model": spec["model"],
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
            local_engines.stop(jid)       # its own program: a voice, a picture on a Mac, the voice step of a talking photo, a film
            if film.is_film(j) or not engine.engine_of(catalog.model(j["model"])):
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
    def _files(self, j: dict, waiting: bool = False) -> dict[str, Path]:
        """The real files behind the references of a job. `waiting`: leave out results that are still being made here."""
        out = {}
        for k, fid in (j.get("files") or {}).items():
            if not fid:
                continue
            gone = f"The file of shot {k[4:]} is missing. Add it again." if k in film.SHOTS else f"Uploaded file for '{k}' is missing; upload it again."
            if not FILE_REF.fullmatch(str(fid)):      # it goes into a glob below: "../x" would leave the uploads folder
                raise ValueError(gone)
            if str(fid).startswith("char:"):
                out[k] = characters.photo(str(fid)[5:])
                continue
            matches = list(UPLOADS.glob(f"{fid}.*"))
            if not matches:
                # allow re-using an earlier output: "job:<id>:<n>"
                if str(fid).startswith("job:"):
                    _, src_id, n = str(fid).split(":")
                    src_job = self.jobs.get(src_id, {})
                    src = src_job.get("outputs", [])
                    if waiting and src_job.get("status") in ("queued", "running") and src_job.get("backend") == "local":
                        continue
                    if int(n) < len(src):
                        out[k] = JOBS_DIR / src_id / src[int(n)]["name"]
                        continue
                raise ValueError(gone)
            out[k] = matches[0]
        return out

    def _finish(self, j: dict, paths: list[Path], t0: float):
        outs = [{"name": p.name, "kind": kind_of(p), "url": f"/files/{j['id']}/{p.name}"} for p in paths]
        self.update(j["id"], status="done", progress=1.0, message="Done", outputs=outs, took=round(time.time() - t0, 1))
        if j["backend"] == "local" and not film.is_film(j) and not (j.get("params") or {}).get("character"):      # those take more than one step
            tested = catalog.read_state("tested", {}) or {}
            p = j.get("params") or {}
            tested.setdefault(j["model"], {})[j["mode"]] = {      # the size and length let the studio estimate other settings
                "ok": True, "secs": round(time.time() - t0, 1), "at": time.time(),
                "quality": p.get("quality"), "duration": p.get("duration")}
            catalog.write_state("tested", tested)

    def _make(self, j: dict, files: dict[str, Path], job_dir: Path, report: Callable) -> list[Path]:
        """The job itself, with the steps some jobs need first: the voice for typed words, the first picture with a saved character."""
        jid, params, start = j["id"], j.get("params") or {}, 0.0
        if film.is_film(j):
            return film.run(params, files, job_dir, report, lambda: jid in self.cancelled)
        if params.get("character") and j["mode"] == "edit":
            return characters.draw(params["character"], params, job_dir, local_p.engine_reporter(report))
        if params.get("character"):
            first = characters.draw(params["character"], params, job_dir / f"{jid}-start",
                                    local_p.engine_reporter(report, 0.03, 0.3, "Drawing your character"), first_moment=True)
            files, start = {**files, "image": first[0]}, 0.32
        elif params.get("say"):
            report(0.02, "Making the voice…")
            files, start = {**files, "audio": talk.make_voice(params["say"], params.get("say_voice"), job_dir / "voice", jid)}, 0.08
        if jid in self.cancelled:
            return []

        def rest(progress, message):
            report(progress if progress is None else start + (1 - start) * progress, message)
        if j["backend"] == "local":
            return local_p.run(j, files, job_dir, rest)
        provider, _, _ = paid_p.find(j["model"])
        return (paid_p.run_fal if provider == "fal" else paid_p.run_gemini)(j, files, job_dir, rest)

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
            paths = self._make(j, files, job_dir, report)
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
