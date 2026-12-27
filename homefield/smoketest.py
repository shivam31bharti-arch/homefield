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


def _sample_audio() -> Path:
    """Three seconds of a humming voice with pauses, like words: enough for a mouth to follow."""
    p = SAMPLES / "sample.wav"
    if p.exists():
        return p
    SAMPLES.mkdir(parents=True, exist_ok=True)
    import math
    import struct
    import wave
    rate = 24000
    with wave.open(str(p), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        for i in range(3 * rate):
            t = i / rate
            loud = max(0.0, math.sin(2 * math.pi * 2.5 * t))        # five "syllables" in two seconds
            tone = sum(math.sin(2 * math.pi * 140 * n * t) / n for n in (1, 2, 3, 5))
            w.writeframesraw(struct.pack("<h", int(9000 * loud * tone / 2)))
    return p


SAMPLE_FILES = {"@sample_image": _sample_image, "@sample_video": _sample_video, "@sample_audio": _sample_audio}


def _resolve(value, key) -> Path:
    if value not in SAMPLE_FILES:
        raise ValueError(f"Unknown test file {value!r} for {key} in catalog/models.yaml (use {', '.join(SAMPLE_FILES)})")
    return SAMPLE_FILES[value]()


def _note(mid: str, mode_name: str, result: dict) -> None:
    """Add one result to state/tested.json. Read again right before: the studio, or a second test, may have added its own meanwhile."""
    tested = catalog.read_state("tested", {}) or {}
    tested.setdefault(mid, {})[mode_name] = {**result, "at": time.time()}
    catalog.write_state("tested", tested)


class PeakMeter:
    """Samples GPU memory (nvidia-smi) and system RAM in use while a test runs."""

    def __init__(self, every: float = 1.0):
        import shutil
        import threading
        self.every = every
        self.smi = shutil.which("nvidia-smi")
        self.vram0 = self.vram_peak = self._vram()
        self.ram0 = self.ram_peak = self._ram()
        self._stop = threading.Event()
        self._t = threading.Thread(target=self._loop, daemon=True)

    def _vram(self) -> float:
        if not self.smi:
            return 0.0
        import subprocess
        try:
            out = subprocess.run([self.smi, "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
                                 capture_output=True, text=True, timeout=5).stdout.split()
            return float(out[0]) / 1024 if out else 0.0
        except Exception:  # noqa: BLE001
            return 0.0

    @staticmethod
    def _ram() -> float:
        try:
            from . import detect
            r = detect.ram_info() if hasattr(detect, "ram_info") else {}
            if r.get("total_gb") and r.get("available_gb") is not None:
                return float(r["total_gb"]) - float(r["available_gb"])
        except Exception:  # noqa: BLE001
            pass
        return 0.0

    def _loop(self):
        while not self._stop.wait(self.every):
            self.vram_peak = max(self.vram_peak, self._vram())
            self.ram_peak = max(self.ram_peak, self._ram())

    def __enter__(self):
        self._t.start()
        return self

    def __exit__(self, *exc):
        self._stop.set()
        self._t.join(timeout=5)

    def summary(self) -> dict:
        return {"vram_peak_gb": round(self.vram_peak, 2), "vram_before_gb": round(self.vram0, 2),
                "ram_peak_used_gb": round(self.ram_peak, 1), "ram_before_used_gb": round(self.ram0, 1)}


def run(model_ids: list[str], all_modes: bool = False) -> dict:
    """The tests, and afterwards the graphics card is free again: an engine that was started for them is stopped."""
    was_running = comfy.is_running()
    try:
        return _run(model_ids, all_modes)
    finally:
        if not was_running:
            comfy.stop()


def _run(model_ids: list[str], all_modes: bool) -> dict:
    if not model_ids:
        say("Nothing to test. Download a model first (homefield download --quick), or name one: homefield test z-image-turbo")
        return {}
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
        modes = [(k, v) for k, v in m["modes"].items() if v.get("test")]
        if not modes:
            say(f"- {m['name']}: no test defined, skipping")
            continue
        if not all_modes:
            modes = modes[:1]
        for mode_name, mode in modes:
            key = mid if len(modes) == 1 else f"{mid}/{mode_name}"
            test = dict(mode.get("test") or {})
            files = {k: _resolve(v, k) for k, v in test.items() if isinstance(v, str) and v.startswith("@")}
            params = {k: v for k, v in test.items() if k not in files}
            params.setdefault("quality", "draft")
            job_dir = DATA / "jobs" / f"test-{mid}-{mode_name}-{int(time.time())}"
            say(f"\n== Testing {m['name']} ({mode_name}) ==")
            t0 = time.time()
            meter = PeakMeter()
            try:
                with meter:
                    if m.get("engine") in ("kokoro", "voxcpm"):
                        outs = local_engines.voice_job(mid, params, files, job_dir)
                    elif prof.get("runtime") == "mps" and (m.get("mac") or {}).get("engine") == "mflux":
                        outs = local_engines.mac_image_job(mid, params, job_dir)
                    else:
                        last = [0.0]

                        def on_event(ev, last=last):   # bind this job's timer (the callback runs inside run_job)
                            if ev.get("type") == "progress" and time.time() - last[0] > 10:
                                say(f"   step {ev.get('completed')}/{ev.get('total')}")
                                last[0] = time.time()
                        outs = comfy.run_job(mid, mode_name, params, files, job_dir, on_event)
                secs = round(time.time() - t0, 1)
                if not outs:
                    raise RuntimeError("no output file")
                peak = meter.summary()
                say(f"   ✓ worked in {secs}s → {outs[0]}")
                say(f"     peak GPU memory {peak['vram_peak_gb']} GB, peak RAM in use {peak['ram_peak_used_gb']} GB")
                _note(mid, mode_name, {"ok": True, "secs": secs, "output": str(outs[0]), "quality": params["quality"],
                                       "duration": params.get("duration"), **peak})
                results[key] = {"ok": True, "secs": secs, **peak}
            except Exception as e:
                say(f"   ✗ failed: {e}")
                _note(mid, mode_name, {"ok": False, "error": str(e)[:1000]})
                results[key] = {"ok": False, "error": str(e)}
    ok = sum(1 for r in results.values() if r["ok"])
    say(f"\nTests: {ok}/{len(results)} passed.")
    if ok < len(results):
        say("For failures, run `homefield doctor` or ask the agent: /fix")
    return results
