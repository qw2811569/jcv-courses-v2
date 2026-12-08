#!/usr/bin/env node
// Execute only a disposable mirror. Original research files are never imported.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const out = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(out, 'retired-market-wide-manifest.json'), 'utf8'));
const source = manifest.sourceRoot;
const repoSource = path.resolve(source, '../../../../');
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'imap-observer-trace-'));
const mirrorRepo = path.join(sandbox, 'repo');
const prefix = 'docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide';
const mirror = path.join(mirrorRepo, prefix);
fs.mkdirSync(mirror, { recursive: true });
for (const entry of manifest.files) {
  const from = path.join(source, entry.path);
  const bytes = fs.readFileSync(from);
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== entry.sha256) throw Error(`Source changed: ${entry.path}`);
  const to = path.join(mirror, entry.path);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, bytes);
}
if (manifest.symlinks.length) throw Error('Trace mirror requires explicit handling of source symlinks');
fs.writeFileSync(path.join(mirrorRepo, 'CLAUDE.md'), '# Disposable historical path fixture\n');
const externalFiles = [];
const coverage = JSON.parse(fs.readFileSync(path.join(source, 'q4-selection-20260917/proof-extension/research-coverage-status.json'), 'utf8'));
function copyExternal(value) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.path === 'string' && value.path.startsWith('docs/self-media/') && !value.path.startsWith(prefix + '/')) {
    const relative = value.path.slice('docs/self-media/'.length);
    if (externalFiles.some(file => file.path === '@historical-repo/' + value.path)) return;
    if (relative.split('/').includes('..')) throw Error('Unsafe external source path');
    const from = path.join(repoSource, relative), to = path.join(mirrorRepo, value.path);
    const bytes = fs.readFileSync(from), sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    if (value.sha256 && value.sha256 !== sha256) throw Error(`External source changed: ${relative}`);
    fs.mkdirSync(path.dirname(to), {recursive:true}); fs.writeFileSync(to, bytes);
    externalFiles.push({path:'@historical-repo/' + value.path, sourcePath:from, sha256,bytes:bytes.length});
  }
  for (const child of Object.values(value)) copyExternal(child);
}
copyExternal(coverage);

const pythonWrapper = path.join(sandbox, 'audit-python.py');
fs.writeFileSync(pythonWrapper, `import sys, pathlib, json, runpy, traceback, os
sandbox = pathlib.Path(sys.argv[1]).resolve()
log = pathlib.Path(sys.argv[2])
script = pathlib.Path(sys.argv[3]).resolve()
events = []
def audit(event, args):
    if event == 'open' and isinstance(args[0], (str, bytes, os.PathLike)):
        p = pathlib.Path(os.fsdecode(args[0])).resolve()
        mode, flags = args[1:3]
        writing = (isinstance(mode, str) and any(x in mode for x in 'wax+')) or (isinstance(flags, int) and flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT))
        if writing and not p.is_relative_to(sandbox): raise RuntimeError('write outside sandbox: ' + str(p))
        if not writing and p.is_relative_to(sandbox):
            callers = []
            frame = sys._getframe(1)
            while frame:
                filename = frame.f_code.co_filename
                if filename.startswith(str(sandbox)) and filename != __file__:
                    callers.append({'path': filename, 'line': frame.f_lineno})
                frame = frame.f_back
            events.append({'path': str(p), 'operation': 'python-open', 'callers': callers})
    if event in ('socket.connect', 'subprocess.Popen', 'os.system'): raise RuntimeError('forbidden operation: ' + event)
sys.addaudithook(audit)
sys.argv = [str(script)]
try: runpy.run_path(str(script), run_name='__main__')
finally: log.write_text(json.dumps(events, ensure_ascii=False))
`);
const nodeWrapper = path.join(sandbox, 'audit-node.mjs');
fs.writeFileSync(nodeWrapper, `import fs from 'node:fs';
import path from 'node:path';
import cp from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
const [sandbox, mirror, pythonWrapper, entry] = process.argv.slice(2);
const events = [], writes = [];
const originalRead = fs.readFileSync, originalWrite = fs.writeFileSync, originalExec = cp.execFileSync;
function resolve(p) { return p instanceof URL ? fileURLToPath(p) : typeof p === 'string' ? path.resolve(p) : null; }
fs.readFileSync = function(p, ...args) {
 const target = resolve(p);
 if (target && !target.startsWith(sandbox + '/')) throw Error('read outside sandbox: ' + target);
 const result = originalRead.call(fs, p, ...args);
 if (target) events.push({ path: target, operation: 'readFileSync', stack: new Error().stack.split('\\n').slice(2) });
 return result;
};
fs.writeFileSync = function(p, data) {
 const target = resolve(p);
 if (!target?.startsWith(sandbox + '/')) throw Error('write outside sandbox: ' + target);
 writes.push({path: target, bytes: Buffer.byteLength(data)});
};
cp.execFileSync = function(command, args) {
 if (command !== 'python3' || args.length !== 1 || args[0] !== path.join(mirror, 'q4-selection-20260917/proof-extension/check-research-coverage-status.py')) throw Error('unapproved subprocess');
 return originalExec('python3', ['-B', pythonWrapper, sandbox, path.join(sandbox, 'python-events.json'), args[0]], {stdio: 'inherit', env: {PATH: process.env.PATH, PYTHONDONTWRITEBYTECODE: '1'}});
};
syncBuiltinESMExports();
let error = null;
try { await import(entry); } catch(e) { error = e.stack; process.exitCode = 1; }
originalWrite(path.join(sandbox, 'node-events.json'), JSON.stringify({events,writes,error}, null, 2));
if(error) console.error(error);
`);
const run = spawnSync(process.execPath, [nodeWrapper, sandbox, mirror, pythonWrapper, pathToFileURL(path.join(mirror, 'pipeline/build-observer-929.mjs')).href], {
  cwd: mirrorRepo, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: sandbox },
});
const nodeEvents = JSON.parse(fs.readFileSync(path.join(sandbox, 'node-events.json'), 'utf8'));
const pyEvents = fs.existsSync(path.join(sandbox, 'python-events.json')) ? JSON.parse(fs.readFileSync(path.join(sandbox, 'python-events.json'), 'utf8')) : [];
const normalize = value => value.replaceAll(mirror + '/', '').replaceAll(mirrorRepo + '/', '@historical-repo/').replaceAll(sandbox, '@sandbox');
const receipt = { schema: 'imap.observer-trace/v1', sandbox, exitCode: run.status, stdout: run.stdout, stderr: normalize(run.stderr), writes: nodeEvents.writes.map(w => ({...w,path: normalize(w.path)})), error: nodeEvents.error && normalize(nodeEvents.error), events: [
  ...nodeEvents.events.map(e => ({path: normalize(e.path), operation: e.operation, stack: e.stack.map(normalize)})),
  ...pyEvents.map(e => ({path: normalize(e.path), operation: e.operation, callers: e.callers.map(c => ({...c,path:normalize(c.path)}))})),
], externalFiles, notes: ['Historical docs/self-media path layout restored in disposable mirror.', 'Final HTML writes captured in memory only.', 'Python negative witnesses write disposable copies only. This is dependency tracing, not P1 reproduction acceptance.'] };
fs.writeFileSync(path.join(out, 'observer-929-trace-receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(`Trace exit ${run.status}; ${receipt.events.length} read events; ${receipt.writes.length} intercepted output writes`);
if(run.status !== 0) { console.error(receipt.stderr.slice(-4000)); process.exitCode = 1; }
