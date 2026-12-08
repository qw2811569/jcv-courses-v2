#!/usr/bin/env bash
set -euo pipefail
root=/var/www/invest-class-public
baseline="$(readlink -f "$root/current")"
test "$(basename "$baseline")" = 0ffcfcfe36fd266778a7c8df0d6eccdbd9a545e31bd4efd3fea9b33f72d1cdba
stage=/tmp/course-r120-map-hub-public-stage
manifest_sha="$(sha256sum "$stage/manifest.sha256" | awk '{print $1}')"
replay="$(mktemp -d /tmp/course-r120-map-hub-replay.XXXXXX)"
cp -a "$baseline/." "$replay/"
tar -xf "$stage/payload.tar" -C "$replay"
(cd "$replay" && sha256sum -c "$stage/manifest.sha256")
# Negative control uses only a replay copy; live and source bytes are untouched.
cp "$replay/materials/market-observer.html" "$replay/market-observer.original"
printf '\nCORRUPT_REPLAY_ONLY\n' >> "$replay/materials/market-observer.html"
if (cd "$replay" && sha256sum -c "$stage/manifest.sha256" >/dev/null 2>&1); then
  echo 'FAIL: corrupt replay passed'; exit 1
fi
mv "$replay/market-observer.original" "$replay/materials/market-observer.html"
(cd "$replay" && sha256sum -c "$stage/manifest.sha256")
test "$(readlink -f "$root/current")" = "$baseline"
# Replay the existing public location using the VM nginx binary and worker UID.
# Only the alias changes to the isolated release; the production server is untouched.
chmod 755 "$replay"
sudo -n cat /etc/nginx/snippets/invest-class-location.conf > "$replay/live-location.conf"
sed "s|/var/www/invest-class-public/current/|$replay/|g" "$replay/live-location.conf" > "$replay/replay-location.conf"
cat > "$replay/nginx-replay.conf" <<EOF
user www-data;
pid $replay/nginx.pid;
error_log $replay/error.log;
events { worker_connections 32; }
http {
 access_log off;
 server { listen 127.0.0.1:18981; include $replay/replay-location.conf; }
}
EOF
sudo -n nginx -t -p "$replay/" -c "$replay/nginx-replay.conf"
sudo -n nginx -p "$replay/" -c "$replay/nginx-replay.conf"
trap 'sudo -n nginx -s quit -p "$replay/" -c "$replay/nginx-replay.conf"' EXIT
curl --fail --silent --show-error http://127.0.0.1:18981/invest-class/materials/market-observer.html > "$replay/http-market-observer.html"
cmp "$replay/http-market-observer.html" "$replay/materials/market-observer.html"
status="$(curl --silent --output /dev/null --write-out '%{http_code}' http://127.0.0.1:18981/invest-class/materials/not-present-r120-map.html)"
test "$status" = 404
test "$(readlink -f "$root/current")" = "$baseline"
printf 'REPLAY_PASS path=%s baseline=%s manifest_sha256=%s corrupt_copy_rejected=true current_unchanged=true\n' "$replay" "$baseline" "$manifest_sha"
