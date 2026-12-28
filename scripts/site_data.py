"""Write webui/site/data.json: what the online preview of the studio shows instead of a live server.

The preview (npm run build:site) is version 1 with nothing behind it. This file gives it the model list, the ready-made
ideas and the voices, as the studio would show them on the PC Homefield was tested on: an RTX 5070 with 12 GB, in India.
Nothing is read from this computer: no keys, no results, no plan. Run it again after a change in catalog/:

    uv run python scripts/site_data.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from homefield import catalog, local_engines, prompts, recommend  # noqa: E402
from homefield.server import app as studio  # noqa: E402

OUT = ROOT / "webui" / "site" / "data.json"
PC, COUNTRY, DISK = "rtx5070", "IN", 200

# Measured jobs of catalog/gpu-memory.json (12 GB card) -> the mode and settings they stand for: (mode, quality, seconds of result)
RUNS = {"kokoro": ("tts", "standard", None), "voxcpm2": ("tts", "standard", None), "birefnet": ("cutout", None, None),
        "zimage": ("t2i", "standard", None), "krea2": ("t2i", "standard", None), "flux3-t2i": ("t2i", "standard", None),
        "flux3-edit": ("edit", "standard", None), "flux2": ("edit", "standard", None), "seedvr7": ("image", "standard", None),
        "smooth": ("smooth", None, None), "ace": ("song", "standard", 60), "camera": ("camera", "standard", 3),
        "wanfast": ("i2v", "standard", 3), "wan5b": ("t2v", "standard", 3), "h3flex": ("i2v", "standard", 5),
        "relay": ("video2x", None, None), "relay4": ("video4x", None, None), "ltxavatar": ("avatar", "standard", None),
        "control": ("motion", "standard", 3), "animate2": ("motion", "standard", None), "s3": ("image", "standard", None),
        "as15": ("song", "standard", 60)}


def main() -> None:
    voices = local_engines.kokoro_voices()
    machine = recommend.Machine.from_preset(PC)
    plan = recommend.recommend(machine, [u["id"] for u in catalog.load()["use_cases"]], country=COUNTRY, commercial=True, priority="balanced")
    plan = json.loads(json.dumps(plan, default=lambda o: o.__dict__))
    tested: dict[str, dict] = {}
    for r in catalog.gpu_memory()["runs"]:
        if r["limit_gb"] == 12 and r["result"] == "ok" and r["job"] in RUNS:
            mode, quality, length = RUNS[r["job"]]
            tested.setdefault(r["model"], {})[mode] = {"ok": True, "secs": r["took_s"], "quality": quality, "duration": length}
    # two jobs that were timed in the studio itself on the same PC
    tested["h3-flex"]["t2v"] = {"ok": True, "secs": 162.0, "quality": "draft", "duration": 4}
    tested["wan22-5b-control"]["restyle"] = {"ok": True, "secs": 112.5, "quality": "standard", "duration": 3}
    known = {"plan": plan, "installed": dict.fromkeys(tested, {}), "tested": tested}

    studio._machine = lambda: ({"tier": 2}, machine)
    studio._country = lambda: COUNTRY
    studio._disk_left = lambda m, seen: 0.0 if m["id"] in tested else m["needs"]["disk"]
    studio.catalog.read_state = lambda name, default=None: known.get(name, default)
    studio.engine.free_gb = lambda path: DISK
    studio.comfy.ready_model = lambda ids: next((i for i in ids if i in tested), None)
    cat = studio.get_catalog()
    # visitors have their own computers: say what a model needs, never "yours has 12 GB"
    cat["memory"]["card"] = "a 12 GB NVIDIA card"
    for tool in cat["tools"].values():
        for o in tool["options"]:
            if o.get("why_not"):
                o["why_not"] = re.sub(r"^needs (\d+) GB, yours has .*", r"needs a \1 GB card", o["why_not"])
    state = {"version": studio.__version__, "engine": {"installed": True, "running": False}, "plan": {}, "installed": {}, "tested": {}, "keys": {},
             "machine": {"name": "12 GB card", "runtime": machine.runtime, "vram_gb": machine.vram, "ram_gb": machine.ram, "tier": 2, "notes": [], "alert": None},
             "paid": {}, "kaggle": {"configured": False}, "writer": {"local": False}, "disk_free": DISK, "downloads": {}, "country": COUNTRY,
             "helpers": {"voices": ["kokoro", "voxcpm2"], "character": "flux3-klein", "film": True, "music": "ace-music-flash"}}
    ideas = {tool: [{"title": t, "prompt": p} for t, p in pool] for tool, pool in prompts.IDEAS.items()}
    data = {"state": state, "catalog": cat, "ideas": ideas, "voices": {"kokoro": voices, "gemini": []}}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size // 1024} KB, {sum(len(t['options']) for t in cat['tools'].values())} models")


if __name__ == "__main__":
    main()
