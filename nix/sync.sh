#!/usr/bin/env bash
# Copies the latest compiler messages into versions of the site:
# nix/sync.sh v2 v3
set -euo pipefail
cd "$(dirname "$0")/.."
samples=$(nix build .#samples --no-link --print-out-paths)
for v in "$@"; do
  { printf 'window.SAMPLES = '; cat "$samples"; printf ';\n'; } > "$v/samples.js"
  if [ -e "$v/night.js" ]; then
    story=$(nix build .#story --no-link --print-out-paths)
    { printf 'window.STORY = '; cat "$story"; printf ';\n'; } > "$v/story.js"
  fi
done
