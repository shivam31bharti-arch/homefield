"""NVIDIA's free hosted models with the user's own key: prompt writing (text) and text-to-image.

The key is only ever sent to NVIDIA. Prompts sent here leave this computer, so the studio says so next to the button.
"""
from __future__ import annotations

import base64
import random
import re
import time
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path

import httpx
import yaml

from ... import ROOT, catalog, settings

CHAT_URL = "https://integrate.api.nvidia.com/v1"
IMAGE_URL = "https://ai.api.nvidia.com/v1/genai"
TRY_SECONDS = 25        # a model that needs longer than this for one short prompt is not usable in a studio
GOOD_SECONDS = 9        # a better model wins over a faster one as long as it answers within this


class NvidiaError(RuntimeError):
    """A message that is safe and useful to show in the studio."""


@lru_cache(maxsize=1)
def menu() -> dict:
    with open(ROOT / "catalog" / "nvidia.yaml", encoding="utf-8") as f:
        return yaml.safe_load(f)


def find(model_id: str) -> dict:
    for it in menu()["image"]:
        if it["id"] == model_id:
            return it
    raise KeyError(f"Unknown NVIDIA model {model_id}")


def configured() -> bool:
    return bool(settings.saved("NVIDIA_API_KEY"))


def info() -> dict:
    """What the studio may show: is a key saved, and which text model won the check."""
    st = catalog.read_state("nvidia", {}) or {}
    return {"configured": configured(), "model": st.get("model") if configured() else None, "name": st.get("name"),
            "secs": st.get("secs"), "checked": st.get("checked"), "tried": st.get("tried", []), "error": st.get("error")}


def _headers() -> dict:
    key = settings.saved("NVIDIA_API_KEY")
    if not key:
        raise NvidiaError("Add your free NVIDIA key in Settings first.")
    return {"Authorization": f"Bearer {key}", "Accept": "application/json"}


def _hide_key(text: str) -> str:
    key = settings.saved("NVIDIA_API_KEY")
    text = text.replace(key, "nvapi-…") if key else text
    return re.sub(r"nvapi-[A-Za-z0-9_\-]{6,}", "nvapi-…", text)


def _explain(r: httpx.Response) -> str:
    if r.status_code in (401, 403):
        return "NVIDIA didn't accept this key. Create a new one at build.nvidia.com and paste it in Settings."
    if r.status_code == 402:
        return "The free credits of this NVIDIA key are used up."
    if r.status_code == 429:
        return "NVIDIA's free limit is reached for the moment. Wait a minute, or run this on your own computer."
    if r.status_code in (404, 410):
        return "NVIDIA doesn't offer this model any more."
    if r.status_code >= 500:
        return "NVIDIA's servers are busy right now. Try again in a minute."
    return _hide_key(f"NVIDIA refused the request ({r.status_code}): {r.text[:300]}")


def _post(url: str, body: dict, timeout: float) -> httpx.Response:
    try:
        return httpx.post(url, headers=_headers(), json=body, timeout=httpx.Timeout(timeout, connect=10))
    except httpx.TimeoutException:
        raise NvidiaError("NVIDIA took too long to answer. Try again in a minute.") from None
    except httpx.HTTPError as e:
        raise NvidiaError(f"Couldn't reach NVIDIA ({type(e).__name__}). Check the internet connection.") from None


# --------------------------------------------------------------------------- text

def _ask(model_id: str, messages: list[dict], timeout: float, max_tokens: int = 1600, temperature: float = 0.8) -> str:
    body = {"model": model_id, "messages": messages, "max_tokens": max_tokens, "temperature": temperature, "top_p": 0.95,
            "stream": False, "chat_template_kwargs": {"enable_thinking": False}}     # answer straight away
    r = _post(f"{CHAT_URL}/chat/completions", body, timeout)
    if r.status_code in (400, 422):       # some models don't know the "no thinking" switch
        body.pop("chat_template_kwargs")
        r = _post(f"{CHAT_URL}/chat/completions", body, timeout)
    if r.status_code != 200:
        raise NvidiaError(_explain(r))
    try:
        text = r.json()["choices"][0]["message"].get("content") or ""
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        raise NvidiaError("NVIDIA sent an answer Homefield couldn't read.") from None
    text = re.sub(r"<think>.*?(</think>|$)", "", text, flags=re.S).strip()
    if not text:
        raise NvidiaError("The model answered with nothing.")
    return text


def _listed() -> set[str]:
    try:
        r = httpx.get(f"{CHAT_URL}/models", headers=_headers(), timeout=15)
    except httpx.HTTPError as e:
        raise NvidiaError(f"Couldn't reach NVIDIA ({type(e).__name__}). Check the internet connection.") from None
    if r.status_code != 200:
        raise NvidiaError(_explain(r))
    try:
        return {m["id"] for m in r.json().get("data", [])}
    except (ValueError, KeyError, TypeError, AttributeError):
        return set()


