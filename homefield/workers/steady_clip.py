"""Copy a clip to a steady number of pictures a second. Runs with ComfyUI's Python (PyAV).

    python -I steady_clip.py in.mp4 out.mp4 24 121        (pictures a second, most pictures)

For models that take the user's clip picture by picture and always play the result at one speed: without this a 60-picture phone
clip came out 2.5 times slower than the original, and a 12-picture one ran out half-way.
"""
import sys

import av
import numpy as np

BIGGEST = 1920      # pixels on the long side: a 4K phone clip would fill the computer's memory, and the models work far below this


def main(src: str, dest: str, fps: int, most: int) -> None:
    made, last, start, out, stream = 0, None, None, None, None

    def write(img) -> None:
        nonlocal made, out, stream
        if out is None:
            out = av.open(dest, "w")
            stream = out.add_stream("libx264", rate=fps, options={"crf": "10", "preset": "veryfast"})
            stream.height, stream.width = img.shape[:2]
            stream.pix_fmt = "yuv420p"
        out.mux(stream.encode(av.VideoFrame.from_ndarray(img, format="rgb24")))
        made += 1

    def picture(f):
        k = min(1, BIGGEST / max(f.width, f.height))
        img = f.to_ndarray(width=round(f.width * k), height=round(f.height * k), format="rgb24")
        img = np.rot90(img, (int(getattr(f, "rotation", 0) or 0) // 90) % 4)       # the way the phone held it
        return np.ascontiguousarray(img[:img.shape[0] // 2 * 2, :img.shape[1] // 2 * 2])

    with av.open(src) as clip:
        s = clip.streams.video[0]
        s.thread_type = "AUTO"
        rate = float(s.average_rate or fps)
        for i, f in enumerate(clip.decode(s)):
            at = f.time if f.time is not None else i / rate
            start = at if start is None else start
            # picture number `made` is due at made / fps: until this one's own time comes, the one before it is on screen
            while last is not None and made < most and made / fps < at - start - 1e-4:
                write(last)
            if made >= most:
                break
            last = picture(f)
        else:
            end = at - start + 1 / rate
            while made < most and (made == 0 or made / fps < end - 1e-4):
                write(last)
    while made < most and made % 4 != 1:      # the video models count in steps of 4 pictures plus one
        write(last)
    out.mux(stream.encode())
    out.close()


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]))
