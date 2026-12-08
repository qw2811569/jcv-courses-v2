#!/usr/bin/env python3
"""Verify a restored flat archive without pretending it contains Git metadata."""
import hashlib
import json
import os
import pathlib
import sys

if len(sys.argv) != 3:
    raise SystemExit('Usage: verify-restored-content.py MANIFEST.json RESTORED_ROOT')
manifest = json.loads(pathlib.Path(sys.argv[1]).read_text())
root = pathlib.Path(sys.argv[2])
if root.is_symlink() or not root.is_dir() or manifest['schema'] != 'imap.retired-manifest/v1':
    raise SystemExit('FAIL invalid restore root/schema')
files, links = {}, {}
for base, dirs, names in os.walk(root, followlinks=False):
    for name in dirs[:] + names:
        item = pathlib.Path(base) / name
        relative = item.relative_to(root).as_posix()
        if item.is_symlink():
            links[relative] = os.readlink(item)
            if name in dirs:
                dirs.remove(name)
        elif item.is_file():
            digest = hashlib.sha256()
            with item.open('rb') as handle:
                for chunk in iter(lambda: handle.read(1024 * 1024), b''):
                    digest.update(chunk)
            files[relative] = (item.stat().st_size, digest.hexdigest())
        elif not item.is_dir():
            raise SystemExit(f'FAIL unsupported entry: {relative}')
expected_files = {item['path']: (item['bytes'], item['sha256']) for item in manifest['files']}
expected_links = {item['path']: item['target'] for item in manifest['symlinks']}
if files != expected_files or links != expected_links:
    raise SystemExit('FAIL restored content or inventory differs from original manifest')
print(f'PASS restored content: {len(files)} files; {sum(item[0] for item in files.values())} bytes; {len(links)} symlinks')
print('INFO Git HEAD/gitTracked retained in source manifest, not reverified in flat archive')
