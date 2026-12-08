import test from 'node:test';
import assert from 'node:assert/strict';
import { ledgerFixture } from './fixtures.mjs';
import { readAcceptedSnapshot } from './accepted-snapshot.mjs';
import { runLedgerDaily } from './daily.mjs';
import { readRecords } from './store.mjs';

test('JC-60 carried snapshot cannot register new ledger predictions or become an observation', async t => {
  // Existing synthetic ledger harness, isolated in /tmp; not a formal adoption.
  const f = await ledgerFixture(); t.after(f.clean);
  assert.ok(await readAcceptedSnapshot(f.root, f.receipt, f.asOfDate), 'ordinary control is accepted');
  f.input.filings.stocks[0].carryForward = { label: '財報：上季（新季尚未公布）', targetPeriodEnd: '2026-09-30',
    legalDeadline: '2026-11-16', carryUntil: '2026-11-19', policySha256: 'a'.repeat(64), priorReleaseId: '20261009-1930-abcdef12' };
  await f.save();
  await assert.rejects(readAcceptedSnapshot(f.root, f.receipt, f.asOfDate), /missing_snapshot/);
  const daily = await runLedgerDaily(f);
  assert.ok(daily.issues.some(row => row.code === 'missing_snapshot'));
  assert.equal((await readRecords(f.ledgerRoot, 'prediction')).length, 0);
  assert.equal((await readRecords(f.ledgerRoot, 'snapshot')).length, 0);
  assert.equal(daily.accuracy.n, 0);
});
