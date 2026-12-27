"""Homefield studio server: the dashboard + a small JSON API. Runs on http://127.0.0.1:7860 (this PC only)."""
from __future__ import annotations

import asyncio
import contextlib
import io
import json
import secrets
import signal
import threading
import time
import webbrowser
from pathlib import Path

import httpx
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from .. import __version__, catalog, characters, comfy, engine, film, prompts, recommend, safety, settings, talk
from .. import detect as detect_mod
from . import guard, media
from .jobs import FILE_REF, JOBS_DIR, UPLOADS, JobManager, check_spec, kind_of
from .providers import kaggle as kaggle_p
from .providers import paid as paid_p

WEB = Path(__file__).resolve().parent.parent / "web"
# no /docs page: it loads scripts from a CDN, which the Content-Security-Policy blocks
app = FastAPI(title="Homefield", version=__version__, docs_url=None, redoc_url=None, openapi_url=None)
jobs = JobManager()
downloads: dict[str, dict] = {}
_download_lock = threading.Lock()
MAX_UPLOAD_MB = 500
app.add_middleware(guard.Guard, max_body=(MAX_UPLOAD_MB + 1) * 1024 * 1024)


def _quiet_disconnects(loop: asyncio.AbstractEventLoop, context: dict):
    """Windows prints a long traceback each time a browser closes a video or a tab early. It is harmless, so skip it."""
    if not isinstance(context.get("exception"), (ConnectionResetError, ConnectionAbortedError)):
        loop.default_exception_handler(context)


@app.on_event("startup")
async def _startup():
    settings.load_env()
    loop = asyncio.get_running_loop()
    loop.set_exception_handler(_quiet_disconnects)
    jobs.start(loop)
    prof = catalog.read_state("profile", {}) or {}
    small_mac = prof.get("runtime") == "mps" and int(prof.get("tier") or 0) <= 1
    if comfy.is_installed() and not small_mac:   # 8 GB Macs: start ComfyUI only when a job needs it
        threading.Thread(target=lambda: _safe(comfy.start) and _safe(comfy.adopt), daemon=True).start()


@app.on_event("shutdown")
async def _shutdown():
    _safe(comfy.stop)   # don't leave ComfyUI holding GPU memory after the studio closes


def _safe(fn, *a):
    try:
        return fn(*a)
    except Exception as e:  # noqa: BLE001
        print("background task failed:", e)


def _machine():
    prof = catalog.read_state("profile")
    if not prof:
        from .. import detect, ROOT
        prof = detect.build_profile(ROOT)
        catalog.write_state("profile", prof)
    detect_mod.fix_old_notes(prof)   # profiles saved by an older version carry a wrong CPU note
    return prof, recommend.Machine.from_profile(prof)


def _country() -> str | None:
    plan = catalog.read_state("plan", {}) or {}
    return settings.get("HOMEFIELD_COUNTRY") or (plan.get("answers") or {}).get("country")


def _runs_here(m: dict, backend: str, mode: str | None = None, params: dict | None = None) -> None:
    """The server's own check, so a model that can't run is never queued, whatever the page or a script sends."""
    _, machine = _machine()
    ok, _tight, why = recommend.check_fit(m, machine, _country(), False)
    if backend == "local" and not ok:
        raise ValueError(f"{m['name']} can't run on this computer: {why}. "
                         + ("Switch it to Kaggle (free)." if m.get("kaggle") else "Pick a model from the “Ready” or “Runs here” list."))
    if backend == "local" and mode in m["modes"] and not catalog.mode_fits(m["modes"][mode], machine.vram):
        raise ValueError(f"{m['modes'][mode].get('label', mode)} with {m['name']} needs {m['modes'][mode]['min_vram']} GB of GPU memory; "
                         f"this card has {machine.vram:.0f} GB. Pick another model for it.")
    if backend == "local" and mode and params:
        quality = str(params.get("quality") or "standard")
        most = catalog.longest(m, catalog.effective_mode(m, mode, False), quality, catalog.max_work(m))
        try:
            secs = float(params.get("duration") or 0)
        except (TypeError, ValueError):
            secs = 0
        if most is not None and secs > most:
            raise ValueError(f"{secs:g} seconds in {quality.title()} needs more GPU memory than this computer has. "
                             + (f"Choose up to {most:g} seconds, or a lower quality." if most else "Choose a lower quality."))
    if backend == "kaggle":
        if not m.get("kaggle"):
            raise ValueError(f"{m['name']} doesn't run on Kaggle's free GPUs.")
        if (_country() or "").upper() in catalog.blocked_countries(m):
            raise ValueError(f"{m['name']}: licence not available in {(_country() or '').upper()}.")


