import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryReceipt } from '../rotation/state.mjs';
import { validateCancellation } from '../rotation/contracts.mjs';
import { engineFixture, useR1Roster, week, direction, stateDirection, assertLegacyEngine } from './rotation-engine-fixtures.mjs';

// Fabricated U2-shaped marker to exercise rejection and route changes only.
// No carry-binding, whitelist, permission or owner evidence is created.
function carried(f, code = '9000') {
  const c = f.pool.value.directions.flatMap(d => d.candidates).find(c => c.code === code);
  return { status: 'absent', reasonCode: 'G-DATA-03', detailCode: 'TEST_ABSENT', researchStatus: 'valid',
    newWinnerEligible: false, streakEligible: false,
    carry: { label: '財報：上季（官方資料集未列新季）', availableAt: '2026-11-16T10:00:00Z',
      newWinnerEligible: false, streakEligible: false, ledgerObservationEligible: false,
      filing: { code, market: c.market, periodEnd: '2026-06-30', source: { url: 'https://TEST.invalid/raw', rawSha256: f.evidence.sha256 },
        carryForward: { label: '財報：上季（新季尚未公布）', targetPeriodEnd: '2026-09-30', legalDeadline: '2026-11-16',
          carryUntil: '2026-11-19', policySha256: f.evidence.sha256, priorReleaseId: '20261113-2000-abcdef74' } } } };
}
const absent = { status: 'absent', reasonCode: 'G-DATA-03', detailCode: 'TEST_ABSENT', newWinnerEligible: false, streakEligible: false };

test('carry challenger has no current score, cannot become new winner or extend a streak', t => {
  const f = engineFixture(t), r = f.run('2026-11-16', { scores: { '9001': '90' }, filings: { '9001': carried(f, '9001') } });
  const candidate = direction(r).candidates.find(c => c.code === '9001');
  assert.equal(candidate.dataAvailability, 'carry'); assert.equal(candidate.score, null);
  assert.equal(candidate.newWinnerEligible, false); assert.equal(direction(r).streakDays, 0);
  assert.equal(direction(r).selectedCode, '9000');
});

test('v2 proxy and exact upside cannot extend a challenger streak on carried filings', t => {
  const f = engineFixture(t, useR1Roster), scores = { '2382': '90' };
  const qualificationChanges = { '2382': {
    schema: 'imap.rotation-qualification/TEST-v2', upsidePct: '1900/101',
    intakeManifestRef: f.evidence, researchScoring: { fieldEvidenceRef: f.evidence,
      valuationSources: { valuePointer: '/rows/1/value', targetObservationPointer: '/marketObservations/0',
        peerObservationPointer: '/marketObservations/1' },
      disclosures: [
      { field: '漲', status: 'proxy', points: 7, sourcePointer: '/rows/0/disclosures/漲/proxy/original' },
      { field: '缺', status: 'proxy', points: 8, sourcePointer: '/rows/0/disclosures/缺/proxy/original' },
      { field: 'profitLink', status: 'proxy', points: 0, sourcePointer: '/rows/2/disclosures/profitLink/proxy/original' },
    ] },
  } };
  const first = f.run('2026-11-16', { scores, qualificationChanges });
  assert.equal(direction(first).streakDays, 1);
  const next = f.run('2026-11-17', { state: first.nextState, scores, qualificationChanges, filings: { '2382': carried(f, '2382') } });
  const result = direction(next);
  const challenger = result.candidates.find(c => c.code === '2382');
  assert.equal(challenger.newWinnerEligible, false);
  assert.equal(challenger.researchScoring, undefined);
  assert.ok(challenger.reasonCodes.includes('ROTATION_CARRY_BLOCKED'));
  assert.equal(result.streakDays, 0);
  assert.equal(result.selectedCode, '3231');
});

