"""Homefield studio server: the dashboard + a small JSON API. Runs on http://127.0.0.1:7860 (this PC only)."""
from __future__ import annotations

import asyncio
import contextlib
import io
import json
import secrets
import threading
import time
import webbrowser
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from .. import __version__, catalog, comfy, engine, recommend, settings
from .. import detect as detect_mod
from . import guard
from .jobs import JOBS_DIR, UPLOADS, JobManager, check_spec, kind_of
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
        threading.Thread(target=lambda: _safe(comfy.start), daemon=True).start()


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
    if any(detect_mod.OLD_CPU_NOTE in n for n in prof.get("notes", [])):   # saved by an older version: wrong claim
        prof["notes"] = [n.replace(detect_mod.OLD_CPU_NOTE, detect_mod.CPU_NOTE) for n in prof["notes"]]
    return prof, recommend.Machine.from_profile(prof)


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
                    "tier": prof.get("tier"), "notes": prof.get("notes", [])},
        "engine": {"installed": comfy.is_installed(), "running": _comfy_up()},
        "plan": plan,
        "installed": catalog.read_state("installed", {}) or {},
        "tested": catalog.read_state("tested", {}) or {},
        "keys": settings.masked(),
        "paid": paid_p.available(),
        "kaggle": {"configured": kaggle_p.configured()},
        "downloads": downloads,
        "country": settings.get("HOMEFIELD_COUNTRY") or (plan.get("answers") or {}).get("country"),
    }


def _mode_info(mode_id: str, mode: dict, model: dict) -> dict:
    ins = mode.get("inputs", {})
    return {"id": mode_id, "label": mode.get("label") or {"t2i": "Text to image", "t2v": "Text to video", "i2v": "Image to video",
                                                         "edit": "Edit image", "flf2v": "First + last frame"}.get(mode_id, mode_id.replace("_", " ").title()),
            "inputs": [k for k in ins.keys()] if isinstance(ins, dict) else [],
            "prompt_hint": mode.get("prompt_hint"), "durations": model.get("durations"),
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
    installed = catalog.read_state("installed", {}) or {}
    tested = catalog.read_state("tested", {}) or {}
    country = settings.get("HOMEFIELD_COUNTRY") or (plan.get("answers") or {}).get("country")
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
            modes = [_mode_info(k, v, m) for k, v in m["modes"].items()
                     if ("edit" if k in ("edit", "swap") else m["tool"]) == tid]
            if not modes:
                continue
            opts.append({"id": m["id"], "name": m["name"], "by": m.get("by"), "blurb": m["blurb"],
                         "backend": "local", "license": lic["label"], "license_detail": lic["detail"],
                         "quality": m["quality"], "speed": m["speed"], "audio": m.get("audio"),
                         "needs": m["needs"], "fits": ok, "tight": tight, "why_not": why,
                         "kaggle": bool(m.get("kaggle")), "installed": m["id"] in installed,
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
            "presets": catalog.presets()}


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
    return {"id": fid, "name": file.filename, "kind": kind, "url": f"/uploads/{fid}{suffix}"}


@app.get("/uploads/{name}")
def get_upload(name: str):
    return _media(guard.file_in(UPLOADS, name))


def _media(p: Path) -> FileResponse:
    # Pictures, video and audio open in the page; anything else (job.json, an unknown type) only downloads
    return FileResponse(p, filename=p.name if kind_of(p) == "file" else None)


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
    try:
        settings.set_values({k: (v or "").strip() for k, v in body.items()})
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    return {"keys": settings.masked(), "paid": paid_p.available()}


@app.post("/api/models/{model_id}/download")
def download_model(model_id: str):
    if model_id not in catalog.load()["by_id"]:
        raise HTTPException(404, f"Unknown model '{model_id}'.")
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
            import httpx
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
    print(f"\n  Homefield studio: http://{host}:{port}\n  (keep this window open; press Ctrl+C to stop)\n")
    server = uvicorn.Server(uvicorn.Config(app, host=host, port=port, log_level="warning", timeout_graceful_shutdown=3))
    app.state.server = server
    with contextlib.suppress(KeyboardInterrupt):    # Ctrl+C is the normal way to stop: no traceback
        server.run()
