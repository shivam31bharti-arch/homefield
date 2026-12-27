#!/usr/bin/env sh
# Double-click (Mac) or run (Linux) to open Homefield studio
cd "$(dirname "$0")" || { echo "Can't open the Homefield folder."; exit 1; }
export PATH="$HOME/.local/bin:$PATH"
if ! command -v uv >/dev/null 2>&1; then
  echo "Homefield is not set up yet. Open this folder in your AI helper and type: Read AGENTS.md and set up Homefield"
  printf "Press Enter to close..."
  read -r _
  exit 1
fi
uv run homefield start
