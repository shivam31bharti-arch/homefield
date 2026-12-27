"""Pick the best model for each thing the user wants to make, on THIS computer.

Inputs: state/profile.json (from `homefield detect`) + the user's answers.
Output: state/plan.json + a plain-English summary.

Rules, in order:
  1. The model must run on this engine (NVIDIA / AMD / Apple / CPU).
  2. It must fit the GPU memory and system RAM (models that barely fit are marked "tight").
  3. Its licence must allow the user's country and (if they said so) commercial use.
  4. Among what fits: best style match, then quality vs speed by the user's priority.
If nothing fits locally, the use case goes to Kaggle (free) when a Kaggle-friendly model
exists, otherwise to the paid-key option.
"""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field

from . import catalog

# Demo/test machines, so you can see what Homefield picks for other PCs:
#   homefield recommend --preset rtx5070
PRESETS: dict[str, dict] = {
    "cpu-laptop":   {"runtime": "cpu",  "vram": 0,  "ram": 16, "name": "Laptop, Intel graphics"},
    "gtx1650":      {"runtime": "cuda", "vram": 4,  "ram": 16, "name": "GTX 1650 4 GB", "arch": "turing"},
    "rtx3050-8gb":  {"runtime": "cuda", "vram": 8,  "ram": 16, "name": "RTX 3050 8 GB", "arch": "ampere"},
    "rtx4060":      {"runtime": "cuda", "vram": 8,  "ram": 32, "name": "RTX 4060 8 GB", "arch": "ada"},
    "rtx3060":      {"runtime": "cuda", "vram": 12, "ram": 32, "name": "RTX 3060 12 GB", "arch": "ampere"},
    "rtx5070":      {"runtime": "cuda", "vram": 12, "ram": 32, "name": "RTX 5070 12 GB", "arch": "blackwell"},
    "rtx4070ti-s":  {"runtime": "cuda", "vram": 16, "ram": 32, "name": "RTX 4070 Ti Super 16 GB", "arch": "ada"},
    "rtx4090":      {"runtime": "cuda", "vram": 24, "ram": 64, "name": "RTX 4090 24 GB", "arch": "ada"},
    "rtx5090":      {"runtime": "cuda", "vram": 32, "ram": 64, "name": "RTX 5090 32 GB", "arch": "blackwell"},
    "rx7800xt":     {"runtime": "rocm", "vram": 16, "ram": 32, "name": "Radeon RX 7800 XT 16 GB"},
    "mac-m1-8gb":   {"runtime": "mps",  "vram": 5.6, "ram": 8,  "name": "MacBook Air M1 8 GB"},
    "mac-m3-16gb":  {"runtime": "mps",  "vram": 11, "ram": 16, "name": "MacBook Pro M3 16 GB"},
    "mac-m4max-64": {"runtime": "mps",  "vram": 45, "ram": 64, "name": "MacBook Pro M4 Max 64 GB"},
}

PRIORITY_WEIGHTS = {"fast": (1, 3), "balanced": (2, 2), "best": (3, 1)}   # (quality, speed)



@dataclass
class Machine:
    runtime: str          # cuda | rocm | mps | cpu
    vram: float           # usable GPU memory in GB (Apple: ~70% of unified memory)
    ram: float            # system RAM in GB
    name: str = ""
    arch: str | None = None
    disk_free: float | None = None
    unified: float = 0.0  # Apple Silicon unified memory (GB)

    @classmethod
    def from_profile(cls, p: dict) -> "Machine":
        g = p.get("primary_gpu") or {}
        ram = float(p.get("ram", {}).get("total_gb") or 0)
        return cls(runtime=p.get("runtime", "cpu"), vram=float(g.get("vram_gb") or 0), ram=ram,
                   name=g.get("name") or "This computer (no graphics card)", arch=g.get("arch"), disk_free=p.get("disk", {}).get("free_gb"),
                   unified=float(g.get("unified_memory_gb") or 0))

    @classmethod
    def from_preset(cls, key: str) -> "Machine":
        d = PRESETS[key]
        return cls(runtime=d["runtime"], vram=d["vram"], ram=d["ram"], name=d["name"], arch=d.get("arch"),
                   unified=d["ram"] if d["runtime"] == "mps" else 0.0)


@dataclass
class Fit:
    model: dict
    score: float
    tight: list[str] = field(default_factory=list)


