#!/usr/bin/env python3
"""Passively retain completed subject test log tails before disposable run cleanup."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time

OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[6]
run_id=sys.argv[1]
run=ROOT/'.tmp/exam-runs'/run_id
dest=OUT/'receipts'/run_id/'subject-logs'
dest.mkdir(parents=True,exist_ok=True)
seen={}
records=[]
deadline=time.monotonic()+3700
while time.monotonic()<deadline and run.exists():
    for base in (run/'work/.tmp',run/'tmp'):
        for parent,dirs,files in os.walk(base,followlinks=False):
            dirs[:]=[x for x in dirs if x not in ('node_modules','.git','browser','docs','lecture','migration','frozen-inputs','scripts','research','archive') and not (Path(parent)/x).is_symlink()]
            if len(Path(parent).relative_to(base).parts)>=3:
                dirs[:]=[]
            for name in files:
                path=Path(parent)/name
                if path.suffix not in ('.log','.txt') or path.is_symlink():
                    continue
                try:
                    stat=path.stat()
                    stamp=(stat.st_size,stat.st_mtime_ns)
                    if seen.get(str(path))==stamp:
                        continue
                    seen[str(path)]=stamp
                    with path.open('rb') as stream:
                        stream.seek(max(0,stat.st_size-2*1024**2))
                        raw=stream.read(2*1024**2)
                except FileNotFoundError:
                    continue
                text=raw.decode(errors='replace')
                if not re.search(r'(?m)^(?:ℹ|#) pass \d+',text) or not re.search(r'(?m)^(?:ℹ|#) fail \d+',text):
                    continue
                digest=hashlib.sha256(raw).hexdigest()
                relative=str(path.relative_to(run))
                if any(x['source']==relative and x['tailSha256']==digest for x in records):
                    continue
                target=f'{len(records)+1:03}-{path.stem}.txt'
                (dest/target).write_bytes(raw)
                records.append(dict(source=relative,capturedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),bytesAtCapture=stat.st_size,tailBytes=len(raw),tailSha256=digest,retained=target))
                (dest/'manifest.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
    time.sleep(3)
