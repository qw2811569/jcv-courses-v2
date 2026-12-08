import pathlib,json,hashlib,re,datetime,collections,sys
main=pathlib.Path('/home/chenkuichen/app/jcv-courses')
out=pathlib.Path('migration/industry-map')
manifest=json.loads((main/out/'retired-market-wide-manifest.json').read_bytes())
triage_path=main/'docs/specs/imap/reviews/2026-10-08-p05-secret-triage.json'
triage_bytes=triage_path.read_bytes()
triage_sha=hashlib.sha256(triage_bytes).hexdigest()
expected_triage='e1c56a3c7de21d4aaac92fd7740cf59c7b46facb99ead96c34f38b6ac777d14c'
if triage_sha!=expected_triage: sys.exit('FAIL triage hash')
triage=json.loads(triage_bytes)
if triage['decision']!='ALLOW_BYTE_IDENTICAL_PUSH_TO_PRIVATE_GITHUB': sys.exit('FAIL triage decision')
source=pathlib.Path(manifest['sourceRoot'])
base=pathlib.Path('/home/chenkuichen/app/.retired/20261008/self-media')
files=[(source/e['path'],e['path'],e) for e in manifest['files']]
files += [(pathlib.Path(e['sourcePath']),'_external/'+str(pathlib.Path(e['sourcePath']).relative_to(base)),e) for e in manifest['externalFiles']]
patterns={
 'jwt':rb'\beyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]+){0,2}',
 'authorization':rb'(?i)\bauthorization\b',
 'api-key':rb'(?i)\bapi[-_ ]?key\b',
 'token':rb'(?i)\b(?:[A-Za-z0-9]+_)?token\b',
 'finmind-assignment':rb'(?i)\bFINMIND_TOKEN\s*=\s*[^\r\n]+',
 'private-key':rb'-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----',
 'cookie':rb'(?i)\b(?:set-cookie|cookie|cookies)\b',
 'credential-value':rb'''(?i)(?:secret|password|access[_-]?key|client[_-]?secret)\s*[=:]\s*[\"']?[^\s\"',;}{]{8,}''',
 'provider-key':rb'\b(?:AKIA[A-Z0-9]{16}|AIza[0-9A-Za-z_-]{35}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,})\b'
}
hits=[]; total=0; digests={}; errors=[]
actual={p.relative_to(source).as_posix() for p in source.rglob('*') if p.is_file() or p.is_symlink()}
if actual!={e['path'] for e in manifest['files']}: errors.append('source inventory differs from P0')
for f,rel,e in files:
 if f.is_symlink() or not f.is_file(): errors.append('unsupported source: '+rel); continue
 data=f.read_bytes(); sha=hashlib.sha256(data).hexdigest();digests[rel]=sha
 if len(data)!=e['bytes'] or sha!=e['sha256']: errors.append('source differs from P0: '+rel)
 total+=len(data)
 if f.name.startswith('.env') or f.suffix.lower() in ('.pem','.key','.p12','.pfx') or f.name in ('id_rsa','id_ed25519'):
  hits.append({'path':rel,'rule':'sensitive-filename','line':None})
 for label,pat in patterns.items():
  for m in re.finditer(pat,data): hits.append({'path':rel,'rule':label,'line':data.count(b'\n',0,m.start())+1})
old=json.loads((out/'p05-secret-scan-receipt.json').read_bytes())
if hits!=old['hits']: errors.append('rescan locations/rules differ from previous scan')
allow={e['path']:e for e in triage['files']}
if len(allow)!=len(triage['files']): errors.append('duplicate triage path')
counts={}
for h in hits: counts.setdefault(h['path'],collections.Counter())[h['rule']]+=1
for p,rules in counts.items():
 if p not in allow: errors.append('unreviewed hit: '+p)
 elif digests[p]!=allow[p]['sha256'] or dict(rules)!=allow[p]['rules']: errors.append('triage mismatch: '+p)
if set(counts)!=set(allow): errors.append('triage inventory differs')
receipt={'schema':'imap.secret-gate/v1','executedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'status':'FAIL' if errors else 'PASS_BYTE_IDENTICAL_TRIAGE','sourceFiles':len(files),'sourceBytes':total,'hitCount':len(hits),'hitFiles':len(counts),'triageSha256':triage_sha,'sameRulesAndLocationsAsPriorScan':hits==old['hits'],'rules':{k:v.decode() for k,v in patterns.items()},'byRule':dict(collections.Counter(h['rule'] for h in hits)),'files':[{'path':p,'sha256':digests[p],'rules':dict(r)} for p,r in sorted(counts.items())],'errors':errors,'scope':'All P0 source files and both external files; full raw bytes plus sensitive filenames; no matched values retained'}
(out/'p05-secret-gate-receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in receipt.items() if k not in ['rules','files']},ensure_ascii=False))
sys.exit(bool(errors))
