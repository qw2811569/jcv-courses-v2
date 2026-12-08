#!/usr/bin/env bash
set -euo pipefail

PHASE="${1:-}"
OUT_DIR="$(cd "$(dirname "$0")" && pwd)"
COURSE_DIR="$(cd "$OUT_DIR/../.." && pwd)"
MARKET_BUILDER="$COURSE_DIR/../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/build-observer.mjs"
STAGE="$OUT_DIR/stage"
REMOTE="jcv-dev"
REMOTE_STAGE="/tmp/course-r126-stage"
REMOTE_REPLAY="/tmp/course-r126-replay"
BASELINE="6330dd1296ba00fcb05356f45a25a9d92e94c321ef6f4e4055e5921fe42bf9ab"
BASELINE_HUB="eb620ad7c67a1109fc846f4fd565c62bac422027538f53b421a1cd6d7d6ebf6a"
BASELINE_OBSERVER="3fd907713ac933332878cdab1f9cded805aff89bdeffda0e7ae7305c7703d8b2"

stage_local() {
  node "$MARKET_BUILDER"
  rm -rf "$STAGE"
  mkdir -p "$STAGE/materials"
  cp "$COURSE_DIR/分享教材/market-observer.html" "$STAGE/materials/market-observer.html"
  (cd "$STAGE" && sha256sum materials/market-observer.html > manifest.sha256)
}

case "$PHASE" in
  stage)
    stage_local
    printf 'R126_STAGE_PASS page_sha=%s manifest_sha=%s\n' \
      "$(awk '{print $1}' "$STAGE/manifest.sha256")" \
      "$(sha256sum "$STAGE/manifest.sha256" | awk '{print $1}')"
    ;;
  replay)
    stage_local
    ssh -o BatchMode=yes "$REMOTE" 'bash -s' -- "$BASELINE" "$BASELINE_HUB" "$BASELINE_OBSERVER" <<'REMOTE_BASELINE'
set -euo pipefail
root=/var/www/invest-class-public; current="$(readlink -f "$root/current")"
test "$(basename "$current")" = "$1"
test "$(sha256sum "$current/materials/course-hub.html" | awk '{print $1}')" = "$2"
test "$(sha256sum "$current/materials/market-observer.html" | awk '{print $1}')" = "$3"
printf 'R126_BASELINE_PASS %s\n' "$1"
REMOTE_BASELINE
    ssh -o BatchMode=yes "$REMOTE" "rm -rf '$REMOTE_STAGE' '$REMOTE_REPLAY' && mkdir -p '$REMOTE_STAGE'"
    scp "$STAGE/manifest.sha256" "$STAGE/materials/market-observer.html" "$REMOTE:$REMOTE_STAGE/"
    ssh -o BatchMode=yes "$REMOTE" 'bash -s' -- "$REMOTE_STAGE" "$REMOTE_REPLAY" "$BASELINE" "$BASELINE_HUB" "$BASELINE_OBSERVER" <<'REMOTE_REPLAY'
set -euo pipefail
stage="$1"; replay="$2"; root=/var/www/invest-class-public
current="$(readlink -f "$root/current")"
test "$(basename "$current")" = "$3"
test "$(sha256sum "$current/materials/course-hub.html" | awk '{print $1}')" = "$4"
test "$(sha256sum "$current/materials/market-observer.html" | awk '{print $1}')" = "$5"
mkdir "$replay"; cp -a "$current/." "$replay/"
install -m 0644 "$stage/market-observer.html" "$replay/materials/market-observer.html"
cp "$stage/manifest.sha256" "$replay/manifest.sha256"
(cd "$replay" && sha256sum -c manifest.sha256)
test "$(sha256sum "$replay/materials/course-hub.html" | awk '{print $1}')" = "$4"
test "$(sha256sum "$replay/materials/after-class.html" | awk '{print $1}')" = 0a2a9c0db548b190044f128d03b87df5d18910629fe6a22b0f822665bea85dd0
test "$(sha256sum "$replay/materials/valuation-ai-ccl.html" | awk '{print $1}')" = ee50142ac1921e77064c21940cfea2a024032a1066ebd3d6fa4c68d23c90ca95
python3 - "$replay/materials/market-observer.html" <<'PY'
from pathlib import Path
import sys
text=Path(sys.argv[1]).read_text()
for phrase in ['因子缺口','待驗／反向因子與重大缺口','待驗：缺','展望待驗：轉']:
    assert phrase in text, phrase
