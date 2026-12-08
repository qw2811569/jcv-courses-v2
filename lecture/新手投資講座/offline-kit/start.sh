#!/bin/bash
set -eu
cd -- "$(dirname -- "$0")"
command -v node >/dev/null 2>&1 && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || {
  echo '請先安裝 Node.js 20 以上，並確認 node 在 PATH。' >&2
  exit 1
}
node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major >= 24 || major === 22 && minor >= 13 || major === 20 && minor >= 19 ? 0 : 1)' || {
  echo '建立講稿需要 Node.js 20.19+（20.x）、22.13+（22.x）或 24 以上。' >&2
  exit 1
}
exec node ./kit.mjs start
