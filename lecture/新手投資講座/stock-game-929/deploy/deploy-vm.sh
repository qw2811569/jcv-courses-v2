#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${GAME_REMOTE:-jcv-dev}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

COPYFILE_DISABLE=1 tar -C "$APP_DIR" --exclude='./deploy' --exclude='*.test.mjs' -cf "$TMP_DIR/app.tar" .
PAYLOAD_SHA="$(shasum -a 256 "$TMP_DIR/app.tar" | awk '{print $1}')"
REMOTE_STAGE="$(ssh -o BatchMode=yes "$REMOTE" 'mktemp -d /tmp/stock-game-929.XXXXXX')"
scp -q "$TMP_DIR/app.tar" "$REMOTE:$REMOTE_STAGE/app.tar"
scp -q "$APP_DIR/deploy/game-929.service" "$APP_DIR/deploy/game-929-location.conf" "$REMOTE:$REMOTE_STAGE/"

ssh -o BatchMode=yes "$REMOTE" bash -s -- "$REMOTE_STAGE" "$PAYLOAD_SHA" <<'REMOTE_SCRIPT'
set -euo pipefail
stage="$1"
sha="$2"
actual="$(sha256sum "$stage/app.tar" | awk '{print $1}')"
test "$actual" = "$sha"

root=/opt/stock-game-929
release="$root/releases/$sha"
sudo mkdir -p "$root/releases" /var/lib/stock-game-929
if ! sudo test -d "$release"; then
  sudo mkdir "$release"
  sudo tar -xf "$stage/app.tar" -C "$release"
  sudo chmod -R a+rX "$release"
fi
sudo test -f "$release/server.mjs"
sudo test -f "$release/scenario.json"
sudo test -f "$release/ohlc-2615.json"
sudo test -f "$release/player.html"
sudo test -f "$release/game.js"
sudo test -f "$release/game.css"
sudo test -f "$release/join-qr.svg"
for file in server.mjs player.html host.html projection.html game.js game.css join-qr.svg; do
  sudo test -f "$release/real-mode/$file"
done

if ! sudo test -f /etc/stock-game-929.env; then
  token="$(openssl rand -hex 32)"
  printf 'PORT=8794\nSTATE_FILE=/var/lib/stock-game-929/state.json\nHOST_TOKEN=%s\n' "$token" \
    | sudo tee /etc/stock-game-929.env >/dev/null
  sudo chmod 600 /etc/stock-game-929.env
fi
sudo chown www-data:www-data /var/lib/stock-game-929
sudo install -o root -g root -m 644 "$stage/game-929.service" /etc/systemd/system/stock-game-929.service
if sudo test -f /etc/nginx/snippets/stock-game-929-location.conf; then
  sudo cp /etc/nginx/snippets/stock-game-929-location.conf "$stage/previous-location.conf"
fi
sudo install -o root -g root -m 644 "$stage/game-929-location.conf" /etc/nginx/snippets/stock-game-929-location.conf

previous=''
if sudo test -L "$root/current"; then
  previous="$(readlink -f "$root/current")"
  sudo test -d "$previous"
fi
sudo ln -sfn "$release" "$root/current.next"
sudo mv -Tf "$root/current.next" "$root/current"
sudo systemctl daemon-reload
sudo systemctl enable --now stock-game-929.service >/dev/null
sudo systemctl restart stock-game-929.service
sleep 1
if ! curl -fsS --max-time 5 http://127.0.0.1:8794/invest-class/game-929/api/state >/dev/null; then
  if test -n "$previous"; then sudo ln -sfn "$previous" "$root/current.next" && sudo mv -Tf "$root/current.next" "$root/current" && sudo systemctl restart stock-game-929.service; fi
  echo 'Game API health check failed; service not published in nginx' >&2
  exit 1
fi

site=/etc/nginx/sites-available/jcv-dev-https.conf
sudo cp "$site" "$stage/previous-site.conf"
if ! sudo grep -Fq 'include /etc/nginx/snippets/stock-game-929-location.conf;' "$site"; then
  sudo python3 - "$site" <<'PY'
import pathlib, sys
site = pathlib.Path(sys.argv[1])
text = site.read_text()
anchor = '  include /etc/nginx/snippets/pen-game-location.conf;'
if text.count(anchor) != 1:
    raise SystemExit('nginx include anchor missing or ambiguous')
site.write_text(text.replace(anchor, anchor + '\n  include /etc/nginx/snippets/stock-game-929-location.conf;', 1))
PY
fi
if ! sudo nginx -t; then
  sudo cp "$stage/previous-site.conf" "$site"
  if sudo test -f "$stage/previous-location.conf"; then sudo cp "$stage/previous-location.conf" /etc/nginx/snippets/stock-game-929-location.conf; fi
  if test -n "$previous"; then sudo ln -sfn "$previous" "$root/current.next" && sudo mv -Tf "$root/current.next" "$root/current" && sudo systemctl restart stock-game-929.service; fi
  echo 'nginx validation failed; restored prior config' >&2
  exit 1
fi
sudo systemctl reload nginx
printf 'DEPLOYED release=%s prior=%s\n' "$release" "$previous"
REMOTE_SCRIPT

curl -fsS --max-time 8 'https://34-80-207-76.sslip.io/invest-class/game-929/api/state' >/dev/null
printf 'PUBLIC_GAME_READY https://34-80-207-76.sslip.io/invest-class/game-929/player.html\n'
# 真實股價五輪失敗時只會讓 /real/ 回 503（其他遊戲照常），所以這裡要單獨檢查並以非零結束提醒。
real_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 8 'https://34-80-207-76.sslip.io/invest-class/game-929/real/api/state')"
if test "$real_status" != 200; then
  printf 'REAL_GAME_NOT_READY status=%s（六回合與五輪虛構版不受影響）\n' "$real_status" >&2
  exit 1
fi
printf 'PUBLIC_REAL_GAME_READY https://34-80-207-76.sslip.io/invest-class/game-929/real/player.html\n'
