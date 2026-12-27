"""Build the GPU memory record from its raw data, so the page, the studio and the catalog always say the same.

Reads   docs/gpu-memory/runs.json      every run we measured (one 12 GB card, also held to 8 and 6 GB)
        docs/gpu-memory/sources.json   what other people report, each with a link whose words were checked
Writes  docs/GPU-MEMORY.md             the page for people
        catalog/gpu-memory.json        the table in the studio
Run: uv run python scripts/gpu_memory_record.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "docs" / "gpu-memory"
CARD, RAM = "NVIDIA GeForce RTX 5070 12 GB", 32
LABELS = {
    "kokoro": "Voice, 8 seconds", "voxcpm2": "Voice, 7 seconds", "birefnet": "Remove a background",
    "zimage": "Picture, Standard", "zimage-high": "Picture, High", "seedvr7": "Enlarge a small picture 4x", "flux2": "Edit a picture",
    "krea2": "Picture, Standard", "flux3-t2i": "Picture, Standard", "flux3-edit": "Edit a picture",
    "krea2-high": "Picture, High", "flux3-high": "Picture, High", "seedvr7-big": "Enlarge a 4 MP picture 4x (62 MP)",
    **{f"up{n}": f"Enlarge a 4 MP picture to {n} MP" for n in (4, 6, 8, 12, 16, 24)},
    "smooth": "Smoother motion, 4 s clip", "ace": "Song, 60 seconds", "camera": "Camera move, 3 s, Standard",
    "wanfast": "Photo to video, 3 s, Standard", "wanfast-5s": "Photo to video, 5 s, Standard",
    "h3flex": "Photo to video with sound, 5 s, Standard", "relay": "Enlarge a 4 s clip 2x", "relay4": "Enlarge a 4 s clip 4x", "ltxavatar": "Talking photo, 8 s, Standard",
    "control": "Motion transfer, 3 s, Standard", "wan5b": "Text to video, 3 s, Standard", "animate2": "Motion transfer, first 3 s of a clip",
    "s3": "Enlarge a small picture 4x", "s3-big": "Enlarge a 4 MP picture", "s3-video": "Enlarge a 4 s clip", "as15": "Song, 60 seconds",
    # the heaviest settings the studio offers on small cards
    "x-flux2": "Edit a 4 MP picture, High", "x-flux3": "Edit a 4 MP picture, High", "x-biref": "Remove a background, 4 MP picture",
    "x-krearef": "Copy a style, High", "x-camera": "Camera move, 5 s, High", "x-h3high": "Photo to video with sound, 4 s, High",
    "x-h3draft": "Photo to video with sound, 8 s, Draft", "x-wanfast": "Text to video, 5 s, High", "x-ace": "Song, 2 minutes",
    "x-vox": "Voice, long text", "x-control": "Motion transfer, 5 s, High", "x-restyle": "Restyle a video, 5 s, High",
    "x-wan5b": "Text to video, 5 s, High", "x-avatar": "Talking photo, 20 s, High (same size as Standard)", "x-s3-video": "Enlarge a 5 s clip",
    "x-av-s12": "Talking photo, 12 s, Standard", "x-av-s15": "Talking photo, 15 s, Standard", "x-av-s30": "Talking photo, 30 s, Standard",
    "x-av-d20": "Talking photo, 20 s, Draft", "x-av-d30": "Talking photo, 30 s, Draft", "x-as15": "Song, 2 minutes",
    **{f"x-{k}-{clip}": f"Enlarge a {clip.split('-')[0]}p clip of {clip.split('-')[1][:-1]} s{times}" for k, times in (("r2", " 2x"), ("r4", " 4x"), ("sv", ""))
       for clip in ("480-10s", "720-5s", "720-10s", "1080-5s")},
}
TALK_MP_SECS = {"ltxavatar": 0.9 * 8, "x-avatar": 0.9 * 20, "x-av-s12": 0.9 * 12, "x-av-s15": 0.9 * 15, "x-av-s30": 0.9 * 30, "x-av-d20": 0.4 * 20, "x-av-d30": 0.4 * 30}
RESULT_MP = {"seedvr7-big": 62, **{f"up{n}": n for n in (4, 6, 8, 12, 16, 24)}}      # size asked for, in megapixels
CLIP_MP_SECS = {f"x-{k}-{clip}": mp_secs for k in ("r2", "r4") for clip, mp_secs in (("480-10s", 4.0), ("720-5s", 4.61), ("720-10s", 9.22), ("1080-5s", 10.37))}
RUNS_OK = ("runs", "runs-with-offload", "peak-measured")


def size(run: dict) -> str:
    out = (run["outputs"] or [{}])[0]
    return "" if out.get("size") in (None, "audio") else out["size"].replace("x", "×")


def switched_off(run: dict, model: dict) -> bool:
    """A size we tried that Homefield never asks for on such a card: it proves the limit, it says nothing about the model."""
    mode = model["modes"].get(run["mode"], {})
    longest = next((row["mp_secs"] for row in mode.get("gpu_limit", model.get("gpu_limit", [])) if run["limit_gb"] < row["below"]), None)
    if longest and (TALK_MP_SECS | CLIP_MP_SECS).get(run["job"], 0) > longest + 0.01:
        return True
    small = mode.get("small_gpu", {})
    rule = small.get("enlarge") if run["limit_gb"] < small.get("below", 0) else None
    rule = rule or mode.get("enlarge")
    return bool(rule and RESULT_MP.get(run["job"], 0) > rule["max_mp"])


def job_off(run: dict, model: dict) -> bool:
    """A job the studio switches off on such a card (`min_vram`) while the rest of the model stays on."""
    return run["limit_gb"] < model["modes"].get(run["mode"], {}).get("min_vram", 0)


def cell(run: dict | None) -> str:
    if not run:
        return "not measured"
    off = ", so Homefield never asks for it" if run["off"] else ", so Homefield switches this job off" if run["job_off"] else ""
    if run["result"] != "ok":
        used = f" ({run['gpu_peak_gb']:.1f} GB)" if run["result"] == "over the limit" else ""
        return f"**{run['result']}**{used}{off}"
    gpu = "no GPU used" if run["gpu_peak_gb"] < 0.1 else f"{run['gpu_peak_gb']:.1f} GB"
    return f"{gpu}, {run['took_s']:.0f} s"


def real_card(fact: dict) -> bool:
    """A report from an actual card of that size, not from a bigger one held smaller or from a guide without a card."""
    return bool(fact.get("gpu") and fact.get("vram_gb")) and not re.search(r"limited|capped|emulated|test", fact["gpu"], re.I)


def verdict(runs: list[dict], facts: list[dict], gb: int, runs_on_cpu: bool) -> str:
    """One plain answer per model and card size, from our runs first and other people's cards second."""
    mine = [r for r in runs if r["limit_gb"] == gb and not r["off"]]
    tried = {r["job"] for r in mine}      # a job that failed with more memory counts as failed here too
    mine += [r for r in runs if r["limit_gb"] > gb and r["result"] != "ok" and not r["off"] and r["job"] not in tried]
    good, bad = [r for r in mine if r["result"] == "ok"], [r for r in mine if r["result"] != "ok"]
    real = [f for f in facts if f.get("vram_gb") == gb and real_card(f)]
    ran, fell = [f for f in real if f["result"] in RUNS_OK], [f for f in real if f["result"] == "fails"]
    files = "" if any(f.get("same_files") for f in ran) else ", with other files"
    seen = f"people report it running on a real {gb} GB card{files}" if ran else ""
    little = " and 16 GB of RAM" if fell and all((f.get("ram_gb") or 99) <= 16 for f in fell) else ""
    broke = f"people report failures on a real {gb} GB card{little}" if fell else ""
    if mine:
        text = "✅ Worked in our test" if good and not bad else "⚠️ Some jobs worked, some failed" if good else "❌ Did not fit in our test"
        if good and bad and all(r["job_off"] for r in bad):
            text = f"✅ Worked in our test, except “{'” and “'.join(dict.fromkeys(r['mode_label'] for r in bad))}”, which is switched off there"
        broke = broke if any(f.get("same_files") for f in fell) else ""
    elif runs_on_cpu:
        text = "✅ Needs no graphics card"
    else:
        text = "Not measured"
    more = "; ".join(x for x in (seen, broke) if x)
    return f"{text}; {more}" if more else text if mine or runs_on_cpu else f"Not measured, no report from a real {gb} GB card found"


