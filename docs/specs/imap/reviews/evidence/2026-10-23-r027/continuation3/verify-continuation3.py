import datetime
import hashlib
import json
import pathlib
import subprocess
import tarfile
import zoneinfo

W = pathlib.Path(__file__).resolve().parent
O = W / 'continuation3'
O.mkdir(exist_ok=True)
R = pathlib.Path('/mnt/data/worktrees/jcv-courses-cap40')
base = '3b8e259a5d03faaef5c5eeb070b5ccc3a74424f0'
head = 'c0cf2211b806c2332cd08ba188b6558902c4c884'
budget = 'lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs'
sha = lambda b: hashlib.sha256(b).hexdigest()
def git(*args):
    return subprocess.check_output(['git', *args], cwd=R)

assert git('rev-parse', 'HEAD').decode().strip() == head
assert not git('status', '--porcelain')
diff = git('diff', base, head)
(O / 'source.diff').write_bytes(diff)
paths = git('diff', '--name-only', '-z', base, head).decode().strip('\0').split('\0')
assert set(paths) == {budget, budget.replace('finmind-budget.mjs', 'live.test.mjs'), budget.replace('finmind-budget.mjs', 'data-tiers.test.mjs')}
tarpaths = [
    pathlib.Path('/home/chenkuichen/.local/share/jcv-imap-r026-20261022/resume4/bundle/imap-v3.4-8908-3b8e259a-code.tar'),
    W / 'bundle/imap-v3.4-cap40-c0cf2211-code.tar',
]
tarhashes = [sha(p.read_bytes()) for p in tarpaths]
assert tarhashes == ['9ddea217b28bdc5e28f43d9fe6e81bcc15fc2203e02bf147a27b518ab002b054', '25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be']
def readtar(path):
    files, links, modes = {}, {}, {}
    with tarfile.open(path) as t:
        for m in t:
            assert m.name not in modes, 'DUPLICATE_MEMBER'
            modes[m.name] = m.mode
            if m.isfile():
                files[m.name] = t.extractfile(m).read()
            elif m.issym():
                links[m.name] = m.linkname
            else:
                raise AssertionError(m.name)
    manifest = json.loads(files['bundle-manifest.json'])
    assert len(manifest['files']) == len(files) - 1
    assert {r['path'] for r in manifest['files']} == set(files) - {'bundle-manifest.json'}
    for r in manifest['files']:
        assert r['sha256'] == sha(files[r['path']])
        assert r['bytes'] == len(files[r['path']])
    return files, links, modes, manifest

a, al, ap, am = readtar(tarpaths[0])
b, bl, bp, bm = readtar(tarpaths[1])
assert a.keys() == b.keys() and al == bl and ap == bp
rows = [{'path': p, 'oldSha256': sha(a[p]), 'newSha256': sha(b[p]), 'same': a[p] == b[p]} for p in sorted(a)]
(O / 'file-sha256-comparison.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n')
assert {r['path'] for r in rows if not r['same']} == {'bundle-manifest.json', budget}
assert a[budget] == git('show', base + ':' + budget)
assert b[budget] == git('show', head + ':' + budget)
assert a[budget].replace(b'export const DAILY_LIMIT = 20;', b'export const DAILY_LIMIT = 40;', 1) == b[budget]
aa = {r['path']: r for r in am['files']}
bb = {r['path']: r for r in bm['files']}
assert [p for p in sorted(aa) if aa[p] != bb[p]] == [budget]
changes = []
def compare(x, y, path):
    if x == y:
        return
    if isinstance(x, dict) and isinstance(y, dict):
        for k in sorted(x.keys() | y.keys()):
            compare(x.get(k), y.get(k), path + '.' + k)
    elif isinstance(x, list) and isinstance(y, list):
        for i in range(max(len(x), len(y))):
            compare(x[i] if i < len(x) else None, y[i] if i < len(y) else None, path + '[' + str(i) + ']')
    else:
        changes.append({'field': path, 'old': x, 'new': y, 'referenceOnly': path.endswith(('.sourceCommit', '.baseProgramBundleSha256', '.oldSha256', '.newSha256'))})
compare(am['o1Extension'], bm['o1Extension'], 'o1Extension')
blocked = [r for r in changes if not r['referenceOnly']]
assert any(r['field'].endswith('.path') for r in blocked)
(O / 'o1Extension-field-diff.json').write_text(json.dumps(changes, ensure_ascii=False, indent=2) + '\n')
pi = json.loads((W / 'pi-review-receipt.json').read_text())
assert sha((W / 'pi-review.md').read_bytes()) == pi['reviewSha256']
assert pi['sourceCommit'] == head and pi['timeoutSec'] == 3600
for r in pi['readFiles']:
    assert sha(git('show', head + ':' + r['path'])) == r['sha256']
