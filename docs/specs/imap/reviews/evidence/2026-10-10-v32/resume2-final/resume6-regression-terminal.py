from pathlib import Path
import subprocess,json,hashlib
root=Path.cwd();tmp=root/'.tmp';reg=tmp/'imap-v32-resume2-regressions.json';dest=tmp/'imap-v32-review/interaction-delta/regression-before-terminal.json'
if reg.exists():
 if dest.exists():raise RuntimeError('OLD_REG_PIN_EXISTS')
 dest.write_bytes(reg.read_bytes())
print('START_FRESH_SIX_REGRESSION_SUITES',flush=True)
subprocess.run(['python3','.tmp/imap-v32-review/resume2-regressions.py'],check=True)
r=json.loads(reg.read_text())
if r['status']!='PASS' or len(r['results'])!=6 or any(x['exit'] for x in r['results']):raise RuntimeError('SIX_SUITE_GATE')
for x in r['results']:
 if hashlib.sha256(Path(x['log']).read_bytes()).hexdigest()!=x['logSha256']:raise RuntimeError('REGRESSION_LOG_DRIFT')
print('AUTHORIZED_ACCEPTANCE_STEPS_COMPLETE',flush=True)
