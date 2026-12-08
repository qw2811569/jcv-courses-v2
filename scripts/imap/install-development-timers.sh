#!/usr/bin/env bash
set -euo pipefail
imap_repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
[[ $(curl --max-time 5 -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/name) == jcv-code-dev ]]
[[ $(curl --max-time 5 -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/project/project-id) == serious-courage-498515-g0 ]]
python3 /home/chenkuichen/.config/jcv-development/shared-context.py check >/dev/null
if [[ $(loginctl show-user "$USER" -p Linger --value) != yes ]]; then
  echo 'STOP: linger disabled; require owner/O1 to enable it. No system setting changed.'
  exit 2
fi
imap_units="${HOME}/.config/systemd/user"
imap_finmind_env_file="${IMAP_FINMIND_ENV_FILE:-${XDG_CONFIG_HOME:-$HOME/.config}/jcv-courses/imap.env}"
if [[ "$imap_finmind_env_file" =~ [[:cntrl:]] ]]; then
  echo 'STOP: credential path contains control characters'; exit 2
fi
# Preserve a literal path in systemd's quoted Environment= value.
imap_finmind_env_unit=${imap_finmind_env_file//\\/\\\\}
imap_finmind_env_unit=${imap_finmind_env_unit//\"/\\\"}
imap_finmind_env_unit=${imap_finmind_env_unit//%/%%}
# Owner supplies the credential file with mode 0600; never create, copy or read it here.
if [[ ! -e "$imap_finmind_env_file" ]]; then
  echo "請本人放置 FinMind 金鑰檔（權限 0600）：$imap_finmind_env_file"
fi
mkdir -p -- "$imap_units" "${HOME}/.local/share/jcv-imap/state"
# Refuse overwriting previously installed units from another checkout.
for imap_name in jcv-imap.service jcv-imap.timer jcv-imap-watchdog.service jcv-imap-watchdog.timer; do
  if [[ -e "$imap_units/$imap_name" ]] && ! grep -Fq 'Managed IMAP P3b2 development trial' "$imap_units/$imap_name"; then
    echo 'STOP: unit exists and is not owned by this installer'; exit 2
  fi
done
cat > "$imap_units/jcv-imap.service" <<UNIT
[Unit]
Description=Managed IMAP P3b2 development trial
ConditionHost=jcv-code-dev*
[Service]
Type=oneshot
WorkingDirectory=$imap_repo_root
Environment=PATH=/home/chenkuichen/.local/share/node-v24.13.1-linux-x64/bin:/usr/local/bin:/usr/bin:/bin
Environment="IMAP_FINMIND_ENV_FILE=$imap_finmind_env_unit"
UnsetEnvironment=FINMIND_TOKEN
ExecStart=/bin/bash $imap_repo_root/scripts/imap/run-development.sh live
TimeoutStartSec=20min
UMask=0077
NoNewPrivileges=true
UNIT
cat > "$imap_units/jcv-imap.timer" <<'UNIT'
[Unit]
Description=Managed IMAP P3b2 development trial
[Timer]
OnCalendar=Mon..Fri 2026-10-09..15 18:30:00 Asia/Taipei
OnCalendar=Mon..Fri 2026-10-09..15 20:00:00 Asia/Taipei
OnCalendar=Mon..Fri 2026-10-09..15 22:00:00 Asia/Taipei
OnCalendar=Sat 2026-10-09..15 10:00:00 Asia/Taipei
Persistent=false
AccuracySec=1s
Unit=jcv-imap.service
[Install]
WantedBy=timers.target
UNIT
cat > "$imap_units/jcv-imap-watchdog.service" <<UNIT
[Unit]
Description=Managed IMAP P3b2 development trial watchdog
ConditionHost=jcv-code-dev*
[Service]
Type=oneshot
WorkingDirectory=$imap_repo_root
Environment=PATH=/home/chenkuichen/.local/share/node-v24.13.1-linux-x64/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=/bin/bash $imap_repo_root/scripts/imap/run-development.sh watchdog
TimeoutStartSec=1min
UMask=0077
NoNewPrivileges=true
UNIT
cat > "$imap_units/jcv-imap-watchdog.timer" <<'UNIT'
[Unit]
Description=Managed IMAP P3b2 development trial watchdog
[Timer]
OnCalendar=2026-10-09..15 *:00,30:00 Asia/Taipei
Persistent=false
AccuracySec=1s
Unit=jcv-imap-watchdog.service
[Install]
WantedBy=timers.target
UNIT
systemd-analyze --user verify "$imap_units/jcv-imap.service" "$imap_units/jcv-imap.timer" "$imap_units/jcv-imap-watchdog.service" "$imap_units/jcv-imap-watchdog.timer"
systemctl --user daemon-reload
systemctl --user enable --now jcv-imap.timer jcv-imap-watchdog.timer
systemctl --user show jcv-imap.timer jcv-imap-watchdog.timer -p Id -p ActiveState -p NextElapseUSecRealtime
