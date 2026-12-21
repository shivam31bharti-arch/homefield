"""`homefield test`: run one short, small generation per model so every model is proven on THIS PC.
Results go to state/tested.json and show as "✓ tested" in the studio."""
from __future__ import annotations

import time
from pathlib import Path

from . import DATA, catalog, comfy, local_engines
from .engine import say

SAMPLES = DATA / "samples"


def _sample_image() -> Path:
    p = SAMPLES / "sample.png"
    if p.exists():
        return p
    SAMPLES.mkdir(parents=True, exist_ok=True)
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (768, 768), (232, 226, 214))
    d = ImageDraw.Draw(img)
    d.ellipse((234, 120, 534, 420), fill=(205, 160, 130))           # head
    d.rectangle((214, 430, 554, 768), fill=(60, 90, 160))            # shirt
    d.ellipse((300, 230, 330, 260), fill=(40, 30, 30))
    d.ellipse((438, 230, 468, 260), fill=(40, 30, 30))
    d.arc((330, 290, 438, 360), 20, 160, fill=(120, 50, 50), width=6)
    img.save(p)
    return p


def _sample_video() -> Path:
    p = SAMPLES / "sample.mp4"
    if p.exists():
        return p
    SAMPLES.mkdir(parents=True, exist_ok=True)
    code = (
        "import av, numpy as np, sys\n"
        "c=av.open(sys.argv[1],'w'); s=c.add_stream('libx264',rate=12); s.width=256; s.height=256; s.pix_fmt='yuv420p'\n"
        "for i in range(12):\n"
        "    img=np.full((256,256,3),(30,30,50),np.uint8); x=20+i*16; img[90:160,x:x+45]=(240,170,60)\n"
        "    [c.mux(pk) for pk in s.encode(av.VideoFrame.from_ndarray(img,format='rgb24'))]\n"
        "[c.mux(pk) for pk in s.encode()]; c.close()\n")
    import subprocess
    subprocess.run([str(comfy.comfy_python()), "-c", code, str(p)], check=True, capture_output=True)
    return p


def _resolve(value, key):
    if value == "@sample_image":
        return _sample_image()
    if value == "@sample_video":
        return _sample_video()
    return value


def run(model_ids: list[str]) -> dict:
    if not model_ids:
        say("Nothing to test. Run `homefield recommend` first, or name models: homefield test z-image-turbo")
        return {}
    tested = catalog.read_state("tested", {}) or {}
    prof = catalog.read_state("profile", {}) or {}
    results = {}
    from .recommend import Machine, check_fit
    machine = Machine.from_profile(prof) if prof else None
    for mid in model_ids:
        m = catalog.model(mid)
        fits, _, why = check_fit(m, machine, None, False) if machine else (True, [], None)
        if not fits:
            say(f"- {m['name']}: skipped, it doesn't fit this computer ({why}). Use it on Kaggle or pick a lighter model.")
            continue
        mode_name, mode = next(iter(m["modes"].items()))
        test = dict(mode.get("test") or {})
        if not test:
            say(f"- {m['name']}: no test defined, skipping")
            continue
        files = {k: _resolve(v, k) for k, v in test.items() if isinstance(v, str) and v.startswith("@")}
        params = {k: v for k, v in test.items() if k not in files}
        params.setdefault("quality", "draft")
        job_dir = DATA / "jobs" / f"test-{mid}-{int(time.time())}"
        say(f"\n== Testing {m['name']} ({mode_name}) ==")
        t0 = time.time()
        try:
            if m.get("engine") in ("kokoro", "voxcpm"):
                outs = local_engines.voice_job(mid, params, files, job_dir)
            elif prof.get("runtime") == "mps" and (m.get("mac") or {}).get("engine") == "mflux":
                outs = local_engines.mac_image_job(mid, params, job_dir)
            else:
                last = [0.0]

                def on_event(ev):
                    if ev.get("type") == "progress" and time.time() - last[0] > 10:
                        say(f"   step {ev.get('completed')}/{ev.get('total')}")
                        last[0] = time.time()
                outs = comfy.run_job(mid, mode_name, params, files, job_dir, on_event)
            secs = round(time.time() - t0, 1)
            if not outs:
                raise RuntimeError("no output file")
            say(f"   ✓ worked in {secs}s → {outs[0]}")
            tested.setdefault(mid, {})[mode_name] = {"ok": True, "secs": secs, "at": time.time(), "output": str(outs[0])}
            results[mid] = {"ok": True, "secs": secs}
        except Exception as e:
            say(f"   ✗ failed: {e}")
            tested.setdefault(mid, {})[mode_name] = {"ok": False, "error": str(e)[:1000], "at": time.time()}
            results[mid] = {"ok": False, "error": str(e)}
        catalog.write_state("tested", tested)
    ok = sum(1 for r in results.values() if r["ok"])
    say(f"\nTests: {ok}/{len(results)} passed.")
    if ok < len(results):
        say("For failures, run `homefield doctor` or ask the agent: /fix")
    return results