def main() -> None:
    models = yaml.safe_load((ROOT / "catalog" / "models.yaml").read_text(encoding="utf-8"))["models"]
    runs = json.loads((DATA / "runs.json").read_text(encoding="utf-8"))
    facts = json.loads((DATA / "sources.json").read_text(encoding="utf-8"))
    names, by_id = {m["id"]: m["name"] for m in models}, {m["id"]: m for m in models}
    for r in runs:
        r["mode_label"] = by_id[r["model"]]["modes"].get(r["mode"], {}).get("label", r["mode"])
        r["off"], r["job_off"] = switched_off(r, by_id[r["model"]]), job_off(r, by_id[r["model"]])
    first = {k: i for i, k in reversed(list(enumerate(r["model"] for r in runs)))}      # one model's jobs together, small pictures first
    runs.sort(key=lambda r: (first[r["model"]], RESULT_MP.get(r["job"], 0)))
    at = {(r["job"], r["limit_gb"]): r for r in runs}
    jobs = list(dict.fromkeys(r["job"] for r in runs))
    small = [{k: r[k] for k in ("job", "model", "limit_gb", "result", "gpu_peak_gb", "ram_peak_gb", "took_s")}
             | {"off": r["off"] or r["job_off"], "name": names[r["model"]], "label": " · ".join(x for x in (LABELS[r["job"]], size(r)) if x)} for r in runs]
    (ROOT / "catalog" / "gpu-memory.json").write_text(
        json.dumps({"card": CARD, "ram_gb": RAM, "date": max(r["when"] for r in runs)[:10], "runs": small}, indent=1), encoding="utf-8", newline="\n")

    real_cards = [f for f in facts if real_card(f) and f["vram_gb"] <= 8]
    out = [f"""# GPU memory record: what fits in 12, 8 and 6 GB

> **Alert: Homefield was tested on one 12 GB card only** ({CARD}, {RAM} GB RAM, Windows 11). No real 8 GB or 6 GB card was
> available. A model can still fail on those cards, even where this page says "worked in our test".

This page holds two kinds of proof, kept apart:
1. **Measured here:** {len(runs)} runs on our card. For 8 GB and 6 GB we held that same card to a smaller size.
2. **Reported by others:** {len(facts)} facts with links, {len(real_cards)} of them from a real, named 8 GB or 6 GB card.

## The short answer

| Model | 8 GB card | 6 GB card |
|---|---|---|"""]
    for m in models:
        mine, said = [r for r in runs if r["model"] == m["id"]], [f for f in facts if f["model"] == m["id"]]
        cpu = "cpu" in m["runs_on"] and not m["needs"]["vram"]
        out.append(f"| {m['name']} | {verdict(mine, said, 8, cpu)} | {verdict(mine, said, 6, cpu)} |")
    out.append(f"""
"Worked in our test" means: the job finished and gave a proper result on our 12 GB card held to that size, in a PC with {RAM} GB of RAM.
It is not a promise for a real card. "Not measured" models are the ones we had not downloaded.

## Measured here

Each cell shows the most GPU memory the job used and how long it took. The last column is the computer memory (RAM) of the whole PC at
the busiest moment, with Windows and normal apps open (they take 9 to 14 GB here).

| Model | Job | Result size | 12 GB card | held to 8 GB | held to 6 GB | Most RAM in use |
|---|---|---|---|---|---|---|""")
    for j in jobs:
        have = [at.get((j, gb)) for gb in (12, 8, 6)]
        first = next(r for r in have if r)
        sizes = list(dict.fromkeys(size(r) for r in have if r and size(r)))
        out.append(f"| {names[first['model']]} | {LABELS[j]} | {' / '.join(sizes) or ('sound' if any(r and r['outputs'] for r in have) else 'none')} | " + " | ".join(cell(r) for r in have) + f" | {max(r['ram_peak_gb'] for r in have if r):.0f} GB |")
    out.append("""
**How we held the card to a smaller size.** The engine (ComfyUI) was told the card has 8 GB (or 6 GB) and was refused more than
7.1 GB (or 5.1 GB), because Windows and other apps take about 0.9 GB of a real card. The numbers are not the setting: they are the
memory Windows says the process really used, read 2 to 3 times a second. Every result file was opened to make sure it holds a real
picture, clip or sound. The engine was emptied between jobs, and only one job ran at a time.

"Over the limit" means the job finished, but used more memory than a real card of that size has.

**How to read the GB numbers.** The engine fills whatever memory it gets and moves the rest to computer memory (RAM). So "7.2 GB" under
"held to 8 GB" doesn't mean the job needs 7.2 GB: it means the job finished without going over the limit. Compare the times instead.

**Do these numbers match real cards?** Where we could compare, yes:
- VoxCPM2 used 5.7 GB in our 8 GB test. A person with a real RTX 4060 Laptop 8 GB measured 5.1 to 5.7 GB ([VoxCPM2](#voxcpm2)).
- Wan 2.2 5B filled 7.5 GB (7,686 MB) of a real RTX 3070 Ti 8 GB ([Wan 2.2 5B](#wan-22-5b)); the same model used 7.5 GB in our 8 GB test.

**What this can't show.** A real 8 GB or 6 GB card is usually also an older and slower chip, often in a laptop with 16 GB of RAM. Big
models borrow computer memory: they need the RAM listed in the studio, and a large Windows page file helps. Times will be longer.
Our PC has 32 GB of RAM, so with 16 GB a job can fail where this table says it worked.

Raw data: [runs.json](gpu-memory/runs.json).

## Reported by others

Every link was opened again by a script on 23 December 2026, and a fact was kept only if the words that prove it were on the page.
"Other files" means a smaller or different version of the model than the one Homefield downloads.
""")
    for m in [*models, {"id": "engine", "name": "The engine (ComfyUI) and Windows"}]:
        said = [f for f in facts if f["model"] == m["id"]]
        if not said:
            continue
        out.append(f"### {m['name']}\n")
        for f in sorted(said, key=lambda f: (f.get("vram_gb") or 99, f["result"] == "file-size")):
            date = f", {f['date']}" if f.get("date") else ""
            other = "" if f.get("same_files") or m["id"] == "engine" else " *(other files)*"
            out.append(f"- {f['fact']}{other} ([source]({f['link']}){date})")
        out.append("")
    out.append("Raw data: [sources.json](gpu-memory/sources.json).\n")
    out.append("""## You have an 8 GB or 6 GB card?

Your result is worth more than our simulation. Run `uv run homefield test`, then open an issue on GitHub with your card, your RAM and
the output.
""")
    (ROOT / "docs" / "GPU-MEMORY.md").write_text("\n".join(out), encoding="utf-8", newline="\n")
    print(f"{len(runs)} runs, {len(facts)} facts -> docs/GPU-MEMORY.md, catalog/gpu-memory.json")


if __name__ == "__main__":
    main()
