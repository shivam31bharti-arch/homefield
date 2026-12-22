# pyright: reportMissingImports=false
# (runs in its own environment: the voice engine venv or the Mac image engine, not Homefield's)
"""Apple Silicon image worker (MLX via mflux). Runs inside engines/mlx.

  python mac_image_worker.py --prompt "..." --width 768 --height 768 --seed 42 --steps 9 --quantize 4 --out out.png

Prints one JSON line: {"ok": true, "out": "..."}
"""
from __future__ import annotations

import argparse
import json
import sys
import time


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="z-image-turbo")
    ap.add_argument("--prompt", default="")
    ap.add_argument("--prefetch", action="store_true", help="only download the model")
    ap.add_argument("--width", type=int, default=768)
    ap.add_argument("--height", type=int, default=768)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--steps", type=int, default=9)
    ap.add_argument("--quantize", type=int, default=4)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    t0 = time.time()
    try:
        if a.model != "z-image-turbo":
            raise ValueError(f"Model {a.model} is not set up for Mac yet")
        from mflux.models.z_image import ZImageTurbo
        model = ZImageTurbo(quantize=a.quantize)
        if a.prefetch:
            print(json.dumps({"ok": True, "out": "", "took": round(time.time() - t0, 1)}), flush=True)
            return 0
        image = model.generate_image(prompt=a.prompt, seed=a.seed, num_inference_steps=a.steps,
                                     width=a.width, height=a.height)
        image.save(a.out)
        res = {"ok": True, "out": a.out, "took": round(time.time() - t0, 1)}
    except Exception as e:
        res = {"ok": False, "error": f"{type(e).__name__}: {e}"}
    print(json.dumps(res), flush=True)
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