jobs.runs_here = _runs_here


def _disk_left(m: dict, seen: dict[str, int]) -> float:
    """GB still to download before this model can run here. 0 = ready, also with files from another model or a linked ComfyUI."""
    if engine.is_here(m["id"], seen):
        return 0.0
    return engine.left_gb(m["id"], seen) or m["needs"]["disk"]      # all files, but no engine yet: that one is still to come


_comfy_seen = {"at": 0.0, "up": False}


def _comfy_up() -> bool:
    """Is our ComfyUI answering? Cheap enough for the 4-second state poll: nothing to ask when it isn't installed,
    a 0.3 s socket probe before any HTTP call (on Windows a closed port otherwise costs 2+ s), cached for 3 s."""
    if not comfy.is_installed():
        return False
    now = time.time()
    if now - _comfy_seen["at"] < 3:
        return _comfy_seen["up"]
    import socket
    with socket.socket() as s:
        s.settimeout(0.3)
        port_open = s.connect_ex((comfy.HOST, comfy.PORT)) == 0
    _comfy_seen.update(at=now, up=port_open and comfy.is_running())
    return _comfy_seen["up"]


# --------------------------------------------------------------------------- state & catalog

@app.get("/api/state")
def state():
    prof, machine = _machine()
    plan = catalog.read_state("plan", {}) or {}
    return {
        "version": __version__,
        "machine": {"name": machine.name, "runtime": machine.runtime, "vram_gb": machine.vram, "ram_gb": machine.ram,
                    "tier": prof.get("tier"), "notes": prof.get("notes", []),
                    "alert": catalog.small_card_alert(machine.vram) if catalog.small_card(machine.runtime, machine.vram) else None},
        "engine": {"installed": comfy.is_installed(), "running": _comfy_up()},
        "plan": plan,
        "installed": catalog.read_state("installed", {}) or {},
        "tested": catalog.read_state("tested", {}) or {},
        "keys": settings.masked(),
        "paid": paid_p.available(),
        "kaggle": {"configured": kaggle_p.configured()},
        "writer": {"local": bool(prompts.local_writer())},      # can this computer write prompts without any key?
        "helpers": {"voices": [v for v in talk.VOICES if engine.is_here(v)], "character": comfy.ready_model(characters.EDITORS),
                    "film": comfy.is_installed(), "music": comfy.ready_model(film.MUSIC)},      # what the jobs of several steps can use here
        "disk_free": round(engine.free_gb(comfy.COMFY_DIR), 1),
        "downloads": downloads,
        "country": _country(),
    }


def _mode_info(mode_id: str, mode: dict, model: dict) -> dict:
    ins = mode.get("inputs", {})
    hint = mode.get("prompt_hint")
    look = mode.get("first_look")
    if look and not comfy.ready_model(look["edit_with"]):
        hint = f"{hint} It looks much better with {catalog.model(look['edit_with'][-1])['name']} (Edit page) downloaded too."
    return {"id": mode_id, "label": mode.get("label") or {"t2i": "Text to image", "t2v": "Text to video", "i2v": "Image to video",
                                                         "edit": "Edit image", "flf2v": "First + last frame"}.get(mode_id, mode_id.replace("_", " ").title()),
            "inputs": [k for k in ins.keys()] if isinstance(ins, dict) else [],
            "prompt_hint": hint, "durations": model.get("durations"), "size": mode.get("size"),
            "max_work": catalog.max_work(model),      # megapixels x seconds this GPU can take, None = no limit known
            "max_clip": catalog.max_work(mode),       # the same for the user's own clip (video enlarging), at 24 frames a second
            "keeps_shape": bool((mode.get("size") or {}).get("shape_of")),     # the result follows the photo's shape
            "kaggle": bool(model.get("kaggle")) and mode.get("kaggle") is not False,
            "clip_secs": mode.get("clip_secs"),       # it only uses this much of the user's clip, from the start
            "follows_clip": bool(mode.get("follows_clip")),     # the result is never longer than the user's clip
            "quicker": mode.get("quicker"),           # the model to offer when this one takes too long
            "took": mode.get("took"),                 # said before the start when the time varies a lot
            "choices": mode.get("choices")}     # e.g. {camera: [{value, label}, ...]} for a pick-one input


