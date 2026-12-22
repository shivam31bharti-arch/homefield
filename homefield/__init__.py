"""Homefield: your own free AI studio."""
import sys
from pathlib import Path

for _s in (sys.stdout, sys.stderr):
    _reconf = getattr(_s, "reconfigure", None)
    if _reconf:
        try:
            _reconf(encoding="utf-8", errors="replace")
        except Exception:
            pass

__version__ = "0.1.0"

ROOT = Path(__file__).resolve().parent.parent      # repo root
STATE = ROOT / "state"                             # profile, plan, installed, tested, settings
DATA = ROOT / "data"                               # uploads, outputs, job folders
ENGINES = ROOT / "engines"                         # ComfyUI workspace, voice models
CATALOG_FILE = ROOT / "catalog" / "models.yaml"

for _d in (STATE, DATA, ENGINES):
    _d.mkdir(exist_ok=True)
