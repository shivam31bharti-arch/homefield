"""Is this really a picture, a video or a sound? The name of a file says little: a broken or renamed one must be refused while
the user is still looking at the box, not as a failed job half a minute later."""
from __future__ import annotations

import subprocess
from pathlib import Path

from PIL import Image

from .. import comfy

# What the engine itself can open. A phone's HEIC photo renamed to .jpg is none of these.
PICTURES = ("PNG", "JPEG", "WEBP", "BMP", "GIF", "TIFF")
# Reads the first picture, or the first bit of sound, the way the engine will (PyAV lives in ComfyUI's Python)
PROBE = """import av, sys
c = av.open(sys.argv[1])
s = c.streams.video if sys.argv[2] == "video" else c.streams.audio
if not s:
    sys.exit(3)
next(c.decode(s[0]))
"""
STARTS = {".wav": [(0, b"RIFF")], ".flac": [(0, b"fLaC")], ".ogg": [(0, b"OggS")], ".webm": [(0, b"\x1a\x45\xdf\xa3")],
          ".mp3": [(0, b"ID3"), (0, b"\xff\xfb"), (0, b"\xff\xf3"), (0, b"\xff\xf2"), (0, b"\xff\xfa")],
          ".m4a": [(4, b"ftyp")], ".mp4": [(4, b"ftyp")], ".mov": [(4, b"ftyp"), (4, b"moov"), (4, b"mdat"), (4, b"wide"), (4, b"free")]}
NAMES = {"image": "picture", "video": "video", "audio": "sound file"}


def _picture(p: Path) -> str | None:
    try:
        with Image.open(p, formats=PICTURES) as im:
            im.load()          # all of it: half a download opens fine and breaks later
    except Image.DecompressionBombError:
        return "This picture is too big to open. Save a smaller copy, under 170 megapixels, and add that."
    except (OSError, ValueError, SyntaxError, EOFError):
        return "This is not a picture Homefield can open, or the file is damaged. Save it as a JPG or PNG and add that."
    return None


def problem(p: Path, kind: str) -> str | None:
    """A sentence for the user when the file can't be used, None when it is fine."""
    if kind == "image":
        return _picture(p)
    broken = (f"This is not a {NAMES[kind]} Homefield can open, or the file is damaged. "
              + ("Save it as an MP4 and add that." if kind == "video" else "Save it as an MP3 or WAV and add that."))
    if comfy.comfy_python().exists():
        try:
            code = subprocess.run([str(comfy.comfy_python()), "-I", "-c", PROBE, str(p), kind], capture_output=True, timeout=60,
                                  env=comfy.ENV).returncode
        except (OSError, subprocess.SubprocessError):
            return None        # the check itself failed: let the job decide
        if code == 3:
            return "There is no picture in this video, only sound." if kind == "video" else "There is no sound in this file."
        return broken if code else None
    with p.open("rb") as f:    # no engine yet: at least the first bytes must match the name
        head = f.read(16)
    starts = STARTS.get(p.suffix.lower())
    return broken if starts and not any(head[at:at + len(sign)] == sign for at, sign in starts) else None
