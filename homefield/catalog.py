"""Load the model catalog and answer simple questions about it."""
from __future__ import annotations

import json
import os
import threading
import time
from functools import lru_cache
from typing import Any

import yaml

from . import CATALOG_FILE, STATE


@lru_cache(maxsize=1)
def load() -> dict[str, Any]:
    with open(CATALOG_FILE, encoding="utf-8") as f:
        cat = yaml.safe_load(f)
    cat["by_id"] = {m["id"]: m for m in cat["models"]}
    return cat


def presets() -> dict[str, list[dict]]:
    """Prompt presets per tool (catalog/presets.yaml). Read on every call so edits show up on the next page load."""
    path = CATALOG_FILE.parent / "presets.yaml"
    if not path.exists():
        return {}
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def model(model_id: str) -> dict[str, Any]:
    cat = load()
    if model_id not in cat["by_id"]:
        raise KeyError(f"Unknown model '{model_id}'. Run `homefield catalog` to list models.")
    return cat["by_id"][model_id]


def tools_of(m: dict) -> list[str]:
    return [m["tool"], *m.get("also_tools", [])]


def blocked_countries(m: dict) -> set[str]:
    key = m.get("regions_blocked")
    if not key:
        return set()
    cat = load()
    out: set[str] = set()
    for code in cat["regions"][key]:
        if code.startswith("@"):
            out |= set(cat["regions"][code[1:]])
        else:
            out.add(code)
    return out


def license_info(m: dict) -> dict:
    return load()["licenses"][m["license"]]


def on_kaggle() -> bool:
    """True inside the Kaggle worker notebook (2x T4)."""
    return os.environ.get("HOMEFIELD_ON_KAGGLE") == "1"


def effective_mode(m: dict, mode_name: str, kaggle: bool | None = None) -> dict:
    """A mode as it runs here. On Kaggle, the mode's `on_kaggle:` block (T4-friendly template, fixed steps...)
    replaces the matching keys."""
    mode = dict(m["modes"][mode_name])
    kag = on_kaggle() if kaggle is None else kaggle
    if kag and isinstance(mode.get("on_kaggle"), dict):
        _overlay(mode, mode["on_kaggle"])
    # `small_gpu: {below: 16, fixed: {...}}`: smaller frame size etc. for cards with less VRAM (tested on 12 GB)
    small = mode.get("small_gpu")
    if not kag and isinstance(small, dict):
        vram = ((read_state("profile", {}) or {}).get("primary_gpu") or {}).get("vram_gb") or 0
        if 0 < vram < small.get("below", 16):
            _overlay(mode, small)
    return mode


def max_work(m: dict, vram: float | None = None) -> float | None:
    """The longest clip this GPU can make, as megapixels x seconds (`gpu_limit` in models.yaml, measured on real cards or
    with a card limited to that size). None = no limit known. More than this ends in "out of memory"."""
    if vram is None:
        vram = ((read_state("profile", {}) or {}).get("primary_gpu") or {}).get("vram_gb") or 0
    return next((row["mp_secs"] for row in m.get("gpu_limit", []) if 0 < (vram or 0) < row["below"]), None)


def longest(m: dict, mode: dict, quality: str | None, limit: float | None) -> float | None:
    """The longest of the model's clip lengths that fits this GPU at this quality. 0 = none, None = no limit."""
    size = mode.get("size") or {}
    if not limit or not size or not m.get("durations"):
        return None
    mp = float(size.get(quality or "standard", size.get("standard", 1.0)))
    return max((d for d in m["durations"] if mp * d <= limit + 0.01), default=0)


def _overlay(mode: dict, over: dict) -> None:
    mode.update({k: v for k, v in over.items() if k not in ("fixed", "below")})
    if "fixed" in over:
        mode["fixed"] = {**mode.get("fixed", {}), **over["fixed"]}


def read_state(name: str, default: Any = None) -> Any:
    p = STATE / f"{name}.json"
    if not p.exists():
        return default
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return default


def write_state(name: str, value: Any) -> None:
    # Write a temp file and swap it in, so a reader in another process never sees a half-written file.
    STATE.mkdir(exist_ok=True)
    target = STATE / f"{name}.json"
    # Unique per write: two threads of one process writing at once must not share a temp file.
    tmp = STATE / f".{name}.{os.getpid()}.{threading.get_ident()}.{time.monotonic_ns()}.tmp"
    tmp.write_text(json.dumps(value, indent=2), encoding="utf-8")
    for attempt in range(20):
        try:
            os.replace(tmp, target)
            return
        except PermissionError:          # Windows: another process has the file open for a moment
            time.sleep(0.05 * (attempt + 1))
    tmp.unlink(missing_ok=True)
    target.write_text(json.dumps(value, indent=2), encoding="utf-8")
