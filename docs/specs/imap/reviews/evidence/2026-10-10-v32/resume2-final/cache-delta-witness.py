from pathlib import Path
import subprocess,sys,importlib.util,shlex,json
out=Path(sys.argv[1]);subprocess.run(['python3','.tmp/imap-v32-review/native-witness.py',str(out)],check=True,stdout=subprocess.DEVNULL)
spec=importlib.util.spec_from_file_location('stage',Path('scripts/imap/staging.py'));stage=importlib.util.module_from_spec(spec);spec.loader.exec_module(stage);ip=stage.target(native=True)
code="import json,hashlib,os;from pathlib import Path;names=['/etc/nginx/sites-available/imap-staging.conf','/etc/nginx/snippets/industry-map-staging-location.conf','/etc/nginx/snippets/imap-staging-fixtures.conf'];print(json.dumps({'siteCurrent':os.readlink('/srv/jcv-imap-staging/site/current'),'nginxFiles':{name:hashlib.sha256(Path(name).read_bytes()).hexdigest() for name in names}}))"
r=subprocess.run(stage.ssh_args(ip)+[shlex.join(['sudo','-n','python3','-I','-c',code])],check=True,capture_output=True,text=True);data=json.loads(out.read_text());data.update(json.loads(r.stdout));out.write_text(json.dumps(data,indent=2)+'\n')
