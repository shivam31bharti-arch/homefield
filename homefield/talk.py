"""Words in, voice out: the step in front of a talking photo or a film, so nobody has to make the voice on another page first."""
from __future__ import annotations

from pathlib import Path

from . import catalog, local_engines
from .engine import is_here

VOICES = ["kokoro", "voxcpm2"]
FASTEST = 25            # characters a second that no voice reaches: longer than this can't fit, whatever the voice


def voice_model(voice: str | None) -> str:
    """The voice model for this choice. `voice` is a Kokoro voice such as af_heart, or "voxcpm2" for the one that speaks 30 languages."""
    if voice == "voxcpm2":
        if not is_here("voxcpm2"):
            raise ValueError("VoxCPM2 is not downloaded yet. Pick another voice, or download it on the Models page.")
        return "voxcpm2"
    if is_here("kokoro"):
        return "kokoro"
    if is_here("voxcpm2") and not voice:
        return "voxcpm2"
    raise ValueError(f"To say your words, Homefield needs the voice model {catalog.model('kokoro')['name']} (a small download). "
                     "Get it on the Models page first, or add your own voice clip.")


def make_voice(text: str, voice: str | None, folder: Path, job_id: str) -> Path:
    model = voice_model(voice)
    params = {"prompt": text, **({"voice": voice} if model == "kokoro" and voice else {})}
    return local_engines.voice_job(model, params, {}, folder, None, job_id=job_id)[0]


def check_words(text: str, model: dict, quality: str) -> None:
    """Refuse words that can't fit into the longest talking video this card can make, before the voice is made."""
    limit, sizes = catalog.max_work(model), (next(iter(model["modes"].values())).get("size") or {})
    if not limit or quality not in sizes:
        return
    secs = limit / float(sizes[quality])
    if len(text) > secs * FASTEST:
        raise ValueError(f"These words take longer to say than the {int(secs)} seconds this graphics card can do in {quality.title()}. "
                         "Use fewer words" + (", or choose Draft." if quality != "draft" else "."))