def check_fit(m: dict, machine: Machine, country: str | None, commercial: bool) -> tuple[bool, list[str], str | None]:
    """Return (fits, tight_reasons, reason_if_not)."""
    need = m["needs"]
    if machine.runtime == "mps" and m.get("mac"):
        # Apple Silicon: MLX / CPU engines, sized by unified memory.
        if machine.unified + 0.5 < m["mac"]["min_unified"]:
            return False, [], f"needs a Mac with {m['mac']['min_unified']} GB+ memory"
        if country and country.upper() in catalog.blocked_countries(m):
            return False, [], f"licence not available in {country.upper()}"
        return True, [], None
    if machine.runtime not in m["runs_on"]:
        return False, [], "needs a graphics card" if machine.runtime == "cpu" else f"doesn't run on {machine.runtime.upper()}"
    if machine.runtime != "cpu" and need["vram"] > 0 and machine.vram + 0.4 < need["vram"]:
        yours = "" if machine.runtime == "mps" else f", yours has {machine.vram:.0f} GB"   # a Mac shares its memory: no card to compare
        return False, [], f"needs {need['vram']} GB GPU memory{yours}"
    if machine.runtime == "cpu" and need["vram"] > 0:
        return False, [], "needs a GPU"
    tight = []
    ram = machine.ram + 1.5   # Windows reports a bit less than the label (31.1 GB on a 32 GB PC)
    if ram < need["ram"]:
        if ram < need["ram"] * 0.75:
            return False, [], f"needs {need['ram']} GB RAM"
        tight.append(f"RAM is tight ({machine.ram:.0f} of {need['ram']} GB)")
    if machine.runtime != "cpu" and need["vram"] > 0 and machine.vram + 0.4 < need.get("vram_good", need["vram"]):
        tight.append("GPU memory is tight: it will offload and run slower")
    if country and country.upper() in catalog.blocked_countries(m):
        return False, [], f"licence not available in {country.upper()}"
    if commercial and not catalog.license_info(m)["commercial"]:
        return False, [], "personal-use-only licence"
    return True, tight, None


def score(m: dict, style: str, priority: str, tight: list[str]) -> float:
    wq, ws = PRIORITY_WEIGHTS.get(priority, PRIORITY_WEIGHTS["balanced"])
    s = m.get("styles", {}).get(style, 0) * 3 + m["quality"] * wq + m["speed"] * ws
    s -= 2.5 * len(tight)
    return s


def pick_for(use_case: dict, machine: Machine, country: str | None, commercial: bool, priority: str,
             kaggle_only: bool = False) -> dict:
    cat = catalog.load()
    tool, style = use_case["tool"], use_case["style"]
    candidates = [m for m in cat["models"] if tool in catalog.tools_of(m) and m.get("styles", {}).get(style, 0) > 0]

    fits: list[Fit] = []
    rejected: list[tuple[str, str]] = []
    if not kaggle_only:
        for m in candidates:
            ok, tight, why = check_fit(m, machine, country, commercial)
            if ok and (big := next((d for d in m["modes"].values() if d.get("style") == style and not catalog.mode_fits(d, machine.vram)), None)):
                ok, why = False, f"needs {big['min_vram']} GB GPU memory for this"
            if ok:
                fits.append(Fit(m, score(m, style, priority, tight), tight))
            else:
                rejected.append((m["name"], why or ""))
    fits.sort(key=lambda f: f.score, reverse=True)

    result: dict = {"use_case": use_case["id"], "label": use_case["label"], "tool": tool, "style": style}
    if fits:
        best = fits[0]
        result.update({
            "where": "local",
            "model": best.model["id"],
            "name": best.model["name"],
            "why": best.model["blurb"],
            "tight": best.tight,
            "disk_gb": best.model["needs"]["disk"],
            "license": catalog.license_info(best.model)["label"],
            "alternatives": [f.model["id"] for f in fits[1:3]],
        })
        return result

    # Nothing fits locally: Kaggle (free). Everyone gets the same Kaggle menu pick (catalog `kaggle_menu`).
    def allowed(m: dict) -> bool:
        return (not (country and country.upper() in catalog.blocked_countries(m))
                and (not commercial or catalog.license_info(m)["commercial"]))

    by_id = {m["id"]: m for m in cat["models"]}
    menu = (cat.get("kaggle_menu") or {}).get(use_case["id"]) or []
    menu = [menu] if isinstance(menu, str) else menu
    kag = [by_id[i] for i in menu if i in by_id and by_id[i].get("kaggle") and allowed(by_id[i])]
    if not kag:
        kag = [m for m in candidates if m.get("kaggle") and allowed(m)]
        kag.sort(key=lambda m: score(m, style, priority, []), reverse=True)
    if kag:
        m = kag[0]
        result.update({"where": "kaggle", "model": m["id"], "name": m["name"], "why": m["blurb"],
                       "tight": [], "disk_gb": 0, "license": catalog.license_info(m)["label"],
                       "alternatives": [x["id"] for x in kag[1:3]],
                       "note": "Runs on Kaggle's free GPUs (30 h/week). Slower, and Kaggle sometimes has a queue."})
        return result

    result.update({"where": "paid", "model": None, "name": "Paid API (fal.ai or Gemini)",
                   "why": "No free model for this runs on this PC or on Kaggle's T4 GPUs.",
                   "tight": [], "disk_gb": 0, "license": "", "alternatives": [],
                   "note": "Add a fal.ai or Gemini key in Settings to use paid models for this.",
                   "rejected": rejected[:4]})
    return result


