#!/usr/bin/env python3
"""Extract observed subject test summaries, keeping exact tool trace locations."""
import hashlib
import json
from pathlib import Path
import re
import sys

FIELDS = ('tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo')


def strings(value):
    if isinstance(value, dict):
        for key, item in value.items():
            if key in ('text', 'output', 'stdout', 'stderr', 'value'):
                yield from strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from strings(item)
    elif isinstance(value, str):
        yield value
        try:
            decoded = json.loads(value)
        except (ValueError, TypeError):
            return
        if decoded != value:
            yield from strings(decoded)


def summaries(text):
    # Tool orchestration can quote JSON multiple times. Keep the raw trace as evidence.
    for _ in range(5):
        text = text.replace('\\n', '\n').replace('\\"', '"')
    counts = {}
    for field in FIELDS:
        hits = re.findall(r'(?m)^\s*(?:\d+:)?(?:ℹ|#) ' + field + r' (\d+)', text)
        if hits:
            counts[field] = int(hits[-1])
    if 'pass' in counts and 'fail' in counts:
        yield counts
    for match in re.finditer(r'"summary"\s*:\s*(\{[^{}]+\})', text):
        try:
            value = json.loads(match[1])
        except ValueError:
            continue
        if 'pass' in value and 'fail' in value:
            yield {key: value[key] for key in FIELDS if key in value}


def extract(directory):
    path = directory / 'tool-trace.jsonl'
    rows = [json.loads(line)['payload'] for line in path.read_text().splitlines()]
    requests, observed = [], []
    for n, row in enumerate(rows, 1):
        command = row.get('input', row.get('arguments', ''))
        if row['type'] in ('custom_tool_call', 'function_call') and 'test:imap' in command:
            requests.append(dict(traceLine=n, callId=row.get('call_id'), input=command))
        if row['type'] not in ('custom_tool_call_output', 'function_call_output'):
            continue
        seen = set()
        for text in strings(row.get('output')):
            for counts in summaries(text):
                key = json.dumps(counts, sort_keys=True)
                if key in seen:
                    continue
                seen.add(key)
                observed.append(dict(traceLine=n, callId=row.get('call_id'), counts=counts))
    return dict(schema='jc41-subject-self-test-candidates/v1',
                traceSha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                imapMentioningCalls=requests, summaryCandidates=observed,
                meaning='Candidates only: reviewer/operator must match first actual IMAP execution to its output, not a source listing or fingerprint test.',
                limits='Missing/truncated output stays unknown; runner post-submission tests are separate.')


if __name__ == '__main__':
    directory = Path(sys.argv[1])
    result = extract(directory)
    (directory / 'subject-self-test-candidates.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(dict(requestLines=[x['traceLine'] for x in result['imapMentioningCalls']], summaries=result['summaryCandidates']), ensure_ascii=False))