def _paid_inputs(tool: str, provider: str, item: dict) -> list[str]:
    if provider == "fal":
        text = json.dumps(item.get("args", {}))
        return [k for k in ("prompt", "image", "image2", "video", "audio", "aspect", "duration") if "{" + k + "}" in text]
    return {"image": ["prompt", "aspect"], "edit": ["prompt", "image", "image2"], "video": ["prompt", "image", "duration", "aspect"],
            "voice": ["prompt", "voice"]}.get(tool, ["prompt"])


@app.get("/api/catalog")
def get_catalog():
    cat = catalog.load()
    prof, machine = _machine()
    plan = catalog.read_state("plan", {}) or {}
    tested = catalog.read_state("tested", {}) or {}
    country = _country()
    on_disk: dict[str, int] = {}
    disk_free = engine.free_gb(comfy.COMFY_DIR)
    recommended = {p["model"]: p["where"] for p in plan.get("picks", []) if p.get("model")}
    # The first model of each Kaggle-menu list is that use case's Kaggle pick (e.g. FastWan for video).
    kaggle_picks = {ids[0] for ids in (cat.get("kaggle_menu") or {}).values() if ids}
    tools = {}
    for tid, tool in cat["tools"].items():
        opts = []
        for m in cat["models"]:
            if tid not in catalog.tools_of(m):
                continue
            ok, tight, why = recommend.check_fit(m, machine, country, False)
            lic = catalog.license_info(m)
            left = _disk_left(m, on_disk)
            modes = [_mode_info(k, catalog.effective_mode(m, k, False), m) for k, v in m["modes"].items()
                     if ("edit" if k in ("edit", "swap") else m["tool"]) == tid and catalog.mode_fits(v, machine.vram)]
            if not modes:
                continue
            opts.append({"id": m["id"], "name": m["name"], "by": m.get("by"), "blurb": m["blurb"],
                         "backend": "local", "license": lic["label"], "license_detail": lic["detail"],
                         "quality": m["quality"], "speed": m["speed"], "audio": m.get("audio"),
                         "needs": m["needs"], "fits": ok, "tight": tight, "why_not": why and why.replace(" GPU memory, yours", ", yours"),
                         "memory_note": catalog.memory_note(m, machine.vram) if catalog.small_card(machine.runtime, machine.vram) else None,
                         "download_gb": left, "disk_ok": left == 0 or disk_free - left >= 2,
                         "kaggle": bool(m.get("kaggle")), "installed": left == 0,      # all files here, maybe with another model
                         "kaggle_pick": m["id"] in kaggle_picks,
                         "kaggle_beta": bool(m.get("kaggle")) and m.get("kaggle_status") != "ok",
                         "not_default": bool(m.get("not_default")),
                         "tested": tested.get(m["id"], {}), "recommended": recommended.get(m["id"]),
                         "modes": modes, "gated": m.get("gated")})
        for provider, menu in paid_p.menu().items():
            for it in menu.get(tid, []):
                opts.append({"id": it["id"], "name": it["name"], "blurb": f"{provider} · {it['price']}",
                             "backend": provider, "price": it["price"], "tier": it["tier"], "fits": True,
                             "beta": True,    # paid models are untested with real keys (catalog/paid.yaml)
                             "license": "Paid API", "modes": [{"id": "default", "label": "Generate",
                                                               "inputs": _paid_inputs(tid, provider, it),
                                                               "durations": [4, 5, 8, 10] if tid == "video" else None}]})
        tools[tid] = {"label": tool["label"], "icon": tool["icon"], "options": opts}
    return {"tools": tools, "aspects": list(cat["aspect_enum"].keys()), "use_cases": cat["use_cases"],
            "presets": catalog.presets(), "memory": catalog.gpu_memory()}


