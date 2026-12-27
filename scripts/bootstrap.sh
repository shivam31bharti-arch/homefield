#!/usr/bin/env sh
# Homefield bootstrap for macOS and Linux.
# Installs uv (Python manager), checks Git, sets up Homefield's Python env and checks your PC.
# Run from the homefield folder:   sh scripts/bootstrap.sh
set -e
cd "$(dirname "$0")/.."
printf "\n== Homefield setup ==\n"
# Zips made on Windows drop the execute bit; the double-click shortcut needs it.
chmod +x "Start Homefield.command" start.sh scripts/hf.sh 2>/dev/null || true

export PATH="$HOME/.local/bin:$PATH"
if ! command -v uv >/dev/null 2>&1; then
  echo "Installing uv (Python manager)..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="$HOME/.local/bin:$PATH"
fi
uv --version

# Not `command -v git`: on a Mac /usr/bin/git always exists (a stub that opens the Command Line Tools installer).
if ! git --version >/dev/null 2>&1; then
  if [ "$(uname)" = "Darwin" ]; then
    echo "Git is missing. A window will ask to install Apple's Command Line Tools: click Install, then run this again."
    xcode-select --install || true
  else
    echo "Git is missing. Install it (e.g. sudo apt install git) and run this again."
  fi
  exit 1
fi
git --version

echo "Setting up Homefield..."
uv sync --extra kaggle --extra fal --python 3.12

uv run homefield detect
printf "\nDone. Next: tell your AI helper: Set up Homefield (in OpenCode: /setup)\n"
