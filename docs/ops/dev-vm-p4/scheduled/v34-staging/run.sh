#!/bin/bash
export PATH=/home/chenkuichen/.local/share/node-v24.13.1-linux-x64/bin:/home/chenkuichen/.local/bin:$PATH
S=/home/chenkuichen/.local/share/jcv-p4-scheduled/v34-staging
[ -f $S/done.txt ] && exit 0
cd /mnt/data/worktrees/jcv-courses-v34
CODEX_LAST_MESSAGE=$S/result.md bash /home/chenkuichen/app/test/scripts/launch-codex.sh $S/brief.md > $S/transcript.log 2>&1
echo "exit=$?" > $S/done.txt
