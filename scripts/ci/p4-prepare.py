#!/usr/bin/python3
"""Build a non-secret metadata candidate from a native VM JSON receipt (no apply)."""
import base64
import hashlib
import json
import pathlib
import sys

SOURCE = pathlib.Path(__file__).resolve().parent
FILES = ['p4-guest.py', 'p4-register.sh', 'p4-install.sh', 'jcv-p4-ci-runner.service', 'jcv-p4-ci-control.service', 'p4-network.sh', 'jcv-p4-ci-network.service']


def build(vm, wake_source, output, previous=None):
    if str(vm['id']) != '955611109486997079' or vm['name'] != 'jcv-ci-1' or vm.get('serviceAccounts'):
        raise ValueError('CI VM identity differs')
    metadata = {item['key']: item['value'] for item in vm['metadata']['items']}
    startup = metadata['startup-script']
    before_startup = startup
    before_wake = wake_source
    if 'JCV_P4_EXTENSION' in startup:
        if previous is None or startup != (previous / 'startup-with-p4.sh').read_text() or wake_source != (previous / 'wake-with-p4.py').read_text():
            raise ValueError('upgrade requires exact previous metadata/wake candidate')
        startup = (previous / 'p1-startup.sh' if (previous / 'p1-startup.sh').exists() else previous / 'startup-before.sh').read_text()
        wake_source = (previous / 'wake-base.py' if (previous / 'wake-base.py').exists() else previous / 'wake-before.py').read_text()
    bundle = json.dumps({name: base64.b64encode((SOURCE / name).read_bytes()).decode() for name in FILES}, sort_keys=True)
    digest = hashlib.sha256(bundle.encode()).hexdigest()
    extension = '''
# JCV_P4_EXTENSION: additive P4 bootstrap, P1 bootstrap bytes remain unchanged.
(
  set -euo pipefail
  # Stop the old P4 generation before unpacking; an enabled unit may start at boot.
  for unit in jcv-p4-ci-control.service jcv-p4-ci-runner.service; do
    if systemctl cat "$unit" >/dev/null 2>&1; then
      systemctl stop "$unit"
      test "$(systemctl show "$unit" -p MainPID --value)" = 0
    fi
  done
  install -d -m 0755 /opt/jcv-p4-ci
  curl -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/attributes/p4-ci-bundle > /opt/jcv-p4-ci/bundle.json
  printf '%s  /opt/jcv-p4-ci/bundle.json\\n' DIGEST | sha256sum -c -
  python3 -I - <<'P4_UNPACK'
import base64,json,pathlib
base=pathlib.Path('/opt/jcv-p4-ci')
data=json.loads((base/'bundle.json').read_text())
if set(data)!=set(FILES):raise ValueError('P4 bundle names differ')
for name,value in data.items():
    path=base/name
    if path.is_symlink():raise ValueError('P4 install target is symlink')
    path.write_bytes(base64.b64decode(value,validate=True));path.chmod(0o755 if name.endswith('.sh') else 0o644)
P4_UNPACK
  /bin/bash /opt/jcv-p4-ci/p4-install.sh
)
p4_bootstrap_rc=$?
if [ "$p4_bootstrap_rc" -eq 0 ]; then
  echo JCV_P4_EXTENSION_READY
else
  # A P4 bootstrap error must not trip the existing P1 poweroff trap.
  echo "JCV_P4_EXTENSION_FAILED rc=$p4_bootstrap_rc"
fi
'''.replace('DIGEST', digest).replace('set(FILES)', 'set(' + repr(FILES) + ')')
    # Preserve the complete old script including early exit and its own traps.
    wrapped = '#!/bin/bash\n(\n' + startup + '\n)\np1_bootstrap_rc=$?\nif [ "$p1_bootstrap_rc" -ne 0 ]; then exit "$p1_bootstrap_rc"; fi\n' + extension
    needle = '    jobs=demand()\n'
    if wake_source.count(needle) != 1:
        raise ValueError('wake demand source differs')
    new_wake = wake_source.replace(needle, '''    p1_jobs=demand()
    p4_jobs=p4.guarded_demand(sys.modules[__name__])
    jobs=p1_jobs+p4_jobs
''')
    needle = '    if own:\n'
    if new_wake.count(needle) != 1:
        raise ValueError('wake admission source differs')
    new_wake = new_wake.replace(needle, '''    if p4.guarded_admit(sys.modules[__name__],p4_jobs,p1_jobs,bool(own),status['active'],hours):return
    if not p1_jobs and '--register' not in sys.argv and not witness:
        log({'event':'p4-wait-p1','demand':p4_jobs});return
''' + needle)
    new_wake = new_wake.replace('import datetime,', 'import importlib.util\nimport datetime,', 1)
    marker = "GCLOUD = ['gcloud', '--account='+ACCOUNT, '--project='+PROJECT, '--format=json']\n"
    if new_wake.count(marker) != 1:
        raise ValueError('wake config source differs')
    new_wake = new_wake.replace(marker, marker + '''_p4_spec=importlib.util.spec_from_file_location('p4_wake',BASE/'p4-wake.py')
p4=importlib.util.module_from_spec(_p4_spec)
_p4_spec.loader.exec_module(p4)
''')
    compile(new_wake, 'wake.py', 'exec')
    output.mkdir(parents=True, exist_ok=True)
    (output / 'p4-ci-bundle.json').write_text(bundle)
    (output / 'startup-before.sh').write_text(before_startup)
    (output / 'p1-startup.sh').write_text(startup)
    (output / 'startup-with-p4.sh').write_text(wrapped)
    (output / 'wake-before.py').write_text(before_wake)
    (output / 'wake-base.py').write_text(wake_source)
    (output / 'wake-with-p4.py').write_text(new_wake)
    (output / 'candidate.json').write_text(json.dumps({'bundleSha256': digest,
        'metadataBefore': {key: hashlib.sha256(value.encode()).hexdigest() for key, value in metadata.items()},
        'sourceFiles': {name: hashlib.sha256((SOURCE / name).read_bytes()).hexdigest() for name in FILES},
        'startupAfterSha256': hashlib.sha256(wrapped.encode()).hexdigest(),
        'wakeBeforeSha256': hashlib.sha256(before_wake.encode()).hexdigest(),
        'wakeAfterSha256': hashlib.sha256(new_wake.encode()).hexdigest()}, indent=2) + '\n')


if __name__ == '__main__':
    build(json.loads(pathlib.Path(sys.argv[1]).read_text()), pathlib.Path(sys.argv[2]).read_text(), pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4]) if len(sys.argv) > 4 else None)
