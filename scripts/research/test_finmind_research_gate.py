"""Real Python entry -> JSON CLI -> parent-owned loopback receiver witnesses.

Run with JCV_FINMIND_GATE_CLI pointing at the reviewed P3 CLI. No live token,
registry, state root, or research output is used. The acceptance runner also
runs this suite in a loopback-only network namespace.
"""
import hashlib
import http.server
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[2]
REL = Path('lecture/新手投資講座/assets/factor-event-study')
ENTRIES = ('review-event-prices.py', 'review-event-prices-929.py')
CLI = Path(os.environ.get('JCV_FINMIND_GATE_CLI',
    '/home/chenkuichen/app/jcv-podcast/podcast/tools/finmind-research-gate.mjs'))
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()


class EntryGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='p4-gate-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.p4 = self.root / 'p4'
        self.folder = self.p4 / REL
        self.folder.mkdir(parents=True)
        for file in (*ENTRIES, 'finmind_research_gate.py'):
            shutil.copyfile(ROOT / REL / file, self.folder / file)
        self.gate = self.root / 'p3/podcast/tools/finmind-research-gate.mjs'
        self.gate.parent.mkdir(parents=True)
        self.assertTrue(CLI.is_file(), 'set JCV_FINMIND_GATE_CLI to reviewed P3 CLI')
        shutil.copyfile(CLI, self.gate)
        (self.gate.parent / 'lib').mkdir()
        for name in ('finmind-research-gate.mjs', 'finmind-research-calendar.mjs'):
            shutil.copyfile(CLI.parent / 'lib' / name, self.gate.parent / 'lib' / name)
        self.registry = self.gate.parent.parent / 'episode-registry.json'
        self.registry.write_text(json.dumps({'schema_version': 1, 'active_episode': 'ep1',
            'episodes': {'ep1': {'episode': 1, 'air_date': '2026-10-24'}}}))
        self.preload = self.root / 'clock.mjs'
        self.preload.write_text("""import fs from 'node:fs';
const D=Date, read=fs.readFileSync.bind(fs), now=D.parse('2026-10-19T04:00:00Z');
globalThis.Date=class extends D {constructor(...a){super(...(a.length?a:[now]))}static now(){return now}};
fs.readFileSync=(p,...a)=>String(p)==='/proc/uptime'?'1000 0':read(p,...a);
""")
        # The spy counts CLI attempts without recording JSON stdin/credentials.
        self.invocations = self.root / 'invocations'
        spy = self.root / 'node-spy'
        spy.write_text('#!' + sys.executable + '\nimport os,sys\n'
            'with open(os.environ["P4_GATE_INVOCATIONS"],"a") as f:f.write("send\\n")\n'
            'os.execvp("node",["node",*sys.argv[1:]])\n')
        spy.chmod(0o700)
        self.env = {**os.environ, 'JCV_FINMIND_GATE_CLI': str(self.gate),
            'JCV_FINMIND_GATE_NODE': str(spy), 'P4_GATE_INVOCATIONS': str(self.invocations),
            'JCV_FINMIND_RESEARCH_STATE': str(self.root / 'state'),
            'NODE_OPTIONS': os.environ.get('NODE_OPTIONS', '') + ' --import=' + str(self.preload),
            'FINMIND_TOKEN': 'P4_SYNTHETIC_UNUSED', 'PYTHONDONTWRITEBYTECODE': '1'}
        self.state = self.root / 'state'
        self.received = []
        self.statuses = []
        owner = self
        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args): pass
            def do_GET(self):
                rows = owner.rows()
                query = parse_qs(urlsplit(self.path).query)
                debits = [r for r in rows if r['type'] == 'debit']
                descriptor = json.dumps({key: query.get(key, [None])[0] for key in
                    ('dataset', 'data_id', 'start_date', 'end_date')}, separators=(',', ':'))
                digest = hashlib.sha256(descriptor.encode()).hexdigest()
                matching = [r for r in debits if r['descriptorDigest'] == digest]
                owner.received.append({'path': urlsplit(self.path).path, 'debitsBeforeResponse': len(debits),
                    'matchedDebitBeforeResponse': bool(matching),
                    'entry': matching[-1]['entry'] if matching else None,
                    'attempt': matching[-1]['attempt'] if matching else None})
                status = owner.statuses.pop(0) if owner.statuses else 200
                day = query.get('start_date', ['2026-10-19'])[0]
                code = query.get('data_id', ['2330'])[0]
                body = json.dumps({'status': status, 'data': [{'date': day, 'stock_id': code, 'close': 100}]}).encode()
                self.send_response(status)
                self.send_header('Content-Type', 'application/json')
                if status == 302: self.send_header('Location', '/must-not-follow')
                self.end_headers()
                self.wfile.write(body)
        self.server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.close_server)
        self.events = {'results': [{'id': 'synthetic-event', 'symbol': '2330',
            'base_date': '2026-10-19', 'base_close': 100, 'end_date': '2026-10-20', 'end_close': 100}]}
        self.events['results'].append({**self.events['results'][0], 'id': 'synthetic-second'})
        stage = self.p4 / '.tmp/course-r61-stage'
        stage.mkdir(parents=True)
        (stage / 'event-study-results.json').write_text(json.dumps(self.events))
        (self.folder / 'event-study-results-929.json').write_text(json.dumps(self.events))

    def close_server(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def rows(self):
        f = self.state / 'ledger.jsonl'
        return [json.loads(l) for l in f.read_text().splitlines()] if f.exists() else []

    def cli(self, command, payload=None):
        return subprocess.run(['node', str(self.gate), command], input=json.dumps(payload or {}),
            capture_output=True, text=True, env=self.env, timeout=15)

    def setup_gate(self, *, cap=20, active=True, entries=ENTRIES):
        approved = [{'entry': 'P4:' + (REL / e).as_posix(),
            'sourcePath': str(self.folder / e), 'sourceSha256': sha(self.folder / e)} for e in entries]
        result = self.cli('init', {'pool': 'p4-synthetic-pool', 'entries': approved,
            'cap': cap, 'testReceiver': f'http://127.0.0.1:{self.server.server_port}',
            'httpTimeoutMs': 3000, 'lockTimeoutMs': 2000})
        self.assertEqual(result.returncode, 0, result.stdout)
        if active:
            result = self.cli('activate', {'operator': 'synthetic', 'reason': 'offline acceptance',
                'expiry': '2026-10-26T04:00:00Z'})
            self.assertEqual(result.returncode, 0, result.stdout)

    def run_entry(self, entry):
        return subprocess.run([sys.executable, str(self.folder / entry)], cwd=self.p4,
            env=self.env, capture_output=True, text=True, timeout=25)

    def witness(self, *, sends, invokes, code, result):
        invocations = self.invocations.read_text().splitlines() if self.invocations.exists() else []
        debits = [r for r in self.rows() if r['type'] == 'debit']
        observer = os.environ.get('P4_GATE_OBSERVER_LOG')
        if observer:
            with open(observer, 'a') as f:
                f.write(json.dumps({'test': getattr(self, 'observer_case', self.id()), 'returncode': result.returncode,
                    'receiverCount': len(self.received), 'cliInvocations': len(invocations),
                    'debits': len(debits), 'debitBeforeResponse': self.received,
                    'retry': [r['retry'] for r in debits]}) + '\n')
        self.assertEqual(result.returncode, code, result.stderr)
        self.assertEqual(len(self.received), sends)
        self.assertEqual(len(invocations), invokes)
        self.assertEqual(len(debits), sends)
        self.assertEqual([r['debitsBeforeResponse'] for r in self.received], list(range(1, sends + 1)))
        self.assertTrue(all(r['matchedDebitBeforeResponse'] for r in self.received))
        self.assertEqual(len({r['attempt'] for r in self.received}), sends)

    def exercise(self, scenario):
        for entry in ENTRIES:
            with self.subTest(entry=entry):
                # Each entry/scenario gets an independent synthetic root, never live state.
                case = EntryGateTests('runTest')
                case.setUp()
                case.observer_case = self.id() + ':' + entry
                try: scenario(case, entry)
                finally: case.doCleanups()

    def test_success_each_real_entry(self):
        def scenario(c, e):
            c.setup_gate(); result = c.run_entry(e)
            c.witness(sends=4, invokes=4, code=0, result=result)
            self.assertNotIn('P4_SYNTHETIC_UNUSED', (c.state / 'ledger.jsonl').read_text())
        self.exercise(scenario)

    def test_last_slot_stops_remaining_points(self):
        def scenario(c, e):
            c.setup_gate(cap=1); result = c.run_entry(e)
            c.witness(sends=1, invokes=2, code=42, result=result)
            self.assertIn('不重試', result.stderr)
        self.exercise(scenario)

    def test_unactivated_zero_send_no_retry(self):
        def scenario(c, e):
            c.setup_gate(active=False)
            c.witness(sends=0, invokes=1, code=42, result=c.run_entry(e))
        self.exercise(scenario)

    def test_paused_zero_send_no_retry(self):
        def scenario(c, e):
            c.setup_gate(); self.assertEqual(c.cli('pause', {'operator': 'synthetic', 'reason': 'stop'}).returncode, 0)
            c.witness(sends=0, invokes=1, code=42, result=c.run_entry(e))
        self.exercise(scenario)

    def test_missing_registry_zero_send(self):
        def scenario(c, e):
            c.setup_gate(); c.registry.unlink()
            c.witness(sends=0, invokes=1, code=42, result=c.run_entry(e))
        self.exercise(scenario)

    def test_unapproved_entry_zero_send(self):
        def scenario(c, e):
            c.setup_gate(entries=[x for x in ENTRIES if x != e])
            c.witness(sends=0, invokes=1, code=42, result=c.run_entry(e))
        self.exercise(scenario)

    def test_source_drift_zero_send(self):
        def scenario(c, e):
            c.setup_gate(); p = c.folder / e; p.write_text(p.read_text() + '\n# synthetic drift\n')
            c.witness(sends=0, invokes=1, code=42, result=c.run_entry(e))
        self.exercise(scenario)

    def test_http402_pauses_batch(self):
        def scenario(c, e):
            c.setup_gate(); c.statuses = [402]
            c.witness(sends=1, invokes=1, code=42, result=c.run_entry(e))
            self.assertTrue(any(r.get('pause') for r in c.rows()))
        self.exercise(scenario)

    def test_http429_pauses_batch(self):
        def scenario(c, e):
            c.setup_gate(); c.statuses = [429]
            c.witness(sends=1, invokes=1, code=42, result=c.run_entry(e))
            self.assertTrue(any(r.get('pause') for r in c.rows()))
        self.exercise(scenario)

    def test_redirect_not_followed_or_retried(self):
        def scenario(c, e):
            c.setup_gate(); c.statuses = [302]
            c.witness(sends=1, invokes=1, code=42, result=c.run_entry(e))
        self.exercise(scenario)

    def test_cli_43_no_retry(self):
        def scenario(c, e):
            c.setup_gate()
            c.gate.write_text('process.stdout.write(JSON.stringify({version:1,ok:false,code:"GATE_INPUT_OR_STATE_INVALID"}));process.exitCode=43;')
            c.witness(sends=0, invokes=1, code=43, result=c.run_entry(e))
        self.exercise(scenario)

    def test_missing_cli_no_fallback(self):
        def scenario(c, e):
            c.setup_gate(); c.gate.unlink()
            c.witness(sends=0, invokes=1, code=43, result=c.run_entry(e))
        self.exercise(scenario)

    def test_malformed_cli_output_no_fallback(self):
        def scenario(c, e):
            c.setup_gate(); c.gate.write_text('process.stdout.write("not-json");')
            c.witness(sends=0, invokes=1, code=43, result=c.run_entry(e))
        self.exercise(scenario)

    def test_invalid_base64_zero_fallback(self):
        def scenario(c, e):
            c.setup_gate(); c.gate.write_text('console.log(JSON.stringify({version:1,ok:true,status:200,headers:{},bodyBase64:"!!!"}));')
            c.witness(sends=0, invokes=1, code=43, result=c.run_entry(e))
        self.exercise(scenario)

    def test_missing_node_zero_fallback(self):
        def scenario(c, e):
            c.setup_gate(); c.env['JCV_FINMIND_GATE_NODE'] = str(c.root / 'absent-node')
            c.witness(sends=0, invokes=0, code=43, result=c.run_entry(e))
        self.exercise(scenario)

    def test_old_receipt_not_claimed_as_this_run(self):
        def scenario(c, e):
            c.setup_gate(cap=1)
            receipt = (c.p4 / '.tmp/course-r61-stage/event-price-crosscheck.json' if e == ENTRIES[0]
                else c.folder / 'event-price-crosscheck-929.json')
            receipt.write_text('synthetic prior completed receipt')
            c.witness(sends=1, invokes=2, code=42, result=c.run_entry(e))
            self.assertEqual(receipt.read_text(), 'synthetic prior completed receipt')
        self.exercise(scenario)

    def test_missing_state_zero_send(self):
        def scenario(c, e):
            c.witness(sends=0, invokes=1, code=42, result=c.run_entry(e))
            self.assertFalse(c.state.exists())
        self.exercise(scenario)

    def test_explicit_retry_has_new_debit(self):
        self.setup_gate()
        self.statuses = [500, 200]
        entry = self.folder / ENTRIES[0]
        code = '''import sys,urllib.error
from finmind_research_gate import research_urlopen
url='https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&data_id=2330'
try:research_urlopen(url,source=sys.argv[1],retry=0)
except urllib.error.HTTPError as e:assert e.code==500
assert research_urlopen(url,source=sys.argv[1],retry=1).code==200
'''
        env = {**self.env, 'PYTHONPATH': str(self.folder) + os.pathsep + os.environ.get('PYTHONPATH', '')}
        result = subprocess.run([sys.executable, '-c', code, str(entry)], env=env, cwd=self.p4,
            capture_output=True, text=True, timeout=25)
        self.witness(sends=2, invokes=2, code=0, result=result)
        self.assertEqual([r['retry'] for r in self.rows() if r['type'] == 'debit'], [0, 1])
        self.assertEqual(len({r['attempt'] for r in self.rows() if r['type'] == 'debit'}), 2)


if __name__ == '__main__':
    unittest.main(verbosity=2)