print('R126_REPLAY_HTML_PASS: factor statuses and reasons are visible')
PY
printf 'R126_REMOTE_REPLAY_PASS baseline=%s\n' "$3"
REMOTE_REPLAY
    sha256sum "$STAGE/manifest.sha256" | awk '{print $1}' > "$OUT_DIR/replay-approved-manifest.sha256"
    printf '{"result":"PASS","baseline_release":"%s","manifest_sha256":"%s","scope":"market-observer only","other_public_assets":"byte-identical"}\n' \
      "$BASELINE" "$(cat "$OUT_DIR/replay-approved-manifest.sha256")" > "$OUT_DIR/replay.json"
    cat "$OUT_DIR/replay.json"
    ;;
  publish)
    test -f "$OUT_DIR/replay.json" && grep -q '"result":"PASS"' "$OUT_DIR/replay.json"
    stage_local
    manifest_sha="$(sha256sum "$STAGE/manifest.sha256" | awk '{print $1}')"
    approved_sha="$(awk 'NF {print $1; exit}' "$OUT_DIR/replay-approved-manifest.sha256")"
    test "$manifest_sha" = "$approved_sha" || { echo 'R126 approved manifest drift' >&2; exit 1; }
    COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -cf "$STAGE/payload.tar" materials/market-observer.html manifest.sha256
    payload_sha="$(sha256sum "$STAGE/payload.tar" | awk '{print $1}')"
    ssh -o BatchMode=yes "$REMOTE" "rm -rf '$REMOTE_STAGE' && mkdir -p '$REMOTE_STAGE'"
    scp "$STAGE/manifest.sha256" "$STAGE/payload.tar" "$REMOTE:$REMOTE_STAGE/"
    remote_json="$(ssh -o BatchMode=yes "$REMOTE" 'bash -s' -- "$REMOTE_STAGE" "$BASELINE" "$BASELINE_HUB" "$BASELINE_OBSERVER" "$payload_sha" "$manifest_sha" <<'REMOTE_PUBLISH'
set -euo pipefail
stage="$1"; root=/var/www/invest-class-public; expected="$2"
current="$(readlink -f "$root/current")"; baseline="$(basename "$current")"
test "$baseline" = "$expected"
test "$(sha256sum "$current/materials/course-hub.html" | awk '{print $1}')" = "$3"
test "$(sha256sum "$current/materials/market-observer.html" | awk '{print $1}')" = "$4"
test "$(sha256sum "$stage/payload.tar" | awk '{print $1}')" = "$5"
test "$(sha256sum "$stage/manifest.sha256" | awk '{print $1}')" = "$6"
payload_sha="$5"; manifest_sha="$6"
release_id="$(printf '%s\n%s\n%s\n' "$baseline" "$payload_sha" "$manifest_sha" | sha256sum | awk '{print $1}')"
release="$root/releases/$release_id"; next="$root/current.next-r126"
test ! -e "$release" && test ! -L "$release" && test ! -e "$next" && test ! -L "$next"
mkdir "$release"; cp -a "$current/." "$release/"
tar -xf "$stage/payload.tar" -C "$release"
(cd "$release" && sha256sum -c "$stage/manifest.sha256")
printf '{"release_id":"%s","baseline_release":"%s","payload_sha256":"%s","manifest_sha256":"%s","changed":["materials/market-observer.html"]}\n' "$release_id" "$baseline" "$payload_sha" "$manifest_sha" > "$release/.jcv-r126-release.json"
ln -s "$release" "$next"; mv -Tf "$next" "$root/current"
test "$(readlink -f "$root/current")" = "$release"
(cd "$release" && sha256sum -c "$stage/manifest.sha256")
printf '{"release_id":"%s","baseline_release":"%s","payload_sha256":"%s","manifest_sha256":"%s","current":"%s"}\n' "$release_id" "$baseline" "$payload_sha" "$manifest_sha" "$(readlink -f "$root/current")"
REMOTE_PUBLISH
 )"
    printf '%s\n' "$remote_json" > "$OUT_DIR/remote-publish.json"
    python3 - "$OUT_DIR/remote-publish.json" "$STAGE/manifest.sha256" <<'PY'
import json,pathlib,sys
p=pathlib.Path(sys.argv[1]); lines=p.read_text().splitlines()
data=json.loads(next(line for line in reversed(lines) if line.lstrip().startswith('{')))
data['local_manifest']=pathlib.Path(sys.argv[2]).read_text().splitlines()
p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
PY
    cat "$OUT_DIR/remote-publish.json"
    ;;
  *) echo "usage: $0 stage|replay|publish" >&2; exit 2 ;;
esac
