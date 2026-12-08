#!/bin/bash
# IMAP 正式每日資料備份：用唯讀 reader 取 status／latest／packet／release，寫進 data/imap-daily 分支並 push。
# 依本人 2026-10-15「以 GitHub 當備份」指示。只讀正式機，不寫正式機；不含任何秘密。
set -euo pipefail
W=${IMAP_BACKUP_WORKTREE:-/mnt/data/worktrees/jcv-courses-data}
KEY=${IMAP_READER_KEY:-$HOME/.ssh/jcv-imap-reader}
reader() {
  ssh -F /dev/null -i "$KEY" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
    -o ConnectTimeout=15 -o HostKeyAlias=compute.6713727124463636319 -o GlobalKnownHostsFile=/dev/null \
    -o UserKnownHostsFile="$HOME/.ssh/google_compute_known_hosts" -o ClearAllForwardings=yes \
    jcv-imap-reader@34.80.207.76 "$@"
}
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
reader status > "$tmp/status.json"
reader latest > "$tmp/latest.json"
day=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["marketTradeDate"])' "$tmp/latest.json")
rel=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["releaseId"])' "$tmp/latest.json")
[[ $rel =~ ^202[0-9]{5}-[0-9]{4}-[a-f0-9]{8}$ ]] || { echo "bad releaseId: $rel"; exit 2; }
reader packet "$rel" > "$tmp/packet.json"
reader release "$rel" > "$tmp/release.json"
for f in status latest packet release; do python3 -I -c 'import json,sys; json.load(open(sys.argv[1]))' "$tmp/$f.json"; done
cd "$W"; git pull -q --ff-only origin data/imap-daily || true
dest="daily/$day/$rel"; mkdir -p "$dest"
cp "$tmp/status.json" "$tmp/latest.json" "$tmp/packet.json" "$tmp/release.json" "$dest/"
(cd "$dest" && sha256sum status.json latest.json packet.json release.json > SHA256SUMS)
git add daily
if git diff --cached --quiet; then echo "no change ($day $rel)"; exit 0; fi
git commit -q -m "data(imap): backup $day release $rel"
git push -q origin data/imap-daily
echo "backed up $day $rel"
