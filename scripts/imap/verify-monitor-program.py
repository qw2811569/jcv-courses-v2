#!/usr/bin/env python3
"""Verify the installed, hash-pinned development monitor before execution."""
import hashlib, json, os, pathlib, re, sys
root = pathlib.Path(sys.argv[1]).resolve()
expected = os.environ.get('IMAP_MONITOR_MANIFEST_SHA', '')
raw = (root / 'monitor-manifest.json').read_bytes()
if not re.fullmatch('[a-f0-9]{64}', expected) or root.name != expected or hashlib.sha256(raw).hexdigest() != expected:
    raise SystemExit('MONITOR_MANIFEST_IDENTITY_INVALID')
for row in json.loads(raw)['files']:
    path = pathlib.PurePosixPath(row['path'])
    if path.is_absolute() or '..' in path.parts or not (root / path).is_file() or (root / path).is_symlink():
        raise SystemExit('MONITOR_FILE_SCOPE_INVALID')
    data = (root / path).read_bytes()
    if len(data) != row['bytes'] or hashlib.sha256(data).hexdigest() != row['sha256']:
        raise SystemExit('MONITOR_PROGRAM_DRIFT')
print('PASS_FROZEN_MONITOR_PROGRAM')
