import pathlib,os,subprocess,json,hashlib
# This manifest hash is frozen before Claude review. Source lives in root's 0700 directory.
SOURCE=pathlib.Path('/opt/jcv-imap/incoming/security-v3')
EXPECTED_MANIFEST='69df777a382ec14a445eac51858c583b4006c4f5aab5c1eade7d4782ee9f893a'
raw=(SOURCE/'manifest.json').read_bytes()
if hashlib.sha256(raw).hexdigest()!=EXPECTED_MANIFEST:raise RuntimeError('ADAPTER_MANIFEST_SHA_MISMATCH')
m=json.loads(raw)
for name,sha in m['files'].items():
 if '/' in name or name in ['.','..']:raise RuntimeError('ADAPTER_PATH_INVALID')
 if hashlib.sha256((SOURCE/name).read_bytes()).hexdigest()!=sha:raise RuntimeError('ADAPTER_SHA_MISMATCH')
# Check the target units against the native snapshot before replacing any unit.
for name,sha in m['nativeInputUnitSha256'].items():
 if hashlib.sha256((pathlib.Path('/etc/systemd/system')/name).read_bytes()).hexdigest()!=sha:raise RuntimeError('UNIT_SOURCE_DRIFT')
for name in ['jcv-imap.service','jcv-imap-watchdog.service','jcv-imap-rollback.service']:
 subprocess.run(['systemd-analyze','verify',str(SOURCE/name)],check=True)
base=pathlib.Path('/opt/jcv-imap')
for name in m['files']:
 p=(pathlib.Path('/etc/systemd/system') if name.endswith(('.service','.timer')) else base/'bin')/name
 tmp=p.with_name(p.name+'.new');tmp.write_bytes((SOURCE/name).read_bytes());os.chmod(tmp,0o644 if name.endswith(('.service','.timer')) else 0o755);os.replace(tmp,p)
approved={'schema':'imap.approved-program/v1','bundleSha256':['59c1cc25d36aaaa87943e4eac892d916958c59c19d34369b2f0b20150920dedf',m['programBundleSha256']],'basis':'R009 original closure; R010 parameterized judgment selection with Claude runtime review'}
p=base/'approved-bundles.json';p.write_text(json.dumps(approved,indent=2)+'\n');os.chmod(p,0o600)
p=base/'active-judgment-id';p.write_text('2026-10-09-b\n');os.chmod(p,0o644)
p=pathlib.Path('/home/jcv-imap-deploy/.ssh/authorized_keys');s=p.read_text()
if not s.startswith('restrict,'):s='restrict,'+s
p.write_text(s);os.chmod(p,0o644)
subprocess.run(['systemctl','daemon-reload'],check=True)
print(json.dumps({'status':'SECURITY_V3_INSTALLED','adapterManifestSha256':EXPECTED_MANIFEST,'rootOwnedSha256':m['files'],'group':'jcv-imap','metadataAddressDenied':'169.254.169.254'},indent=2))
