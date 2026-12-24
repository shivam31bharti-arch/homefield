"""Local settings and secrets.

Keys live in the repo's `.env` file (git-ignored) and never leave this computer except to
the service they belong to. Supported keys:
  HF_TOKEN            Hugging Face read token (for gated models like LTX-2.5)
  KAGGLE_API_TOKEN    Kaggle API token (free GPU path)
  KAGGLE_USERNAME     Kaggle username (filled in automatically when possible)
  FAL_KEY             fal.ai key (optional paid models)
  GEMINI_API_KEY      Google Gemini API key (optional paid models)
  HOMEFIELD_COUNTRY   2-letter country code (licence checks only)
  HOMEFIELD_COMFY_PORT  local ComfyUI port (optional; by default 8188, or the next free one if another program has it)
"""
from __future__ import annotations

import os
import re

from . import ROOT

ENV_FILE = ROOT / ".env"
# Windows Notepad often saves ".env" as ".env.txt": accept that too.
ENV_FILES = [ROOT / ".env", ROOT / ".env.txt"]
KNOWN_KEYS = ["HF_TOKEN", "KAGGLE_API_TOKEN", "KAGGLE_USERNAME", "FAL_KEY", "GEMINI_API_KEY", "HOMEFIELD_COUNTRY"]
SECRET_KEYS = {"HF_TOKEN", "KAGGLE_API_TOKEN", "FAL_KEY", "GEMINI_API_KEY"}


def read_env_file() -> dict[str, str]:
    out: dict[str, str] = {}
    lines: list[str] = []
    for f in reversed(ENV_FILES):          # .env wins over .env.txt
        if f.exists():
            lines += f.read_text(encoding="utf-8-sig", errors="replace").splitlines()
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def load_env() -> None:
    """Put .env values into os.environ (real environment variables win)."""
    for k, v in read_env_file().items():
        if v and not os.environ.get(k):
            os.environ[k] = v


def get(key: str) -> str | None:
    load_env()
    return os.environ.get(key) or None


def set_values(values: dict[str, str]) -> None:
    """Write keys into .env, keeping other lines and comments."""
    lines = ENV_FILE.read_text(encoding="utf-8").splitlines() if ENV_FILE.exists() else [
        "# Homefield secrets. This file stays on your computer (it is in .gitignore)."]
    for k, v in values.items():
        if k not in KNOWN_KEYS:
            raise ValueError(f"Unknown setting {k}")
        if not re.fullmatch(r"[A-Za-z0-9_\-\.:@]*", v or ""):
            raise ValueError(f"{k} has characters that don't look like a key")
        pattern = re.compile(rf"^\s*{re.escape(k)}\s*=")
        idx = next((i for i, line in enumerate(lines) if pattern.match(line)), None)
        if v:
            if idx is None:
                lines.append(f"{k}={v}")
            else:
                lines[idx] = f"{k}={v}"
            os.environ[k] = v
        elif idx is not None:
            lines.pop(idx)
            os.environ.pop(k, None)
    ENV_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")


def masked() -> dict[str, dict]:
    """What the UI may see: whether each key is set, never the value."""
    load_env()
    res = {}
    for k in KNOWN_KEYS:
        v = os.environ.get(k)
        res[k] = {"set": bool(v), "preview": (v[:4] + "…" if v and k in SECRET_KEYS else v)}
    return res
