#!/bin/bash
set -eu
cd -- "$(dirname -- "$0")"
command -v node >/dev/null 2>&1 && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || {
  echo '請先安裝 Node.js 20 以上，並確認 node 在 PATH。' >&2
  exit 1
}
exec node ./kit.mjs stop
