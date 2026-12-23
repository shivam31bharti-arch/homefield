"""Basic content rules. Kaggle bans accounts for NSFW content, and nobody should make sexual
content of minors or non-consensual content of real people with Homefield."""
from __future__ import annotations

import re

BLOCK = [r"\bnud(e|ity)\b", r"\bnaked\b", r"\bnsfw\b", r"\bporn", r"\bsex(ual|y)?\b", r"\bexplicit\b", r"\bhentai\b",
         r"\btopless\b", r"\bgenitals?\b", r"\berotic", r"\bfetish", r"\bstrip(ping|tease)\b", r"\blingerie\b"]
MINORS = [r"\bchild(ren)?\b", r"\bkids?\b", r"\bminor\b", r"\bteen(ager)?s?\b", r"\bunderage\b", r"\bschool ?girl\b", r"\bloli\b"]


def check(prompt: str | None, backend: str) -> str | None:
    """Return a reason string if the prompt must be refused, else None."""
    text = (prompt or "").lower()
    sexual = any(re.search(p, text) for p in BLOCK)
    if sexual and any(re.search(p, text) for p in MINORS):
        return "This prompt is blocked."
    if sexual and backend == "nvidia":
        return "NVIDIA's free models refuse adult content, so Homefield won't send this prompt there."
    if sexual and backend == "kaggle":
        return ("Kaggle bans accounts for adult content, so Homefield won't send this prompt to Kaggle. "
                "Change the prompt or run it on your own PC.")
    return None
