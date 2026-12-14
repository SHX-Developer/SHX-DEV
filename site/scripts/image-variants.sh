#!/usr/bin/env bash
# Makes the 480w / 960w copies of every project screenshot (public/projects/*/*.webp).
# Run it after adding or replacing a screenshot:  npm run images
# Needs `cwebp` (brew install webp). The originals stay as they are.
set -euo pipefail
cd "$(dirname "$0")/../public/projects"

count=0
for file in */*.webp; do
  case "$file" in *-480.webp | *-960.webp) continue ;; esac
  base="${file%.webp}"
  for width in 480 960; do
    out="${base}-${width}.webp"
    # Skip copies that are already newer than their original.
    if [ -f "$out" ] && [ "$out" -nt "$file" ]; then continue; fi
    cwebp -quiet -q 80 -m 6 -resize "$width" 0 "$file" -o "$out"
    count=$((count + 1))
  done
done
echo "image variants written: $count"
