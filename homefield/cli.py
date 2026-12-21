"""`homefield` command line. The OpenCode agent and the start scripts call these.

  homefield detect                      check this PC (GPU, RAM, disk) -> state/profile.json
  homefield recommend --use-cases ...   pick models for this PC        -> state/plan.json
  homefield catalog [--validate]        list models / check the catalog
  homefield install                     install ComfyUI (the engine) for this PC
  homefield download [model ...]        download models (default: the plan's local models)
  homefield test [model ...]            run a short test generation per model -> state/tested.json
  homefield start                       start the studio (opens http://127.0.0.1:7860)
  homefield doctor                      find and explain problems
  homefield kaggle setup|status|test    the free Kaggle GPU path
"""
from __future__ import annotations

import argparse
import json
import sys

from . import catalog


def cmd_detect(a):
    from . import detect
    from pathlib import Path
    from . import ROOT
    p = detect.build_profile(Path(a.disk or ROOT))
    catalog.write_state("profile", p)
    print(json.dumps(p, indent=2) if a.json else detect.summary(p))


def _machine(a):
    from .recommend import Machine
    if a.preset:
        return Machine.from_preset(a.preset)
    prof = catalog.read_state("profile")
    if not prof:
        from . import detect, ROOT
        prof = detect.build_profile(ROOT)
        catalog.write_state("profile", prof)
    return Machine.from_profile(prof)


def cmd_recommend(a):
    from . import recommend as r
    if a.list_presets:
        for k, v in r.PRESETS.items():
            print(f"  {k:<14} {v['name']}")
        return
    ucs = [u.strip() for u in (a.use_cases or "").split(",") if u.strip()]
    if not ucs:
        print("Pick one or more use cases with --use-cases, e.g. --use-cases photo,video_real,voice")
        for u in catalog.load()["use_cases"]:
            print(f"  {u['id']:<11} {u['label']}")
        return
    if a.preset and a.preset not in r.PRESETS:
        sys.exit(f"Unknown preset '{a.preset}'. Options: {', '.join(r.PRESETS)}")
    try:
        plan = r.recommend(_machine(a), ucs, country=a.country, commercial=a.commercial == "yes",
                           priority=a.priority, force_kaggle=a.kaggle)
    except ValueError as e:
        sys.exit(f"Error: {e}")
    if not a.preset:
        catalog.write_state("plan", plan)
    print(json.dumps(plan, indent=2) if a.json else r.summary(plan))


def cmd_catalog(a):
    cat = catalog.load()
    if a.validate:
        from .engine import validate_catalog
        sys.exit(0 if validate_catalog(verbose=True) else 1)
    for t, tool in cat["tools"].items():
        print(f"\n{tool['label']}")
        for m in cat["models"]:
            if t in catalog.tools_of(m):
                lic = catalog.license_info(m)["label"]
                print(f"  {m['id']:<18} {m['name']:<34} needs {m['needs']['vram']:>4} GB GPU, {m['needs']['disk']:>5} GB disk  [{lic}]")


def cmd_install(a):
    from . import engine
    engine.install(cuda=a.cuda, force=a.force)


def _check_model_ids(ids):
    unknown = [i for i in ids if i not in catalog.load()["by_id"]]
    if unknown:
        sys.exit(f"Unknown model(s): {', '.join(unknown)}. Run `homefield catalog` to list models.")


def cmd_download(a):
    from . import engine
    _check_model_ids(a.models)
    ids = a.models or (catalog.read_state("plan", {}) or {}).get("local_models", [])
    if not ids:
        print("Nothing to download. Run `homefield recommend` first or name models: homefield download z-image-turbo")
        return
    engine.download_models(ids, hf_token=a.hf_token)


def cmd_test(a):
    from . import smoketest
    _check_model_ids(a.models)
    ids = a.models or (catalog.read_state("plan", {}) or {}).get("local_models", [])
    smoketest.run(ids)


def cmd_start(a):
    from .server.app import serve
    serve(host=a.host, port=a.port, open_browser=not a.no_browser)


def cmd_doctor(a):
    from . import doctor
    doctor.run(json_out=a.json)


def cmd_kaggle(a):
    from .server.providers import kaggle as kg
    if a.action == "status":
        print(json.dumps(kg.status(), indent=2))
    elif a.action == "setup":
        kg.setup_interactive()
    elif a.action == "test":
        kg.self_test()


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(prog="homefield", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("detect", help="check this PC")
    p.add_argument("--json", action="store_true")
    p.add_argument("--disk", help="folder where models will be stored")
    p.set_defaults(fn=cmd_detect)

    p = sub.add_parser("recommend", help="pick models for this PC")
    p.add_argument("--use-cases", help="comma list, e.g. photo,video_real,voice")
    p.add_argument("--country", help="2-letter country code, e.g. IN, US, GB (only for licence checks)")
    p.add_argument("--commercial", choices=["yes", "no"], default="yes", help="will results be used in monetised/client work?")
    p.add_argument("--priority", choices=["fast", "balanced", "best"], default="balanced")
    p.add_argument("--kaggle", action="store_true", help="plan for Kaggle's free GPUs instead of this PC")
    p.add_argument("--preset", help="pretend to be another PC (see --list-presets)")
    p.add_argument("--list-presets", action="store_true")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_recommend)

    p = sub.add_parser("catalog", help="list models")
    p.add_argument("--validate", action="store_true", help="check every template slot exists (needs ComfyUI running)")
    p.set_defaults(fn=cmd_catalog)

    p = sub.add_parser("install", help="install ComfyUI for this PC")
    p.add_argument("--cuda", help="CUDA version for NVIDIA (13.0, 12.9, 12.8); default from detect")
    p.add_argument("--force", action="store_true")
    p.set_defaults(fn=cmd_install)

    p = sub.add_parser("download", help="download models")
    p.add_argument("models", nargs="*")
    p.add_argument("--hf-token", help="Hugging Face token for gated models (or set HF_TOKEN in .env)")
    p.set_defaults(fn=cmd_download)

    p = sub.add_parser("test", help="run a short test generation for each model")
    p.add_argument("models", nargs="*")
    p.set_defaults(fn=cmd_test)

    p = sub.add_parser("start", help="start the studio")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=7860)
    p.add_argument("--no-browser", action="store_true")
    p.set_defaults(fn=cmd_start)

    p = sub.add_parser("doctor", help="find problems")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_doctor)

    p = sub.add_parser("kaggle", help="Kaggle free GPU path")
    p.add_argument("action", choices=["setup", "status", "test"])
    p.set_defaults(fn=cmd_kaggle)

    a = ap.parse_args(argv)
    try:
        a.fn(a)
    except KeyboardInterrupt:
        sys.exit("\nStopped. Run the same command again to continue (downloads pick up where they left off).")


if __name__ == "__main__":
    main()
