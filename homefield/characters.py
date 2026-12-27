"""Saved characters: a photo and a name, kept in data/characters/<id>/ on this computer. New pictures and videos start from the photo:
a photo editor draws the character in the new scene, so the face comes from the photo and not from a description."""
from __future__ import annotations

import json
import re
import secrets
import shutil
import time
from pathlib import Path

from PIL import Image, ImageOps

from . import DATA, catalog, comfy

FOLDER = DATA / "characters"
PHOTO = "photo.jpg"
BIGGEST = 2048          # pixels on the long side: the photo editors work far below this
MOST = 60               # characters; the list is a small window, not a photo library
EDITORS = ["flux3-klein", "flux2-klein-4b"]      # the first one that is downloaded and fits draws the character
SCENE = ("A new picture: {prompt}\nThe person or character in it is {name} from the input picture, with the same face, age, skin, hair and body. "
         "Pose, framing, light and background are new and follow the description above, not the input picture.")


def folder(cid: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{16}", str(cid)):
        raise ValueError("This character is not saved here.")
    return FOLDER / cid


def get(cid: str) -> dict:
    f = folder(cid) / "character.json"
    try:
        c = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise ValueError("This saved character is gone. Pick another one.") from None
    return {**c, "url": f"/characters/{cid}/{PHOTO}"}


def everyone() -> list[dict]:
    out = []
    for f in FOLDER.glob("*/character.json"):
        try:
            out.append(get(f.parent.name))
        except ValueError:
            continue
    return sorted(out, key=lambda c: c.get("created", 0), reverse=True)


def photo(cid: str) -> Path:
    get(cid)
    p = folder(cid) / PHOTO
    if not p.exists():
        raise ValueError("The photo of this saved character is gone. Save it again.")
    return p


def save(name: str, src: Path) -> dict:
    name = " ".join(name.split())[:40]
    if not name:
        raise ValueError("Give the character a name first.")
    if len(everyone()) >= MOST:
        raise ValueError(f"You have {MOST} saved characters. Remove one first.")
    cid = secrets.token_hex(8)
    d = folder(cid)
    d.mkdir(parents=True)
    try:
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im)
            if "A" in im.getbands():       # a cut-out: on white, not on black
                back = Image.new("RGBA", im.size, "white")
                im = Image.alpha_composite(back, im.convert("RGBA"))
            im = im.convert("RGB")
            im.thumbnail((BIGGEST, BIGGEST))
            im.save(d / PHOTO, quality=95)      # a fresh file: the place and phone details of the original stay out
        c = {"id": cid, "name": name, "created": time.time()}
        (d / "character.json").write_text(json.dumps(c), encoding="utf-8")
    except (OSError, ValueError) as e:
        shutil.rmtree(d, ignore_errors=True)
        raise ValueError("This picture can't be opened. Try another one.") from e
    return get(cid)


def remove(cid: str) -> None:
    d = folder(cid)
    if d.is_dir():
        shutil.rmtree(d, ignore_errors=True)


def editor() -> str:
    m = comfy.ready_model(EDITORS)
    if not m:
        raise ValueError(f"A saved character needs the photo editor {catalog.model(EDITORS[0])['name']}, or {catalog.model(EDITORS[1])['name']} "
                         "on a 6 GB card. Download one on the Models page first.")
    return m


def draw(cid: str, params: dict, job_dir: Path, on_event=None, first_moment: bool = False) -> list[Path]:
    """One new picture of the character, in the shape that was asked for."""
    name, words = get(cid)["name"], (params.get("prompt") or "").strip()
    model = editor()
    size = {"draft": 0.5, "standard": 1.0, "high": 1.5}.get(str(params.get("quality") or "standard"), 1.0)
    canvas = comfy.dims(params.get("aspect") or "1:1", 1.0 if first_moment else size, 16)
    text = SCENE.format(name=name, prompt=words) + (" This is the first moment of a video of that scene." if first_moment else "")
    return comfy.run_job(model, "edit", {"prompt": text, "seed": params.get("seed")}, {"image": photo(cid)}, job_dir, on_event, canvas=canvas)
