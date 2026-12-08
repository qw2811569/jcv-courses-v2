import pathlib,os,subprocess,json,hashlib
base=pathlib.Path('/opt/jcv-imap')
for name in ['imap-admin','imap-deploy-gate','run-production.sh','production-maintenance.mjs','site-permissions.py']:
 p=base/'bin'/name;tmp=p.with_name(p.name+'.new');tmp.write_bytes((pathlib.Path('/tmp')/('imap-v2-'+name)).read_bytes());os.chmod(tmp,0o755);os.replace(tmp,p)
# Root-pinned reviewed code; caller's SHA cannot expand this list.
approved={'schema':'imap.approved-program/v1','bundleSha256':['59c1cc25d36aaaa87943e4eac892d916958c59c19d34369b2f0b20150920dedf','efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996'],'basis':'R009 original closure; R010 parameterized signed judgment selector with Claude review'}
p=base/'approved-bundles.json';p.write_text(json.dumps(approved,indent=2)+'\n');os.chmod(p,0o600)
p=base/'active-judgment-id';p.write_text('2026-10-09-b\n');os.chmod(p,0o644)
# Runtime has no nginx group access and cannot reach the GCP metadata address.
for name in ['jcv-imap.service','jcv-imap-watchdog.service','jcv-imap-rollback.service']:
 p=pathlib.Path('/etc/systemd/system')/name;s=p.read_text().replace('Group=www-data','Group=jcv-imap')
 if 'ConditionHost=' not in s:s=s.replace('[Unit]\n','[Unit]\nConditionHost=jcv-dev*\n')
 if 'IPAddressDeny=' not in s:s+='IPAddressDeny=169.254.169.254\nInaccessiblePaths=/etc/nginx\n'
 tmp=p.with_name(p.name+'.new');tmp.write_text(s);os.chmod(tmp,0o644);os.replace(tmp,p)
# Restrict also disables user rc; retain the explicit flags required by R010.
p=pathlib.Path('/home/jcv-imap-deploy/.ssh/authorized_keys');s=p.read_text()
if not s.startswith('restrict,'):s='restrict,'+s
p.write_text(s);os.chmod(p,0o644)
subprocess.run(['systemd-analyze','verify','/etc/systemd/system/jcv-imap.service','/etc/systemd/system/jcv-imap-watchdog.service','/etc/systemd/system/jcv-imap-rollback.service'],check=True)
subprocess.run(['systemctl','daemon-reload'],check=True)
report={'status':'SECURITY_V2_INSTALLED','group':'jcv-imap','metadataAddressDenied':'169.254.169.254','nginxPathsInaccessible':True,'approvedProgramBundleSha256':approved['bundleSha256'],'rootOwnedSha256':{str(base/'bin'/n):hashlib.sha256((base/'bin'/n).read_bytes()).hexdigest() for n in ['imap-admin','imap-deploy-gate','run-production.sh','production-maintenance.mjs','site-permissions.py']}}
print(json.dumps(report,indent=2))