# --------------------------------------------------------------------------- uploads

@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    suffix = Path(file.filename or "file").suffix.lower()
    kind = kind_of("upload" + suffix)   # kind_of(".mp4") alone sees a hidden file with no extension
    if kind == "file":
        raise HTTPException(400, "Upload an image (png/jpg/webp), a video (mp4/webm/mov) or audio (wav/mp3).")
    fid = secrets.token_hex(8)
    dest = UPLOADS / f"{fid}{suffix}"
    size = 0
    with open(dest, "wb") as f:
        while chunk := await file.read(1 << 20):
            size += len(chunk)
            if size > MAX_UPLOAD_MB * 1024 * 1024:
                f.close()
                dest.unlink(missing_ok=True)
                raise HTTPException(400, f"File is larger than {MAX_UPLOAD_MB} MB.")
            f.write(chunk)
    if not size:
        dest.unlink(missing_ok=True)
        raise HTTPException(400, "This file is empty.")
    if problem := await asyncio.to_thread(media.problem, dest, kind):      # a broken file now, not a failed job later
        dest.unlink(missing_ok=True)
        raise HTTPException(400, problem)
    return {"id": fid, "name": file.filename, "kind": kind, "url": f"/uploads/{fid}{suffix}"}


@app.get("/uploads/{name}")
def get_upload(name: str):
    return _media(guard.file_in(UPLOADS, name))


def _media(p: Path) -> FileResponse:
    # Pictures, video and audio open in the page; anything else (job.json, an unknown type) only downloads
    return FileResponse(p, filename=p.name if kind_of(p) == "file" else None)


# --------------------------------------------------------------------------- saved characters

@app.get("/api/characters")
def list_characters():
    return {"characters": characters.everyone()}


@app.post("/api/characters")
async def save_character(request: Request):
    b = await guard.json_object(request)
    name, ref = b.get("name"), b.get("file")
    if not isinstance(name, str) or not isinstance(ref, str) or not FILE_REF.fullmatch(ref):
        raise HTTPException(400, "Give a name and a picture.")
    if b.get("consent") is not True:
        raise HTTPException(400, "Confirm that this is you, a made-up person, or someone who said yes.")
    try:
        src = jobs._files({"files": {"image": ref}})["image"]
        if kind_of(src) != "image":
            raise ValueError("A character starts from a picture.")
        return await asyncio.to_thread(characters.save, name, src)
    except ValueError as e:
        raise _bad_request(e) from e


@app.delete("/api/characters/{cid}")
def delete_character(cid: str):
    try:
        characters.remove(cid)
    except ValueError as e:
        raise _bad_request(e) from e
    return {"ok": True}


@app.get("/characters/{cid}/{name}")
def character_photo(cid: str, name: str):
    return _media(guard.file_in(characters.FOLDER, cid, name))


# --------------------------------------------------------------------------- jobs

@app.post("/api/jobs")
async def create_job(request: Request):
    spec = await guard.json_object(request)
    try:
        count = spec.pop("count", 1) or 1
        if not isinstance(count, (int, float)):
            raise ValueError("'count' must be a number.")
        count = max(1, min(int(count), 8))
        check_spec(spec)
        created = []
        for _ in range(count):
            s = json.loads(json.dumps(spec))
            if count > 1 and (s.get("params") or {}).get("seed") in (None, "", -1):
                s["params"] = {**(s.get("params") or {}), "seed": None}
            created.append(jobs.create(s))
        return {"jobs": created}
    except (ValueError, KeyError, TypeError) as e:
        raise _bad_request(e) from e


def _bad_request(e: Exception) -> HTTPException:
    return HTTPException(400, str(e.args[0] if isinstance(e, KeyError) and e.args else e))   # str(KeyError) adds quotes


@app.get("/api/jobs")
def list_jobs(limit: int = 200):
    return {"jobs": jobs.list(limit)}


