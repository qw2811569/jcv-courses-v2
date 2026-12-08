import test from 'node:test';
import assert from 'node:assert/strict';
import { assertLegacyEngine } from './rotation-run-fixtures.mjs';
import { shadowWindow, shadowReport } from '../rotation/shadow.mjs';
import { canonicalSha256 } from '../rotation/contracts.mjs';

test('U8 shadow U0 no-policy full/early/valid JC-60/STOP legacy BYTE_EQUAL', assertLegacyEngine);
function fixture() {
  const sessions = [];
  for (let n = 0; n < 130; n++) {
    const d = new Date(Date.UTC(2030, 0, 1 + n));
    if (d.getUTCDay() % 6) sessions.push(d.toISOString().slice(0, 10));
  }
  const window = shadowWindow({ sessions, firstShadowDate: sessions[65] });
  const candidates = [1, 3, 11].flatMap((directionId, i) => [0, 1].map(n => ({ directionId, code: String(9900 + 2 * i + n) })));
  const versions = Object.fromEntries(['policy', 'pool', 'seed', 'research', 'calendar', 'implementation'].map(k => [k, canonicalSha256(k)]));
  versions.calendar = canonicalSha256(sessions);
  const receipts = window.shadow.map((date, i) => ({ date, cutoffAt: date + 'T12:00:00Z',
    intentSha: canonicalSha256(['intent', i]), priorStateSha: canonicalSha256(['state', i]), nextStateSha: canonicalSha256(['state', i + 1]),
    versions, inputs: [{ sha256: canonicalSha256(date), availableAt: date + 'T10:00:00Z' }],
    candidates: candidates.map(c => ({ ...c, status: 'active' })),
    directions: [1, 3, 11].map(directionId => ({ directionId, status: 'active' })), turnover: [] }));
  return { purpose: 'synthetic-test', window, calendarSessions: sessions, candidates, receipts, versions, pendingRatioLimit: 0 };
}
test('U8 synthetic 60/20 window accounts fixed 120 candidate-days/60 direction-days; retry cannot inflate denominator', () => {
  const f = fixture(), report = shadowReport({ ...f, receipts: [...f.receipts, f.receipts[0]] });
  assert.equal(report.receiptDays, 20); assert.equal(report.returnGate, 'TEST_ACCOUNTED'); assert.equal(report.realShadow, false);
  assert.equal(report.activationApproved, false); assert.deepEqual(report.denominator, { candidateDays: 120, directionDays: 60 });
  assert.equal(shadowReport({ ...f, pendingRatioLimit: null }).returnGate, 'RETURN');
  const missing = shadowReport({ ...f, receipts: f.receipts.slice(1) });
  assert.equal(missing.pendingCandidateDays, 6); assert.equal(missing.pendingDirectionDays, 3);
  assert.equal(missing.pendingDirectionRatio, 3 / 60); assert.equal(missing.returnGate, 'RETURN');
  console.log('SYNTHETIC ACCOUNTING ONLY: 60 warmup, 20 fixed sessions, 120 candidate-days/60 direction-days; one absent day stays 3/60 pending');
});
test('U8 point-in-time future/changed versions/broken state/wrong scope/changed retry rejected; failure recovery refs cannot be invented', () => {
  for (const change of [
    f => { f.receipts[0].inputs[0].availableAt = '2039-01-01T00:00:00Z'; },
    f => { f.receipts[0].versions = { ...f.versions, pool: '0'.repeat(64) }; },
    f => { f.receipts[1].priorStateSha = '0'.repeat(64); },
    f => { f.receipts[0].candidates.pop(); },
    f => { f.receipts.push({ ...f.receipts[0], nextStateSha: '0'.repeat(64) }); },
  ]) { const f = fixture(); change(f); assert.throws(() => shadowReport(f), e => !!e.code); }
  const f = fixture(); f.receipts[0].failure = 'TEST_STOP'; f.receipts[0].recoveredBy = '0'.repeat(64);
  assert.equal(shadowReport(f).returnGate, 'RETURN');
  f.receipts[0].recoveredBy = f.receipts[1].intentSha; f.receipts[1].recoveryOf = f.receipts[0].intentSha;
  assert.equal(shadowReport(f).returnGate, 'RETURN');
  assert.equal(shadowReport(f).failures[0].recoveryStatus, 'requires-original-readback');
  assert.throws(() => shadowReport({ ...f, purpose: 'runtime' }), { code: 'ROTATION_SHADOW_CLOSED' });
});

test('U8 regression: twenty unsigned/expired/caller-approved carry summaries always RETURN', () => {
  for (const kind of ['unsigned', 'expired', 'caller-approved']) {
    const f = fixture();
    for (const r of f.receipts) {
      r.directions[0].status = 'carried'; r.candidates[0].status = 'carried';
      r.q7b = { approved: kind === 'caller-approved', effectiveUntil: '2000-01-01T00:00:00Z' };
    }
    const report = shadowReport(f);
    assert.equal(report.returnGate, 'RETURN'); assert.equal(report.unverifiedCarryDays.length, 20);
    assert.equal(report.carriedDirectionDays, 20);
  }
  console.log('REGRESSION carry: 20 summary-only carried days -> RETURN; arbitrary approval strings confer no evidence');
});

test('U8 regression: twenty STOPs cannot self-certify or cyclically certify successful recovery', () => {
  for (const mode of ['self', 'cycle', 'success-label']) {
    const f = fixture();
    for (const [i, r] of f.receipts.entries()) {
      r.failure = 'TEST_STOP'; r.recoveryOf = r.intentSha;
      r.recoveredBy = mode === 'cycle' ? f.receipts[(i + 1) % 20].intentSha : r.intentSha;
      if (mode === 'success-label') r.result = { status: 'TEST_COMMITTED' };
    }
    const report = shadowReport(f);
    assert.equal(report.returnGate, 'RETURN'); assert.equal(report.failures.length, 20);
    assert.ok(report.failures.every(f => f.recoveryStatus === 'requires-original-readback'));
  }
  console.log('REGRESSION recovery: 20 STOPs/self refs/cycles/success labels -> RETURN; originals still required');
});

test('U8 regression: duplicate/shuffled/shortened windows and calendar drift cannot masquerade as fixed twenty sessions', () => {
  for (const mutate of [
    f => { f.window.shadow.fill(f.window.shadow[0]); f.receipts = [f.receipts[0]]; },
    f => { f.window.warmup.fill(f.window.warmup[0]); },
    f => { f.window.shadow.reverse(); },
    f => { f.window.shadow.pop(); },
    f => { f.calendarSessions[0] = '2030-01-02'; },
    f => { f.versions.calendar = '0'.repeat(64); },
    f => { f.receipts[1].intentSha = f.receipts[0].intentSha; },
  ]) { const f = fixture(); mutate(f); assert.throws(() => shadowReport(f), e => !!e.code); }
  console.log('REGRESSION window: repeated single day/altered warmup/calendar SHA/reused intent -> rejected');
});
