@echo off
REM Double-click to open Homefield studio
cd /d "%~dp0"
set "PATH=%USERPROFILE%\.local\bin;%PATH%"
where uv >nul 2>nul || (echo Homefield is not set up yet. Open this folder in OpenCode and type /setup & pause & exit /b 1)
uv run homefield start
pause
