"""Prompt help: ideas, "improve my prompt", and "this looks generic, fix it".

Three writers, best first:
  1. NVIDIA's free hosted models, when the user saved a key (the prompt leaves this computer)
  2. a small text model that is already on this computer (the text encoder of an installed image model), when the GPU
     is free
  3. Homefield's own idea lists and phrase book below: always works, needs nothing
"""
from __future__ import annotations

import json
import random
import re
import time

import httpx

from . import catalog, comfy

MAX_OUT = 1800       # characters of one written prompt

# What a good prompt needs, per tool. Written for Homefield.
GUIDE = {
    "image": "a still picture. Name one specific subject, what it is doing, the exact place and time of day, the light "
             "(direction, colour, hardness), the lens or camera angle, materials and textures, and one unexpected detail. "
             "40 to 80 words.",
    "edit": "an instruction to change a photo. Say exactly what changes and what must stay the same (face, pose, framing, "
            "light). 15 to 45 words, one instruction.",
    "video": "one continuous shot of 4 to 8 seconds. Say what moves and how (subject, cloth, water, dust), what the camera "
             "does, the light, and the sounds. One action only, no cuts. 40 to 80 words.",
    "motion": "the character and the place behind them for a motion transfer: looks, clothes, materials, background, light. "
              "Never describe the moves: they come from a video. 25 to 55 words.",
    "lipsync": "a person talking to the camera: how they look, where they are, their mood and small gestures. The spoken "
               "words come from an audio file, so don't write any. 20 to 45 words.",
    "voice": "a short script to be spoken aloud: natural, warm, easy to say, no stage directions. 30 to 70 words.",
    "music": "the style of a music track: genre, tempo in BPM, key instruments, mood, how it builds, mix. A comma-separated "
             "list, 15 to 35 words, no artist names.",
}
I2V_NOTE = ("The first frame is a photo the user already has, which you can't see. Describe only the movement, the camera "
            "and the sound, not how things look.")
ISSUES = {
    "generic": "The last result looked generic and stock-like. Make it specific and memorable: swap vague words for concrete "
               "ones, give it a point of view, unusual light and one surprising but believable detail.",
    "messy": "The last result had wrong or messy details. Make it simpler: one clear subject, fewer objects, a plain "
             "background, no text, a pose that is easy to draw.",
    "flat": "The last result looked flat and lifeless. Add depth: foreground and background layers, directional light, "
            "contrast, atmosphere.",
    "still": "The last clip barely moved. Give the subject one strong clear action, and the camera one clear move, with "
             "things that react (hair, cloth, water, dust).",
    "warped": "The last clip bent or flickered. Ask for slower, simpler movement of one subject, a steady camera and a "
              "simple background.",
    "changed": "The last clip changed the person or thing from the user's photo. Say plainly that it keeps exactly the same face, "
               "shape, clothes and colours in every frame, and ask for one small, simple movement.",
}
RULES = ("You write prompts for AI image, video and audio models. Write in plain English. Keep what the user asked for: "
         "never change the subject, names, numbers or quoted text. Never use the words masterpiece, best quality, 8k, "
         "ultra-realistic, trending. No real people's names, no brands, nothing sexual or violent.")


def messages(action: str, tool: str, prompt: str = "", mode: str | None = None, issue: str | None = None,
             n: int = 5) -> list[dict]:
    guide = GUIDE.get(tool, GUIDE["image"])
    note = f"\n{I2V_NOTE}" if tool == "video" and mode in ("i2v", "flf2v", "camera") else ""
    if action == "ideas":
        topic = f'Every idea must clearly show this topic: "{prompt.strip()}". Change the angle, not the topic.\n' if prompt.strip() else "The user has no topic yet: surprise them.\n"
        mix = "Mix moods, places and styles." if prompt.strip() else "Mix subjects, places and styles from around the world."
        ask = (f"{topic}Give {n} very different ideas for {guide}{note}\n{mix} "
               f'Answer with JSON only, a list with exactly {n} items:\n[{{"title": "2 to 4 English words", "prompt": "the first '
               'full prompt"}, {"title": "2 to 4 English words", "prompt": "a very different full prompt"}, ...]')
    else:
        fix = f"\n{ISSUES[issue]}" if issue in ISSUES else ""
        ask = (f"Rewrite this into a better prompt for {guide}{note}{fix}\nAnswer with the new prompt only: no title, no "
               f"quotes, no explanation.\n\nThe user's prompt:\n{prompt.strip()}")
    return [{"role": "system", "content": RULES}, {"role": "user", "content": ask}]


