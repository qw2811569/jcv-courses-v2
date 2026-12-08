"""Run the real success oracle against each entry with its gate removed.

Mutants are made only in ephemeral fixtures, approved *after* modification,
and use a real loopback URL. Expected RED must include successful HTTP sends
with no debits, rather than a source-SHA/registry/setup refusal.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

TEST = Path(__file__).with_name('test_finmind_research_gate.py')
CODE = r'''
import importlib.util,sys,unittest
spec=importlib.util.spec_from_file_location('gate_tests',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
original=m.EntryGateTests.setUp
def setup(self):
    original(self)
    p=self.folder/sys.argv[2]
    s=p.read_text()
    s=s.replace('https://api.finmindtrade.com',f'http://127.0.0.1:{self.server.server_port}')
    if sys.argv[2]=='review-event-prices.py':
        s=s.replace('research_urlopen(u,source=__file__,timeout=25)',"__import__('urllib.request',fromlist=['urlopen']).urlopen(u,timeout=25)")
    else:
        s=s.replace('research_urlopen(url, source=__file__, timeout=35)',"__import__('urllib.request',fromlist=['urlopen']).urlopen(url,timeout=35)")
    p.write_text(s)
m.EntryGateTests.setUp=setup
suite=unittest.TestSuite([m.EntryGateTests('test_success_each_real_entry')])
result=unittest.TextTestRunner(verbosity=2).run(suite)
sys.exit(0 if result.wasSuccessful() else 1)
'''
results = []
with tempfile.TemporaryDirectory(prefix='p4-gate-mutations-') as tmp:
    for index, entry in enumerate(('review-event-prices.py', 'review-event-prices-929.py')):
        observer = Path(tmp) / f'observer-{index}.jsonl'
        env = {**os.environ, 'P4_GATE_OBSERVER_LOG': str(observer)}
        result = subprocess.run([sys.executable, '-c', CODE, str(TEST), entry],
            env=env, capture_output=True, text=True, timeout=40)
        rows = [json.loads(l) for l in observer.read_text().splitlines()] if observer.exists() else []
        bypass = [r for r in rows if r['returncode'] == 0 and r['receiverCount'] == 4
            and r['debits'] == 0 and r['cliInvocations'] == 0]
        valid = result.returncode == 1 and len(bypass) == 1 and 'FAIL:' in result.stderr
        receipt = {'entry': entry, 'exitCode': result.returncode, 'validRed': valid, 'observer': rows}
        results.append(receipt)
        print(json.dumps(receipt), flush=True)
        # Preserve the actual RED assertion, not just this harness's interpretation.
        print(result.stderr, flush=True)
assert all(r['validRed'] for r in results), results
