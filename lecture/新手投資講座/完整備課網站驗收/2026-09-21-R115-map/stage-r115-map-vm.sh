#!/usr/bin/env bash
set -euo pipefail

# Stage only the R115-map files that changed after the R115-map public release; teaching R88 remains frozen.
# The remote current pointer is never edited in place: copy the live release,
# replace the declared files, verify every hash, then switch atomically.

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="$(cd "$(dirname "$0")" && pwd)"
STAGE="${TMPDIR:-/tmp}/course-r115-map-hub-public-stage"
REMOTE="jcv-dev"
REMOTE_STAGE="/tmp/course-r115-map-hub-public-stage"

rm -rf "$STAGE"
mkdir -p "$STAGE/materials" "$STAGE/course" "$STAGE/signup" "$STAGE/host" "$STAGE/dashboard"
cp "$ROOT_DIR/分享教材/market-observer.html" "$STAGE/materials/market-observer.html"

(cd "$STAGE" && sha256sum materials/market-observer.html > manifest.sha256)
# R115-map：tar 直接串進 ssh，本機不留 payload 副本。
# tee 一份給 sha256sum，讓「送出去的 bytes」與「遠端收到的 bytes」可以對帳；
# 真正的完整性仍由遠端 sha256sum -c manifest.sha256 逐檔驗。
manifest_sha="$(sha256sum "$STAGE/manifest.sha256" | awk '{print $1}')"
ssh "$REMOTE" "rm -rf '$REMOTE_STAGE' && mkdir -p '$REMOTE_STAGE'"
scp "$STAGE/manifest.sha256" "$REMOTE:$REMOTE_STAGE/manifest.sha256"
COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -cf - materials/market-observer.html \
  | tee >(sha256sum | awk '{print $1}' > "$STAGE/.payload-local.sha") \
  | ssh "$REMOTE" "cat > '$REMOTE_STAGE/payload.tar'"
payload_sha="$(cat "$STAGE/.payload-local.sha")"
remote_payload_sha="$(ssh "$REMOTE" "sha256sum '$REMOTE_STAGE/payload.tar' | awk '{print \$1}'")"
test "$payload_sha" = "$remote_payload_sha" \
  || { echo "payload 串流後兩端 sha 不同：本機 $payload_sha 遠端 $remote_payload_sha" >&2; exit 1; }