def _clean(text: str) -> str:
    text = re.sub(r"<think>.*?(</think>|$)", "", text, flags=re.S).strip()
    text = re.sub(r"^```\w*\s*|\s*```$", "", text).strip()
    text = re.sub(r"^(here(?:'s| is)[^:\n]{0,60}:|(?:new |improved |rewritten )?prompt:)\s*", "", text, flags=re.I).strip()
    if len(text) > 1 and text[0] in "\"“" and text[-1] in "\"”":
        text = text[1:-1].strip()
    return text[:MAX_OUT].strip()


def _foreign(text: str) -> bool:
    """Mostly another script? The small local model sometimes slips into Chinese."""
    letters = [c for c in text if c.isalpha()]
    return sum(ord(c) > 0x24F for c in letters) > 0.3 * len(letters)


def _idea(title: str, prompt: str) -> dict:
    title = title.strip()
    if not title or _foreign(title):        # name it after its own first words instead
        title = " ".join(re.sub(r"^(an?|the)\s+", "", prompt, flags=re.I).split()[:4]).strip(" ,.;:")
    return {"title": (title[:1].upper() + title[1:])[:40], "prompt": prompt}


def parse(action: str, text: str) -> list[dict]:
    """The writer's answer as [{title, prompt}]. Raises ValueError when there is nothing usable in it."""
    if action != "ideas":
        out = _clean(text)
        if len(out.split()) < 4 or _foreign(out):
            raise ValueError("The writer gave no usable prompt.")
        return [{"title": "", "prompt": out}]
    text = _clean(text)
    ideas = []
    m = re.search(r"\[.*\]", text, flags=re.S)
    if m:
        try:
            for it in json.loads(m.group(0)):
                if isinstance(it, dict) and str(it.get("prompt") or "").strip():
                    ideas.append(_idea(str(it.get("title") or ""), str(it["prompt"])[:MAX_OUT].strip()))
        except ValueError:
            pass
    if not ideas:       # cut-off or slightly broken JSON: take the complete pairs
        for t, p in re.findall(r'"title"\s*:\s*"([^"]{1,60})"\s*,\s*"prompt"\s*:\s*"((?:[^"\\]|\\.){15,}?)"', text):
            ideas.append(_idea(t, p.replace('\\"', '"').replace("\\n", " ")[:MAX_OUT]))
    ideas = [i for i in ideas if not _foreign(i["prompt"])]
    if not ideas:
        raise ValueError("The writer gave no usable ideas.")
    return ideas[:8]


# --------------------------------------------------------------------------- 2. the text model on this computer

LOCAL_WRITERS = ["qwen_3_4b_fp8_mixed.safetensors", "qwen_3_4b.safetensors", "qwen3vl_4b_int8_convrot.safetensors",
                 "qwen3vl_4b_fp8_scaled.safetensors"]


def local_writer() -> str | None:
    """A text model that is already here (it came with an image model), or None."""
    prof = catalog.read_state("profile", {}) or {}
    vram = float((prof.get("primary_gpu") or {}).get("vram_gb") or 0)
    if prof.get("runtime") not in ("cuda", "rocm") or vram < 5.5 or not comfy.is_installed():
        return None
    folder = comfy.COMFY_DIR / "models" / "text_encoders"
    return next((f for f in LOCAL_WRITERS if (folder / f).exists()), None)


