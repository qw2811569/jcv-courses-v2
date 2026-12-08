#!/usr/bin/env python3
"""Freeze P4 monitor plus the already-verified candidate runtime; no secrets."""
import argparse, hashlib, json, pathlib, shutil, subprocess, tempfile
p = argparse.ArgumentParser(); p.add_argument('--candidate', required=True, type=pathlib.Path); p.add_argument('--sha256', required=True); a = p.parse_args()
repo = pathlib.Path(__file__).resolve().parents[2]; payload = a.candidate / 'payload'
def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()
if digest(a.candidate / 'code.tar') != a.sha256: raise RuntimeError('CANDIDATE_SHA_MISMATCH')
bundle = json.loads((payload / 'bundle-manifest.json').read_bytes())
for row in bundle['files']:
    if digest(payload / row['path']) != row['sha256']: raise RuntimeError('CANDIDATE_PAYLOAD_DRIFT')
parent = pathlib.Path.home() / '.local/share/jcv-imap-monitor-v33/programs'; parent.mkdir(parents=True, exist_ok=True)
stage = pathlib.Path(tempfile.mkdtemp(prefix='.prepare-', dir=parent))
shutil.copytree(payload, stage, dirs_exist_ok=True, symlinks=True)
for name in ['monitor.mjs', 'mock-alert-sender.mjs', 'read-production.mjs', 'run-monitor-development.sh', 'install-monitor-development.sh', 'verify-monitor-program.py']:
    source = repo / 'scripts/imap' / name; dest = stage / 'scripts/imap' / name
    dest.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(source, dest)
helper = pathlib.Path('lecture/新手投資講座/industry-map/lib/is-main-module.mjs')
(stage / helper).parent.mkdir(parents=True, exist_ok=True)
shutil.copyfile(repo / helper, stage / helper)
manifest = {'schema': 'imap.monitor-program/v1', 'candidateSha256': a.sha256,
    'sourceCommit': subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip(),
    'files': [{'path': str(f.relative_to(stage)), 'bytes': f.stat().st_size, 'sha256': digest(f)} for f in sorted(stage.rglob('*')) if f.is_file() and not f.is_symlink()]}
raw = (json.dumps(manifest, ensure_ascii=False, sort_keys=True, indent=2) + '\n').encode(); identity = hashlib.sha256(raw).hexdigest()
(stage / 'monitor-manifest.json').write_bytes(raw)
for f in stage.rglob('*'):
    if not f.is_symlink(): f.chmod(0o555 if f.is_dir() else 0o444)
stage.chmod(0o555); target = parent / identity
if target.exists(): raise RuntimeError('FROZEN_MONITOR_ALREADY_EXISTS')
stage.rename(target)
print(json.dumps({'status':'FROZEN_NOT_INSTALLED','program':str(target),'manifestSha256':identity,'candidateSha256':a.sha256,'sourceCommit':manifest['sourceCommit'],'files':len(manifest['files'])}))