def recommend(machine: Machine, use_case_ids: list[str], country: str | None = None,
              commercial: bool = True, priority: str = "balanced", force_kaggle: bool = False,
              clarity: bool = True, left_gb: Callable[[str], float] | None = None) -> dict:
    """`left_gb` = GB still to download for a model on this computer. Without it (another PC's preset) every file counts."""
    cat = catalog.load()
    ucs = {u["id"]: u for u in cat["use_cases"]}
    unknown = [u for u in use_case_ids if u not in ucs]
    if unknown:
        raise ValueError(f"Unknown use case(s): {', '.join(unknown)}. Options: {', '.join(ucs)}")

    kaggle_only = force_kaggle
    wanted: list[str] = []
    for u in use_case_ids:
        for x in [u, *ucs[u].get("also", [])]:
            if x not in wanted:
                wanted.append(x)
    picks = [pick_for(ucs[u], machine, country, commercial, priority, kaggle_only) for u in wanted]

    # Clarity layer: after generating, offer an upscaler for images and for videos.
    if clarity:
        tools = {p["tool"] for p in picks}
        extra = []
        if tools & {"image", "edit"} and "upscale_image" not in wanted:
            extra.append(("upscale_image", "Clarity layer for images (sharper, bigger)"))
        if tools & {"video", "motion", "lipsync"} and "upscale_video" not in wanted:
            extra.append(("upscale_video", "Clarity layer for videos (sharper, smoother)"))
        for uid, label in extra:
            up = pick_for(ucs[uid], machine, country, commercial, priority, kaggle_only)
            if up["where"] != "paid":
                up["extra"] = True
                up["label"] = label
                picks.append(up)

    local = [p for p in picks if p["where"] == "local"]
    seen: set[str] = set()
    gated: set[str] = set()
    disk = 0.0
    for p in local:
        if p["model"] not in seen:
            seen.add(p["model"])
            left = left_gb(p["model"]) if left_gb else p["disk_gb"]
            disk += left
            if left and catalog.model(p["model"]).get("gated"):      # a model that is already here needs no licence click any more
                gated.add(catalog.model(p["model"])["gated"])
    plan = {
        "machine": {"name": machine.name, "runtime": machine.runtime, "vram_gb": machine.vram, "ram_gb": machine.ram},
        "answers": {"use_cases": use_case_ids, "country": country, "commercial": commercial,
                    "priority": priority, "force_kaggle": force_kaggle},
        "picks": picks,
        "local_models": sorted(seen),
        "kaggle_models": sorted({p["model"] for p in picks if p["where"] == "kaggle"}),
        "download_gb_max": round(disk, 1),
        "needs_engine": bool(local),
        "needs_kaggle": any(p["where"] == "kaggle" for p in picks),
        "gated_repos": sorted(gated),
    }
    if machine.disk_free is not None and disk > machine.disk_free * 0.9:
        plan["warning"] = (f"Not enough free disk: about {disk:.0f} GB needed, {machine.disk_free:.0f} GB free. "
                           "Pick fewer use cases or free up space.")
    return plan


def summary(plan: dict) -> str:
    m = plan["machine"]
    lines = [f"Homefield picks for {m['name']} ({m['runtime'].upper()}, {m['vram_gb']} GB GPU, {m['ram_gb']} GB RAM):", ""]
    icon = {"local": "[this PC]", "kaggle": "[Kaggle]", "paid": "[paid key]"}
    for p in plan["picks"]:
        lines.append(f"  {p['label']}")
        lines.append(f"    -> {p['name']} {icon[p['where']]}  ({p['license']})" if p["license"] else f"    -> {p['name']} {icon[p['where']]}")
        lines.append(f"       {p['why']}")
        for t in p.get("tight", []):
            lines.append(f"       ! {t}")
        if p.get("note"):
            lines.append(f"       i {p['note']}")
        if p.get("alternatives"):
            names = [catalog.model(a)["name"] for a in p["alternatives"]]
            lines.append(f"       also fits: {', '.join(names)}")
    lines.append("")
    if catalog.small_card(m["runtime"], m["vram_gb"]):
        lines.append(f"ALERT: {catalog.small_card_alert(m['vram_gb'])} What was measured: docs/GPU-MEMORY.md")
    if plan["local_models"] and not plan["download_gb_max"]:
        lines.append("Nothing to download: every model picked for this PC is already here.")
    elif plan["local_models"]:
        lines.append(f"Download for this PC: up to ~{plan['download_gb_max']} GB "
                     "(models share files, so usually less). Each model downloads the first time you use it.")
    if plan["gated_repos"]:
        lines.append("Needs a free Hugging Face login + licence click: " + ", ".join(plan["gated_repos"]))
    if plan.get("warning"):
        lines.append("WARNING: " + plan["warning"])
    return "\n".join(lines)