def pick_model() -> dict:
    """Try the text models NVIDIA offers right now with one small real task; keep the best that answers well and fast."""
    listed = _listed()
    cands = [c for c in menu()["chat"] if not listed or c["id"] in listed]
    task = [{"role": "user", "content": "Write one vivid sentence describing a photo of a lighthouse in a storm. "
                                        "Reply with the sentence only."}]

    def attempt(c: dict) -> dict:
        t0 = time.time()
        try:
            text = _ask(c["id"], task, TRY_SECONDS, max_tokens=400)
            ok = 5 <= len(text.split()) <= 120
            return {**c, "ok": ok, "secs": round(time.time() - t0, 1), "error": None if ok else "gave an unusable answer"}
        except NvidiaError as e:
            return {**c, "ok": False, "secs": round(time.time() - t0, 1), "error": str(e)}

    with ThreadPoolExecutor(max_workers=4) as pool:
        tried = list(pool.map(attempt, cands))
    good = [t for t in tried if t["ok"]]
    best = next((t for t in good if t["secs"] <= GOOD_SECONDS), None) or min(good, key=lambda t: t["secs"], default=None)
    st = {"checked": time.time(), "tried": tried, "model": best and best["id"], "name": best and best["name"],
          "secs": best and best["secs"], "error": None}
    if not best:
        errors = [t["error"] for t in tried if t["error"]]
        st["error"] = max(set(errors), key=errors.count) if errors else "NVIDIA lists none of the text models Homefield knows."
    catalog.write_state("nvidia", st)
    return info()


def forget() -> None:
    catalog.write_state("nvidia", {})


def write(messages: list[dict], max_tokens: int = 1600) -> tuple[str, str]:
    """(answer, model name). Uses the picked model; when it stops answering, picks again once."""
    st = info()
    if not st["model"]:
        st = pick_model()
    if not st["model"]:
        raise NvidiaError(st["error"] or "No NVIDIA text model answered.")
    try:
        return _ask(st["model"], messages, 45, max_tokens), st["name"]
    except NvidiaError as first:
        st = pick_model()
        if not st["model"]:
            raise first
        return _ask(st["model"], messages, 45, max_tokens), st["name"]


# --------------------------------------------------------------------------- images

def image_size(aspect: str, quality: str, sizes: dict) -> tuple[int, int]:
    """The largest allowed width and height for this shape. Draft is smaller where the model allows it."""
    a, b = (float(x) for x in aspect.split(":"))
    step, lo, hi = sizes["multiple"], sizes["min"], sizes["max"]
    pixels = sizes["max_pixels"] * {"draft": 0.55, "standard": 0.8}.get(quality, 1.0)
    best = None
    for w in range(lo, hi + 1, step):
        for h in range(lo, hi + 1, step):
            if w * h > sizes["max_pixels"]:
                continue
            miss = abs((w / h) / (a / b) - 1)                  # the right shape matters most, then the right size
            cost = miss * 4 + abs(w * h - pixels) / pixels
            if best is None or cost < best[0]:
                best = (cost, w, h)
    assert best, "nvidia.yaml: no size fits"
    return best[1], best[2]


def run(job: dict, files: dict[str, Path], job_dir: Path, report) -> list[Path]:
    item = find(job["model"])
    p = job.get("params", {})
    prompt = (p.get("prompt") or "").strip()
    if len(prompt) > item["max_prompt"]:
        raise NvidiaError(f"This model takes up to {item['max_prompt']:,} characters; the prompt has {len(prompt):,}.")
    w, h = image_size(p.get("aspect") or "1:1", p.get("quality") or "standard", item["sizes"])
    seed = p.get("seed")
    seed = random.randint(1, 2**31 - 1) if seed in (None, "", -1) else int(seed) % 2**32
    body = {"prompt": prompt, "width": w, "height": h, "seed": seed, "samples": 1, **item.get("body", {})}
    report(0.2, "NVIDIA is making your picture…")
    url = f"{IMAGE_URL}/{item['path']}"
    r = _post(url, body, 180)
    if r.status_code == 422 and (w, h) != (1024, 1024):      # NVIDIA's docs only promise the square size
        report(0.4, "NVIDIA only offers the square size right now…")
        r = _post(url, {**body, "width": 1024, "height": 1024}, 180)
    if r.status_code != 200:
        raise NvidiaError(_explain(r))
    try:
        art = r.json()["artifacts"][0]
        data = base64.b64decode(art.get("base64") or "")
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        raise NvidiaError("NVIDIA sent an answer Homefield couldn't read.") from None
    if art.get("finishReason") == "CONTENT_FILTERED":
        raise NvidiaError("NVIDIA's content filter stopped this picture. Change the prompt and try again.")
    if art.get("finishReason") == "ERROR" or not data:
        raise NvidiaError("NVIDIA couldn't make this picture. Try again.")
    ext = ".png" if data[:4] == b"\x89PNG" else ".webp" if data[8:12] == b"WEBP" else ".jpg"
    job_dir.mkdir(parents=True, exist_ok=True)
    out = job_dir / f"output_0{ext}"
    out.write_bytes(data)
    return [out]
