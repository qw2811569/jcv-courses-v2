#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${GAME_REMOTE:-jcv-dev}"
STAGE_LOCAL="$(mktemp -d)"
trap 'rm -rf "$STAGE_LOCAL"' EXIT

COPYFILE_DISABLE=1 tar -C "$APP_DIR/v2-mode" --exclude='*.test.mjs' -cf "$STAGE_LOCAL/app.tar" .
PAYLOAD_SHA="$(shasum -a 256 "$STAGE_LOCAL/app.tar" | awk '{print $1}')"
STAGE_REMOTE="$(ssh -o BatchMode=yes "$REMOTE" 'mktemp -d /tmp/stock-game-929-v2.XXXXXX')"
scp -q "$STAGE_LOCAL/app.tar" "$REMOTE:$STAGE_REMOTE/app.tar"
scp -q "$APP_DIR/deploy/game-929-v2.service" "$APP_DIR/deploy/game-929-v2-location.conf" "$REMOTE:$STAGE_REMOTE/"

ssh -o BatchMode=yes "$REMOTE" bash -s -- "$STAGE_REMOTE" "$PAYLOAD_SHA" <<'REMOTE_SCRIPT'
set -euo pipefail
stage="$1"
sha="$2"
test "$(sha256sum "$stage/app.tar" | awk '{print $1}')" = "$sha"

root=/opt/stock-game-929-v2
release="$root/releases/$sha"
state_dir=/var/lib/stock-game-929
sudo mkdir -p "$root/releases" "$state_dir"
if ! sudo test -d "$release"; then
  sudo mkdir "$release"
  sudo tar -xf "$stage/app.tar" -C "$release"
  sudo chmod -R a+rX "$release"
fi
for name in server.mjs engine.mjs scenario-v2.json ohlc-2615-v2.json player.html host.html projection.html game.js game.css qr-encode.cjs QR-LICENSE.md; do
  sudo test -f "$release/$name"
done

# Same private token as the already-installed host tablet. Neither token nor URL is printed.
host_token="$(sudo sed -n 's/^HOST_TOKEN=//p' /etc/stock-game-929.env)"
test "${#host_token}" -ge 24
printf 'PORT=8797\nSTATE_FILE=%s/real-v2-state.json\nSCENARIO_V2_FILE=%s/current/scenario-v2.json\nOHLC_V2_FILE=%s/current/ohlc-2615-v2.json\nHOST_TOKEN=%s\n' \
  "$state_dir" "$root" "$root" "$host_token" | sudo tee /etc/stock-game-929-v2.env >/dev/null
sudo chmod 600 /etc/stock-game-929-v2.env
unset host_token
sudo chown www-data:www-data "$state_dir"
sudo install -o root -g root -m 644 "$stage/game-929-v2.service" /etc/systemd/system/stock-game-929-v2.service

previous=''
if sudo test -L "$root/current"; then previous="$(readlink -f "$root/current")"; fi
sudo ln -sfn "$release" "$root/current.next"
sudo mv -Tf "$root/current.next" "$root/current"
sudo systemctl daemon-reload
sudo systemctl enable --now stock-game-929-v2.service >/dev/null
sudo systemctl restart stock-game-929-v2.service
healthy=false
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS --max-time 2 http://127.0.0.1:8797/invest-class/game-929/real-v2/api/state >/dev/null 2>&1; then healthy=true; break; fi
  sleep 1
done
if test "$healthy" != true; then
  if test -n "$previous"; then
    sudo ln -sfn "$previous" "$root/current.next"
    sudo mv -Tf "$root/current.next" "$root/current"
    sudo systemctl restart stock-game-929-v2.service
  fi
  echo 'V2 service health check failed' >&2
  exit 1
fi

site=/etc/nginx/sites-available/jcv-dev-https.conf
snippet=/etc/nginx/snippets/stock-game-929-v2-location.conf
sudo cp "$site" "$stage/previous-site.conf"
if sudo test -f "$snippet"; then sudo cp "$snippet" "$stage/previous-location.conf"; fi
sudo install -o root -g root -m 644 "$stage/game-929-v2-location.conf" "$snippet"
if ! sudo grep -Fq 'include /etc/nginx/snippets/stock-game-929-v2-location.conf;' "$site"; then
  sudo python3 - "$site" <<'PY'
import pathlib, sys
site = pathlib.Path(sys.argv[1])
text = site.read_text()
anchor = '  include /etc/nginx/snippets/stock-game-929-location.conf;'
if text.count(anchor) != 1:
    raise SystemExit('nginx include anchor missing or ambiguous')
site.write_text(text.replace(anchor, anchor + '\n  include /etc/nginx/snippets/stock-game-929-v2-location.conf;', 1))
PY
fi
if ! sudo nginx -t; then
  sudo cp "$stage/previous-site.conf" "$site"
  if sudo test -f "$stage/previous-location.conf"; then sudo cp "$stage/previous-location.conf" "$snippet"; else sudo rm -f "$snippet"; fi
  echo 'V2 nginx validation failed; restored prior routing' >&2
  exit 1
fi
sudo systemctl reload nginx
printf 'DEPLOYED_V2 release=%s prior=%s\n' "$release" "$previous"
REMOTE_SCRIPT

public_ready=false
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS --max-time 3 'https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/api/state' >/dev/null 2>&1; then public_ready=true; break; fi
  sleep 1
done
test "$public_ready" = true
for page in player.html host.html projection.html join-qr.svg; do
  curl -fsS --max-time 8 "https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/$page" >/dev/null
done
printf 'PUBLIC_V2_READY https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/player.html\n'
