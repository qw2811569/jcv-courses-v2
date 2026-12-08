#!/usr/bin/env bash
set -euo pipefail

# Publish only the R62 files that changed after the R32/R20 public release.
# The remote current pointer is never edited in place: copy the live release,
# replace the declared files, verify every hash, then switch atomically.

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="$(cd "$(dirname "$0")" && pwd)"
STAGE="${TMPDIR:-/tmp}/course-r62-public-stage"
REMOTE="jcv-dev"
REMOTE_STAGE="/tmp/course-r62-public-stage"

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
# R62：不落本機 payload 副本（上一次就是本機 tar 寫到一半磁碟滿、產出截斷包）。
# replay 階段只把 tar 串進 sha256sum，量出 payload 會長什麼樣，不寫檔。
payload_sha="$(COPYFILE_DISABLE=1 tar --no-xattrs -C "$STAGE" -cf - . | sha256sum | awk '{print $1}')"
manifest_sha="$(sha256sum "$STAGE/manifest.sha256" | awk '{print $1}')"
printf 'R62_STAGE_REPLAY payload_sha=%s manifest_sha=%s\n' "$payload_sha" "$manifest_sha"

# replay 純本機：不碰遠端，連 /tmp 都不寫。實際傳輸由 publish-r62-vm.sh 串流完成。

