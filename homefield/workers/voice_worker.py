# pyright: reportMissingImports=false
# (runs in its own environment: the voice engine venv or the Mac image engine, not Homefield's)
"""Voice worker. Runs inside engines/voice (its own Python env), called by Homefield.

  python voice_worker.py kokoro  --models DIR --text "..." --voice af_heart --speed 1.0 --out out.wav
  python voice_worker.py voxcpm  --models DIR --text "..." [--reference ref.wav] --out out.wav
  python voice_worker.py voices  --models DIR            (list Kokoro voices as JSON)

Prints one JSON line at the end: {"ok": true, "out": "...", "seconds": 3.2}
"""
from __future__ import annotations

import argparse
import json
import re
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


# The first letter of a Kokoro voice is its language: the words have to be pronounced in it.
LANG = {"a": "en-us", "b": "en-gb", "e": "es", "f": "fr-fr", "h": "hi", "i": "it", "j": "ja", "p": "pt-br", "z": "cmn"}


def sounds(k, text: str, lang: str) -> str:
    """The text as the sounds Kokoro reads. Without the pronouncer's marks for a word from another language, "(en)" or "(hi)",
    which it read out as letters, and with one sign for "ch", "j", "ts" and "dz", the way Kokoro learned them outside English."""
    ph = k.tokenizer.phonemize(text.replace("।", "."), lang)      # the Hindi full stop, else there is no pause
    ph = re.sub(r"\((?:[a-z]{2,3})(?:-[a-z]{2,8})*\)", "", ph)
    if not lang.startswith("en"):
        for two, one in (("tʃ", "ʧ"), ("dʒ", "ʤ"), ("ts", "ʦ"), ("dz", "ʣ")):
            ph = ph.replace(two, one)
    return re.sub(r" {2,}", " ", ph).strip()


def kokoro(args) -> dict:
    from kokoro_onnx import Kokoro
    d = Path(args.models) / "kokoro"
    k = Kokoro(str(d / "kokoro-v1.0.onnx"), str(d / "voices-v1.0.bin"))
    lang = args.lang or LANG.get(args.voice[:1], "en-us")
    samples, sr = k.create(sounds(k, args.text, lang), voice=args.voice, speed=float(args.speed), is_phonemes=True)
    write_wav(Path(args.out), samples, sr)
    return {"seconds": round(len(samples) / sr, 2)}


def voices(args) -> dict:
    from kokoro_onnx import Kokoro
    d = Path(args.models) / "kokoro"
    k = Kokoro(str(d / "kokoro-v1.0.onnx"), str(d / "voices-v1.0.bin"))
    return {"voices": sorted(k.get_voices())}


def _fp16_if_no_bf16(model_dir: Path) -> None:
    """GPUs without bf16 (Kaggle T4, GTX 16xx, RTX 20xx) need VoxCPM2 in float16 (research 07 §2.9)."""
    # Ask nvidia-smi, not torch: a torch import that fails inside this try would leave a half-loaded
    # torch behind and break VoxCPM's own import later with a confusing error.
    import subprocess
    try:
        out = subprocess.run(["nvidia-smi", "--query-gpu=compute_cap", "--format=csv,noheader"],
                             capture_output=True, text=True, timeout=20).stdout.split()
        cap = float(out[0])
    except (OSError, subprocess.SubprocessError, IndexError, ValueError):
        return                                   # no NVIDIA GPU (Mac/CPU/AMD): leave the config alone
    if cap >= 8.0:                               # bf16 needs compute capability 8.0+ (RTX 30xx and newer)
        return
    try:
        cfg_path = model_dir / "config.json"
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
        if cfg.get("dtype") not in (None, "float16"):
            cfg["dtype"] = "float16"
            cfg_path.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    except Exception as e:  # noqa: BLE001
        print(f"note: could not switch VoxCPM2 to float16 ({e})", flush=True)


def voxcpm(args) -> dict:
    import soundfile as sf
    from voxcpm import VoxCPM
    model_dir = Path(args.models) / "VoxCPM2"
    _fp16_if_no_bf16(model_dir)
    model = VoxCPM.from_pretrained(str(model_dir), load_denoiser=False)
    kw = {"text": args.text, "cfg_value": 2.0, "inference_timesteps": 10}
    if args.reference:
        kw["reference_wav_path"] = args.reference
        if args.reference_text:
            kw["prompt_wav_path"] = args.reference
            kw["prompt_text"] = args.reference_text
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
    ap.add_argument("--reference-text", default=None)
    ap.add_argument("--out", default="out.wav")
    a = ap.parse_args()
    t0 = time.time()
    try:
        res = {"kokoro": kokoro, "voxcpm": voxcpm, "voices": voices}[a.engine](a)
        res.update({"ok": True, "out": a.out, "took": round(time.time() - t0, 1)})
    except Exception as e:  # report cleanly to the caller
        import traceback
        # keep the last frames so a failure on Kaggle or a viewer's PC shows where it broke
        res = {"ok": False, "error": f"{type(e).__name__}: {e}",
               "trace": traceback.format_exc()[-1500:]}
    print(json.dumps(res), flush=True)
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
