"""Offline, hash-bound adoption references. Never changes research originals.

Approval scans read every JSON in the directory. Retain every such record and
its references (including superseded records), for every adopted selector. The
rubric provenance is retained too, even when checkApproval only reads the rubric
bytes. Fragment-only historical citations are not runtime file references.
"""
import hashlib
import json
import pathlib
import re

IMAP = 'lecture/新手投資講座/industry-map/'


def adoption_dependencies(root):
    root = pathlib.Path(root).resolve()

    def read_bytes(name):
        source = root / name
        if source.is_symlink() or not source.resolve().is_relative_to(root):
            raise ValueError('adoption reference outside repository: ' + name)
        return source.read_bytes()

    paths = [path.relative_to(root).as_posix()
             for directory in ['approvals', 'judgment']
             for path in (root / IMAP / 'research' / directory).glob('*.json')]
    return adoption_dependencies_from_source(paths, read_bytes)


def adoption_dependencies_from_source(paths, read_bytes):
    """Derive the same closure from exact Git blobs or another bounded reader."""
    files, reasons = {}, {}

    def read(name, reason, expected=None):
        path = pathlib.PurePosixPath(name)
        if path.is_absolute() or '..' in path.parts or str(path) != name:
            raise ValueError('noncanonical adoption reference: ' + name)
        raw = read_bytes(name)
        digest = hashlib.sha256(raw).hexdigest()
        if expected is not None and (not re.fullmatch('[a-f0-9]{64}', expected) or digest != expected):
            raise ValueError('adoption reference hash mismatch: ' + name)
        reasons.setdefault(name, []).append(reason)
        if name in files:
            return
        # Record before recursion: cyclic references cannot recurse indefinitely.
        files[name] = digest
        if name.endswith('.json'):
            value = json.loads(raw)

            def references(item):
                if isinstance(item, dict):
                    if 'path' in item and 'sha256' in item:
                        read(item['path'], name, item['sha256'])
                    for child in item.values():
                        references(child)
                elif isinstance(item, list):
                    for child in item:
                        references(child)

            references(value)
            if value.get('schema') == 'imap.judgment/v2':
                read(IMAP + 'research/rubric/' + value['rubricVersion'] + '.json', name + ' rubricVersion')

    def directory_json(directory):
        return sorted(name for name in paths if name.endswith('.json')
                      and pathlib.PurePosixPath(name).parent.as_posix() == IMAP + 'research/' + directory)

    approvals = directory_json('approvals')
    adopted = set()
    for name in approvals:
        value = json.loads(read_bytes(name))
        if value.get('schema') == 'imap.approval/v1' and value.get('status') == 'adopted':
            adopted.add(value['bundleSha256'])
        read(name, 'checkApproval/approvalEvidence directory scan')
    selectors = []
    for name in directory_json('judgment'):
        raw = read_bytes(name)
        if hashlib.sha256(raw).hexdigest() in adopted:
            value = json.loads(raw)
            if pathlib.PurePosixPath(name).stem != value['bundleId']:
                raise ValueError('selector filename/id mismatch: ' + name)
            selectors.append(value['bundleId'])
            read(name, 'adopted selector ' + value['bundleId'])
    if not selectors:
        raise ValueError('no adopted selectors')
    read(IMAP + 'research/decisions/owner-rulings.jsonl', 'checkApproval owner basis')
    return {'selectors': selectors, 'files': dict(sorted(files.items())), 'reasons': reasons}
