#!/usr/bin/env bash
set -euo pipefail
OUT_DIR="$(cd "$(dirname "$0")" && pwd)"
REMOTE="jcv-dev"
BASELINE="f13ef2f65e6741eed76bda712b1daf8d06cd5aa8e6aa33f492832c7348b38d55"
test -f "$OUT_DIR/remote-publish.json"
RELEASE="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["release_id"])' "$OUT_DIR/remote-publish.json")"
ssh -o BatchMode=yes "$REMOTE" 'bash -s' -- "$RELEASE" "$BASELINE" <<'REMOTE_ROLLBACK'
set -euo pipefail
release_id="$1"; baseline="$2"; root=/var/www/invest-class-public
current="$(basename "$(readlink -f "$root/current")")"
test "$current" = "$release_id" && test -d "$root/releases/$baseline"
next="$root/current.rollback-r125"
test ! -e "$next" && test ! -L "$next"
ln -s "$root/releases/$baseline" "$next"
mv -Tf "$next" "$root/current"
test "$(basename "$(readlink -f "$root/current")")" = "$baseline"
printf 'R125_ROLLBACK_PASS current=%s\n' "$baseline"
REMOTE_ROLLBACK
