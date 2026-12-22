"""Optional paid backends: fal.ai and the Google Gemini API (your own keys)."""
from __future__ import annotations

import base64
import mimetypes
import os
import time
from functools import lru_cache
from pathlib import Path

import httpx
import yaml

from ... import ROOT, settings

FAL_IMAGE_SIZE = {"1:1": "square_hd", "16:9": "landscape_16_9", "9:16": "portrait_16_9", "4:3": "landscape_4_3",
                  "3:4": "portrait_4_3", "3:2": "landscape_4_3", "2:3": "portrait_4_3", "21:9": "landscape_16_9"}
MEDIA_EXT = (".png", ".jpg", ".jpeg", ".webp", ".mp4", ".webm", ".mov", ".wav", ".mp3", ".flac", ".ogg", ".m4a")


@lru_cache(maxsize=1)
def menu() -> dict:
    with open(ROOT / "catalog" / "paid.yaml", encoding="utf-8") as f:
        return yaml.safe_load(f)


def find(model_id: str) -> tuple[str, str, dict]:
    for provider, tools in menu().items():
        for tool, items in tools.items():
            for it in items:
                if it["id"] == model_id:
                    return provider, tool, it
    raise KeyError(f"Unknown paid model {model_id}")


def available() -> dict:
    return {"fal": bool(settings.get("FAL_KEY")), "gemini": bool(settings.get("GEMINI_API_KEY"))}


# --------------------------------------------------------------------------- helpers

def _fill(template, values: dict):
    if isinstance(template, dict):
        out = {}
        for k, v in template.items():
            fv = _fill(v, values)
            if fv not in (None, "", []):
                out[k] = fv
        return out
    if isinstance(template, list):
        return [x for x in (_fill(v, values) for v in template) if x not in (None, "")]
    if isinstance(template, str) and template.startswith("{") and template.endswith("}") and template.count("{") == 1:
        return values.get(template[1:-1])
    return template


def _collect_urls(obj, found: list[str]):
    if isinstance(obj, dict):
        for v in obj.values():
            _collect_urls(v, found)
    elif isinstance(obj, list):
        for v in obj:
            _collect_urls(v, found)
    elif isinstance(obj, str) and obj.startswith("http") and (
            any(obj.lower().split("?")[0].endswith(e) for e in MEDIA_EXT) or "fal.media" in obj or "storage" in obj):
        if obj not in found:
            found.append(obj)


def _download(url: str, dest_stem: Path) -> Path:
    with httpx.stream("GET", url, follow_redirects=True, timeout=300) as r:
        r.raise_for_status()
        ext = Path(url.split("?")[0]).suffix or mimetypes.guess_extension(r.headers.get("content-type", "").split(";")[0]) or ".bin"
        dest = dest_stem.with_suffix(ext)
        with open(dest, "wb") as f:
            for chunk in r.iter_bytes(1 << 20):
                f.write(chunk)
    return dest


# --------------------------------------------------------------------------- fal

def run_fal(job: dict, files: dict[str, Path], job_dir: Path, report) -> list[Path]:
    key = settings.get("FAL_KEY")
    if not key:
        raise RuntimeError("Add your fal.ai key in Settings first.")
    os.environ["FAL_KEY"] = key
    try:
        import fal_client
    except ImportError as e:
        raise RuntimeError("fal support is not installed. Run: uv sync --extra fal") from e
    _, tool, item = find(job["model"])
    p = job.get("params", {})
    report(0.05, "Uploading your files to fal…")
    urls = {k: fal_client.upload_file(Path(v)) for k, v in files.items() if v}
    values = {**{k: v for k, v in p.items() if v not in (None, "")}, **urls,
              "aspect": p.get("aspect") or "16:9", "fal_image_size": FAL_IMAGE_SIZE.get(p.get("aspect") or "1:1"),
              "duration": int(float(p["duration"])) if p.get("duration") else None,
              "seed": int(p["seed"]) if p.get("seed") not in (None, "", -1) else None}
    endpoint = str(item.get("endpoint_i2v") if urls.get("image") and item.get("endpoint_i2v") else item["endpoint"])
    args = _fill(item.get("args", {}), values)
    assert isinstance(args, dict), "paid.yaml: args must be a mapping"
    report(0.1, "Sent to fal. Waiting in queue…")

    def on_update(update):
        name = type(update).__name__
        if name == "InProgress":
            report(0.5, "Generating on fal…")
        elif name == "Queued":
            report(0.15, f"In fal queue (position {getattr(update, 'position', '?')})")

    result = fal_client.subscribe(endpoint, arguments=args, with_logs=False, on_queue_update=on_update)
    found: list[str] = []
    _collect_urls(result, found)
    if not found:
        raise RuntimeError(f"fal returned no files: {str(result)[:400]}")
    report(0.9, "Downloading result…")
    return [_download(u, job_dir / f"output_{i}") for i, u in enumerate(found[:4])]


