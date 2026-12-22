#!/usr/bin/env python3
"""Homefield hardware check.

Finds out what this computer can run: OS, CPU, RAM, free disk and every GPU
(NVIDIA, AMD, Intel, Apple Silicon). It then gives the machine a tier that the
recommender uses to pick models.

Usage:
    python scripts/detect.py            # human-readable summary + saves state/profile.json
    python scripts/detect.py --json     # JSON only (for the agent / dashboard)

Standard library only, so it runs before anything else is installed.
"""
from __future__ import annotations

import argparse
import ctypes
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATE = ROOT / "state"

GB = 1024 ** 3
# What a PC without a usable GPU can do locally (the catalog's CPU models: Kokoro voice, FILM, Real-ESRGAN).
CPU_NOTE = "Voice and the small upscalers run on this computer; images, video and music run on Kaggle."
OLD_CPU_NOTE = "Images and voice can run on the CPU; video goes to Kaggle."   # profiles saved before 22 Dec 2026


def fix_old_notes(prof: dict | None) -> dict | None:
    """Replace the wrong CPU note that profiles saved before 22 Dec 2026 still carry (used by the studio and doctor)."""
    if prof and any(OLD_CPU_NOTE in n for n in prof.get("notes", [])):
        prof["notes"] = [n.replace(OLD_CPU_NOTE, CPU_NOTE) for n in prof["notes"]]
    return prof


def run(cmd: list[str], timeout: int = 20) -> str:
    """Run a command and return stdout ('' on any failure)."""
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout,
                             encoding="utf-8", errors="replace")
        return out.stdout if out.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        return ""


# --------------------------------------------------------------------------- OS / CPU / RAM / disk

def os_info() -> dict:
    system = platform.system()  # Windows / Linux / Darwin
    info: dict = {
        "system": {"Darwin": "macos"}.get(system, system.lower()),
        "release": platform.release(),
        "version": platform.version(),
        "machine": platform.machine().lower(),
        "python": platform.python_version(),
    }
    if system == "Darwin":
        info["macos_version"] = platform.mac_ver()[0]
    if system == "Windows":
        # Windows 11 reports release "10"; build >= 22000 means Windows 11.
        try:
            build = int(platform.version().split(".")[-1])
            info["windows_edition"] = "11" if build >= 22000 else "10"
        except ValueError:
            pass
    if system == "Linux":
        try:
            text = Path("/etc/os-release").read_text()
            m = re.search(r'^PRETTY_NAME="?([^"\n]+)', text, re.M)
            if m:
                info["distro"] = m.group(1)
        except OSError:
            pass
        info["wsl"] = "microsoft" in platform.release().lower()
    return info


def cpu_info() -> dict:
    name = platform.processor() or ""
    system = platform.system()
    if system == "Windows":
        out = run(["powershell", "-NoProfile", "-Command",
                   "(Get-CimInstance Win32_Processor | Select-Object -First 1).Name"])
        name = out.strip() or name
    elif system == "Linux":
        try:
            m = re.search(r"model name\s*:\s*(.+)", Path("/proc/cpuinfo").read_text())
            if m:
                name = m.group(1).strip()
        except OSError:
            pass
    elif system == "Darwin":
        name = run(["sysctl", "-n", "machdep.cpu.brand_string"]).strip() or name
    return {"name": name, "cores": os.cpu_count() or 0}


def ram_info() -> dict:
    system = platform.system()
    total = avail = 0
    if system == "Windows":
        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("sullAvailExtendedVirtual", ctypes.c_ulonglong)]
        stat = MEMORYSTATUSEX()
        stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
            total, avail = stat.ullTotalPhys, stat.ullAvailPhys
    elif system == "Linux":
        try:
            text = Path("/proc/meminfo").read_text()
            mt = re.search(r"MemTotal:\s+(\d+)", text)
            ma = re.search(r"MemAvailable:\s+(\d+)", text)
            if mt and ma:
                total, avail = int(mt.group(1)) * 1024, int(ma.group(1)) * 1024
        except OSError:
            pass
    elif system == "Darwin":
        total = int(run(["sysctl", "-n", "hw.memsize"]).strip() or 0)
    return {"total_gb": round(total / GB, 1), "available_gb": round(avail / GB, 1) if avail else None}


