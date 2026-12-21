# Run a Homefield command even if uv/Git were installed in this session (PATH not refreshed yet).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/hf.ps1 detect
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:Path = "$env:USERPROFILE\.local\bin;C:\Program Files\Git\cmd;$env:LOCALAPPDATA\Programs\Git\cmd;$env:Path"
uv run homefield @args
exit $LASTEXITCODE