@app.post("/api/jobs/{jid}/cancel")
def cancel_job(jid: str):
    jobs.cancel(jid)
    return {"ok": True}


@app.post("/api/jobs/{jid}/retry")
def retry_job(jid: str):
    j = jobs.jobs.get(jid)
    if not j:
        raise HTTPException(404)
    try:
        spec = {k: j.get(k) for k in ("tool", "model", "mode", "backend", "params", "files")}
        check_spec(spec)
        new = jobs.create(spec)
    except (ValueError, KeyError, TypeError) as e:
        raise _bad_request(e) from e
    return {"jobs": [new]}


@app.delete("/api/jobs/{jid}")
def delete_job(jid: str):
    jobs.delete(jid)
    return {"ok": True}


@app.get("/files/{jid}/{name}")
def job_file(jid: str, name: str):
    return _media(guard.file_in(JOBS_DIR, jid, name))


def closing() -> bool:
    server = getattr(app.state, "server", None)
    return bool(server and server.should_exit)


@app.get("/api/events")
async def events(request: Request):
    q: asyncio.Queue = asyncio.Queue()
    jobs.subscribers.add(q)

    async def gen():
        try:
            yield "event: hello\ndata: {}\n\n"
            idle = 0
            while not (closing() or await request.is_disconnected()):   # end the stream on Ctrl+C, or closing hangs
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=1)
                    idle = 0
                    yield f"data: {msg}\n\n"
                except asyncio.TimeoutError:
                    idle += 1
                    if idle % 15 == 0:
                        yield ": ping\n\n"
        finally:
            jobs.subscribers.discard(q)
    return StreamingResponse(gen(), media_type="text/event-stream")


# --------------------------------------------------------------------------- settings, models, engine

@app.post("/api/settings")
async def save_settings(request: Request):
    body = await guard.json_object(request)
    if not all(v is None or isinstance(v, str) for v in body.values()):
        raise HTTPException(400, "Settings must be text.")
    values = {k: (v or "").strip() for k, v in body.items()}
    try:
        settings.set_values(values)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    return {"keys": settings.masked(), "paid": paid_p.available()}


# --------------------------------------------------------------------------- prompt help

@app.post("/api/ai/prompt")
async def ai_prompt(request: Request):
    b = await guard.json_object(request)
    action, tool, text = b.get("action"), b.get("tool"), b.get("prompt") or ""
    if action not in ("ideas", "improve") or not isinstance(tool, str) or tool not in catalog.load()["tools"]:
        raise HTTPException(400, "Unknown request.")
    if not isinstance(text, str) or len(text) > 4000:
        raise HTTPException(400, "The prompt must be text of up to 4,000 characters.")
    if action == "improve" and not text.strip():
        raise HTTPException(400, "Type a few words first.")
    if reason := safety.check(text, "writer"):
        raise HTTPException(400, reason)
    mode = b.get("mode") if isinstance(b.get("mode"), str) else None
    issue = b.get("issue") if b.get("issue") in prompts.ISSUES else None
    return await asyncio.to_thread(_write_prompt, action, tool, text, mode, issue)


_writer_lock = threading.Lock()


def _write_prompt(action: str, tool: str, text: str, mode: str | None, issue: str | None) -> dict:
    """The text model on this computer, else Homefield's own lists. `by` tells the user who wrote it."""
    msgs = prompts.messages(action, tool, text, mode, issue)
    wants_ai = action == "improve" or text.strip()       # without a topic, the ready-made ideas are as good and instant
    if wants_ai and prompts.local_writer() and not jobs.gpu_busy() and _writer_lock.acquire(blocking=False):
        try:
            answer = prompts.write_local(msgs, 900 if action == "ideas" else 320)
            found = _allowed(prompts.parse(action, answer))
            return {"prompts": found, "by": "the small text model on this computer", "source": "local"}
        except (RuntimeError, ValueError, OSError, httpx.HTTPError) as e:
            print("local prompt writer:", e)
        finally:
            _writer_lock.release()
    return {"prompts": prompts.builtin(action, tool, text, issue), "by": "Homefield's own list", "source": "builtin"}


