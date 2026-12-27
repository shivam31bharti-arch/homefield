@echo off
REM Double-click to open Homefield studio
cd /d "%~dp0"
set "PATH=%USERPROFILE%\.local\bin;%PATH%"
where uv >nul 2>nul || (echo Homefield is not set up yet. Open this folder in your AI helper and type: Read AGENTS.md and set up Homefield & pause & exit /b 1)
uv run homefield start
pause
