#!/usr/bin/env python3
"""Join static imports and the sandbox read trace against the retired manifest."""
import datetime
import hashlib
import json
import pathlib
import re

OUT = pathlib.Path(__file__).resolve().parent
manifest = json.loads((OUT / 'retired-market-wide-manifest.json').read_text())
trace = json.loads((OUT / 'observer-929-trace-receipt.json').read_text())
if trace['exitCode'] != 0:
    raise SystemExit('Trace did not complete; refusing to publish an input graph')
root = pathlib.Path(manifest['sourceRoot'])
entries = {item['path']: item for item in manifest['files']}
nodes = {}
edges = []
externals = {item['path']: {**item, 'category': 'judgment' if item['path'].endswith(('.json', '.md')) else 'program', 'readBy': []} for item in trace['externalFiles']}
generated_reads = set()
manifest_externals = {item['path']: item for item in manifest.get('externalFiles', [])}
for relative, item in externals.items():
    expected = manifest_externals.get(relative)
    if not expected or (item['bytes'], item['sha256']) != (expected['bytes'], expected['sha256']):
        raise ValueError(f'External input not bound by T1 externalFiles: {relative}')
    if hashlib.sha256(pathlib.Path(item['sourcePath']).read_bytes()).hexdigest() != item['sha256']:
        raise ValueError(f'External source drift: {relative}')

def add(relative, reader=None, inclusion='runtime-read'):
    if relative not in entries:
        raise ValueError(f'Input outside T1 manifest: {relative}')
    entry = entries[relative]
    actual = hashlib.sha256((root / relative).read_bytes()).hexdigest()
    if actual != entry['sha256']:
        raise ValueError(f'Source drift: {relative}')
    suffix = pathlib.PurePosixPath(relative).suffix
    parts = pathlib.PurePosixPath(relative).parts
    if suffix in ('.mjs', '.py'):
        category = 'program'
    elif any(part == 'derived' or part.startswith('raw') for part in parts) or pathlib.PurePosixPath(relative).name.startswith(('twse-', 'tpex-', 'finmind-')) or suffix not in ('.json', '.md'):
        category = 'market-derived'
    else:
        category = 'judgment'
    node = nodes.setdefault(relative, {**entry, 'category': category, 'readBy': [], 'inclusion': []})
    if reader and reader not in node['readBy']:
        node['readBy'].append(reader)
    if inclusion not in node['inclusion']:
        node['inclusion'].append(inclusion)
    return node

todo = [('pipeline/build-observer-929.mjs', None)]
seen = set()
while todo:
    relative, reader = todo.pop()
    add(relative, reader, 'static-import' if reader else 'entrypoint')
    if relative in seen:
        continue
    seen.add(relative)
    text = (root / relative).read_text()
    for match in re.finditer(r"(?:from\s*|import\s*\()['\"]([^'\"]+)['\"]", text):
        literal = match.group(1)
        if literal.startswith('.'):
            target = ((root / relative).parent / literal).resolve().relative_to(root).as_posix()
            site = {'path': relative, 'line': text[:match.start()].count('\n') + 1, 'operation': 'import'}
            edges.append({'from': relative, 'to': target, 'line': site['line'], 'operation': 'import'})
            todo.append((target, site))

for event in trace['events']:
    relative = event['path']
    if relative.startswith('@historical-repo/.tmp/'):
        generated_reads.add(relative)
        continue
    if event['operation'] == 'python-open':
        readers = event['callers'][:1]
    else:
        readers = []
        for frame in event['stack']:
            match = re.search(r'file://(.+?):(\d+):(\d+)', frame)
            if match and not match.group(1).startswith('@sandbox'):
                readers.append({'path': match.group(1), 'line': int(match.group(2))})
                break
    readers = [{**reader, 'operation': event['operation']} for reader in readers]
    if relative in externals:
        for reader in readers:
            if reader not in externals[relative]['readBy']:
                externals[relative]['readBy'].append(reader)
        continue
    for reader in readers or [None]:
        add(relative, reader)

# Explicit P0 contract inputs, even though the default 929 builder does not read them.
for relative in ['pipeline/score-rubric.json', 'pipeline/factor-status-data.json']:
    add(relative, inclusion='spec-required-supplemental')
    nodes[relative]['referencedBy'] = ['P4 docs/specs/2026-10-08-industry-map-autoupdate.md §13 P0']

read_sites = []
for relative in sorted(seen | {x for x in nodes if x.endswith('.py') and 'check-research' in x}):
    for number, line in enumerate((root / relative).read_text().splitlines(), 1):
        if re.search(r'readFileSync|read_text\(|read_bytes\(|\.open\(|execFileSync', line):
            read_sites.append({'path': relative, 'line': number, 'source': line.strip()})

files = sorted(nodes.values(), key=lambda item: item['path'])
for node in files:
    node['readBy'].sort(key=lambda item: (item['path'], item.get('line', 0), item['operation']))
    node['inclusion'].sort()
totals = {category: {'files': sum(f['category'] == category for f in files), 'bytes': sum(f['bytes'] for f in files if f['category'] == category)} for category in ['judgment', 'program', 'market-derived']}
graph = {
    'schema': 'imap.observer-input-graph/v1',
    'generatedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'sourceRoot': str(root), 'sourceRepoHead': manifest['sourceRepoHead'],
    'entrypoint': 'pipeline/build-observer-929.mjs',
    'manifestSha256': hashlib.sha256((OUT / 'retired-market-wide-manifest.json').read_bytes()).hexdigest(),
    'traceReceiptSha256': hashlib.sha256((OUT / 'observer-929-trace-receipt.json').read_bytes()).hexdigest(),
    'categoryLabels': {'judgment': '判斷資料', 'program': '程式', 'market-derived': '行情／衍生資料（含被讀取或雜湊驗證的原始證據 HTML/PDF/TXT）'},
    'files': files, 'importEdges': sorted(edges, key=lambda item: (item['from'], item['to'], item['line'])),
    'readSites': read_sites, 'totals': totals,
    'externalDependencies': sorted(externals.values(), key=lambda item: item['path']),
    'generatedReadsExcluded': sorted(generated_reads),
    'scope': {
        'basis': 'Static transitive ESM imports plus default snapshot execution with Node readFileSync and Python open instrumentation; read sites inspected in source.',
        'graphCoverage': 'Retired untracked builder missing from fast graph; complete source fallback within entrypoint/import closure.',
        'limitations': ['This graph is the frozen default 929 input set, not future/configurable branch coverage.', 'Python consumer-wiring inspection reads build-observer.mjs and its import chain as source, not execution.', 'External files are separately hashed in T1 externalFiles, outside SRC and the T1 files array; external judgment uses a safe _external namespace as required by spec v1.1 P0.', 'Literal citation strings and browser assets are not filesystem reads; underlying model producers are not executed.', 'Supplemental score-rubric/factor-status-data are required by P0; readBy remains empty when not consumed.'],
    },
}
(OUT / 'observer-929-input-graph.json').write_text(json.dumps(graph, ensure_ascii=False, indent=2) + '\n')
print(json.dumps(totals, ensure_ascii=False))
print(f'PASS {len(files)} SRC inputs; {len(edges)} static import edges; {len(externals)} external dependencies')
