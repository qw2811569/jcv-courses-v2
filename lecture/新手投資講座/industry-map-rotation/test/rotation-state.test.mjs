import test from 'node:test';
import assert from 'node:assert/strict';
import { selectRotation } from '../rotation/select.mjs';
import { createSeedState, memoryReceipt, holdingSessions, streakIdentity } from '../rotation/state.mjs';
import { engineFixture, direction, stateDirection, week, assertLegacyEngine } from './rotation-engine-fixtures.mjs';

test('explicit policy-bound seed wins over daily high score; missing seed/date or state never elects a champion', t => {
  const f = engineFixture(t), options = f.day('2026-11-16', { scores: { '9001': '100' } });
  assert.equal(f.seed.value.directions[0].incumbent, '9000');
  assert.throws(() => selectRotation({ ...options, state: null }), { code: 'ROTATION_STATE_REQUIRED' });
  const pool = structuredClone(f.pool.value); pool.directions[0].seed.effectiveFrom = null;
  const poolReceipt = memoryReceipt(pool, 'pool');
  const policy = memoryReceipt({ ...f.policy.value, poolRef: poolReceipt.ref }, 'policy');
  assert.throws(() => createSeedState({ ...f, pool: poolReceipt, policy, date: '2026-11-13' }), { code: 'ROTATION_SEED_REQUIRED' });
});

test('state SHA/key/counter corruption fails closed instead of resetting the incumbent', t => {
  const f = engineFixture(t), result = f.run('2026-11-16', { scores: { '9001': '58' } });
  const options = f.day('2026-11-17', { state: result.nextState, scores: { '9001': '58' } });
  assert.throws(() => selectRotation({ ...options, state: { ...result.nextState, sha256: '0'.repeat(64) } }), { code: 'ROTATION_SHA' });
  for (const mutate of [s => { s.directions[0].streakKeySha = '0'.repeat(64); },
    s => { s.directions[0].eligibleHoldingSessions = 999; }, s => { s.directions[0].incumbent = '9999'; }]) {
    const value = structuredClone(result.nextState.value); mutate(value);
    assert.throws(() => selectRotation({ ...options, state: memoryReceipt(value, 'state') }));
  }
});

test('different policy or pool cannot concatenate wins; exact required research and route versions change the streak key', t => {
  const f = engineFixture(t), result = f.run('2026-11-16', { scores: { '9001': '58' } });
  const options = f.day('2026-11-17', { state: result.nextState, scores: { '9001': '58' } });
  const policy = memoryReceipt({ ...f.policy.value, validUntil: '2026-12-30' }, 'policy');
  assert.throws(() => selectRotation({ ...options, policy }), { code: 'ROTATION_STATE_BINDING' });
  const changed = structuredClone(f.pool.value); changed.poolVersion = 'TEST-v2';
  const pool = memoryReceipt(changed, 'pool'), boundPolicy = memoryReceipt({ ...f.policy.value, poolRef: pool.ref }, 'policy');
  assert.throws(() => selectRotation({ ...options, policy: boundPolicy, pool }), { code: 'ROTATION_STATE_BINDING' });
  const key = { policy: f.policy, pool: f.pool, directionId: 1, incumbentCode: '9000', toCode: '9001', route: 'normal', researchRefs: [f.evidence] };
  const oldKey = streakIdentity(key).streakKeySha;
  for (const change of [{ toCode: '9003' }, { incumbentCode: '9002' }, { route: 'replacement' }, { researchRefs: [memoryReceipt({ provenance: 'TEST/SYNTHETIC', version: 2 }, 'research').ref] }])
    assert.notEqual(streakIdentity({ ...key, ...change }).streakKeySha, oldKey);
});

test('cooldown day 19 holds despite five wins; day 20 on Friday may use all accumulated wins', t => {
  for (const [selectedAt, expected, pending] of [['2026-10-26', 19, false], ['2026-10-23', 20, true]]) {
    const f = engineFixture(t, f => { f.pool.directions[0].seed.effectiveFrom = selectedAt; });
    assert.equal(holdingSessions(f.calendar, selectedAt, '2026-11-20'), expected);
    const r = week(f, { scores: { '9001': '58' } });
    assert.equal(direction(r).streakDays, 5);
    assert.equal(!!stateDirection(r).pendingDecision, pending);
  }
});