test('normal→carry starts replacement one, continuous carry and later absence preserve replacement, available resets normal', t => {
  const f = engineFixture(t), scores = { '9001': '64' }; let state = f.seed;
  const wins = [];
  for (const [date, report] of [['2026-11-16', null], ['2026-11-17', null], ['2026-11-18', carried(f)], ['2026-11-19', carried(f)], ['2026-11-20', absent]]) {
    const r = f.run(date, { state, scores, filings: report ? { '9000': report } : {} }); state = r.nextState;
    wins.push([direction(r).route, direction(r).streakDays]);
    if (report) { assert.equal(direction(r).availability, 'pending'); assert.equal(direction(r).gap, null); }
  }
  assert.deepEqual(wins, [['normal', 1], ['normal', 2], ['replacement', 1], ['replacement', 2], ['replacement', 3]]);
  const restored = f.run('2026-11-23', { state, scores });
  assert.equal(direction(restored).route, 'normal'); assert.equal(direction(restored).streakDays, 1);
  console.log('Q7-B normal 1,2 → carry replacement 1,2 → expired/absent replacement 3 → available normal 1');
});

test('Q6 replacement five-day standards are 1,2,3,4,5 for incumbent reason changes; newcomer gap yields 1,2,0,1,2', t => {
  const f = engineFixture(t), dates = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'];
  for (const challengerFails of [false, true]) {
    let state = f.seed; const wins = [];
    for (const [i, date] of dates.entries()) {
      const report = i < 2 ? carried(f) : { ...absent, status: 'stale', reasonCode: 'G-DATA-01', detailCode: 'TEST_STALE' };
      const r = f.run(date, { state, scores: { '9001': '64' }, filings: { '9000': report }, unavailable: challengerFails && i === 2 ? ['9001'] : [] });
      state = r.nextState; wins.push(direction(r).streakDays);
    }
    assert.deepEqual(wins, challengerFails ? [1, 2, 0, 1, 2] : [1, 2, 3, 4, 5]);
    assert.equal(!!state.value.directions[0].pendingDecision, !challengerFails);
  }
});

test('pin blocks replacement even with carry; expired carry marker is never promoted to a new winner', t => {
  const f = engineFixture(t), pin = memoryReceipt({ schema: 'imap.rotation-pin/TEST-v1', provenance: 'TEST/SYNTHETIC',
    directionId: 1, code: '9000', action: 'pin', policySha: f.policy.sha256, poolSha: f.pool.sha256,
    startsOn: '2026-11-16', endsOn: '2026-11-20', availableAt: '2026-11-16T10:00:00Z' }, 'pin');
  const r = week(f, { scores: { '9001': '64' }, filings: { '9000': carried(f) }, pins: [pin] });
  assert.equal(direction(r).pin.status, 'invalid'); assert.equal(direction(r).streakDays, 0);
  assert.equal(stateDirection(r).incumbent, '9000'); assert.equal(stateDirection(r).pendingDecision, null);
});

test('unavailable effective-date full cancels both frozen slots without repricing, and next-day recovery cannot activate them', t => {
  const f = engineFixture(t), friday = week(f, { scores: { '9001': '58', '9005': '58' } });
  const failed = f.run('2026-11-23', { state: friday.nextState, fullStatus: 'unavailable' });
  assert.equal(failed.selection, null); assert.equal(failed.cancellations.length, 2);
  for (const cancellation of failed.cancellations) assert.equal(validateCancellation(cancellation), true);
  assert.equal(stateDirection(failed).incumbent, '9000');
  assert.equal(stateDirection(failed).lastEvaluatedDate, '2026-11-20');
  assert.equal(stateDirection(failed).pendingDecision.status, 'cancelled');
  const next = f.run('2026-11-24', { state: failed.nextState, scores: { '9001': '58', '9005': '58' } });
  assert.equal(stateDirection(next).incumbent, '9000'); assert.equal(direction(next).streakDays, 1);
});

test('policy expires after weekly decision: cancel only, never activate or extend the policy', t => {
  const f = engineFixture(t, f => { f.policy.validUntil = '2026-11-22'; });
  const friday = week(f, { scores: { '9001': '58' } });
  const expired = f.run('2026-11-23', { state: friday.nextState, scores: { '9001': '58' }, commit: false });
  assert.equal(expired.reasonCode, 'ROTATION_POLICY_EXPIRED'); assert.equal(expired.selection, null);
  assert.equal(stateDirection(expired).pendingDecision.status, 'cancelled');
  assert.equal(stateDirection(expired).incumbent, '9000');
});

test('U3 carry no-policy legacy full/early/valid carry/STOP and fingerprints are byte equal', assertLegacyEngine);
