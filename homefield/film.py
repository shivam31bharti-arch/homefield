"""Short film: several shots in a row, with one voice over them and music under them. The pieces come from the other tools; joining
them is done by workers/film_worker.py with the video library in ComfyUI's Python (no graphics card needed)."""
from __future__ import annotations

import contextlib
import json
import re
from collections.abc import Callable
from pathlib import Path

from . import catalog, comfy, local_engines, talk

SHOTS = [f"shot{n}" for n in range(1, 13)]
SHAPES = {"16:9": (1280, 720), "9:16": (720, 1280), "1:1": (960, 960)}
LONGEST = 300           # seconds
STILL = 4               # seconds a picture stays
MUSIC = ["ace-music-flash", "ace-step-1.5"]
MAX_SAY = 3000


def is_film(j: dict) -> bool:
    return j.get("tool") == "film"


def check(params: dict, files: dict) -> dict:
    """The film's own rules, before it goes into the queue. Returns tidy params."""
    shots = [files.get(k) for k in SHOTS if files.get(k)]
    if not shots:
        raise ValueError("Add at least one shot first.")
    if odd := [k for k in files if files[k] and k not in (*SHOTS, "music")]:
        raise ValueError(f"A film has no box called '{odd[0]}'.")
    if (params.get("aspect") or "16:9") not in SHAPES:
        raise ValueError("A film is 16:9, 9:16 or 1:1.")
    if (params.get("join") or "cut") not in ("cut", "fade"):
        raise ValueError("'join' must be cut or fade.")
    style = str(params.get("music_style") or "").strip()
    if style and files.get("music"):
        raise ValueError("Choose one: your own music, or music made from words.")
    if style and not comfy.ready_model(MUSIC):
        raise ValueError(f"Music made from words needs {catalog.model(MUSIC[0])['name']}. Download it on the Models page first, or add your own music.")
    say = str(params.get("say") or "").strip()
    if len(say) > MAX_SAY:
        raise ValueError(f"The voice-over is too long ({len(say):,} characters; the limit is {MAX_SAY:,}, about 4 minutes).")
    if say:
        talk.voice_model(params.get("say_voice"))
    return {**params, "aspect": params.get("aspect") or "16:9", "join": params.get("join") or "cut", "say": say, "music_style": style,
            "sound": 0 if str(params.get("sound", 1)) in ("0", "False", "false") else 1}


def run(params: dict, files: dict[str, Path], job_dir: Path, report: Callable, stopped: Callable[[], bool]) -> list[Path]:
    from .server.jobs import kind_of
    jid = job_dir.name
    shots = []
    report(0.02, "Looking at your shots…")
    for n, k in enumerate([k for k in SHOTS if files.get(k)], 1):
        p = files[k]
        if kind_of(p) == "video":
            info = comfy.read_clip(p)
            if not info or info[2] <= 0:
                raise RuntimeError(f"Shot {n} can't be read. Take it out, or add it again.")
            shots.append({"path": str(p), "kind": "video", "secs": round(info[2], 3), "w": info[0], "h": info[1]})
        else:
            shots.append({"path": str(p), "kind": "image", "secs": float(params.get("still") or STILL)})
    total = sum(s["secs"] for s in shots)
    if total > LONGEST:
        raise RuntimeError(f"Your shots are {total / 60:.1f} minutes long together. A film can be up to {LONGEST // 60} minutes: take a shot out.")

    voice = None
    if params.get("say"):
        report(0.05, "Making the voice…")
        voice = talk.make_voice(params["say"], params.get("say_voice"), job_dir / "voice", jid)
        if stopped():
            return []
        needs = (comfy.audio_seconds(voice) or 0) + 1.0
        stills = [s for s in shots if s["kind"] == "image"]
        fades = 0.5 * (len(shots) - 1) if params.get("join") == "fade" else 0
        if needs > total - fades and stills:        # pictures can simply stay longer; a clip can't
            for s in stills:
                s["secs"] += (needs - total + fades) / len(stills)
        total = max(sum(s["secs"] for s in shots) - fades, needs)

    music = files.get("music")
    if params.get("music_style"):
        model = comfy.ready_model(MUSIC)
        m = catalog.model(model)
        lengths = sorted(m.get("durations") or [60])
        secs = next((d for d in lengths if d >= total), lengths[-1])      # shorter than the film: it plays again from the start
        report(0.12, "Making the music…")

        def heard(ev: dict):
            if ev.get("type") == "progress" and ev.get("total"):
                report(0.12 + 0.4 * ev["completed"] / ev["total"], f"Making the music… {round(100 * ev['completed'] / ev['total'])}%")
        made = comfy.run_job(model, next(iter(m["modes"])), {"prompt": params["music_style"], "lyrics": "[instrumental]", "duration": secs},
                             {}, job_dir / f"{jid}-music", heard)
        if stopped():
            return []
        music = made[0] if made else None

    size = SHAPES[params["aspect"]]
    clips = [s for s in shots if s["kind"] == "video"]
    if clips and all(min(s["w"], s["h"]) >= 1000 for s in clips):      # every clip is full HD: keep it
        size = tuple(x * 3 // 2 for x in size)
    out = job_dir / "output_0.mp4"
    spec = {"out": str(out), "width": size[0], "height": size[1], "fps": 24, "fade": 0.5 if params["join"] == "fade" else 0, "shots": shots,
            "own_sound": bool(params.get("sound", 1)), "voice": voice and str(voice), "music": music and str(music)}
    job_dir.mkdir(parents=True, exist_ok=True)
    (job_dir / "film.json").write_text(json.dumps(spec, indent=1), encoding="utf-8")
    lo = 0.55 if params.get("music_style") else 0.2

    def line(text: str):
        if m := re.fullmatch(r"(\d+)/(\d+)", text.strip()):
            done = int(m[1]) / max(int(m[2]), 1)
            report(lo + (0.98 - lo) * done, f"Putting the film together… {round(done * 100)}%")
    report(lo, "Putting the film together…")
    try:
        local_engines.film_job(job_dir / "film.json", line, jid)
    except Exception:        # stopped or failed: no half-written film stays behind
        with contextlib.suppress(OSError):
            out.unlink(missing_ok=True)
        raise
    return [out]