def disk_info(path: Path) -> dict:
    try:
        usage = shutil.disk_usage(path)
        return {"path": str(path), "free_gb": round(usage.free / GB, 1), "total_gb": round(usage.total / GB, 1)}
    except OSError:
        return {"path": str(path), "free_gb": None, "total_gb": None}


# --------------------------------------------------------------------------- GPUs

def nvidia_smi_path() -> str | None:
    found = shutil.which("nvidia-smi")
    if found:
        return found
    for p in (r"C:\Windows\System32\nvidia-smi.exe",
              r"C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe",
              "/usr/bin/nvidia-smi", "/usr/lib/wsl/lib/nvidia-smi"):
        if Path(p).exists():
            return p
    return None


def nvidia_arch(cc: float | None, name: str) -> str:
    n = name.lower()
    if cc is None:
        if re.search(r"rtx\s*50|rtx pro \d{4} blackwell|b200|gb", n):
            return "blackwell"
        if re.search(r"rtx\s*40|ada|l4\b|l40", n):
            return "ada"
        if re.search(r"rtx\s*30|a\d{2,4}\b|a100", n):
            return "ampere"
        if re.search(r"rtx\s*20|gtx\s*16|t4\b|titan rtx", n):
            return "turing"
        if re.search(r"gtx\s*10|p100|p40", n):
            return "pascal"
        return "unknown"
    if cc >= 10:
        return "blackwell"
    if cc >= 9:
        return "hopper"
    if cc >= 8.9:
        return "ada"
    if cc >= 8:
        return "ampere"
    if cc >= 7.5:
        return "turing"
    if cc >= 7:
        return "volta"
    if cc >= 6:
        return "pascal"
    return "maxwell-or-older"


def detect_nvidia() -> tuple[list[dict], dict]:
    smi = nvidia_smi_path()
    if not smi:
        return [], {}
    gpus = []
    out = run([smi, "--query-gpu=name,memory.total,memory.used,driver_version,compute_cap",
               "--format=csv,noheader,nounits"])
    if not out:  # older drivers do not know compute_cap
        out = run([smi, "--query-gpu=name,memory.total,memory.used,driver_version",
                   "--format=csv,noheader,nounits"])
    for line in out.strip().splitlines():
        parts = [p.strip() for p in line.split(",")]
        if len(parts) < 4:
            continue
        try:
            cc = float(parts[4]) if len(parts) > 4 and parts[4] not in ("", "[N/A]") else None
        except ValueError:
            cc = None
        vram = round(float(parts[1]) / 1024, 1) if parts[1].replace(".", "").isdigit() else 0
        gpus.append({
            "vendor": "nvidia", "name": parts[0], "vram_gb": vram,
            "vram_used_gb": round(float(parts[2]) / 1024, 1) if parts[2].replace(".", "").isdigit() else None,
            "driver": parts[3], "compute_capability": cc, "arch": nvidia_arch(cc, parts[0]),
            "laptop": "laptop" in parts[0].lower() or "mobile" in parts[0].lower(),
        })
    header = run([smi])
    m = re.search(r"CUDA Version:\s*([\d.]+)", header)
    return gpus, {"driver_cuda": m.group(1) if m else None}


def windows_display_adapters() -> list[dict]:
    """All display adapters with real VRAM (the registry value is 64-bit; WMI AdapterRAM caps at 4 GB)."""
    ps = r"""
$out = @()
$keys = Get-ChildItem 'HKLM:\SYSTEM\ControlSet001\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' -ErrorAction SilentlyContinue |
        Where-Object { $_.PSChildName -match '^\d{4}$' }
foreach ($k in $keys) {
  $p = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
  if (-not $p.DriverDesc) { continue }
  $mem = $p.'HardwareInformation.qwMemorySize'
  if (-not $mem) { $mem = $p.'HardwareInformation.MemorySize'; if ($mem -is [byte[]]) { $mem = [BitConverter]::ToUInt32($mem,0) } }
  $out += [pscustomobject]@{ name = $p.DriverDesc; vram = [double]$mem; driver = $p.DriverVersion }
}
$out | ConvertTo-Json -Compress
"""
    text = run(["powershell", "-NoProfile", "-Command", ps], timeout=30).strip()
    if not text:
        return []
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return []
    if isinstance(data, dict):
        data = [data]
    seen, result = set(), []
    for d in data:
        name = (d.get("name") or "").strip()
        if not name or name in seen or "basic display" in name.lower() or "remote" in name.lower():
            continue
        seen.add(name)
        result.append({"name": name, "vram_gb": round((d.get("vram") or 0) / GB, 1), "driver": d.get("driver")})
    return result


