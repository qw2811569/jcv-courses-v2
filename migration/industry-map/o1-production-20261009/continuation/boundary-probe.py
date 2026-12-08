import os,errno,json,urllib.request
rows={}
try:
 urllib.request.urlopen(urllib.request.Request('http://169.254.169.254/computeMetadata/v1/instance/name',headers={'Metadata-Flavor':'Google'}),timeout=5).close();rows['metadataDenied']=False
except Exception:rows['metadataDenied']=True
rows['htpasswdReadable']=os.access('/etc/nginx/auth/podcast-cron.htpasswd',os.R_OK)
try:
 fd=os.open('/etc/jcv-imap.env',os.O_WRONLY);os.close(fd);rows['credentialFileReadOnly']=False
except OSError as e:rows['credentialFileReadOnly']=e.errno in [errno.EROFS,errno.EACCES]
rows['uid']=os.getuid();rows['gid']=os.getgid();rows['status']='PASS' if rows['metadataDenied'] and not rows['htpasswdReadable'] and rows['credentialFileReadOnly'] else 'FAIL'
print(json.dumps(rows))
if rows['status']!='PASS':raise SystemExit(2)
