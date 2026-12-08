#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 || -z $1 ]]; then
  printf 'Usage: %s OUTPUT_DIR\n' "$0" >&2
  exit 2
fi

app_dir=$(CDPATH= cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
files=(server.mjs rounds.json projection.html controller.html)
for file in "${files[@]}"; do
  if [[ ! -f "$app_dir/$file" || -L "$app_dir/$file" ]]; then
    printf 'pen-game: missing required regular file: %s\n' "$file" >&2
    exit 1
  fi
done

output=$1
if [[ $output != /* ]]; then
  output=./$output
fi
mkdir -p -- "$output"
out_dir=$(CDPATH= cd -P -- "$output" && pwd -P)
tmp_tar=$(mktemp "$out_dir/.pen-game.XXXXXXXX")
trap 'rm -f -- "$tmp_tar"' EXIT

unset TAR_OPTIONS
COPYFILE_DISABLE=1 tar --format=ustar -cf - -C "$app_dir" "${files[@]}" > "$tmp_tar"
if ! entries=$(tar -tf - < "$tmp_tar") || [[ $entries != "$(printf '%s\n' "${files[@]}")" ]]; then
  printf 'pen-game: tar must contain exactly these files in order: %s\n' "${files[*]}" >&2
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then
  checksum=$(sha256sum < "$tmp_tar")
else
  checksum=$(shasum -a 256 < "$tmp_tar")
fi
sha=${checksum%% *}
tar_path="$out_dir/$sha.tar"
if [[ -d "$tar_path" || -L "$tar_path" ]]; then
  printf 'pen-game: invalid tar output path: %s\n' "$tar_path" >&2
  exit 1
fi
mv -f -- "$tmp_tar" "$tar_path"
printf 'tar: %s\nSHA-256: %s\n' "$tar_path" "$sha"
