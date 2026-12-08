#!/usr/bin/env bash
set -euo pipefail

remote="${GAME_REMOTE:-jcv-dev}"
case "${1:-}" in
  '') page='host.html' ;;
  --live) page='live/host.html' ;;
  --real) page='real/host.html' ;;
  --v2) page='real-v2/host.html' ;;
  *) echo '用法：show-host-link.sh [--live|--real|--v2]' >&2; exit 2 ;;
esac
token="$(ssh -n -o BatchMode=yes "$remote" "sudo -n sed -n 's/^HOST_TOKEN=//p' /etc/stock-game-929.env")"
if test "${#token}" -lt 24; then
  echo '找不到有效的主持權限；請確認 VM 的 /etc/stock-game-929.env。' >&2
  exit 1
fi
printf 'https://34-80-207-76.sslip.io/invest-class/game-929/%s#token=%s\n' "$page" "$token"
