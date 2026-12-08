import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createReaderClient, startReader, validCommand } from './monitor-reader.mjs';

test('readonly broker accepts only fixed reader commands; no path, writer, lock or credential commands', () => {
  for (const cmd of ['latest', 'status', 'calls', 'quota', 'run', 'attempt-files', 'release-ids']) assert.equal(validCommand(cmd), true);
  for (const cmd of ['../state', 'cat /etc/secret', 'publish', 'rollback', 'send', 'run.lock', 'calls\nrun', '/etc/token', 'attempt ../x.json', '']) assert.equal(validCommand(cmd), false);
});
test('isolated AF_UNIX broker roundtrip is byte exact; failures safe; socket remains 0660', async t => {
  const root = await mkdtemp(join(tmpdir(), 'imap-reader-')); t.after(() => rm(root, { recursive: true, force: true }));
  const socketFile = join(root, 'reader.sock'); const commands = [];
  const server = await startReader({ socketFile, reader: async command => { commands.push(command); if (command === 'run') throw Error('/private/token'); return Buffer.from('{"calls":40}'); } });
  t.after(() => server.close());
  const reader = createReaderClient({ socketFile, timeoutMs: 1000 });
  assert.equal((await reader('calls')).toString(), '{"calls":40}'); assert.deepEqual(commands, ['calls']);
  await assert.rejects(reader('/etc/token'), /INVALID/); assert.deepEqual(commands, ['calls']);
  await assert.rejects(reader('run'), /UNAVAILABLE/); assert.equal((await stat(socketFile)).mode & 0o777, 0o660);
});
test('broker refuses existing file/socket instead of taking over or unlinking it', async t => {
  const root = await mkdtemp(join(tmpdir(), 'imap-reader-')); t.after(() => rm(root, { recursive: true, force: true }));
  const socketFile = join(root, 'foreign'); await writeFile(socketFile, 'keep');
  await assert.rejects(startReader({ socketFile }), /EXISTS/);
  await assert.rejects(createReaderClient({ socketFile, timeoutMs: 30 })('calls'), /UNAVAILABLE/);
});

test('isolated entry defaults disabled; live needs both explicit flags and never substitutes reader', async () => {
  const { isolatedOptions } = await import('./run-monitor-isolated.mjs');
  assert.deepEqual(isolatedOptions([]), { mode: 'disabled', deploymentApproved: false });
  assert.deepEqual(isolatedOptions(['--enable-live-socket', '--deployment-approved']), { mode: 'live', deploymentApproved: true });
  for (const args of [['--enable-live-socket'], ['--deployment-approved'], ['--mock'], ['--enable-live-socket', '--enable-live-socket']]) assert.throws(() => isolatedOptions(args), /INVALID/);
});

test('disconnected callers cannot bypass the sixteen in-flight readonly work limit', async t => {
  const root = await mkdtemp(join(tmpdir(), 'imap-reader-bound-')); t.after(() => rm(root, { recursive: true, force: true }));
  const pending = []; let reads = 0; const socketFile = join(root, 'reader.sock');
  const server = await startReader({ socketFile, reader: () => { reads++; return new Promise(resolve => pending.push(resolve)); } });
  t.after(() => server.close());
  const reader = createReaderClient({ socketFile, timeoutMs: 100 });
  await Promise.all(Array.from({ length: 16 }, () => assert.rejects(reader('calls'), /UNAVAILABLE/)));
  assert.equal(reads, 16);
  await assert.rejects(reader('calls'), /UNAVAILABLE/); assert.equal(reads, 16);
  for (const resolve of pending) resolve(Buffer.from('{}'));
});

for (const scenario of ['reader unavailable', 'sender error', 'sender timeout', 'confirmed fake delivery']) {
  test(`isolated CLI preserves real monitor notification exit status: ${scenario}`, async t => {
    const root = await mkdtemp(join(tmpdir(), 'imap-isolated-cli-')); t.after(() => rm(root, { recursive: true, force: true }));
    const entry = new URL('./run-monitor-isolated.mjs', import.meta.url);
    const monitor = new URL('./production-monitor.mjs', import.meta.url);
    const adapter = join(root, 'monitor-fixture.mjs'); const hook = join(root, 'entry-hook.mjs');
    const state = join(root, 'state');
    const senders = {
      'sender error': "async () => ({ status: 'error', error: 'NETWORK_ERROR' })",
      'sender timeout': '() => new Promise(() => {})',
      'confirmed fake delivery': "async event => ({ status: 'sent', event_key: createHash('sha256').update(event.id).digest('hex') })"
    };
    // Test-only import redirection confines the real monitor's state and I/O.
    // The installed CLI, monitor, durable outbox and bounded sender all run;
    // no report/notificationPending value is stubbed and no live socket opens.
    await writeFile(adapter, `import { productionMonitor as realMonitor } from ${JSON.stringify(monitor.href)};
      import { createHash } from 'node:crypto';
      export const productionMonitor = options => realMonitor({ ...options,
        root: ${JSON.stringify(state)}, now: new Date('2026-10-22T19:40:00+08:00'), timeoutMs: 30,
        reader: async () => { throw Error('synthetic reader unavailable'); },
        ${scenario === 'reader unavailable' ? '' : `mode: 'mock', sender: ${senders[scenario]}`}
      });`);
    await writeFile(hook, `export function resolve(specifier, context, next) {
        if (context.parentURL === ${JSON.stringify(entry.href)} && specifier === './production-monitor.mjs')
          return { url: ${JSON.stringify(pathToFileURL(adapter).href)}, shortCircuit: true };
        return next(specifier, context);
      }`);
    const preload = 'data:text/javascript,' + encodeURIComponent(`import { register } from 'node:module'; register(${JSON.stringify(pathToFileURL(hook).href)});`);
    let result;
    try {
      result = { ...await promisify(execFile)(process.execPath, ['--import', preload, fileURLToPath(entry)],
        { env: { ...process.env, NODE_OPTIONS: '', NODE_PATH: '' }, timeout: 15000 }), code: 0 };
    } catch (error) {
      assert.equal(error.signal, null); result = { code: error.code, stdout: error.stdout, stderr: error.stderr };
    }
    assert.equal(result.stderr, '');
    const report = JSON.parse(result.stdout); const pending = scenario !== 'confirmed fake delivery';
    assert.equal(report.status, 'checked'); assert.deepEqual(report.active, ['reader-unavailable']);
    assert.equal(report.notificationPending, pending);
    const saved = JSON.parse(await readFile(join(state, 'outbox.json'), 'utf8'));
    assert.equal(saved.outbox[0].state, scenario === 'reader unavailable' ? 'disabled' : pending ? 'unconfirmed' : 'mock-sent');
    t.diagnostic(JSON.stringify({ scenario, notificationPending: report.notificationPending, exitCode: result.code,
      deliveryState: saved.outbox[0].state }));
    assert.equal(result.code, pending ? 2 : 0);
  });
}