def vendor_of(name: str) -> str:
    n = name.lower()
    if "nvidia" in n or "geforce" in n or "rtx" in n or "quadro" in n:
        return "nvidia"
    if "amd" in n or "radeon" in n:
        return "amd"
    if "intel" in n or "arc" in n or "iris" in n or "uhd" in n:
        return "intel"
    if "apple" in n:
        return "apple"
    return "unknown"


def amd_arch(name: str) -> str | None:
    n = name.lower()
    if re.search(r"rx\s*9\d{3}", n):
        return "rdna4"
    if re.search(r"rx\s*7\d{3}|890m|880m|780m|8060s|strix", n):
        return "rdna3"
    if re.search(r"rx\s*6\d{3}|680m|660m", n):
        return "rdna2"
    return None


def detect_linux_other() -> list[dict]:
    gpus = []
    rocm = run(["rocm-smi", "--showproductname", "--showmeminfo", "vram", "--json"])
    if rocm:
        try:
            data = json.loads(rocm)
            for card, vals in data.items():
                if not card.startswith("card"):
                    continue
                name = vals.get("Card Series") or vals.get("Card SKU") or "AMD GPU"
                total = next((int(v) for k, v in vals.items() if "Total Memory" in k and str(v).isdigit()), 0)
                gpus.append({"vendor": "amd", "name": name, "vram_gb": round(total / GB, 1), "arch": amd_arch(name)})
        except (json.JSONDecodeError, ValueError):
            pass
    if not gpus:
        for line in run(["lspci"]).splitlines():
            if re.search(r"VGA|3D|Display", line):
                name = line.split(":", 2)[-1].strip()
                v = vendor_of(name)
                if v in ("amd", "intel"):
                    gpus.append({"vendor": v, "name": name, "vram_gb": None,
                                 "arch": amd_arch(name) if v == "amd" else None})
    return gpus


def detect_apple() -> list[dict]:
    chip = run(["sysctl", "-n", "machdep.cpu.brand_string"]).strip()
    if "apple" not in chip.lower():
        return []
    mem = int(run(["sysctl", "-n", "hw.memsize"]).strip() or 0)
    cores = None
    sp = run(["system_profiler", "SPDisplaysDataType", "-json"], timeout=30)
    try:
        for d in json.loads(sp).get("SPDisplaysDataType", []):
            if d.get("sppci_cores"):
                cores = int(d["sppci_cores"])
    except (json.JSONDecodeError, ValueError, TypeError):
        pass
    m = re.search(r"M(\d+)", chip)
    return [{"vendor": "apple", "name": chip, "unified_memory_gb": round(mem / GB, 1),
             "vram_gb": round(mem / GB * 0.70, 1),  # macOS lets the GPU use ~70-75% of unified memory
             "gpu_cores": cores, "generation": int(m.group(1)) if m else None,
             "variant": (re.search(r"(Pro|Max|Ultra)", chip) or [None])[0]}]


def detect_gpus() -> tuple[list[dict], dict]:
    system = platform.system()
    gpus, extra = detect_nvidia()
    if system == "Darwin":
        gpus += detect_apple()
    elif system == "Windows":
        for a in windows_display_adapters():
            v = vendor_of(a["name"])
            if v == "nvidia" and gpus:
                continue  # nvidia-smi already gave the accurate numbers
            gpus.append({"vendor": v, "name": a["name"], "vram_gb": a["vram_gb"], "driver": a.get("driver"),
                         "arch": amd_arch(a["name"]) if v == "amd" else None,
                         "integrated": v == "intel" and "arc" not in a["name"].lower()
                         or bool(re.search(r"radeon\(tm\) graphics|vega \d+ graphics|\d{3}m\b", a["name"].lower()))})
    elif system == "Linux":
        if not gpus:
            gpus += detect_linux_other()
    return gpus, extra


