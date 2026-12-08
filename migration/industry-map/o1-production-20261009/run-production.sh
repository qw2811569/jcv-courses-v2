#!/bin/bash
set -euo pipefail
imap_vm=$(curl --max-time 5 -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/name)
imap_project=$(curl --max-time 5 -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/project/project-id)
[[ "$imap_vm" == jcv-dev && "$imap_project" == jcv-dev-joyce-20260605 ]] || { echo '{"status":"STOP","reasonCode":"IMAP_WRONG_HOST"}'; exit 2; }
cd /opt/jcv-imap/current
export IMAP_DATA_ROOT=/var/lib/jcv-imap
export IMAP_FINMIND_ENV_FILE=/etc/jcv-imap.env
export PLAYWRIGHT_BROWSERS_PATH=/opt/jcv-imap/browsers
imap_node=/opt/jcv-imap/runtime/bin/node
imap_rc=0
case "${1:-}" in
 live)
  shift
  imap_run_date=$(TZ=Asia/Taipei date +%F)
  "$imap_node" lecture/新手投資講座/industry-map/pipeline/run-live.mjs --scheduled --run-date "$imap_run_date" --root "$IMAP_DATA_ROOT" "$@" || imap_rc=$?
  ;;
 watchdog)
  flock --nonblock --conflict-exit-code 75 /var/lib/jcv-imap/state/run.lock "$imap_node" lecture/新手投資講座/industry-map/pipeline/watchdog.mjs || imap_rc=$?
  ;;
 *) echo '{"status":"STOP","reasonCode":"IMAP_COMMAND_INVALID"}'; exit 2 ;;
esac
# Public JSON is atomically written as 0600 by the approved runtime. Grant only
# the nginx group read access after a run, including a stopped status.
find /srv/jcv-imap/site -type d -exec chmod 2750 {} +
find /srv/jcv-imap/site -type f -exec chmod 0640 {} +
exit "$imap_rc"