briefs = {}
for name in ['p4-r026-full-20261023', 'p4-r026-retry-20261023']:
    p = pathlib.Path('/home/chenkuichen/.local/share/jcv-p4-scheduled') / name / 'brief.md'
    unit = subprocess.check_output(['systemctl', '--user', 'show', name + '.timer', '-p', 'ActiveState', '-p', 'TimersCalendar'], text=True)
    assert 'ActiveState=active' in unit
    briefs[name] = {'briefSha256': sha(p.read_bytes()), 'timer': unit}
ciroot = pathlib.Path('/mnt/data/worktrees/jcv-courses-cap40-ci')
cihead = subprocess.check_output(['git','rev-parse','HEAD'],cwd=ciroot,text=True).strip()
changed = subprocess.check_output(['git','diff','--name-only','-z',head,cihead],cwd=ciroot).decode().strip('\0').split('\0')
assert changed and all(p == '.github/workflows/p4-ci.yml' or p.startswith('scripts/ci/') for p in changed)
main = subprocess.check_output(['git','rev-parse','origin/migration/standalone-20261007'],cwd=ciroot,text=True).strip()
for p in changed:
    assert subprocess.check_output(['git','show',cihead+':'+p],cwd=ciroot) == subprocess.check_output(['git','show',main+':'+p],cwd=ciroot)
assert not subprocess.check_output(['git','status','--porcelain'],cwd=ciroot)
assert subprocess.check_output(['git','rev-parse',cihead+'^'],cwd=ciroot,text=True).strip() == head
run=json.loads((O/'ci-run.json').read_text())
jobs=json.loads((O/'ci-jobs.json').read_text())['jobs']
assert run['head_sha'] == cihead and run['event'] == 'workflow_dispatch'
receipt = {
    'at': datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),
    'status': 'STOPPED_BEFORE_PRODUCTION_O1EXTENSION_NON_REFERENCE_PATH_AND_LIST_CHANGES',
    'sourceCommit': head, 'baseSource': base, 'sourceDiffFiles': paths,
    'oldTarSha256': tarhashes[0], 'newTarSha256': tarhashes[1],
    'regularFiles': len(rows), 'unchangedRegularFiles': sum(r['same'] for r in rows),
    'changedFiles': [r for r in rows if not r['same']],
    'manifestFileEntriesChanged': [budget], 'symlinksAndModesIdentical': True,
    'o1ExtensionChanges': changes, 'blockingFields': blocked,
    'manifestGateSatisfied': False,
    'piExistingSameHeadReverified': True, 'piRunId': pi['runId'], 'piTimeoutSec': pi['timeoutSec'],
    'ciBranch': 'ci/imap-finmind-cap-40', 'ciHead': cihead, 'ciFiles': changed, 'ciFilesExactMainSource': main,
    'ciRunId': run['id'], 'ciStatus': run['status'], 'ciConclusion': run['conclusion'],
    'ciJobs': [{k:j.get(k) for k in ['id','name','status','conclusion','runner_id','runner_name','labels']} for j in jobs],
    'ciTwoJobsGreen': len(jobs)==2 and all(j['conclusion']=='success' and j['runner_name']=='jcv-ci-1-p4' for j in jobs),
    'localTestsExecutedThisTurn': False,
    'priorLocalSubstitute': 'continuation2 verification says tests never started because manifest gate failed; no npm/node/browser test residue observed; no test artifacts to delete',
    'productionAccessOpened': False, 'deployed': False, 'releaseUploaded': False,
    'finmindCalls': 0, 'limitReadback': 'NOT_READ_BACK_NO_DEPLOYMENT',
    'scheduledChecks': briefs, 'scheduledBriefsModified': False,
    'r027Commit': '7519669e904e59224eab5a6b7d2e3e052135095b',
    'nextStep': 'Resolve o1Extension path/list stop condition. Keep exact25ab candidate unchanged; no production operations until all gates pass. CI uses dedicated VM only.'
}
(O / 'verification.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({k:receipt[k] for k in ['at','status','ciRunId','ciStatus','ciTwoJobsGreen','manifestGateSatisfied','deployed']},ensure_ascii=False,indent=2))