test('same-day rerun is a no-op; changed same-day input rejected; not-last-weekly session never creates a decision', t => {
  const f = engineFixture(t), friday = week(f, { scores: { '9001': '58' } });
  const replay = f.run('2026-11-20', { state: friday.nextState, scores: { '9001': '58' } });
  assert.equal(replay.nextState.bytes, friday.nextState.bytes);
  assert.throws(() => f.run('2026-11-20', { state: friday.nextState, scores: { '9001': '59' } }), { code: 'ROTATION_SAME_DAY' });
  const cooling = engineFixture(t, f => { f.pool.directions[0].seed.effectiveFrom = '2026-10-26'; });
  let r = cooling.run('2026-11-16', { scores: { '9001': '58' } });
  for (const date of ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']) {
    r = cooling.run(date, { state: r.nextState, scores: { '9001': '58' } });
  }
  assert.equal(direction(r).streakDays, 9);
  assert.ok(stateDirection(r).eligibleHoldingSessions >= cooling.policy.value.parameters.cooldownSessions);
  assert.equal(stateDirection(r).pendingDecision, null); // Qualified Thursday still cannot decide.
  const nextFriday = cooling.run('2026-11-27', { state: r.nextState, scores: { '9001': '58' } });
  assert.equal(stateDirection(nextFriday).pendingDecision.status, 'pending');
  assert.throws(() => f.run('2026-11-21'), { code: 'ROTATION_CALENDAR' });
});

test('Friday holiday makes Thursday the last weekly trading session, with next Monday effective date', t => {
  const f = engineFixture(t, f => {
    f.pool.directions[0].seed.effectiveFrom = '2026-10-26';
    f.holidays = [{ date: '2026-11-27', label: '2026-11-27(Fri)', name: 'TEST/SYNTHETIC Friday holiday' }];
  });
  let state = f.seed, result;
  for (const date of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']) {
    result = f.run(date, { state, scores: { '9001': '58' } }); state = result.nextState;
  }
  assert.equal(direction(result).streakDays, 9);
  assert.equal(stateDirection(result).pendingDecision.decisionDate, '2026-11-26');
  assert.equal(stateDirection(result).pendingDecision.effectiveDate, '2026-11-30');
});

test('U0 policy v1 rejects unsupported window lengths before per-stock assessment', t => {
  const f = engineFixture(t), options = f.day('2026-11-16'), value = structuredClone(f.policy.value);
  value.parameters.windows.short = 10;
  assert.throws(() => selectRotation({ ...options, policy: memoryReceipt(value, 'policy') }), { code: 'ROTATION_SCHEMA' });
  console.log('U0 window contract: unsupported short=10 rejected as ROTATION_SCHEMA, not per-stock WINDOW_MISSING');
});

test('Q6 standard three-direction order is replacement six wins, replacement five wins, normal nine wins', t => {
  const f = engineFixture(t); let state = f.seed, result;
  for (const date of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']) {
    result = f.run(date, { state, scores: { '9001': date >= '2026-11-20' ? '64' : '50', '9005': date >= '2026-11-23' ? '70' : '50', '9020': '60', '9021': date >= '2026-11-17' ? '75' : '60' },
      unavailable: [date >= '2026-11-20' ? '9000' : null, date >= '2026-11-23' ? '9004' : null].filter(Boolean) });
    state = result.nextState;
  }
  assert.deepEqual([1, 3, 11].map(id => [direction(result, id).streakDays, direction(result, id).pendingOrder]), [[6, 1], [5, 2], [9, 3]]);
  console.log('Q6 standard: dir1 replacement 6/margin4; dir3 replacement 5/margin10; dir11 normal 9/margin15 => 1,3 frozen');
});

test('U3 state no-policy legacy full/early/valid carry/STOP and fingerprints are byte equal', assertLegacyEngine);
