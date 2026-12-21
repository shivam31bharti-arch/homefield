"""Voice worker. Runs inside engines/voice (its own Python env), called by Homefield.

  python voice_worker.py kokoro  --models DIR --text "..." --voice af_heart --speed 1.0 --out out.wav
  python voice_worker.py voxcpm  --models DIR --text "..." [--reference ref.wav] --out out.wav
  python voice_worker.py voices  --models DIR            (list Kokoro voices as JSON)

Prints one JSON line at the end: {"ok": true, "out": "...", "seconds": 3.2}
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import wave
from pathlib import Path


def write_wav(path: Path, samples, sr: int) -> None:
    import numpy as np
    a = np.asarray(samples, dtype="float32").reshape(-1)
    a = np.clip(a, -1.0, 1.0)
    pcm = (a * 32767).astype("<i2").tobytes()
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(sr))
        w.writeframes(pcm)


def kokoro(args) -> dict:
    from kokoro_onnx import Kokoro
    d = Path(args.models) / "kokoro"
    k = Kokoro(str(d / "kokoro-v1.0.onnx"), str(d / "voices-v1.0.bin"))
    lang = args.lang or ("en-gb" if args.voice.startswith("b") else "en-us")
    samples, sr = k.create(args.text, voice=args.voice, speed=float(args.speed), lang=lang)
    write_wav(Path(args.out), samples, sr)
    return {"seconds": round(len(samples) / sr, 2)}


def voices(args) -> dict:
    from kokoro_onnx import Kokoro
    d = Path(args.models) / "kokoro"
    k = Kokoro(str(d / "kokoro-v1.0.onnx"), str(d / "voices-v1.0.bin"))
    return {"voices": sorted(k.get_voices())}


def voxcpm(args) -> dict:
    import soundfile as sf
    from voxcpm import VoxCPM
    model = VoxCPM.from_pretrained(str(Path(args.models) / "VoxCPM2"), load_denoiser=False)
    kw = {"text": args.text, "cfg_value": 2.0, "inference_timesteps": 10}
    if args.reference:
        kw["reference_wav_path"] = args.reference
    wav = model.generate(**kw)
    sr = model.tts_model.sample_rate
    sf.write(args.out, wav, sr)
    return {"seconds": round(len(wav) / sr, 2)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("engine", choices=["kokoro", "voxcpm", "voices"])
    ap.add_argument("--models", required=True)
    ap.add_argument("--text", default="")
    ap.add_argument("--voice", default="af_heart")
    ap.add_argument("--lang", default=None)
    ap.add_argument("--speed", default="1.0")
    ap.add_argument("--reference", default=None)
    ap.add_argument("--out", default="out.wav")
    a = ap.parse_args()
    t0 = time.time()
    try:
        res = {"kokoro": kokoro, "voxcpm": voxcpm, "voices": voices}[a.engine](a)
        res.update({"ok": True, "out": a.out, "took": round(time.time() - t0, 1)})
    except Exception as e:  # report cleanly to the caller
        res = {"ok": False, "error": f"{type(e).__name__}: {e}"}
    print(json.dumps(res), flush=True)
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