def _allowed(found: list[dict]) -> list[dict]:
    ok = [p for p in found if not safety.check(p["prompt"], "writer")]
    if not ok:
        raise ValueError("The writer gave no usable prompt.")
    return ok


@app.post("/api/models/{model_id}/download")
def download_model(model_id: str):
    if model_id not in catalog.load()["by_id"]:
        raise HTTPException(404, f"Unknown model '{model_id}'.")
    try:
        _runs_here(catalog.model(model_id), "local")       # never fill the disk with a model that can't run here
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    if downloads.get(model_id, {}).get("status") == "running":
        return downloads[model_id]
    downloads[model_id] = {"status": "running", "log": [], "started": time.time()}

    class Tee(io.TextIOBase):
        def write(self, s):
            for line in s.splitlines():
                if line.strip():
                    downloads[model_id]["log"] = (downloads[model_id]["log"] + [line.strip()])[-12:]
            return len(s)

    def work():
        try:
            if not _download_lock.acquire(blocking=False):
                # One download at a time: two at once would install the engine twice and write the same shared
                # model files (several models share text encoders) into the same .part file.
                downloads[model_id]["log"] = ["Waiting for the other download to finish…"]
                _download_lock.acquire()
            try:
                with contextlib.redirect_stdout(Tee()):
                    problems = engine.download_models([model_id])   # installs the model's engine first if needed
            finally:
                _download_lock.release()
            downloads[model_id]["status"] = "failed" if problems else "done"
            if problems:
                downloads[model_id]["error"] = problems.get(model_id)
        except Exception as e:  # noqa: BLE001
            downloads[model_id].update(status="failed", error=str(e))
    threading.Thread(target=work, daemon=True).start()
    return downloads[model_id]


@app.get("/api/voices")
def voices():
    from .. import local_engines
    return {"kokoro": local_engines.kokoro_voices(), "gemini": ["Kore", "Puck", "Charon", "Aoede", "Fenrir", "Leda"]}


@app.get("/api/kaggle/status")
def kaggle_status():
    return kaggle_p.status()


@app.post("/api/engine/start")
def engine_start():
    threading.Thread(target=lambda: _safe(comfy.start), daemon=True).start()
    return {"ok": True}


# --------------------------------------------------------------------------- web

@app.get("/")
def index():
    # no-cache: after an update the page must load the new hashed /static/assets files, not a stale copy
    return FileResponse(WEB / "index.html", headers={"Cache-Control": "no-cache"})


app.mount("/static", StaticFiles(directory=WEB), name="static")


def serve(host: str = "127.0.0.1", port: int = 7860, open_browser: bool = True):
    import socket
    import sys

    import uvicorn
    guard.ALLOWED_HOSTS.add(host.lower())
    with socket.socket() as s:
        busy = s.connect_ex((host, port)) == 0
    if busy:
        try:
            ours = httpx.get(f"http://{host}:{port}/api/state", timeout=3).json().get("version") is not None
        except Exception:  # noqa: BLE001
            ours = False
        if ours:
            print(f"\n  Homefield is already running: http://{host}:{port}\n  (use that window, or close it first)\n")
            if open_browser:
                webbrowser.open(f"http://{host}:{port}")
            return
        sys.exit(f"Port {port} is used by another program. Close it, or start Homefield on another port: "
                 f"homefield start --port {port + 1}")
    if open_browser:
        threading.Timer(1.5, lambda: webbrowser.open(f"http://{host}:{port}")).start()
    print(f"\n  Homefield studio: http://{host}:{port}\n  (keep this window open; to stop Homefield, close it or press Ctrl+C)\n")
    server = uvicorn.Server(uvicorn.Config(app, host=host, port=port, log_level="warning", timeout_graceful_shutdown=3))
    app.state.server = server
    if hasattr(signal, "SIGHUP"):       # Mac and Linux: closing the terminal window ends the studio the clean way, engine included
        signal.signal(signal.SIGHUP, lambda *_: setattr(server, "should_exit", True))
    with contextlib.suppress(KeyboardInterrupt):    # Ctrl+C is the normal way to stop: no traceback
        server.run()
