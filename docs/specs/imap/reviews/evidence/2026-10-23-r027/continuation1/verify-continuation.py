import datetime, hashlib, json, pathlib, subprocess, tarfile, zoneinfo

W = pathlib.Path(__file__).resolve().parent
R = pathlib.Path('/mnt/data/worktrees/jcv-courses-cap40')
O = W / 'continuation1'
O.mkdir(exist_ok=True)
base = '3b8e259a5d03faaef5c5eeb070b5ccc3a74424f0'
head = 'c0cf2211b806c2332cd08ba188b6558902c4c884'
budget = 'lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs'
h = lambda b: hashlib.sha256(b).hexdigest()
def git(*args):
    return subprocess.check_output(['git', *args], cwd=R)
assert git('rev-parse', 'HEAD').decode().strip() == head
assert not git('status', '--porcelain')
paths = git('diff', '--name-only', '-z', base, head).decode().strip('\0').split('\0')
assert set(paths) == {budget, budget.replace('finmind-budget.mjs', 'live.test.mjs'), budget.replace('finmind-budget.mjs', 'data-tiers.test.mjs')}
old = pathlib.Path('/home/chenkuichen/.local/share/jcv-imap-r026-20261022/resume4/bundle/imap-v3.4-8908-3b8e259a-code.tar')
new = W / 'bundle/imap-v3.4-cap40-c0cf2211-code.tar'
assert h(old.read_bytes()) == '9ddea217b28bdc5e28f43d9fe6e81bcc15fc2203e02bf147a27b518ab002b054'
assert h(new.read_bytes()) == '25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be'
def unpack(path):
    files, links = {}, {}
    with tarfile.open(path) as t:
        for m in t:
            if m.isfile(): files[m.name] = t.extractfile(m).read()
            elif m.issym(): links[m.name] = m.linkname
            else: raise RuntimeError(m.name)
    manifest = json.loads(files['bundle-manifest.json'])
    assert {x['path'] for x in manifest['files']} == set(files) - {'bundle-manifest.json'}
    for row in manifest['files']:
        assert row['bytes'] == len(files[row['path']])
        assert row['sha256'] == h(files[row['path']])
    return files, links, manifest
a, al, am = unpack(old)
b, bl, bm = unpack(new)
assert a.keys() == b.keys() and al == bl
changed = [p for p in sorted(a) if a[p] != b[p]]
assert set(changed) == {'bundle-manifest.json', budget}
assert b[budget] == git('show', head + ':' + budget)
assert a[budget] == git('show', base + ':' + budget)
assert a[budget].replace(b'export const DAILY_LIMIT = 20;', b'export const DAILY_LIMIT = 40;', 1) == b[budget]
aa = {r['path']: r for r in am['files']}
bb = {r['path']: r for r in bm['files']}
manifest_file_changes = [p for p in sorted(aa) if aa[p] != bb[p]]
assert manifest_file_changes == [budget]
pi = json.loads((W / 'pi-review-receipt.json').read_text())
assert h((W / 'pi-review.md').read_bytes()) == pi['reviewSha256']
for row in pi['readFiles']:
    assert h(git('show', head + ':' + row['path'])) == row['sha256']
workflow_paths = git('ls-tree', '-r', '--name-only', head, '.github/workflows').decode().splitlines()
assert workflow_paths == ['.github/workflows/imap-market-migration.yml']
workflow = git('show', head + ':' + workflow_paths[0])
(O / 'head-workflow.yml').write_bytes(workflow)
receipt = {
    'at': datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),
    'status': 'STOPPED_BEFORE_PRODUCTION_CI_GATE_NOT_MET',
    'baseSource': base, 'sourceCommit': head, 'sourceDiffFiles': paths,
    'oldTarSha256': h(old.read_bytes()), 'newTarSha256': h(new.read_bytes()),
    'regularFiles': len(a), 'unchangedRegularFiles': len(a)-len(changed),
    'changedFiles': [{'path': p, 'oldSha256': h(a[p]), 'newSha256': h(b[p])} for p in changed],
    'manifestFileEntriesChanged': manifest_file_changes,
    'manifestTopLevelFieldsChanged': [p for p in sorted(am.keys() | bm.keys()) if am.get(p) != bm.get(p)],
    'manifestOtherMetadataChanges': {p: {'old': am.get(p), 'new': bm.get(p)} for p in sorted(am.keys() | bm.keys()) if p != 'files' and am.get(p) != bm.get(p)},
    'manifestNarrowExceptionSatisfied': False,
    'piReceiptBytesAndInputHashesVerified': True,
    'piRunId': pi['runId'], 'piTimeoutSec': pi['timeoutSec'],
    'headWorkflowPaths': workflow_paths, 'headWorkflowSha256': h(workflow),
    'headWorkflowBaseFilter': 'feat/imap-v34', 'headWorkflowJobCount': 1,
    'headHasP4TwoJobWorkflow': False,
    'productionAccessOpened': False, 'deployed': False, 'finmindCalls': 0,
    'limitReadback': 'NOT_READ_BACK_NO_DEPLOYMENT', 'releaseUploaded': False,
    'nextStep': 'CI requires separately authorized workflow/conflict repair, Pi review and two native green jobs; bundle metadata also needs narrowing or explicit acceptance; no automatic second-window deployment.'
}
(O / 'verification.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2)+'\n')
print(json.dumps({k: receipt[k] for k in ['at','status','newTarSha256','manifestTopLevelFieldsChanged','headWorkflowPaths','headWorkflowJobCount','deployed']}, ensure_ascii=False))
