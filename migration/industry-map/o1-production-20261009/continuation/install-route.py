import pathlib,re,os,subprocess,json
base=pathlib.Path('/opt/jcv-imap');backup=base/'backups';backup.mkdir(mode=0o700,exist_ok=True)
site=pathlib.Path('/etc/nginx/sites-enabled/jcv-dev.conf').resolve();old=site.read_text();pod=pathlib.Path('/etc/nginx/snippets/podcast-cron-location.conf').read_text()
realm=re.search(r'auth_basic\s+"([^"]+)";',pod).group(1);auth=re.search(r'auth_basic_user_file\s+([^;]+);',pod).group(1)
template=(base/'current/ops/nginx-location.conf.template').read_text().replace('__EXISTING_PRIVATE_REALM__',realm).replace('__EXISTING_HTPASSWD_PATH__',auth)
template=re.sub(r'(location ~ )([^\n]+?)( \{)',lambda m:m[1]+'"'+m[2]+'"'+m[3],template)
if 'industry-map-location.conf' in old:raise RuntimeError('ALREADY_INSTALLED')
(backup/'nginx-before-imap.conf').write_text(old)
pathlib.Path('/etc/nginx/snippets/industry-map-location.conf').write_text(template)
anchor='  include /etc/nginx/snippets/podcast-cron-location.conf;'
if old.count(anchor)!=1:raise RuntimeError('ANCHOR_COUNT')
new=old.replace(anchor,anchor+'\n  include /etc/nginx/snippets/industry-map-location.conf;')
site.write_text(new)
try:subprocess.run(['nginx','-t'],check=True)
except:site.write_text(old);raise
(backup/'nginx-with-imap.conf').write_text(new)
for p in backup.glob('*.conf'):os.chmod(p,0o600)
for p in pathlib.Path('/srv/jcv-imap/site').rglob('*'):
 if not p.is_symlink():os.chmod(p,0o2750 if p.is_dir() else 0o640)
subprocess.run(['systemctl','reload','nginx'],check=True)
print(json.dumps({'route':'/industry-map/','authRealm':realm,'authFilePath':auth,'nginxSitePath':str(site),'change':'one include line only','nginxTest':'PASS'}))
