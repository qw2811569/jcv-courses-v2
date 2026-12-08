import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, lstat, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { siteLock } from './publish.mjs';
import { createBudgetFetch } from './finmind-budget.mjs';
import { withRunLock } from './run-lock.mjs';
import * as legacy from './test/legacy-v33-locks.mjs';
async function temp(t) { const root = await mkdtemp(join(tmpdir(), 'imap-locks-')); t.after(() => rm(root, { recursive: true, force: true })); return root; }
const publishUrl = new URL('./publish.mjs', import.meta.url).href;
const budgetUrl = new URL('./finmind-budget.mjs', import.meta.url).href;
const legacyUrl = new URL('./test/legacy-v33-locks.mjs', import.meta.url).href;
const quota = async () => Response.json({ user_count: 0, api_request_limit: 6000 });
// Real child process holds the lock forever and says HELD once it is inside.
async function holder(source, root, { detached = false } = {}) {
  const child = spawn(process.execPath, ['--input-type=module', '-e', source, root], { detached, stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = new Promise(resolve => child.once('close', (code, signal) => resolve(signal ?? code)));
  await new Promise((resolve, reject) => { child.stdout.once('data', b => String(b) === 'HELD' ? resolve() : reject(new Error('holder'))); child.once('close', () => reject(new Error('holder exited early'))); });
  return { child, exited };
}
// The kernel drops the flock once the helper sees EOF; allow it a moment, never forever.
async function eventually(action) {
  let last;
  for (let i = 0; i < 20; i++) { try { return await action(); } catch (error) { last = error; await new Promise(r => setTimeout(r, 100)); } }
  throw last;
}
const holdSite = `import { siteLock } from ${JSON.stringify(publishUrl)}; await siteLock(process.argv[1], () => { process.stdout.write('HELD'); return new Promise(() => setInterval(() => {}, 1000)); });`;
for (const signal of ['SIGTERM', 'SIGKILL']) test('siteLock held by a process killed with ' + signal + ' is reacquirable', async t => {
  const root = await temp(t); const { child, exited } = await holder(holdSite, root);
  await assert.rejects(siteLock(root, () => assert.fail('MUST_NOT_RUN')), /IMAP_PUBLISH_BUSY/);
  child.kill(signal); assert.equal(await exited, signal);
  assert.equal(await eventually(() => siteLock(root, () => 'reacquired')), 'reacquired');
});
test('budget lock held by a SIGTERMed process is reacquirable; counter stays consistent', async t => {
  const root = await temp(t);
  const { child, exited } = await holder(`import { createBudgetFetch } from ${JSON.stringify(budgetUrl)}; const b = await createBudgetFetch({ token: 'fake-only', root: process.argv[1], fetchImpl: () => { process.stdout.write('HELD'); return new Promise(() => setInterval(() => {}, 1000)); } }); await b.checkQuota();`, root);
  await assert.rejects((await createBudgetFetch({ token: 'fake-only', root, fetchImpl: quota })).checkQuota(), /FINMIND_BUDGET_BUSY/);
  child.kill('SIGTERM'); assert.equal(await exited, 'SIGTERM');
  const quotaResult = await eventually(async () => (await createBudgetFetch({ token: 'fake-only', root, fetchImpl: quota })).checkQuota());
  assert.equal(quotaResult.remaining, 6000);
  // The killed caller's call was persisted before transport; the next one is counted on top.
  assert.equal(JSON.parse(await readFile(join(root, 'state/finmind-calls.json'))).calls, 2);
});
const kinds = [
  { name: 'publish', path: 'publish.lock', busy: /IMAP_PUBLISH_BUSY/, current: siteLock, old: legacy.siteLock, hold: holdSite },
  { name: 'budget', path: 'finmind-budget.lock', busy: /FINMIND_BUDGET_BUSY/,
    current: async (root, fn) => (await createBudgetFetch({ token: 'fake-only', root, fetchImpl: async () => { await fn(); return quota(); } })).checkQuota(),
    old: legacy.budgetLock,
    hold: `import { createBudgetFetch } from ${JSON.stringify(budgetUrl)}; await (await createBudgetFetch({ token: 'fake-only', root: process.argv[1], fetchImpl: () => { process.stdout.write('HELD'); return new Promise(() => setInterval(() => {}, 1000)); } })).checkQuota();` },
  { name: 'run', path: 'run.lock', busy: /IMAP_RUN_BUSY/, current: withRunLock, old: legacy.withRunLock }
];
for (const kind of kinds) {
  test(kind.name + ': v3.4 release then v3.3 rollback can acquire', async t => {
    const root = await temp(t);
    await kind.current(root, () => {});
    await kind.old(root, () => {});
    await kind.current(root, () => {});
    if (kind.name !== 'run') {
      await assert.rejects(lstat(join(root, 'state', kind.path)), { code: 'ENOENT' });
      assert.ok((await lstat(join(root, 'state', kind.path.replace(/\.lock$/, '.flock')))).isFile());
    }
  });
  test(kind.name + ': v3.3 holder blocks v3.4; release permits retry', async t => {
    const root = await temp(t);
    await kind.old(root, () => assert.rejects(kind.current(root, () => assert.fail('MUST_NOT_RUN')), kind.busy));
    await kind.current(root, () => {});
  });
  test(kind.name + ': v3.4 holder blocks both versions', async t => {
    const root = await temp(t);
    await kind.current(root, async () => {
      await assert.rejects(kind.old(root, () => assert.fail('MUST_NOT_RUN')), kind.busy);
      await assert.rejects(kind.current(root, () => assert.fail('MUST_NOT_RUN')), kind.busy);
    });
    await kind.old(root, () => {});
  });
  if (kind.name === 'run') continue;
  test(kind.name + ': SIGKILL of entire v3.4 process group recovers with receipt; v3.3 can acquire', async t => {
    const root = await temp(t); const path = join(root, 'state', kind.path);
    const { child, exited } = await holder(kind.hold, root, { detached: true });
    t.after(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; } });
    const inode = (await lstat(path)).ino;
    const flock = join(root, 'state', kind.path.replace(/\.lock$/, '.flock'));
    const flockInode = (await lstat(flock)).ino;
    assert.ok((await lstat(join(path, 'owner-v34'))).isFile());
    await writeFile(join(path, 'evidence'), 'preserve-original');
    process.kill(-child.pid, 'SIGKILL'); assert.equal(await exited, 'SIGKILL');
    assert.equal((await lstat(path)).ino, inode);
    await assert.rejects(kind.old(root, () => assert.fail('MUST_NOT_RUN')), kind.busy);
    await eventually(() => kind.current(root, () => {}));
    await kind.old(root, () => {});
    await assert.rejects(lstat(path), { code: 'ENOENT' });
    assert.equal((await lstat(flock)).ino, flockInode);
    const recoveries = (await readdir(join(root, 'state'))).filter(name => name.startsWith(kind.path + '.recovery-'));
    assert.equal(recoveries.length, 1);
    const recovery = join(root, 'state', recoveries[0]);
    const receipt = JSON.parse(await readFile(join(recovery, 'receipt.json'), 'utf8'));
    assert.equal(receipt.path, path); assert.equal(receipt.inode, inode);
    assert.deepEqual(receipt.entries.map(entry => entry.name), ['evidence', 'owner-v34']);
    assert.ok(Number.isFinite(Date.parse(receipt.recoveredAt)));
    assert.match(receipt.dateLabel, /^\d{4}-\d{2}-\d{2}\([A-Za-z]{3}\)$/);
    assert.equal(receipt.preservedAt, join(recovery, 'orphan'));
    assert.equal((await lstat(receipt.preservedAt)).ino, inode);
    assert.equal(await readFile(join(receipt.preservedAt, 'evidence'), 'utf8'), 'preserve-original');
    assert.equal((await lstat(recovery)).mode & 0o777, 0o700);
    assert.equal((await lstat(join(recovery, 'receipt.json'))).mode & 0o777, 0o600);
  });
  test(kind.name + ': unmarked directories stay busy and unchanged, even when empty', async t => {
    const root = await temp(t); const path = join(root, 'state', kind.path);
    await mkdir(path, { recursive: true }); const inode = (await lstat(path)).ino;
    for (const names of [[], ['evidence']]) {
      if (names.length) await writeFile(join(path, 'evidence'), 'preserve-original');
      await assert.rejects(kind.current(root, () => assert.fail('MUST_NOT_RUN')), kind.busy);
      assert.equal((await lstat(path)).ino, inode);
      assert.deepEqual(await readdir(path), names);
    }
    assert.equal(await readFile(join(path, 'evidence'), 'utf8'), 'preserve-original');
    assert.ok(!(await readdir(join(root, 'state'))).some(name => name.startsWith(kind.path + '.recovery-')));
  });
  test(kind.name + ': callback failure removes marker and directory before v3.3 retry', async t => {
    const root = await temp(t); const path = join(root, 'state', kind.path);
    let entries;
    await assert.rejects(kind.current(root, async () => {
      entries = await readdir(path);
      throw new Error('fixture callback failure');
    }), kind.name === 'budget' ? /FINMIND_ENDPOINT_UNAVAILABLE/ : /fixture callback failure/);
    assert.deepEqual(entries, ['owner-v34']);
    await assert.rejects(lstat(path), { code: 'ENOENT' });
    await kind.old(root, () => {});
  });
  test(kind.name + ': unexpected legacy regular file is busy and preserved', async t => {
    const root = await temp(t); const path = join(root, 'state', kind.path);
    await mkdir(join(root, 'state')); await writeFile(path, 'preserved-original');
    await assert.rejects(kind.current(root, () => assert.fail('MUST_NOT_RUN')), kind.busy);
    assert.equal(await readFile(path, 'utf8'), 'preserved-original');
  });
  test(kind.name + ': crash of v3.4 owner permits v3.3 rollback', async t => {
    const root = await temp(t); const { child, exited } = await holder(kind.hold, root);
    t.after(() => child.kill('SIGKILL'));
    await assert.rejects(kind.old(root, () => assert.fail('MUST_NOT_RUN')), kind.busy);
    child.kill('SIGKILL'); await exited;
    await eventually(() => kind.old(root, () => {}));
  });
  test(kind.name + ': v3.3 crash leaves a busy orphan until drained recovery', async t => {
    const root = await temp(t); const path = join(root, 'state', kind.path);
    const method = kind.name === 'publish' ? 'siteLock' : 'budgetLock';
    const { child, exited } = await holder(`import { ${method} as lock } from ${JSON.stringify(legacyUrl)}; await lock(process.argv[1], () => { process.stdout.write('HELD'); return new Promise(() => setInterval(() => {}, 1000)); });`, root);
    t.after(() => child.kill('SIGKILL'));
    child.kill('SIGKILL'); await exited;
    const inode = (await lstat(path)).ino;
    await writeFile(join(path, 'evidence'), 'preserve');
    await assert.rejects(kind.current(root, () => assert.fail('MUST_NOT_RUN')), kind.busy);
    assert.equal((await lstat(path)).ino, inode);
    assert.deepEqual(await readdir(path), ['evidence']);
    assert.equal(await readFile(join(path, 'evidence'), 'utf8'), 'preserve');
    // Operator-only recovery in this isolated fixture: no holders, preserve the directory.
    const { rename } = await import('node:fs/promises');
    await rename(path, path + '.drained');
    await kind.current(root, () => {});
    await kind.old(root, () => {});
    assert.equal(await readFile(join(path + '.drained', 'evidence'), 'utf8'), 'preserve');
  });
}
