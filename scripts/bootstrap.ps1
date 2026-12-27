# Homefield bootstrap for Windows.
# Installs the two tools Homefield needs (uv for Python, Git for downloading ComfyUI),
# sets up Homefield's Python environment and checks your PC.
# Run from the homefield folder:   powershell -ExecutionPolicy Bypass -File scripts\bootstrap.ps1

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
Write-Host "`n== Homefield setup ==" -ForegroundColor Cyan

# 1. uv (fast Python installer from Astral)
$env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
    Write-Host "Installing uv (Python manager)..."
    powershell -ExecutionPolicy ByPass -NoProfile -Command "irm https://astral.sh/uv/install.ps1 | iex"
    $env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
}
uv --version

# 2. Git (ComfyUI is downloaded with git)
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "Installing Git..."
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        winget install --id Git.Git -e --source winget --silent --accept-package-agreements --accept-source-agreements --disable-interactivity
        $env:Path = "C:\Program Files\Git\cmd;$env:LOCALAPPDATA\Programs\Git\cmd;$env:Path"
    } else {
        Write-Host "Please install Git from https://git-scm.com/download/win and run this again." -ForegroundColor Yellow
        exit 1
    }
}
git --version
# ComfyUI's custom nodes can have long paths; this avoids "Filename too long" in git.
git config --global core.longpaths true

# 3. Homefield's own Python environment (Python 3.12 is downloaded automatically)
Write-Host "Setting up Homefield..."
uv sync --extra kaggle --extra fal --python 3.12
if ($LASTEXITCODE -ne 0) { Write-Host "uv sync failed" -ForegroundColor Red; exit 1 }

# 4. NVIDIA driver check (only matters for NVIDIA cards)
$smi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
if (-not $smi -and (Test-Path "C:\Windows\System32\nvidia-smi.exe")) { $smi = "C:\Windows\System32\nvidia-smi.exe" }
if ($smi) {
    $drv = & nvidia-smi --query-gpu=driver_version --format=csv,noheader 2>$null
    Write-Host "NVIDIA driver: $drv"
}

# 5. PC check
uv run homefield detect
Write-Host "`nDone. Next: tell your AI helper: Set up Homefield (in OpenCode: /setup)   (or run: uv run homefield recommend --use-cases photo,video_real,voice)" -ForegroundColor Green
