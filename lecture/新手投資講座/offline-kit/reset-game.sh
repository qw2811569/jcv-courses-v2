#!/bin/bash
set -eu
cd -- "$(dirname -- "$0")"
command -v node >/dev/null 2>&1 && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || {
  echo '請先安裝 Node.js 20 以上，並確認 node 在 PATH。' >&2
  exit 1
}
printf '清除本機遊戲進度與玩家，講稿不受影響。確認請輸入 yes：' >&2
IFS= read -r answer || exit 1
if [[ "$answer" != yes ]]; then
  echo '已取消，遊戲未重設。'
  exit 1
fi
exec node ./kit.mjs reset
