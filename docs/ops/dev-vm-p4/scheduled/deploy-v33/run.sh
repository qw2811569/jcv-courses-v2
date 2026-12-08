#!/bin/bash
export PATH=/home/chenkuichen/.local/share/node-v24.13.1-linux-x64/bin:/home/chenkuichen/.local/bin:$PATH
S=/home/chenkuichen/.local/share/jcv-p4-scheduled/deploy-v33
[ -f $S/done.txt ] && exit 0
cd /home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3
CODEX_LAST_MESSAGE=$S/result.md bash /home/chenkuichen/app/test/scripts/launch-codex.sh $S/brief.md > $S/transcript.log 2>&1
echo "exit=$?" > $S/done.txt
