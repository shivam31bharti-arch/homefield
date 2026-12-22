"""Keeps other websites and odd requests away from the studio.

The studio has no login: it only listens on this PC. But any website open in the user's browser can also send
requests to 127.0.0.1, so every request is checked here before it reaches the API:
  Host      must be localhost or an IP address (stops DNS rebinding, where evil.example points to 127.0.0.1)
  Origin    a request sent by another website is refused (programs like curl send no Origin and still work)
"""
from __future__ import annotations

import ipaddress
import json
import math
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import HTTPException, Request
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse

MAX_JSON = 1024 * 1024
DEV_ORIGINS = {"http://localhost:5173", "http://127.0.0.1:5173"}    # webui/vite.config.js (npm run dev)
ALLOWED_HOSTS = {"localhost"}      # plus any IP address; serve() adds --host
CSP = ("default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data:; "
       "font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'")
SECURITY_HEADERS = {"Content-Security-Policy": CSP, "X-Frame-Options": "SAMEORIGIN", "X-Content-Type-Options": "nosniff",
                    "Referrer-Policy": "no-referrer", "Cross-Origin-Resource-Policy": "same-origin"}


def _host_ok(host: str) -> bool:
    try:
        name = urlsplit(f"//{host}").hostname or ""
        if name in ALLOWED_HOSTS:
            return True
        ipaddress.ip_address(name)     # an IP address can't be rebound to another server
        return True
    except ValueError:
        return False


def _from_other_site(h: Headers, scope: dict) -> bool:
    origin = h.get("origin")
    if origin is not None:
        return origin not in DEV_ORIGINS and origin != f"{scope.get('scheme', 'http')}://{h.get('host')}"
    return h.get("sec-fetch-site") in ("cross-site", "same-site")


class Guard:
    """ASGI middleware (not BaseHTTPMiddleware, which gets in the way of the /api/events stream)."""

    def __init__(self, app, max_body: int):
        self.app, self.max_body = app, max_body

    def _refuse(self, scope: dict) -> tuple[int, str] | None:
        h = Headers(scope=scope)
        if not _host_ok(h.get("host", "")):
            return 403, "Open Homefield at http://127.0.0.1 or http://localhost."
        writes = scope["method"] not in ("GET", "HEAD")
        if (writes or scope["path"].startswith("/api/")) and _from_other_site(h, scope):
            return 403, "Requests from other websites are not allowed."
        if writes and (h.get("transfer-encoding") or int(h.get("content-length") or 0) > self.max_body):
            return 413, f"The request is larger than {self.max_body // (1024 * 1024)} MB."
        return None

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def send_safe(message):
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message).update(SECURITY_HEADERS)
            await send(message)
        bad = self._refuse(scope)
        app = JSONResponse({"detail": bad[1]}, status_code=bad[0]) if bad else self.app
        await app(scope, receive, send_safe)


def _number(text: str) -> float:
    n = float(text)
    if not math.isfinite(n):
        raise ValueError("not a finite number")
    return n


async def json_object(request: Request) -> dict:
    """The request body as a dict, or a clear 400. NaN/Infinity and broken unicode are refused: they are valid for
    Python but can't be sent back as JSON, so one such job would break the whole gallery."""
    if int(request.headers.get("content-length") or 0) > MAX_JSON:
        raise HTTPException(413, "The request is too large.")
    try:
        data = json.loads(await request.body(), parse_float=_number, parse_constant=_number)
        json.dumps(data, ensure_ascii=False).encode("utf-8")
    except (ValueError, RecursionError) as e:
        raise HTTPException(400, "The request is not valid JSON.") from e
    if not isinstance(data, dict):
        raise HTTPException(400, "The request must be a JSON object.")
    return data


def file_in(base: Path, *parts: str) -> Path:
    """base/part/part if it is a real file there, else 404. Each part must be a plain name: on Windows "C:" or
    a backslash inside a part would otherwise jump to another folder or drive."""
    if any(p in ("", ".", "..") or any(c in '/\\:' or ord(c) < 32 for c in p) for p in parts):
        raise HTTPException(404)
    try:
        want = base.resolve().joinpath(*parts)
        if want.resolve() == want and want.is_file():
            return want
    except (OSError, ValueError):
        pass
    raise HTTPException(404)
