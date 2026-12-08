#!/usr/bin/env bash
set -euo pipefail
python3 /home/chenkuichen/.config/jcv-development/shared-context.py check >/dev/null
[[ $(curl --max-time 5 -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/name) == jcv-code-dev ]]
[[ $(curl --max-time 5 -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/project/project-id) == serious-courage-498515-g0 ]]
imap_monitor_repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
python3 "$imap_monitor_repo/scripts/imap/verify-monitor-program.py" "$imap_monitor_repo"
exec node "$imap_monitor_repo/scripts/imap/monitor.mjs" --capture-early
