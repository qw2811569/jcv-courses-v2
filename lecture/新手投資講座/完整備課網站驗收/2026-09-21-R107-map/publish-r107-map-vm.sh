#!/usr/bin/env bash
set -euo pipefail

# Publish only the R107-map files that changed after the R107-map public release; teaching R88 remains frozen.
# The remote current pointer is never edited in place: copy the live release,
# replace the declared files, verify every hash, then switch atomically.

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="$(cd "$(dirname "$0")" && pwd)"
STAGE="${TMPDIR:-/tmp}/course-r107-map-hub-public-stage"
REMOTE="jcv-dev"
REMOTE_STAGE="/tmp/course-r107-map-hub-public-stage"
APPROVED_MANIFEST_SHA_FILE="$OUT_DIR/replay-approved-manifest.sha256"

rm -rf "$STAGE"
mkdir -p "$STAGE/materials" "$STAGE/course" "$STAGE/signup" "$STAGE/host" "$STAGE/dashboard"
cp "$ROOT_DIR/分享教材/market-observer.html" "$STAGE/materials/market-observer.html"

(cd "$STAGE" && sha256sum materials/market-observer.html > manifest.sha256)
# R107-map：tar 直接串進 ssh，本機不留 payload 副本。
# tee 一份給 sha256sum，讓「送出去的 bytes」與「遠端收到的 bytes」可以對帳；
# 真正的完整性仍由遠端 sha256sum -c manifest.sha256 逐檔驗。
manifest_sha="$(sha256sum "$STAGE/manifest.sha256" | awk '{print $1}')"
# Publishing deliberately restages from current source bytes.  Those bytes must
# still equal the manifest that passed replay; otherwise fail before any remote
# mutation.  The replay operator writes the approved digest after replay.
test -f "$APPROVED_MANIFEST_SHA_FILE" \
  || { echo "缺 replay 核准雜湊：$APPROVED_MANIFEST_SHA_FILE" >&2; exit 1; }
approved_manifest_sha="$(awk 'NF {print $1; exit}' "$APPROVED_MANIFEST_SHA_FILE")"
test "${#approved_manifest_sha}" -eq 64 \
  || { echo "replay 核准雜湊長度不是64：$approved_manifest_sha" >&2; exit 1; }
case "$approved_manifest_sha" in
  *[!0-9a-f]*) echo "replay 核准雜湊格式錯誤：$approved_manifest_sha" >&2; exit 1 ;;
esac
test "$manifest_sha" = "$approved_manifest_sha" \
  || { echo "restage內容漂移：replay=$approved_manifest_sha restage=$manifest_sha" >&2; exit 1; }
ssh "$REMOTE" "rm -rf '$REMOTE_STAGE' && mkdir -p '$REMOTE_STAGE'"
scp "$STAGE/manifest.sha256" "$REMOTE:$REMOTE_STAGE/manifest.sha256"
COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -cf - materials/market-observer.html \
  | tee >(sha256sum | awk '{print $1}' > "$STAGE/.payload-local.sha") \
  | ssh "$REMOTE" "cat > '$REMOTE_STAGE/payload.tar'"
payload_sha="$(cat "$STAGE/.payload-local.sha")"
remote_payload_sha="$(ssh "$REMOTE" "sha256sum '$REMOTE_STAGE/payload.tar' | awk '{print \$1}'")"
test "$payload_sha" = "$remote_payload_sha" \
  || { echo "payload 串流後兩端 sha 不同：本機 $payload_sha 遠端 $remote_payload_sha" >&2; exit 1; }

remote_json="$(ssh "$REMOTE" 'bash -s' -- "$REMOTE_STAGE" <<'REMOTE_SCRIPT'
set -euo pipefail
stage="$1"
root=/var/www/invest-class-public
current="$(readlink -f "$root/current")"
baseline="$(basename "$current")"
test "$baseline" = "2d9382702e6edc896d172d6def40feac988238aa6d8703c5afe75a1ef751e19e"
test -d "$current"
test -f "$stage/payload.tar"
test -f "$stage/manifest.sha256"

payload_sha="$(sha256sum "$stage/payload.tar" | awk '{print $1}')"
manifest_sha="$(sha256sum "$stage/manifest.sha256" | awk '{print $1}')"
release_id="$(printf '%s\n%s\n%s\n' "$baseline" "$payload_sha" "$manifest_sha" | sha256sum | awk '{print $1}')"
release="$root/releases/$release_id"
next="$root/current.next-r107-map"
test ! -e "$release" && test ! -L "$release"
test ! -e "$next" && test ! -L "$next"

mkdir "$release"
cp -a "$current/." "$release/"
tar -xf "$stage/payload.tar" -C "$release"
(cd "$release" && sha256sum -c "$stage/manifest.sha256")

cat > "$release/.jcv-r107-map-release.json" <<EOF
{
  "release_id": "$release_id",
  "baseline_release": "$baseline",
  "payload_sha256": "$payload_sha",
  "manifest_sha256": "$manifest_sha",
  "changed": ["materials/market-observer.html"]
}
EOF
python3 - "$current" "$release" <<'BOUNDARY'
from pathlib import Path
import hashlib,sys
old,new=map(Path,sys.argv[1:])
def inventory(p):
 return {str(f.relative_to(p)):hashlib.sha256(f.read_bytes()).hexdigest() for f in p.rglob('*') if f.is_file()}
a,b=inventory(old),inventory(new)
changed={k for k in a.keys()|b.keys() if a.get(k)!=b.get(k)}
assert changed=={'materials/market-observer.html','.jcv-r107-map-release.json'},changed
print('RELEASE_FILE_BOUNDARY_PASS')
BOUNDARY
ln -s "$release" "$next"
mv -Tf "$next" "$root/current"
test "$(readlink -f "$root/current")" = "$release"
(cd "$release" && sha256sum -c "$stage/manifest.sha256")
printf '{"release_id":"%s","baseline_release":"%s","payload_sha256":"%s","manifest_sha256":"%s","current":"%s"}\n' \
  "$release_id" "$baseline" "$payload_sha" "$manifest_sha" "$(readlink -f "$root/current")"
REMOTE_SCRIPT
)"

printf '%s\n' "$remote_json" > "$OUT_DIR/remote-publish.log"
printf '%s\n' "$remote_json" | grep -Fx 'RELEASE_FILE_BOUNDARY_PASS'
printf '%s\n' "$remote_json" > "$OUT_DIR/remote-publish.json.tmp"
python3 - "$OUT_DIR/remote-publish.json.tmp" "$OUT_DIR/remote-publish.json" "$STAGE/manifest.sha256" "$payload_sha" <<'PY'
import json, pathlib, sys
raw = pathlib.Path(sys.argv[1]).read_text().strip().splitlines()[-1]
data = json.loads(raw)
data['local_manifest'] = pathlib.Path(sys.argv[3]).read_text().splitlines()
data['local_payload_sha256'] = sys.argv[4]
data['release_file_boundary_pass'] = 'RELEASE_FILE_BOUNDARY_PASS' in pathlib.Path(sys.argv[1]).read_text().splitlines()
assert data['release_file_boundary_pass']
data['payload_streamed'] = True
data['payload_local_copy'] = False
pathlib.Path(sys.argv[2]).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
PY
rm -f "$OUT_DIR/remote-publish.json.tmp"
printf 'VM_R107-map_PUBLISH_PASS %s\n' "$OUT_DIR/remote-publish.json"
