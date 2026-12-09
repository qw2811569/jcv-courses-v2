// JC-124 / HA ruling 12/5 02:0x: while ANOTHER writer holds ledgerRoot/.writer, the only permitted ledger write is
// the JC-45 adoption-intent (new file, named by the SHA-256 of its actual bytes, atomic append, never overwritten or
// deleted). Formal adoption and de-duplication happen inside the lock; every other ledger file (fallback, failure,
// daily, adoption, outbox-completed, runs/ledger-failures) gets zero new files and zero changes while the lock is busy.
// Uses the real registration (captureAdoption) and the existing ledger fixture; a non-zero positive case is required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile, readdir, stat, rm } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { sha256 } from '../lib/core-data.mjs';
import { ledgerFixture } from './fixtures.mjs';
import { captureAdoption } from './registration.mjs';
import { ledgerSidecar } from './daily.mjs';
import { appendRecord, readRecords } from './store.mjs';

async function tree(root) {
  const out = {};
  async function walk(dir) {
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { out[relative(root, p) + sep] = 'dir'; await walk(p); }
      else { const s = await stat(p); out[relative(root, p)] = { sha256: sha256(await readFile(p)), ino: s.ino, mtimeMs: s.mtimeMs, size: s.size }; }
    }
  }
  await walk(root); return out;
}

test('JC-124 HA ruling: foreign .writer held — real JC-45 registration adds exactly the adoption-intent exception; nothing else changes; in-lock adoption de-dupes after release', async t => {
  const f = await ledgerFixture({ date: '2026-11-16', approvalDate: '2026-11-14' }); t.after(f.clean);
  // Fresh ledger root (the fixture's own root already holds a completed adoption for this bundle).
  const { root } = f; const ledgerRoot = join(root, 'jc124-ledger');
  // Pre-existing ledger content that must stay bit-identical.
  await appendRecord(ledgerRoot, 'daily', { schema: 'imap.daily-blindspot/v1', asOfDate: '2026-11-13', generatedAt: '2026-11-13T23:00:00+08:00', reportStatus: 'complete', synthetic: true });
  await appendRecord(ledgerRoot, 'failure', { schema: 'imap.ledger-failure/v1', asOfDate: '2026-11-13', generatedAt: '2026-11-13T23:00:00+08:00', code: 'ledger_failed', synthetic: true });
  await mkdir(join(root, 'runs/ledger-failures'), { recursive: true });
  await writeFile(join(root, 'runs/ledger-failures', 'pre-existing-marker.json'), '{"synthetic":true}');
  // Another writer's lock, with content we must not touch.
  await mkdir(join(ledgerRoot, '.writer'));
  await writeFile(join(ledgerRoot, '.writer', 'owner'), 'TEST/SYNTHETIC foreign writer');
  const beforeLedger = await tree(ledgerRoot); const beforeRuns = await tree(join(root, 'runs'));

  // 1. Real registration while the lock is busy: rejects (lock not acquired) but leaves the pre-lock intent.
  await assert.rejects(captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root }), e => e.code === 'EEXIST' && e.ledgerBusy === true);
  // 2. Sidecar (daily/failure fallback) while busy: writes nothing.
  const sidecar = await ledgerSidecar({ ...f, ledgerRoot }, async () => { throw Object.assign(new Error('busy'), { code: 'EEXIST', ledgerBusy: true }); });
  assert.equal(sidecar.reportStatus, 'ledger_busy');
  const sidecarReal = await ledgerSidecar({ ...f, ledgerRoot });
  assert.equal(sidecarReal.reportStatus, 'ledger_busy');

  const afterLedger = await tree(ledgerRoot);
  const added = Object.keys(afterLedger).filter(k => !(k in beforeLedger));
  const addedFiles = added.filter(k => !k.endsWith(sep));
  // Positive case: at least (here exactly) one real intent; a zero-file result would NOT count as testing the exception.
  assert.equal(addedFiles.length, 1, JSON.stringify(added));
  const intentRel = addedFiles[0];
  assert.ok(intentRel.startsWith(`adoption-intent${sep}`), intentRel);
  assert.ok(added.every(k => k === intentRel || k === `adoption-intent${sep}`), 'only adoption-intent/ may appear: ' + JSON.stringify(added));
  const intentBytes = await readFile(join(ledgerRoot, intentRel));
  assert.equal(intentRel.split(sep)[1], sha256(intentBytes) + '.json', 'file name is the SHA-256 of the actual bytes');
  const intent = JSON.parse(intentBytes);
  assert.equal(intent.schema, 'imap.adoption-intent/v1'); assert.equal(intent.requestedAt, f.now);
  for (const [k, v] of Object.entries(beforeLedger)) assert.deepEqual(afterLedger[k], v, 'pre-existing entry unchanged: ' + k);
  assert.deepEqual(await tree(join(root, 'runs')), beforeRuns, 'runs/ (ledger-failures, adoptions) unchanged');
  for (const kind of ['daily', 'failure', 'adoption', 'outbox-completed', 'prediction', 'coverage']) {
    const n = Object.keys(afterLedger).filter(k => k.startsWith(kind + sep) && !k.endsWith(sep)).length;
    const m = Object.keys(beforeLedger).filter(k => k.startsWith(kind + sep) && !k.endsWith(sep)).length;
    assert.equal(n, m, kind + ' gained no file while busy');
  }
  assert.equal(await readFile(join(ledgerRoot, '.writer', 'owner'), 'utf8'), 'TEST/SYNTHETIC foreign writer', 'foreign lock kept');

  // 3. Re-sending the same bytes (same request) does not overwrite: same inode, mtime and bytes; still one intent.
  const first = afterLedger[intentRel];
  await assert.rejects(captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root }), e => e.ledgerBusy === true);
  const again = await tree(ledgerRoot);
  assert.deepEqual(again[intentRel], first);
  assert.equal(Object.keys(again).filter(k => k.startsWith(`adoption-intent${sep}`) && !k.endsWith(sep)).length, 1);
  // A later request is a different business moment => different bytes => a second intent (known limitation).
  const later = new Date(Date.parse(f.now) + 60000).toISOString();
  await assert.rejects(captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root, now: later }), e => e.ledgerBusy === true);
  assert.equal((await readRecords(ledgerRoot, 'adoption-intent')).length, 2);
  assert.equal((await readRecords(ledgerRoot, 'adoption')).length, 0, 'no formal adoption outside the lock');

  // 4. The (test-owned, synthetic) foreign lock is released; adoption is decided inside the lock per the original
  //    contract: one adoption, from the earliest intent, de-duplicated on retry.
  await rm(join(ledgerRoot, '.writer'), { recursive: true });
  const evenLater = new Date(Date.parse(f.now) + 120000).toISOString();
  await captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root, now: evenLater });
  await captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root, now: evenLater });
  const adoptions = await readRecords(ledgerRoot, 'adoption');
  assert.equal(adoptions.length, 1, 'single formal adoption after de-duplication');
  assert.equal(adoptions[0].value.adoptedAt, f.now, 'earliest intent decides adoptedAt');
  assert.equal((await readRecords(ledgerRoot, 'outbox-completed')).length, 1);
  await assert.rejects(stat(join(ledgerRoot, '.writer')), { code: 'ENOENT' }, 'own lock released after adoption');
  t.diagnostic(JSON.stringify({ intentFile: intentRel, intentSha256: sha256(intentBytes), intentsWhileBusy: 2, adoptionsAfterRelease: 1 }));
});