def write_local(msgs: list[dict], max_tokens: int = 700, timeout: float = 120) -> str:
    """Run one short text job on our ComfyUI. Only call this while no other job is running: it shares the GPU."""
    name = local_writer()
    if not name:
        raise RuntimeError("No text model on this computer.")
    comfy.start()
    graph = {
        "1": {"class_type": "CLIPLoader", "inputs": {"clip_name": name, "type": "stable_diffusion", "device": "default"}},
        "2": {"class_type": "TextGenerateV2", "inputs": {
            "clip": ["1", 0], "prompt": msgs[-1]["content"], "max_length": max_tokens,
            "sampling_mode": "on", "sampling_mode.temperature": 0.8, "sampling_mode.top_k": 40,
            "sampling_mode.top_p": 0.95, "sampling_mode.min_p": 0.05, "sampling_mode.repetition_penalty": 1.05,
            "sampling_mode.presence_penalty": 0.0, "sampling_mode.seed": random.randint(1, 2**31),
            "thinking": False, "use_default_template": True, "mtp": "auto", "system_prompt": ["4", 0]}},
        "3": {"class_type": "PreviewAny", "inputs": {"source": ["2", 0]}},
        "4": {"class_type": "PrimitiveStringMultiline", "inputs": {"value": msgs[0]["content"]}},
    }
    r = httpx.post(comfy.url("/prompt"), json={"prompt": graph}, timeout=20)
    if r.status_code != 200:
        raise RuntimeError(f"The engine refused the text job: {r.text[:300]}")
    pid = r.json()["prompt_id"]
    t0 = time.time()
    while time.time() - t0 < timeout:
        h = httpx.get(comfy.url(f"/history/{pid}"), timeout=20).json().get(pid)
        if h:
            out = (h.get("outputs") or {}).get("3") or {}
            text = next((v[0] for v in out.values() if isinstance(v, list) and v and isinstance(v[0], str)), "")
            if not text:
                raise RuntimeError("The text model gave no answer.")
            return text
        time.sleep(0.5)
    httpx.post(comfy.url("/queue"), json={"delete": [pid]}, timeout=10)
    running = httpx.get(comfy.url("/queue"), timeout=10).json().get("queue_running") or []
    if any(len(q) > 1 and q[1] == pid for q in running):      # never stop somebody else's job
        comfy.interrupt()
    raise RuntimeError("The text model took too long.")


# --------------------------------------------------------------------------- 3. Homefield's own lists