# --------------------------------------------------------------------------- tiering

# VRAM tiers used across the catalog (see catalog/models.yaml):
#   T0 = no usable GPU (CPU / iGPU / <6 GB), T1 = 6-8 GB, T2 = 10-12 GB, T3 = 16 GB, T4 = 24 GB, T5 = 32 GB+
def vram_tier(vram: float) -> int:
    if vram >= 30:
        return 5
    if vram >= 20:
        return 4
    if vram >= 14:
        return 3
    if vram >= 9.5:
        return 2
    if vram >= 5.5:
        return 1
    return 0


def mac_tier(unified: float) -> int:
    # Mac tiers mirror the research sub-matrix: 8 GB, 16 GB, 24-36 GB, 48 GB+
    if unified >= 46:
        return 4
    if unified >= 22:
        return 3
    if unified >= 15:
        return 2
    if unified >= 7.5:
        return 1
    return 0


def pick_primary(gpus: list[dict]) -> dict | None:
    usable = [g for g in gpus if g["vendor"] in ("nvidia", "amd", "apple") and not g.get("integrated")]
    if not usable:
        return None
    return max(usable, key=lambda g: g.get("vram_gb") or 0)


def build_profile(disk_path: Path) -> dict:
    osi = os_info()
    gpus, extra = detect_gpus()
    ram = ram_info()
    primary = pick_primary(gpus)

    runtime = "cpu"          # what the engine installs for
    tier = 0
    notes: list[str] = []
    precision = {"nvfp4": False, "fp8": False, "bf16": False, "int8_convrot": False, "sage_attention": False}

    if primary and primary["vendor"] == "nvidia":
        runtime = "cuda"
        tier = vram_tier(primary["vram_gb"])
        arch = primary.get("arch")
        precision = {
            "nvfp4": arch == "blackwell",
            "fp8": arch in ("ada", "hopper", "blackwell"),
            "bf16": arch in ("ampere", "ada", "hopper", "blackwell"),
            "int8_convrot": arch in ("turing", "ampere", "ada", "hopper", "blackwell"),
            "sage_attention": arch in ("ampere", "ada", "hopper", "blackwell"),
        }
        if arch in ("pascal", "maxwell-or-older", "volta"):
            notes.append("Older NVIDIA card: newest PyTorch (CUDA 13) no longer supports it. Video goes to Kaggle.")
            tier = min(tier, 1)
        if primary.get("laptop"):
            notes.append("Laptop GPU: expect slower speeds than the desktop card with the same name.")
    elif primary and primary["vendor"] == "amd":
        runtime = "rocm"
        tier = vram_tier(primary["vram_gb"] or 0)
        precision["fp8"] = primary.get("arch") == "rdna4"
        precision["bf16"] = primary.get("arch") in ("rdna3", "rdna4")
        notes.append("AMD GPU: ComfyUI runs through ROCm. NVIDIA-only speed-ups (NVFP4, SageAttention) are skipped.")
        if osi["system"] == "windows":
            notes.append("ROCm on Windows needs an RX 6000/7000/9000 card and recent AMD drivers.")
    elif primary and primary["vendor"] == "apple":
        runtime = "mps"
        tier = mac_tier(primary["unified_memory_gb"])
        precision["bf16"] = True
        notes.append("Apple Silicon: images and voice run locally; video uses MLX builds (beta).")
        if osi.get("macos_version") and int(osi["macos_version"].split(".")[0]) < 15:
            notes.append("macOS 15 or newer is needed for the MLX video and voice models.")
    else:
        names = ", ".join(g["name"] for g in gpus) or "none found"
        notes.append(f"No supported GPU ({names}). {CPU_NOTE}")

    if runtime in ("cuda", "rocm") and ram["total_gb"] and ram["total_gb"] < 30 and tier >= 2:
        notes.append(f"Only {ram['total_gb']:.0f} GB RAM: big video models (LTX-2.5, H3) need 32 GB. They are marked 'tight'.")

    existing: list[str] = []
    try:   # another ComfyUI with models on this PC? Homefield can reuse them (homefield link-models)
        from .engine import find_existing_comfy
        existing = [str(x) for x in find_existing_comfy()]
    except Exception:  # noqa: BLE001
        pass
    if existing:
        notes.append(f"Existing ComfyUI found at {existing[0]}. Homefield can reuse its models: homefield link-models")

    cuda_choice = None
    if runtime == "cuda" and extra.get("driver_cuda"):
        try:
            dc = float(extra["driver_cuda"])
            cuda_choice = "13.0" if dc >= 13.0 else "12.9" if dc >= 12.9 else "12.8" if dc >= 12.8 else None
            if cuda_choice is None:
                notes.append(f"NVIDIA driver supports CUDA {extra['driver_cuda']} only. Update the driver (GeForce/Studio driver from nvidia.com) before installing.")
        except ValueError:
            pass

    return {
        "homefield_profile": 1,
        "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "os": osi,
        "cpu": cpu_info(),
        "ram": ram,
        "disk": disk_info(disk_path),
        "gpus": gpus,
        "primary_gpu": primary,
        "runtime": runtime,             # cuda | rocm | mps | cpu
        "tier": tier,                   # 0..5 (Mac: 0..4 on the unified-memory scale)
        "tier_scale": "mac" if runtime == "mps" else "vram",
        "precision": precision,
        "cuda_version_for_install": cuda_choice,
        "driver_cuda": extra.get("driver_cuda"),
        "existing_comfy": existing,
        "notes": notes,
    }


