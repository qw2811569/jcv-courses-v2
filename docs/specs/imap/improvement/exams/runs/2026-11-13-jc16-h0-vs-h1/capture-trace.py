#!/usr/bin/env python3
"""Retain tool I/O before runner removes its fresh home; exclude private reasoning."""
import hashlib
import json
from pathlib import Path
import sys
import time

OUT = Path(__file__).resolve().parent
ROOT = OUT.parents[6]
run_id = sys.argv[1]
run = ROOT / '.tmp/exam-runs' / run_id
dest = OUT / 'receipts' / run_id
dest.mkdir(parents=True, exist_ok=True)
home = run / 'model-home'
deadline = time.monotonic() + 3700
source = None
while time.monotonic() < deadline:
    found = list((home / 'sessions').rglob('rollout-*.jsonl'))
    if found:
        assert len(found) == 1
        source = found[0]
        break
    if (run / 'model-execute.json').is_file():
        state = json.loads((run / 'model-execute.json').read_text())
        if state.get('homesRemoved'):
            break
    time.sleep(0.5)
if source is None:
    (dest / 'tool-trace-capture.json').write_text(json.dumps(dict(
        complete=False, reason='No active rollout found; exec stdout remains available.'), indent=2) + '\n')
    raise SystemExit(1)

digest = hashlib.sha256()
kept = skipped = 0
pending = b''
complete = False
# Keep this descriptor open so deletion by runner cannot lose the final tool rows.
with source.open('rb') as stream, (dest / 'tool-trace.jsonl').open('w') as output:
    while time.monotonic() < deadline:
        chunk = stream.read()
        if chunk:
            digest.update(chunk)
            pending += chunk
            lines = pending.split(b'\n')
            pending = lines.pop()
            for line in lines:
                row = json.loads(line)
                payload = row.get('payload', {})
                keep = (row.get('type') == 'response_item' and payload.get('type') in (
                    'custom_tool_call', 'custom_tool_call_output', 'function_call', 'function_call_output'))
                if keep:
                    output.write(json.dumps(row, ensure_ascii=False) + '\n')
                    kept += 1
                else:
                    skipped += 1
            output.flush()
        if not chunk and not source.exists():
            complete = not pending
            break
        time.sleep(0.5)
(dest / 'tool-trace-capture.json').write_text(json.dumps(dict(
    schema='jc34-tool-trace-capture/v1', complete=complete,
    sourceRolloutSha256=digest.hexdigest(), retainedToolRows=kept, excludedOtherRows=skipped,
    retained='Only actual tool call/input and output records.',
    excluded='All system/developer messages, private reasoning, assistant messages, and world state.'
), ensure_ascii=False, indent=2) + '\n')
print(json.dumps(dict(runId=run_id, complete=complete, retainedToolRows=kept)))
