#!/usr/bin/env sh
# Run a Homefield command even if uv was installed in this session (PATH not refreshed yet).
# Usage: sh scripts/hf.sh detect
cd "$(dirname "$0")/.." || exit 1
export PATH="$HOME/.local/bin:$PATH"
exec uv run homefield "$@"