TIER_TEXT = {
    "vram": {0: "Tier 0 (no usable GPU: CPU + Kaggle)", 1: "Tier 1 (6-8 GB GPU)", 2: "Tier 2 (10-12 GB GPU)",
             3: "Tier 3 (16 GB GPU)", 4: "Tier 4 (24 GB GPU)", 5: "Tier 5 (32 GB+ GPU)"},
    "mac": {0: "Mac tier 0 (under 8 GB)", 1: "Mac tier 1 (8 GB)", 2: "Mac tier 2 (16 GB)",
            3: "Mac tier 3 (24-36 GB)", 4: "Mac tier 4 (48 GB+)"},
}


def summary(p: dict) -> str:
    g = p["primary_gpu"]
    gpu_line = (f"{g['name']} - {g.get('unified_memory_gb', g.get('vram_gb'))} GB"
                + (f" ({g.get('arch')})" if g.get("arch") else "")) if g else \
        "no supported GPU (" + (", ".join(x["name"] for x in p["gpus"]) or "none") + ")"
    lines = [
        "Homefield hardware check",
        f"  System : {p['os']['system']} {p['os'].get('windows_edition') or p['os'].get('macos_version') or p['os'].get('distro') or p['os']['release']} ({p['os']['machine']})",
        f"  CPU    : {p['cpu']['name']} ({p['cpu']['cores']} threads)",
        f"  RAM    : {p['ram']['total_gb']} GB",
        f"  GPU    : {gpu_line}",
        f"  Disk   : {p['disk']['free_gb']} GB free at {p['disk']['path']}",
        f"  Engine : {p['runtime']}" + (f" (CUDA {p['cuda_version_for_install']})" if p.get("cuda_version_for_install") else ""),
        f"  Result : {TIER_TEXT[p['tier_scale']][p['tier']]}",
    ]
    for n in p["notes"]:
        lines.append(f"  Note   : {n}")
    return "\n".join(lines)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--json", action="store_true", help="print JSON only")
    ap.add_argument("--disk", default=str(ROOT), help="folder where models will be stored (for the free-space check)")
    ap.add_argument("--no-save", action="store_true", help="do not write state/profile.json")
    args = ap.parse_args()

    profile = build_profile(Path(args.disk))
    if not args.no_save:
        STATE.mkdir(exist_ok=True)
        (STATE / "profile.json").write_text(json.dumps(profile, indent=2), encoding="utf-8")
    if args.json:
        print(json.dumps(profile, indent=2))
    else:
        print(summary(profile))
    return 0


if __name__ == "__main__":
    reconf = getattr(sys.stdout, "reconfigure", None)
    if reconf:
        reconf(encoding="utf-8", errors="replace")
    sys.exit(main())
