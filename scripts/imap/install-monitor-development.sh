#!/usr/bin/env bash
set -euo pipefail
python3 /home/chenkuichen/.config/jcv-development/shared-context.py check >/dev/null
[[ $(hostname -s) == jcv-code-dev* ]]
[[ $(loginctl show-user "$USER" -p Linger --value) == yes ]]
imap_monitor_source=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
[[ $# == 2 && $1 == --program ]] || { echo 'FROZEN_MONITOR_PROGRAM_REQUIRED'; exit 2; }
imap_monitor_repo=$(realpath -- "$2")
imap_monitor_manifest_sha=$(basename -- "$imap_monitor_repo")
IMAP_MONITOR_MANIFEST_SHA="$imap_monitor_manifest_sha" python3 "$imap_monitor_repo/scripts/imap/verify-monitor-program.py" "$imap_monitor_repo"
imap_monitor_units="$HOME/.config/systemd/user"
mkdir -p "$imap_monitor_units"
for imap_monitor_name in jcv-imap-monitor.service jcv-imap-monitor.timer; do
  if [[ -e "$imap_monitor_units/$imap_monitor_name" ]] && ! rg -q 'Managed IMAP v33 mock monitor' "$imap_monitor_units/$imap_monitor_name"; then
    echo 'MONITOR_UNIT_OWNER_MISMATCH'; exit 2
  fi
done
cat > "$imap_monitor_units/jcv-imap-monitor.service" <<UNIT
[Unit]
Description=Managed IMAP v33 mock monitor
ConditionHost=jcv-code-dev*
[Service]
Type=oneshot
WorkingDirectory=$imap_monitor_repo
Environment=IMAP_MONITOR_MANIFEST_SHA=$imap_monitor_manifest_sha
Environment=IMAP_EARLY_REVIEW_DIR=$imap_monitor_source/docs/specs/imap/reviews
Environment=PATH=/home/chenkuichen/.local/share/node-v24.13.1-linux-x64/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=/bin/bash $imap_monitor_repo/scripts/imap/run-monitor-development.sh
TimeoutStartSec=3min
UMask=0077
NoNewPrivileges=true
UNIT
cat > "$imap_monitor_units/jcv-imap-monitor.timer" <<'UNIT'
[Unit]
Description=Managed IMAP v33 mock monitor
[Timer]
OnCalendar=*:0/10:00 Asia/Taipei
OnCalendar=Mon..Fri *-*-* 16:45:00 Asia/Taipei
OnCalendar=Mon..Fri *-*-* 19:30:00 Asia/Taipei
Persistent=true
AccuracySec=1s
Unit=jcv-imap-monitor.service
[Install]
WantedBy=timers.target
UNIT
systemd-analyze --user verify "$imap_monitor_units/jcv-imap-monitor.service" "$imap_monitor_units/jcv-imap-monitor.timer"
systemctl --user daemon-reload
systemctl --user enable --now jcv-imap-monitor.timer
systemctl --user start jcv-imap-monitor.service
systemctl --user show jcv-imap-monitor.timer -p ActiveState -p NextElapseUSecRealtime -p Persistent
