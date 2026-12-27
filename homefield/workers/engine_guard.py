"""Homefield puts a copy of this file into ComfyUI's custom_nodes folder (comfy.py, add_guard). It adds no nodes.

ComfyUI has no login, and it answers to any name in a request. So a website whose address is switched to 127.0.0.1 while its
page is open (DNS rebinding) could read the pictures made here and start jobs. The studio refuses that (server/guard.py);
this does the same for the engine behind it: only "localhost" or an IP address is accepted, because those can't be switched.
"""
import ipaddress
from urllib.parse import urlsplit

from aiohttp import web
from server import PromptServer      # ComfyUI's own server.py

NODE_CLASS_MAPPINGS = {}      # ComfyUI wants to see this name


def allowed(host: str, origin: str | None) -> bool:
    if origin == "null":      # a page that hides where it comes from
        return False
    try:
        name = urlsplit(f"//{host}").hostname or ""
        if name != "localhost":
            ipaddress.ip_address(name)
        return True
    except ValueError:
        return False


@web.middleware
async def homefield_guard(request, handler):
    if not allowed(request.headers.get("Host", ""), request.headers.get("Origin")):
        return web.Response(status=403, text="Open the engine at http://127.0.0.1 or http://localhost.")
    return await handler(request)


PromptServer.instance.app.middlewares.insert(0, homefield_guard)