IDEAS: dict[str, list[tuple[str, str]]] = {
    "image": [
        ("Flame kitchen", "A chef in a crisp white jacket flips noodles in a towering wall of orange flame in a dark open restaurant "
         "kitchen, steam and sparks frozen mid-air, copper pans glowing behind, shot from hip height on a 35mm lens, polished steel "
         "reflecting the fire, a guest leaning in from the bar"),
        ("Glass orchid", "Macro photo of an orchid blown from clear amber glass, a single drop of ink dissolving inside one petal, "
         "black velvet background, thin rim light from the left tracing every edge, tiny trapped air bubbles, dust floating in the beam"),
        ("Desert observatory", "A lone astronomer in a rust-red coat stands on the roof of a round concrete observatory in the desert, "
         "star trails circling overhead, a warm lamp inside the open dome, long exposure, wide 20mm view, cold blue sand"),
        ("Ceramic sneaker", "A sneaker made entirely of cracked white porcelain with gold repair lines, floating above wet black "
         "slate, hard top light, soft pink reflection underneath, one loose lace turning into real flowers, studio product photo"),
        ("Train window", "Portrait of an older violinist asleep against a rain-streaked train window at dawn, violin case held like a "
         "child, pale green light outside, warm tungsten inside, shallow depth of field, reflections of passing trees across their face"),
        ("Paper city", "A city built from layered cut paper in coral, navy and cream, tiny lit windows, a paper whale swimming between "
         "the towers, soft side light throwing long shadows, visible paper fibres, tilt-shift view from above"),
        ("Ice swimmer", "An open-water swimmer surfaces through a hole in turquoise lake ice, breath steaming, red cap, low sun behind "
         "snow-covered pines, camera right at water level, half the frame underwater, bubbles and cracks in the ice glowing"),
        ("Potter's hands", "Close-up of a potter's wet hands pulling up a tall porcelain vase on a spinning wheel, thin ridges catching "
         "the light, late afternoon sun through dusty panes, clay splashes on a linen apron, 50mm lens, a robin watching from the sill"),
    ],
    "edit": [
        ("Golden hour", "Relight the photo as late golden hour: warm low sun from the left, long soft shadows, a gentle rim of light on "
         "the hair. Keep the face, pose, clothes and framing exactly the same."),
        ("Clean studio", "Replace the background with a seamless warm-grey studio backdrop and soft even light with a natural shadow "
         "under the subject. Keep the subject exactly the same."),
        ("Leather jacket", "Change the top to a worn black leather jacket with a silver zip, folds and light matching the photo. Keep "
         "the face, hair, pose and background the same."),
        ("Snowfall", "Make it winter: fresh snow on every surface, large soft flakes falling, cold blue light, a little breath in the "
         "air. Keep the people and the composition the same."),
        ("Clear the clutter", "Remove the small objects and people in the background and fill the space naturally. Keep the main "
         "subject, the light and the framing the same."),
        ("Clay figure", "Turn the subject into a handmade clay figure with fingerprints in the clay and a miniature set around it. Keep "
         "the pose, the colours of the clothes and the framing."),
    ],
    "video": [
        ("Lighthouse wave", "A huge wave breaks around a red lighthouse in a storm, white spray climbing past the lamp room, gulls thrown "
         "sideways by the wind, the beam sweeping through rain. The camera drifts slowly closer from the sea. Deep roar of water, wind."),
        ("Potter's hands", "Close shot of clay-covered hands pulling up the wall of a spinning bowl, wet clay folding and shining, a drop of "
         "water running down the wrist. The camera arcs slowly to the right in warm window light. Soft hum of the wheel."),
        ("Rooftop runner", "A runner in a yellow windbreaker sprints along a wet rooftop at blue hour and jumps to the next building, jacket "
         "snapping, puddle splashing under the shoes. The camera tracks alongside at the same speed. Fast footsteps, breathing, city hum."),
        ("Tiger in snow", "A tiger walks straight toward the camera through deep snow, powder falling from its whiskers, breath steaming, eyes "
         "locked on the lens. The camera pulls back at walking pace, very low. Crunching snow, a low rumble."),
        ("Coffee explosion", "Extreme slow motion: a coffee cup lands on a dark table and the coffee jumps out in a tall crown, beans tumbling, "
         "steam curling through a hard backlight. Locked camera. A deep thud, then a splash."),
        ("Paper dragon", "A folded paper dragon wakes on a wooden desk, shakes dust from its wings and leaps toward the lamp, its shadow "
         "racing across the wall. The camera follows with a quick tilt up. Rustling paper, a small roar."),
        ("Desert drift", "A dusty rally car slides sideways around a dune at sunset, sand fanning up behind the wheels and glowing orange. "
         "The camera flies low beside it, then rises. Engine howl, sand hitting metal."),
    ],
    "motion": [
        ("Chrome dancer", "A dancer made of liquid chrome with a violet reflection, on a glossy black stage, thin white light tubes behind"),
        ("Knight", "A knight in scratched silver armour with a blue wool cape, in a misty pine forest at dawn, soft side light"),
        ("Clay kid", "A handmade clay character with big round glasses and a yellow raincoat, on a miniature rainy street, warm shop lights"),
        ("Astronaut", "An astronaut in a white suit with orange straps, inside a bright greenhouse full of tall ferns, soft daylight"),
        ("Street style", "A person with silver braids, an oversized cobalt jacket and white trainers, in an empty parking garage at night, "
         "green neon light on wet concrete"),
    ],
    "lipsync": [
        ("Podcast host", "A relaxed podcast host with headphones at a wooden desk, warm lamp behind, small friendly nods, one hand moving as "
         "they speak"),
        ("News desk", "A calm news presenter in a dark green suit at a glass desk, soft blue studio screens behind, steady eye contact"),
        ("Workshop", "A craftsperson in a leather apron in a sunny workshop, tools on the wall behind, smiling while explaining"),
        ("Outdoors", "A hiker on a windy hilltop at golden hour, hair moving a little, talking to the camera with excitement"),
    ],
    "voice": [
        ("Channel intro", "Hey, welcome back! Today I'm going to show you something I wish I had known a year ago. It's free, it runs on your own "
         "computer, and it takes about ten minutes. Ready? Let's build it together."),
        ("Bedtime story", "Far above the sleeping town, a small cloud had lost its way. It asked the moon, it asked the owls, and it even asked "
         "the last train home. In the end it was the wind who whispered: just drift, little one. You are nearly there."),
        ("Product promo", "You know that drawer full of tangled cables? This is the end of it. One small dock, one cable, everything charged by "
         "morning. Simple. Quiet. Done."),
        ("Nature film", "At first light, the river looks empty. But wait. Beneath the mist, an otter is teaching her pup to hunt. It will take "
         "forty tries before he catches his first fish. This is try number thirty-nine."),
    ],
    "music": [
        ("Night drive", "Synthwave, 104 BPM, pulsing analog bass, gated drums, wide shimmering pads, lonely lead melody, builds to a bright "
         "final chorus, warm tape mix"),
        ("Morning coffee", "Lo-fi hip hop, 76 BPM, dusty upright piano, brushed drums, soft vinyl crackle, muted trumpet, cosy and unhurried"),
        ("Hero trailer", "Epic orchestral trailer, 90 BPM, low brass, driving taiko drums, rising strings, choir on the last hit, huge and "
         "determined, wide cinema mix"),
        ("Island summer", "Afro house, 118 BPM, warm marimba hook, deep round bass, shakers and congas, airy vocal chops, sunny and hypnotic"),
        ("Rainy waltz", "Slow jazz waltz, 84 BPM, felt piano, double bass, brushed snare, clarinet melody, bittersweet, close and intimate mix"),
    ],
}

