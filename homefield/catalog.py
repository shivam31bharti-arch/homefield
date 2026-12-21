"""Load the model catalog and answer simple questions about it."""
from __future__ import annotations

import json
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


def templates_of(m: dict) -> list[str]:
    return sorted({mode["template"] for mode in m["modes"].values() if mode.get("template")})


def read_state(name: str, default: Any = None) -> Any:
    p = STATE / f"{name}.json"
    if not p.exists():
        return default
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return default


def write_state(name: str, value: Any) -> None:
    STATE.mkdir(exist_ok=True)
    (STATE / f"{name}.json").write_text(json.dumps(value, indent=2), encoding="utf-8")
