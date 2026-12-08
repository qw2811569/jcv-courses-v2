#!/bin/bash
set -euo pipefail
export PATH=/home/chenkuichen/.local/share/node-v24.13.1-linux-x64/bin:/home/chenkuichen/.local/bin:$PATH
export PLAYWRIGHT_BROWSERS_PATH=/nonexistent-dev-no-browser PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
TASK_DIR=/home/chenkuichen/.local/share/jcv-p4-scheduled/r030-early-20261028
exec 9>"$TASK_DIR/run.lock"
flock -n 9 || exit 0
[[ ! -f "$TASK_DIR/done.json" ]] || exit 0
cd /home/chenkuichen/app/jcv-courses
set +e
CODEX_LAST_MESSAGE="$TASK_DIR/result.md" bash /home/chenkuichen/app/test/scripts/launch-codex.sh --local "$TASK_DIR/brief.md" >"$TASK_DIR/transcript.log" 2>&1
check_rc=$?
set -e
python3 - "$TASK_DIR/done.json" "$check_rc" <<'EOF'
import sys,json,datetime,zoneinfo,pathlib
pathlib.Path(sys.argv[1]).write_text(json.dumps({'exitCode':int(sys.argv[2]),'finishedAt':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z')},indent=2)+'\n')
EOF
exit "$check_rc"
