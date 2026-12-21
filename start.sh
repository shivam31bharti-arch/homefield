#!/usr/bin/env sh
# Double-click (Mac) or run (Linux) to open Homefield studio
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:$PATH"
uv run homefield start
