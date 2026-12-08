#!/usr/bin/env python3
"""Package committed IMAP runtime and adopted approval references only."""
import hashlib, io, json, pathlib, re, subprocess, tarfile
ROOT = pathlib.Path('/home/chenkuichen/app/jcv-courses')
OUT = ROOT / 'migration/industry-map/o1-production-20261009'
COMMIT = 'bcdb3def9a4a61c0dbdbff5602c2cd476042d918'
BASE = 'lecture/新手投資講座/industry-map/'
def blob(path):
    return subprocess.check_output(['git','show',f'{COMMIT}:{path}'], cwd=ROOT)
files = {}
tracked = subprocess.check_output(['git','ls-tree','-r','-z','--name-only',COMMIT],cwd=ROOT).decode().split('\0')
for path in tracked:
    if any(path.startswith(BASE + d + '/') for d in ['pipeline','lib','render','schema']):
        if path.endswith(('.mjs','.json')) and not path.endswith('.test.mjs') and not path.endswith(('/fixture-adapter.mjs', '/run-core.mjs')):
            files[path] = blob(path)
paths = ['research/judgment/2026-10-09-b.json', 'research/judgment/2026-10-09-a.json',
 'research/rubric/2026-09-27-legacy929.json', 'research/approvals/2026-10-09-b.json',
 'research/approvals/2026-10-09-b-dates-v2.json', 'research/decisions/owner-rulings.jsonl',
 'research/calendar/2026.json', 'research/proposals/2026-10-09-periodend-adopted.json']
for path in paths: files[BASE + path] = blob(BASE + path)
for path in ['docs/specs/imap/reviews/2026-10-09-periodend-claude-review.md',
 'frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs']:
    files[path] = blob(path)
# Verify all runtime imports remain in this explicit closure.
for path, data in files.items():
    if not path.endswith('.mjs'): continue
    for target in re.findall(r'(?:from\s+|import\s*\()\s*[\'\"]([^\'\"]+)[\'\"]',data.decode()):
        if target.startswith('.'):
            import posixpath
            dep = posixpath.normpath(posixpath.join(str(pathlib.PurePosixPath(path).parent),target))
            if dep not in files: raise RuntimeError(f'missing runtime dependency: {path} -> {dep}')
# Package runtime dependencies separately from the unchanged source package/lock.
for path in ['package.json','package-lock.json']: files['source-metadata/' + path] = blob(path)
source = json.loads(blob('package.json'))
package = {'name':'jcv-imap-runtime','version':'0.0.0','private':True,'engines':source['engines'],
 'dependencies':{name:source.get('dependencies',{}).get(name) or source['devDependencies'][name]
                 for name in ['ajv','parse5','playwright']}}
stage = OUT / 'payload'; stage.mkdir(exist_ok=True)
for path,data in files.items():
    dest=stage/path; dest.parent.mkdir(parents=True,exist_ok=True); dest.write_bytes(data)
(stage/'package.json').write_text(json.dumps(package,ensure_ascii=False,indent=2)+'\n')
(OUT/'source-files.json').write_text(json.dumps({'sourceCommit':COMMIT,'files':[
 {'path':path,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)} for path,data in sorted(files.items())]},ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'stage':str(stage),'sourceFiles':len(files),'status':'SOURCE_CLOSURE_PREPARED'}))
