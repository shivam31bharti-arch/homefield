"""Join shots into one film. Runs with ComfyUI's Python (PyAV, NumPy, Pillow); no graphics card needed.

    python film_worker.py film.json

film.json: {out, width, height, fps, fade (seconds, 0 = hard cuts), shots: [{path, kind: video|image, secs}], own_sound, voice, music}
Prints "done/total" pictures while it works and one JSON line at the end.
"""
import json
import math
import sys
import traceback

import av
import numpy as np
from av.video.reformatter import Colorspace, Interpolation
from PIL import Image, ImageFilter, ImageOps

RATE = 48000            # sound samples a second
CROP = 1.4              # a shot up to this much wider or taller than the film fills it; others keep their shape on a blurred backdrop
VOICE_AT = 0.4          # seconds before the voice starts


# ---------------------------------------------------------------- pictures

def fit(w: int, h: int, W: int, H: int) -> tuple[bool, float]:
    """(fills the film?, scale)"""
    off = (w / h) / (W / H)
    fills = max(off, 1 / off) <= CROP
    return fills, (max if fills else min)(W / w, H / h)


def placed(frame, W: int, H: int) -> np.ndarray:
    """One picture of a clip in the film's size."""
    turn = (int(getattr(frame, "rotation", 0) or 0) // 90) % 4
    w, h = (frame.height, frame.width) if turn % 2 else (frame.width, frame.height)
    fills, k = fit(w, h, W, H)
    nw, nh = max(2, round(w * k)), max(2, round(h * k))

    def scaled(a: int, b: int) -> np.ndarray:
        a, b = (b, a) if turn % 2 else (a, b)
        return np.rot90(frame.reformat(width=a, height=b, format="rgb24", interpolation=Interpolation.BICUBIC).to_ndarray(), turn)
    img = scaled(nw, nh)
    if fills:
        x, y = (nw - W) // 2, (nh - H) // 2
        return np.ascontiguousarray(img[y:y + H, x:x + W])
    back = backdrop(Image.fromarray(np.ascontiguousarray(scaled(max(8, w * 90 // h), 90))), W, H)
    out = np.array(back)
    x, y = (W - nw) // 2, (H - nh) // 2
    out[y:y + nh, x:x + nw] = img[:H, :W]
    return out


def backdrop(small: Image.Image, W: int, H: int) -> Image.Image:
    """The shot itself, blurred and dark, behind a shot of another shape."""
    b = ImageOps.fit(small, (max(8, W // 16), max(8, H // 16))).filter(ImageFilter.GaussianBlur(4)).resize((W, H), Image.BICUBIC)
    return b.point(lambda v: v * 0.42)


def clip(path: str, count: int, fps: int, W: int, H: int):
    """`count` pictures at `fps` a second. A clip that ends early holds its last picture."""
    last, made = None, 0
    with av.open(path) as c:
        s = c.streams.video[0]
        s.thread_type = "AUTO"
        rate, start = float(s.average_rate or fps), None
        for i, f in enumerate(c.decode(s)):
            at = f.time if f.time is not None else i / rate
            start = at if start is None else start
            while last is not None and made < count and made / fps < at - start - 1e-4:
                yield last
                made += 1
            if made >= count:
                return
            if (at - start + 1 / rate) * fps > made:       # skip the work for pictures that are never on screen
                last = placed(f, W, H)
    while made < count:
        yield last
        made += 1


def still(path: str, count: int, W: int, H: int, inwards: bool):
    """A picture with a slow zoom, so it doesn't look frozen."""
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        fills, k = fit(*im.size, W, H)
        big = 1.25                                        # room to zoom without getting soft
        if fills:
            im = ImageOps.fit(im, (round(W * big), round(H * big)), Image.LANCZOS)
        else:
            back = backdrop(im.resize((max(8, im.width * 90 // im.height), 90)), round(W * big), round(H * big))
            fore = im.resize((max(2, round(im.width * k * big * 0.96)), max(2, round(im.height * k * big * 0.96))), Image.LANCZOS)
            back.paste(fore, ((back.width - fore.width) // 2, (back.height - fore.height) // 2))
            im = back
    most = min(0.09, 0.02 * count / 24)                   # how far it zooms: slowly, whatever the length
    for i in range(count):
        t = i / max(count - 1, 1)
        z = 1 + most * (t if inwards else 1 - t)
        w, h = im.width / z, im.height / z
        x, y = (im.width - w) / 2, (im.height - h) / 2
        yield np.asarray(im.resize((W, H), Image.BICUBIC, box=(x, y, x + w, y + h)))


def film(shots: list[dict], counts: list[int], fade: int, fps: int, W: int, H: int, hold: int):
    """All pictures in order. `fade` pictures of two shots overlap; `hold` more of the last one while the voice finishes."""
    tail: list[np.ndarray] = []
    img = None
    for i, (s, n) in enumerate(zip(shots, counts, strict=True)):
        frames = clip(s["path"], n, fps, W, H) if s["kind"] == "video" else still(s["path"], n, W, H, i % 2 == 0)
        for j, old in enumerate(tail):
            t = (j + 1) / (len(tail) + 1)
            yield (old * (1 - t) + next(frames) * t + 0.5).astype(np.uint8)
        over = fade if i < len(shots) - 1 else 0
        for _ in range(n - len(tail) - over):
            img = next(frames)
            yield img
        tail = [next(frames) for _ in range(over)]
        frames.close()
    for _ in range(hold):
        yield img


# ---------------------------------------------------------------- sound

def sound(path: str, most: float) -> np.ndarray | None:
    """The sound of a file as two channels, at most `most` seconds. None when it has none."""
    parts, have = [], 0
    with av.open(path) as c:
        if not c.streams.audio:
            return None
        change = av.AudioResampler(format="fltp", layout="stereo", rate=RATE)
        for f in c.decode(c.streams.audio[0]):
            for r in change.resample(f):
                parts.append(r.to_ndarray())
                have += parts[-1].shape[1]
            if have > most * RATE:
                break
        else:
            parts += [r.to_ndarray() for r in change.resample(None)]
    return np.concatenate(parts, axis=1)[:, :int(most * RATE)] if parts else None


def level(x: np.ndarray, want_db: float) -> np.ndarray:
    """Bring speech or music to an even loudness, measured where there is sound."""
    block = RATE // 10
    n = x.shape[1] // block
    if not n:
        return x
    power = (x[:, :n * block].reshape(2, n, block) ** 2).mean(axis=(0, 2))
    loud = power[power > max(power.max() * 0.01, 1e-8)]
    if not len(loud):
        return x
    return x * min(10 ** (want_db / 20) / math.sqrt(loud.mean()), 12)


def ramp(x: np.ndarray, first: float, last: float) -> np.ndarray:
    """Fade in and out, in seconds."""
    x = x.copy()
    a, b = min(int(first * RATE), x.shape[1]), min(int(last * RATE), x.shape[1])
    if a:
        x[:, :a] *= np.linspace(0, 1, a, dtype=np.float32)
    if b:
        x[:, -b:] *= np.linspace(1, 0, b, dtype=np.float32)
    return x


def mix(spec: dict, counts: list[int], fade: int, total: int) -> np.ndarray | None:
    fps, N = spec["fps"], round(total / spec["fps"] * RATE)
    out, any_sound = np.zeros((2, N), dtype=np.float32), False
    voice = sound(spec["voice"], N / RATE) if spec.get("voice") else None
    under = np.ones(N, dtype=np.float32)          # 1 = nobody speaks, 0 = somebody does
    if voice is not None:
        any_sound = True
        voice = level(voice, -19)
        at = int(VOICE_AT * RATE)
        voice = voice[:, :N - at]
        block = RATE // 20
        n = math.ceil(voice.shape[1] / block)
        loud = np.sqrt((np.pad(voice, ((0, 0), (0, n * block - voice.shape[1]))).reshape(2, n, block) ** 2).mean(axis=(0, 2))) > 0.012
        wide = np.convolve(loud, np.ones(13), "same") > 0            # stay low in short breaks between words
        soft = np.convolve(np.pad(wide.astype(np.float32), 6, "edge"), np.ones(13) / 13, "valid")
        speaks = np.interp(np.arange(voice.shape[1]) / block, np.arange(n) + 0.5, soft).astype(np.float32)
        under[at:at + len(speaks)] -= speaks[:N - at]
        out[:, at:at + voice.shape[1]] += voice
    if spec.get("own_sound"):
        start = 0
        for i, (s, n) in enumerate(zip(spec["shots"], counts, strict=True)):
            x = sound(s["path"], n / fps) if s["kind"] == "video" else None
            if x is not None and x.shape[1] > RATE // 10:
                any_sound = True
                edge = fade / fps if fade else 0.02
                x = ramp(x, edge if i else 0.02, edge if i < len(counts) - 1 else 0.3)
                at = round(start / fps * RATE)
                x = x[:, :N - at]
                out[:, at:at + x.shape[1]] += x * (0.8 if spec.get("music") else 1.0) * (0.25 + 0.75 * under[at:at + x.shape[1]])
            start += n - fade
    if spec.get("music") and (m := sound(spec["music"], N / RATE)) is not None:
        any_sound = True
        m = level(m, -21)
        while m.shape[1] < N:                 # shorter than the film: once more, the two ends melted together
            lap = min(RATE, m.shape[1] // 4)
            a, b = ramp(m, 0, lap / RATE), ramp(m, lap / RATE, 0)
            joined = np.zeros((2, 2 * m.shape[1] - lap), dtype=np.float32)
            joined[:, :a.shape[1]] += a
            joined[:, -b.shape[1]:] += b
            m = joined
        out += ramp(m[:, :N], 0.4, min(2.5, N / RATE / 4)) * (0.32 + 0.68 * under)
    if not any_sound:
        return None
    over = np.abs(out) > 0.8                  # soft ceiling: louder peaks are bent, not cut
    out[over] = np.sign(out[over]) * (0.8 + 0.18 * np.tanh((np.abs(out[over]) - 0.8) / 0.18))
    return out


# ---------------------------------------------------------------- the file

def main(spec: dict) -> dict:
    W, H, fps, shots = spec["width"], spec["height"], spec["fps"], spec["shots"]
    counts = [max(2, round(s["secs"] * fps)) for s in shots]
    fade = round(spec.get("fade", 0) * fps) if len(shots) > 1 else 0
    fade = min(fade, min(counts) // 3)
    shown = sum(counts) - fade * (len(shots) - 1)
    hold = 0
    if spec.get("voice"):
        with av.open(spec["voice"]) as c:
            hold = max(0, math.ceil((float(c.duration or 0) / 1e6 + VOICE_AT + 0.5) * fps) - shown)
    total = shown + hold
    print(f"0/{total}", flush=True)
    audio = mix(spec, counts, fade, total)
    with av.open(spec["out"], "w", options={"movflags": "+faststart"}) as out:
        v = out.add_stream("libx264", rate=fps, options={"crf": "17", "preset": "veryfast"})
        v.width, v.height, v.pix_fmt = W, H, "yuv420p"
        cc = v.codec_context
        cc.colorspace, cc.color_primaries, cc.color_trc, cc.color_range = 1, 1, 1, 1       # BT.709, so every player shows the same colours
        a = out.add_stream("aac", rate=RATE, layout="stereo") if audio is not None else None
        if a:
            a.bit_rate = 192_000
        sent = 0

        def play(until: int) -> None:       # the sound up to here, so that pictures and sound lie next to each other in the file
            nonlocal sent
            while a and sent < until:
                piece = audio[:, sent:min(sent + 1024, until)]
                f = av.AudioFrame.from_ndarray(np.ascontiguousarray(piece), format="fltp", layout="stereo")
                f.sample_rate, f.pts = RATE, sent
                out.mux(a.encode(f))
                sent += piece.shape[1]
        for i, img in enumerate(film(shots, counts, fade, fps, W, H, hold)):
            f = av.VideoFrame.from_ndarray(np.ascontiguousarray(img), format="rgb24").reformat(
                format="yuv420p", dst_colorspace=Colorspace.ITU709)
            f.pts = i
            out.mux(v.encode(f))
            if i % fps == fps - 1:
                play(round((i + 1) / fps * RATE) // 1024 * 1024)
                print(f"{i + 1}/{total}", flush=True)
        if a:
            play(audio.shape[1])
            out.mux(a.encode())
        out.mux(v.encode())
    return {"ok": True, "seconds": round(total / fps, 2)}


if __name__ == "__main__":
    try:
        with open(sys.argv[1], encoding="utf-8") as fh:
            print(json.dumps(main(json.load(fh))), flush=True)
    except Exception as e:  # noqa: BLE001 - the studio shows the short text, its console the rest
        print(json.dumps({"ok": False, "error": f"The film could not be put together: {e}", "trace": traceback.format_exc()}), flush=True)
