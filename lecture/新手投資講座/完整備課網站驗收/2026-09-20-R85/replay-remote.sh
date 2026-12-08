#!/usr/bin/env bash
set -euo pipefail
root=/var/www/invest-class-public
baseline="$(readlink -f "$root/current")"
test "$(basename "$baseline")" = pen-game-929d12c165d08f512a7d251895cb83d9f0051397f8a272c2181f3aaa7d43e73e
stage=/tmp/course-r85-public-stage
manifest_sha="$(sha256sum "$stage/manifest.sha256" | awk '{print $1}')"
replay="$(mktemp -d /tmp/course-r85-replay.XXXXXX)"
cp -a "$baseline/." "$replay/"
tar -xf "$stage/payload.tar" -C "$replay"
(cd "$replay" && sha256sum -c "$stage/manifest.sha256")
# Negative control uses only a replay copy; live and source bytes are untouched.
cp "$replay/materials/classroom.html" "$replay/classroom.original"
printf '\nCORRUPT_REPLAY_ONLY\n' >> "$replay/materials/classroom.html"
if (cd "$replay" && sha256sum -c "$stage/manifest.sha256" >/dev/null 2>&1); then
  echo 'FAIL: corrupt replay passed'; exit 1
fi
mv "$replay/classroom.original" "$replay/materials/classroom.html"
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
curl --fail --silent --show-error http://127.0.0.1:18981/invest-class/materials/classroom.html > "$replay/http-classroom.html"
cmp "$replay/http-classroom.html" "$replay/materials/classroom.html"
status="$(curl --silent --output /dev/null --write-out '%{http_code}' http://127.0.0.1:18981/invest-class/materials/not-present-r85.html)"
test "$status" = 404
test "$(readlink -f "$root/current")" = "$baseline"
printf 'REPLAY_PASS path=%s baseline=%s manifest_sha256=%s corrupt_copy_rejected=true current_unchanged=true\n' "$replay" "$baseline" "$manifest_sha"
