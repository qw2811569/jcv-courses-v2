#!/bin/bash
# JC-124: export one reviewed commit into an immutable producer release directory (HA runs this).
# Usage: export-release.sh <git repo dir> <40-hex commit> <releases dir on SSD> <abs npm>
# Result: <releases dir>/<commit>/ with .jcv-release.json, the runtime file set and locked node_modules.
# It never overwrites, never runs the producer, never touches launchd, data roots or credentials.
set -euo pipefail
umask 022
repo=$1; commit=$2; releases=$3; npm=$4
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || { echo 'STOP bad commit'; exit 2; }
[[ "$releases" = /* && -d "$releases" && ! -L "$releases" ]] || { echo 'STOP releases dir must be an existing absolute real directory'; exit 2; }
[[ -x "$npm" ]] || { echo 'STOP npm not executable'; exit 2; }
dest="$releases/$commit"
[[ ! -e "$dest" ]] || { echo "STOP $dest already exists (releases are immutable)"; exit 2; }
git -C "$repo" cat-file -e "$commit^{commit}"
tree=$(git -C "$repo" rev-parse "$commit^{tree}")
staging=$(mktemp -d "$releases/.staging-$commit.XXXXXX")
trap 'echo "STOP staging kept for inspection: $staging"' ERR
git -C "$repo" archive --format=tar "$commit" -- \
  'lecture/新手投資講座/industry-map' 'docs/specs/imap' 'docs/data/imap-prediction-ledger' \
  'frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide' \
  'scripts/imap' 'package.json' 'package-lock.json' | tar -x -C "$staging"
printf '{"schema":"jcv.imap-producer-release/v1","commit":"%s","tree":"%s"}\n' "$commit" "$tree" > "$staging/.jcv-release.json"
(cd "$staging" && PATH="$(dirname "$npm"):/usr/bin:/bin" "$npm" ci --ignore-scripts --no-audit --no-fund)
for m in ajv parse5 playwright; do [[ -f "$staging/node_modules/$m/package.json" ]] || { echo "STOP node_modules/$m missing"; exit 2; }; done
[[ -z "$(find "$staging" -name .git -print -quit)" ]] || { echo 'STOP .git inside export'; exit 2; }
chmod -R go-w "$staging"
mv "$staging" "$dest"
trap - ERR
printf 'EXPORTED %s tree=%s files=%s\n' "$dest" "$tree" "$(find "$dest" -type f -not -path '*/node_modules/*' | wc -l | tr -d ' ')"
