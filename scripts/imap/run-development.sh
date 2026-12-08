#!/usr/bin/env bash
set -euo pipefail
imap_repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
imap_data_root="${IMAP_DATA_ROOT:-${HOME}/.local/share/jcv-imap}"
imap_vm=$(curl --max-time 5 -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/name)
imap_project=$(curl --max-time 5 -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/project/project-id)
if [[ "$imap_vm" != 'jcv-code-dev' || "$imap_project" != 'serious-courage-498515-g0' ]]; then
  echo '{"status":"STOP","reasonCode":"IMAP_WRONG_HOST"}'
  exit 2
fi
python3 /home/chenkuichen/.config/jcv-development/shared-context.py check >/dev/null
mkdir -p -- "$imap_data_root/state"
cd -- "$imap_repo_root"
case "${1:-}" in
  live) shift; imap_run_date=$(TZ=Asia/Taipei date +%F); exec node 'lecture/新手投資講座/industry-map/pipeline/run-live.mjs' --scheduled --run-date "$imap_run_date" --root "$imap_data_root" "$@" ;;
  watchdog) exec flock --nonblock --conflict-exit-code 75 "$imap_data_root/state/run.lock" node 'lecture/新手投資講座/industry-map/pipeline/watchdog.mjs' ;;
  *) echo '{"status":"STOP","reasonCode":"IMAP_COMMAND_INVALID"}'; exit 2 ;;
esac
