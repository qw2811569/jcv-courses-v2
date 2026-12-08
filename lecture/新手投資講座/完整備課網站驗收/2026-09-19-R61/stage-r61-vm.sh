#!/usr/bin/env bash
set -euo pipefail

# Publish only the R61 files that changed after the R32/R20 public release.
# The remote current pointer is never edited in place: copy the live release,
# replace the declared files, verify every hash, then switch atomically.

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="$(cd "$(dirname "$0")" && pwd)"
PAYLOAD="${TMPDIR:-/tmp}/course-r61-public-payload.tar"
STAGE="${TMPDIR:-/tmp}/course-r61-public-stage"
REMOTE="jcv-dev"
REMOTE_STAGE="/tmp/course-r61-public-stage"

rm -rf "$STAGE"
mkdir -p "$STAGE/materials" "$STAGE/course" "$STAGE/signup" "$STAGE/host" "$STAGE/dashboard"
cp "$ROOT_DIR/分享教材/course-hub.html" "$STAGE/materials/course-hub.html"
cp "$ROOT_DIR/分享教材/classroom.html" "$STAGE/materials/classroom.html"
cp "$ROOT_DIR/分享教材/after-class.html" "$STAGE/materials/after-class.html"
cp "$ROOT_DIR/分享教材/arrival.html" "$STAGE/materials/arrival.html"
cp "$ROOT_DIR/分享教材/market-observer.html" "$STAGE/materials/market-observer.html"
cp "$ROOT_DIR/分享教材/pen-market-game.html" "$STAGE/materials/pen-market-game.html"
cp "$ROOT_DIR/分享教材/valuation-ai-ccl.html" "$STAGE/materials/valuation-ai-ccl.html"
cp "$ROOT_DIR/新手投資講座-招生簡章-2026-09-20.pdf" "$STAGE/materials/招生簡章-2026-09-20.pdf"
cp "$ROOT_DIR/新手投資講座-課程內容.html" "$STAGE/course/index.html"
cp "$ROOT_DIR/新手投資講座-報名資訊.html" "$STAGE/signup/index.html"
cp "$ROOT_DIR/新手投資講座-講師介紹.html" "$STAGE/host/index.html"
cp "$ROOT_DIR/新手投資講座-持倉看板.html" "$STAGE/dashboard/index.html"

(cd "$STAGE" && sha256sum \
  materials/course-hub.html materials/classroom.html materials/after-class.html materials/arrival.html materials/market-observer.html materials/pen-market-game.html materials/valuation-ai-ccl.html materials/招生簡章-2026-09-20.pdf \
  course/index.html signup/index.html host/index.html dashboard/index.html \
  > manifest.sha256)
COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -cf "$PAYLOAD" .
payload_sha="$(sha256sum "$PAYLOAD" | awk '{print $1}')"
manifest_sha="$(sha256sum "$STAGE/manifest.sha256" | awk '{print $1}')"

ssh "$REMOTE" "rm -rf '$REMOTE_STAGE' && mkdir -p '$REMOTE_STAGE'"
scp "$PAYLOAD" "$REMOTE:$REMOTE_STAGE/payload.tar"
scp "$STAGE/manifest.sha256" "$REMOTE:$REMOTE_STAGE/manifest.sha256"

