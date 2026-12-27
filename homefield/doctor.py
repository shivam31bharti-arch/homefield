"""`homefield doctor`: check everything and explain problems in plain English (the agent reads this too)."""
from __future__ import annotations

import json
import shutil

from . import DATA, ENGINES, ROOT, STATE, catalog, comfy, detect, settings
from .engine import VOICE_VENV, is_here, say


def checks() -> list[dict]:
    out = []

    def add(name, ok, detail, fix=""):
        out.append({"check": name, "ok": ok, "detail": detail, "fix": fix})

    from . import __version__
    from .engine import COMFYUI_VERSION
    add("Homefield", True, f"version {__version__}, ComfyUI pinned to {COMFYUI_VERSION}")
    prof = detect.fix_old_notes(catalog.read_state("profile"))
    add("PC check", bool(prof), f"{(prof or {}).get('runtime', '?')} tier {(prof or {}).get('tier', '?')}" if prof else "not run",
        "homefield detect")
    if prof:
        try:   # measure now: the PC check's number is from before the downloads (22 Dec: it said 248 GB, real 41 GB)
            free = round(shutil.disk_usage(ENGINES if ENGINES.exists() else ROOT).free / 1024 ** 3, 1)
        except OSError:
            free = (prof.get("disk") or {}).get("free_gb") or 0
        add("Free disk", free > 30, f"{free} GB free", "Free up space; video models need 20-60 GB each.")
        for n in prof.get("notes", []):
            add("Note", True, n)
    add("uv", bool(shutil.which("uv")), shutil.which("uv") or "missing", "Run the bootstrap script in scripts/.")
    plan = catalog.read_state("plan")
    add("Plan", bool(plan), f"{len((plan or {}).get('picks', []))} picks" if plan else "none", "homefield recommend --use-cases ...")
    add("comfy-cli", comfy.comfy_cli().exists(), str(comfy.comfy_cli()), "homefield install")
    add("ComfyUI", comfy.is_installed(), str(comfy.COMFY_DIR), "homefield install")
    running = comfy.is_running()
    other = comfy.other_install() if running else None
    if other:
        add("ComfyUI running", False, f"port {comfy.PORT} is used by another ComfyUI ({other})",
            "Close the other ComfyUI, or remove HOMEFIELD_COMFY_PORT from .env so Homefield picks a free port.")
    else:
        # not running is normal (it starts with the first job): a neutral line, not a failure that sends people to /fix
        add("ComfyUI running", True if running else None, comfy.url() if running else "not running (starts on first job)", "")
    if not running and (STATE / "comfyui.log").exists():
        tail = (STATE / "comfyui.log").read_text(encoding="utf-8", errors="replace")[-1500:]
        if "Error" in tail or "Traceback" in tail:
            add("ComfyUI log", False, tail[-600:], "Read state/comfyui.log; often a CUDA/driver mismatch (update the NVIDIA driver) or a missing package.")
    add("Voice engine", comfy._venv_bin(VOICE_VENV, "python").exists(), str(VOICE_VENV), "homefield install")
    tested = catalog.read_state("tested", {}) or {}
    for mid in (plan or {}).get("local_models", []):
        t = tested.get(mid, {})
        ok_modes = [k for k, v in t.items() if v.get("ok")]
        bad = {k: v.get("error") for k, v in t.items() if not v.get("ok")}
        if bad:
            add(f"Model {mid}", False, f"test failed: {list(bad.values())[0][:300]}", "ask your AI helper to fix it (OpenCode: /fix), or homefield test " + mid)
        elif ok_modes:
            add(f"Model {mid}", True, f"tested ({', '.join(ok_modes)})")
        elif is_here(mid):
            add(f"Model {mid}", True, "here, not tested yet")
        else:   # not a problem: models download when first used (studio Download button)
            add(f"Model {mid}", None, "not downloaded yet (downloads when you first use it)",
                f"homefield download {mid}, then homefield test {mid}")
    last_failed_job(add)
    keys = settings.masked()
    gated = (plan or {}).get("gated_repos") or []
    if gated:
        waits = [m for m in (plan or {}).get("local_models", []) if catalog.model(m).get("gated") and not is_here(m)]
        have = keys["HF_TOKEN"]["set"]      # only needed for the download: no problem once those models are here
        add("Hugging Face token", True if have else False if waits else None,
            "set" if have else "missing" if waits else "not set, and not needed: the models that ask for it are already here",
            f"Accept the licence at huggingface.co/{catalog.model(waits[0])['gated'] if waits else gated[0]} and add a read token in Settings.")
    if (plan or {}).get("needs_kaggle"):
        add("Kaggle token", keys["KAGGLE_API_TOKEN"]["set"], "set" if keys["KAGGLE_API_TOKEN"]["set"] else "missing",
            "kaggle.com → Settings → API → Create New Token, then /kaggle")
    return out


def last_failed_job(add) -> None:
    """Show the newest studio job that failed and wasn't fixed by a later run of the same model.
    The agent needs this: OpenCode's file search skips data/ (it is git-ignored), so it can't find job.json itself."""
    worked: set[tuple] = set()
    tested = catalog.read_state("tested") or {}   # `homefield test` (what /fix runs) writes no job.json, only this
    for jf in sorted((DATA / "jobs").glob("2*/job.json"), reverse=True)[:40]:   # job ids start with the date
        try:
            j = json.loads(jf.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        key = (j.get("model"), j.get("mode"))
        test = (tested.get(key[0]) or {}).get(key[1]) or {}
        if j.get("status") == "done":
            worked.add(key)
        elif test.get("ok") and test.get("at", 0) > j.get("created", 0):
            worked.add(key)   # a passing test after this failure means it was fixed
        elif j.get("status") == "failed" and key not in worked:
            err = (j.get("error") or "").split(" Details: ")[0]
            add("Last failed job", False, f"{j.get('id')} ({j.get('model')}, {j.get('mode')}, {j.get('backend')}): {err[:300]}",
                f"Full error: data/jobs/{j.get('id')}/job.json. Fix the cause, then run the job again from its card.")
            return


def run(json_out: bool = False) -> None:
    res = checks()
    if json_out:
        print(json.dumps(res, indent=2))
        return
    say("Homefield doctor\n")
    for c in res:
        mark = "·" if c["ok"] is None else "✓" if c["ok"] else "✗"
        say(f" {mark} {c['check']}: {c['detail']}")
        if c["ok"] is False and c["fix"]:
            say(f"     fix: {c['fix']}")
    bad = [c for c in res if c["ok"] is False]
    counted = [c for c in res if c["ok"] is not None]
    say(f"\n{len(counted) - len(bad)}/{len(counted)} OK" + ("" if not bad else ". Ask the agent: /fix"))