BOOST: dict[str, dict[str, list[str]]] = {
    "image": {
        "light": ["hard low sun from the left with long shadows", "a single warm lamp against deep blue dusk",
                  "soft window light through dusty glass", "cold overcast light with one warm reflection",
                  "thin rim light tracing the edges against a dark background"],
        "camera": ["shot from knee height on a 28mm lens", "close on an 85mm lens with a shallow depth of field",
                   "seen from above, neatly composed", "framed through something blurred in the foreground"],
        "detail": ["fine dust floating in the light", "worn edges and visible texture on every surface",
                   "one small surprising detail in the background", "tiny water drops catching the light"],
    },
    "video": {
        "move": ["The subject makes one strong, clear movement from start to end", "Hair, cloth and dust react to every movement",
                 "Small things in the background keep moving: leaves, steam, passing light"],
        "camera": ["The camera glides slowly closer", "The camera tracks alongside at the same speed",
                   "The camera arcs slowly around the subject", "The camera starts low and rises"],
        "light": ["Low warm sun with long shadows", "Blue dusk with one warm light source", "Soft haze that shows the beams of light"],
    },
}
CALM = {"messy": "One clear subject, simple plain background, few objects, natural hands, no text.",
        "warped": "Slow, simple movement of one subject. Steady camera. Simple background that stays the same.",
        "changed": "The person or thing from the photo keeps exactly the same face, shape, clothes and colours in every frame."}


def boost(tool: str, prompt: str, issue: str | None = None) -> str:
    """A stronger version of the user's own words from Homefield's phrase book (no AI needed)."""
    base = prompt.strip().rstrip(".,; ")
    if issue in CALM:
        return f"{base}. {CALM[issue]}"
    book = BOOST.get(tool)
    if not book:
        return base
    parts = [random.choice(v) for v in book.values()]
    return f"{base}. {'. '.join(parts)}." if tool == "video" else f"{base}, {', '.join(parts)}"


def builtin(action: str, tool: str, prompt: str, issue: str | None, n: int = 5) -> list[dict]:
    if action == "ideas":
        pool = IDEAS.get(tool, IDEAS["image"])
        return [{"title": t, "prompt": p} for t, p in random.sample(pool, min(n, len(pool)))]
    return [{"title": "", "prompt": boost(tool, prompt, issue)}]
