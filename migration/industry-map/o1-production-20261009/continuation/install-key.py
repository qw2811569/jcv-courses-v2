import pathlib,os,subprocess,pwd,json,hashlib
base=pathlib.Path('/opt/jcv-imap');bindir=base/'bin';bindir.mkdir(mode=0o755,exist_ok=True)
for name in ['imap-deploy-gate','imap-admin','production-maintenance.mjs']:
 src=pathlib.Path('/tmp')/name;dest=bindir/name;dest.write_bytes(src.read_bytes());os.chmod(dest,0o755);os.chown(dest,0,0)
for d in ['incoming','accepted']:p=base/d;p.mkdir(mode=0o700,exist_ok=True);os.chmod(p,0o700)
# Keep service entry points outside uploaded releases.
runner=bindir/'run-production.sh';runner.write_bytes(pathlib.Path('/tmp/imap-run-production.sh').read_bytes());os.chmod(runner,0o755)
for name in ['jcv-imap.service','jcv-imap-watchdog.service']:
 p=pathlib.Path('/etc/systemd/system')/name;p.write_text(p.read_text().replace('/opt/jcv-imap/current/ops/run-production.sh','/opt/jcv-imap/bin/run-production.sh'))
rollback=pathlib.Path('/etc/systemd/system/jcv-imap-rollback.service');rollback.write_text('''[Unit]
Description=JCV IMAP release rollback
[Service]
Type=oneshot
User=jcv-imap
Group=www-data
WorkingDirectory=/opt/jcv-imap/current
ExecStart=/opt/jcv-imap/runtime/bin/node /opt/jcv-imap/bin/production-maintenance.mjs rollback
UMask=0027
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/jcv-imap /srv/jcv-imap/site
''')
if subprocess.run(['id','jcv-imap-deploy'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:subprocess.run(['useradd','--system','--create-home','--home-dir','/home/jcv-imap-deploy','--shell','/bin/sh','jcv-imap-deploy'],check=True)
user=pwd.getpwnam('jcv-imap-deploy');home=pathlib.Path(user.pw_dir);os.chown(home,0,0);os.chmod(home,0o755)
ssh=home/'.ssh';ssh.mkdir(mode=0o755,exist_ok=True);os.chown(ssh,0,0);os.chmod(ssh,0o755)
pub=pathlib.Path('/tmp/imap-deploy.pub').read_text().strip();key=ssh/'authorized_keys';key.write_text('command="/opt/jcv-imap/bin/imap-deploy-gate",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding,from="34.81.197.227/32" '+pub+'\n');os.chmod(key,0o644);os.chown(key,0,0)
# No argv are permitted to the helper; header and streamed tar revalidated by helper.
sudo=pathlib.Path('/etc/sudoers.d/jcv-imap-deploy');sudo.write_text('jcv-imap-deploy ALL=(root) NOPASSWD: /opt/jcv-imap/bin/imap-admin ""\n');os.chmod(sudo,0o440)
subprocess.run(['visudo','-cf',str(sudo)],check=True)
match=pathlib.Path('/etc/ssh/sshd_config.d/90-jcv-imap-deploy.conf');match.write_text('''Match User jcv-imap-deploy
    AuthenticationMethods publickey
    PasswordAuthentication no
    KbdInteractiveAuthentication no
    PermitTTY no
    DisableForwarding yes
    PermitTunnel no
    ForceCommand /opt/jcv-imap/bin/imap-deploy-gate
Match all
''')
subprocess.run(['/usr/sbin/sshd','-t'],check=True);subprocess.run(['systemctl','reload','ssh'],check=True);subprocess.run(['systemctl','daemon-reload'],check=True)
print(json.dumps({'status':'KEY_GATE_INSTALLED','sourceIp':'34.81.197.227/32','account':'jcv-imap-deploy','keyFingerprint':subprocess.run(['ssh-keygen','-lf','/tmp/imap-deploy.pub'],capture_output=True,text=True,check=True).stdout.strip(),'helperSha256':hashlib.sha256((bindir/'imap-admin').read_bytes()).hexdigest()}))