# --------------------------------------------------------------------------- gemini

GEMINI = "https://generativelanguage.googleapis.com/v1beta/interactions"


def _gemini_outputs(data, job_dir: Path, key: str) -> list[Path]:
    outs: list[Path] = []

    def walk(o):
        if isinstance(o, dict):
            b64 = o.get("data")
            mime = o.get("mime_type") or o.get("mimeType") or ""
            if isinstance(b64, str) and len(b64) > 200 and (mime or o.get("type") in ("image", "video", "audio")):
                ext = mimetypes.guess_extension(mime) or {"image": ".png", "video": ".mp4", "audio": ".wav"}.get(str(o.get("type")), ".bin")
                p = job_dir / f"output_{len(outs)}{ext}"
                p.write_bytes(base64.b64decode(b64))
                outs.append(p)
                return
            uri = o.get("uri") or o.get("file_uri")
            if isinstance(uri, str) and uri.startswith("http") and o.get("type") in ("image", "video", "audio"):
                with httpx.stream("GET", uri, headers={"x-goog-api-key": key}, follow_redirects=True, timeout=600) as r:
                    r.raise_for_status()
                    ext = mimetypes.guess_extension(r.headers.get("content-type", "").split(";")[0]) or ".mp4"
                    p = job_dir / f"output_{len(outs)}{ext}"
                    with open(p, "wb") as f:
                        for c in r.iter_bytes(1 << 20):
                            f.write(c)
                outs.append(p)
                return
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(data)
    return outs


def run_gemini(job: dict, files: dict[str, Path], job_dir: Path, report) -> list[Path]:
    key = settings.get("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("Add your Gemini API key in Settings first.")
    _, tool, item = find(job["model"])
    p = job.get("params", {})
    headers = {"x-goog-api-key": key, "Content-Type": "application/json", "Api-Revision": "2026-05-20"}
    content = [{"type": "text", "text": p.get("prompt") or ""}]
    for k in ("image", "image2"):
        if files.get(k):
            mime = mimetypes.guess_type(str(files[k]))[0] or "image/png"
            content.append({"type": "image", "mime_type": mime, "data": base64.b64encode(Path(files[k]).read_bytes()).decode()})
    body: dict = {"model": item["model"]}
    if item["kind"] == "audio":
        body["input"] = [{"type": "user_input", "content": [{"type": "text", "text": p.get("prompt") or ""}]}]
        body["response_format"] = {"type": "audio"}
        body["generation_config"] = {"speech_config": [{"voice": p.get("voice") or "Kore"}]}
    elif item["kind"] == "video":
        body["input"] = [{"type": "user_input", "content": content}] if len(content) > 1 else p.get("prompt") or ""
        body["response_format"] = {"type": "video", "aspect_ratio": p.get("aspect") or "16:9", "resolution": "720p",
                                   "duration": f"{int(float(p.get('duration') or 5))}s"}
        body["background"] = True
    else:
        body["input"] = [{"type": "user_input", "content": content}]
        body["response_format"] = {"type": "image", "aspect_ratio": p.get("aspect") or "1:1"}
    report(0.1, "Sent to Google…")
    r = httpx.post(GEMINI, headers=headers, json=body, timeout=600)
    if r.status_code >= 400:
        raise RuntimeError(f"Gemini error {r.status_code}: {r.text[:500]}")
    data = r.json()
    if data.get("status") in ("in_progress", "queued") and data.get("id"):
        t0 = time.time()
        while time.time() - t0 < 1800:
            time.sleep(8)
            report(min(0.85, 0.2 + (time.time() - t0) / 300), "Google is generating your video…")
            r = httpx.get(f"{GEMINI}/{data['id']}", headers=headers, timeout=120)
            data = r.json()
            if data.get("status") in ("completed", "failed", "cancelled"):
                break
        if data.get("status") != "completed":
            raise RuntimeError(f"Gemini job {data.get('status')}: {str(data.get('error') or data)[:400]}")
    outs = _gemini_outputs(data, job_dir, key)
    if not outs:
        raise RuntimeError(f"Gemini returned no media: {str(data)[:400]}")
    return outs
