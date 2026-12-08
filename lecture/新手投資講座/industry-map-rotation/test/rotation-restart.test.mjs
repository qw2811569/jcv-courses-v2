import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { runFixture, runOptions, assertLegacyEngine } from './rotation-run-fixtures.mjs';
import { run } from '../rotation/run.mjs';
import { rotationMonitor } from '../rotation/monitor.mjs';
import { readCurrent, publicationInventory } from '../rotation/publish.mjs';

test('U8 restart U0 no-policy full/early/valid JC-60/STOP legacy BYTE_EQUAL', assertLegacyEngine);

async function worker(t, options, phase, behavior) {
  const file = join(options.root, 'TEST-U8-child.json'); await writeFile(file, JSON.stringify(options));
  const child = fork(fileURLToPath(new URL('./rotation-run-worker.mjs', import.meta.url)), [file, phase, behavior ?? 'kill'],
    { stdio: ['ignore', 'pipe', 'pipe', 'ipc'], execArgv: [] });
  const exit = once(child, 'exit', { signal: AbortSignal.timeout(60_000) });
  let stderr = ''; child.stderr.on('data', b => { stderr += b; });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  return { child, exit, stderr: () => stderr };
}

test('U8 real SIGKILL at prepared/switched/publication-committed/ledger-completed; same intent restart one adoption', async t => {
  for (const phase of ['prepared', 'switched', 'publication-committed', 'ledger-completed']) {
    const f = await runFixture(t), options = runOptions(f), w = await worker(t, options, phase);
    assert.deepEqual(await w.exit, [null, 'SIGKILL'], w.stderr());
    const before = await readCurrent(options);
    assert.equal(!!before, phase !== 'prepared');
    assert.equal((await rotationMonitor({ ...options, now: options.cutoffAt })).status, 'INCOMPLETE');
    const result = await run(options), again = await run(options);
    assert.equal(result.status, 'TEST_COMMITTED'); assert.equal(again.commitId, result.commitId);
    assert.equal(again.replayed, true); assert.equal(again.ledger.status, 'TEST_REGISTERED');
    const inv = await publicationInventory(options), after = await readCurrent(options);
    assert.equal(inv.commits.length, 1); assert.equal(inv.completed.length, 1);
    assert.equal(after.artifacts.transitions.length, 20);
    assert.equal((await readdir(join(options.root, 'rotation-ledger/legacy/adoption'))).length, 1);
    console.log(`U8 CRASH ${phase}: real SIGKILL -> INCOMPLETE -> restart COMPLETE; commits=1 ledger-adoption=1`);
  }
});

test('U8 real competing entry lock refuses second without overwriting lifecycle; killed writer releases lock', async t => {
  const f = await runFixture(t), options = runOptions(f), w = await worker(t, options, 'prepared', 'hold');
  const [message] = await once(w.child, 'message', { signal: AbortSignal.timeout(60_000) });
  assert.equal(message.phase, 'prepared');
  await assert.rejects(run(options), { code: 'ROTATION_RUN_BUSY' });
  w.child.kill('SIGKILL'); await w.exit;
  const recovered = await run(options);
  assert.equal(recovered.status, 'TEST_COMMITTED'); assert.equal(recovered.ledger.status, 'TEST_REGISTERED');
  console.log('U8 CONTENTION: real second process ROTATION_RUN_BUSY; SIGKILL released lock; original intent recovered');
});
