import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePin } from '../rotation/pin.mjs';
import { canonicalJson } from '../rotation/contracts.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { engineFixture, direction, stateDirection, assertLegacyEngine } from './rotation-engine-fixtures.mjs';

const request = (f, values = {}) => memoryReceipt({ schema: 'imap.rotation-pin/TEST-v1', provenance: 'TEST/SYNTHETIC',
  directionId: 1, code: '9000', action: 'pin', policySha: f.policy.sha256, poolSha: f.pool.sha256,
  startsOn: '2026-11-16', endsOn: '2026-12-11', availableAt: '2026-11-16T10:00:00Z', ...values }, 'pin');
const inspect = (f, pin) => evaluatePin({ request: pin, priorPinRef: null, policy: f.policy, pool: f.pool,
  direction: f.pool.value.directions[0], incumbent: '9000', date: '2026-11-16', cutoffAt: '2026-11-16T12:00:00Z', calendar: f.calendar, available: true });

test('pin duration includes first and last sessions: exactly 20 accepted; bad duration, period or identity rejected', t => {
  const f = engineFixture(t);
  assert.equal(inspect(f, request(f)).status, 'active');
  for (const change of [{ endsOn: '2026-12-14' }, { endsOn: '2027-01-01' }, { endsOn: null }, { code: '9999' }, { code: '9001' }])
    assert.throws(() => inspect(f, request(f, change)), { code: 'ROTATION_PIN' });
});

test('entering pin resets existing wins; pin blocks normal and replacement, and invalid pin cannot silently release', t => {
  const f = engineFixture(t), scores = { '9001': '64' };
  const first = f.run('2026-11-16', { scores });
  const pin = request(f);
  const pinned = f.run('2026-11-17', { state: first.nextState, scores, pins: [pin] });
  assert.equal(direction(pinned).streakDays, 0); assert.equal(direction(pinned).pin.status, 'active');
  const broken = f.run('2026-11-18', { state: pinned.nextState, scores, pins: [pin], unavailable: ['9000'] });
  assert.equal(direction(broken).pin.status, 'invalid'); assert.equal(direction(broken).availability, 'pin-invalid');
  assert.equal(direction(broken).streakDays, 0); assert.equal(stateDirection(broken).incumbent, '9000');
  const absentRequest = f.run('2026-11-19', { state: broken.nextState, scores });
  assert.equal(direction(absentRequest).pin.status, 'invalid'); assert.equal(direction(absentRequest).streakDays, 0);
});

test('explicit release or natural expiry restarts at most first win on the first unpinned successful full', t => {
  const f = engineFixture(t), scores = { '9001': '64' }, pin = request(f, { endsOn: '2026-11-17' });
  const first = f.run('2026-11-16', { scores, pins: [pin] });
  const release = request(f, { action: 'release', releasesRef: pin.ref, availableAt: '2026-11-17T10:00:00Z' });
  const released = f.run('2026-11-17', { state: first.nextState, scores, pins: [release] });
  assert.equal(direction(released).pin.status, 'none'); assert.equal(direction(released).streakDays, 1);
  const until = f.run('2026-11-17', { state: first.nextState, scores, pins: [pin] });
  const expired = f.run('2026-11-18', { state: until.nextState, scores, pins: [pin] });
  assert.equal(direction(expired).pin.status, 'none'); assert.equal(direction(expired).streakDays, 1);
});

test('wrong release reference and future request are rejected; early/failed batches cannot install or release a pin', t => {
  const f = engineFixture(t), pin = request(f), first = f.run('2026-11-16', { pins: [pin] });
  const release = request(f, { action: 'release', releasesRef: f.evidence });
  const before = first.nextState.bytes;
  assert.throws(() => f.run('2026-11-17', { state: first.nextState, pins: [release] }), { code: 'ROTATION_PIN' });
  assert.equal(first.nextState.bytes, before);
  assert.equal(first.nextState.value.directions[0].pinRef.sha256, pin.sha256);
  assert.throws(() => inspect(f, request(f, { availableAt: '2026-11-16T13:00:00Z' })), { code: 'ROTATION_PIN' });
  const early = f.run('2026-11-17', { state: first.nextState, pins: [release], runMode: 'critical-early' });
  assert.equal(early.nextState.bytes, first.nextState.bytes);
});

test('Q8 rejects invalid commands unchanged; a valid new pin accepts unavailable incumbent and blocks replacement', t => {
  const f = engineFixture(t), accepted = request(f);
  const pinned = f.run('2026-11-16', { pins: [accepted] }).nextState;
  const invalidRequests = [
    { code: '9001' }, { code: '9999' }, { endsOn: '2026-12-14' }, { endsOn: null }, { endsOn: '2026-11-14' },
    { startsOn: '2026-11-18' }, { startsOn: '2026-11-15' }, { action: 'unknown' },
    { policySha: '0'.repeat(64) }, { poolSha: '0'.repeat(64) },
    { availableAt: '2026-11-18T13:00:00Z' }, { availableAt: 'bad-time' },
    { action: 'release', releasesRef: f.evidence },
  ];
  for (const [date, state] of [['2026-11-16', f.seed], ['2026-11-17', pinned]]) {
    const before = canonicalJson(state);
    for (const values of invalidRequests) {
      assert.throws(() => f.run(date, { state, scores: { '9001': '64' }, pins: [request(f, values)] }), { code: 'ROTATION_PIN' });
      assert.equal(canonicalJson(state), before);
    }
    const next = f.run(date, { state, pins: state === pinned ? [accepted] : [] });
    assert.equal(stateDirection(next).incumbent, '9000');
    assert.equal(direction(next).availability, 'active');
  }
  const unavailable = f.run('2026-11-16', { unavailable: ['9000'], scores: { '9001': '64' }, pins: [accepted] });
  assert.equal(direction(unavailable).pin.status, 'invalid');
  assert.equal(direction(unavailable).availability, 'pin-invalid');
  assert.equal(stateDirection(unavailable).pinRef.sha256, accepted.sha256);
  assert.equal(stateDirection(unavailable).incumbent, '9000');
  assert.equal(stateDirection(unavailable).streak, 0);
  assert.equal(stateDirection(unavailable).pendingDecision, null);
  console.log('Q8 valid new pin ACCEPTED with unavailable incumbent: pin-invalid, incumbent=9000, streak=0, pending=null');
  console.log('Q8 bad pin/release REJECTED: prior state bytes, incumbent, streak and pinRef unchanged; 2 state contexts');
});

const override = (f, id, date, availableAt = '2026-11-20T10:00:00Z') => {
  const d = f.pool.value.directions.find(d => d.directionId === id);
  return memoryReceipt({ schema: 'imap.rotation-override/TEST-v1', provenance: 'TEST/SYNTHETIC', directionId: id,
    fromCode: d.initialSeed, toCode: d.candidates[1].code, targetEffectiveDate: date,
    policySha: f.policy.sha256, poolSha: f.pool.sha256, availableAt, exactResearchRef: d.candidates[1].researchSliceRef,
    ownerRef: f.evidence, reason: 'TEST reservation only, not owner evidence or adoption' }, 'override');
};

test('permuting identical pins and override requests preserves canonical input and every output byte', t => {
  const f = engineFixture(t), pins = [request(f), request(f, { directionId: 3, code: '9004' })];
  const overrides = [override(f, 11, '2026-11-16', '2026-11-16T10:00:00Z'), override(f, 12, '2026-11-16', '2026-11-16T10:00:00Z')];
  const first = f.run('2026-11-16', { pins, overrides });
  const second = f.run('2026-11-16', { pins: [...pins].reverse(), overrides: [...overrides].reverse() });
  assert.equal(first.input.sha256, second.input.sha256);
  assert.equal(canonicalJson(first) === canonicalJson(second), true);
});

test('one synthetic override reserves one of two target-date seats; actual exempt handover stays pending U4 admission', t => {
  const f = engineFixture(t), scores = { '9001': '58', '9005': '58', '9021': '58' };
  let state = f.seed;
  for (const date of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19']) state = f.run(date, { state, scores }).nextState;
  const command = override(f, 11, '2026-11-23');
  const friday = f.run('2026-11-20', { state, scores, overrides: [command] });
  assert.equal(friday.pendingDecisions.length, 1);
  assert.equal(friday.overrideIntents[0].applied, false);
  assert.equal(friday.overrideIntents[0].effectivePhase, f.policy.value.parameters.activation.effectivePhase);
  assert.equal(friday.overrideIntents[0].status, 'pending-U4-admission');
  const monday = f.run('2026-11-23', { state: friday.nextState, scores, overrides: [command] });
  assert.equal(monday.transitions.filter(r => r.value.action === 'rotate').length, 1);
  assert.equal(stateDirection(monday, 11).incumbent, '9020'); // No invented U0 exemption or adoption.
});

test('override conflict, third seat, future cutoff or ineligible target are rejected without a state change', t => {
  const f = engineFixture(t), date = '2026-11-16', at = `${date}T10:00:00Z`, first = override(f, 1, date, at);
  assert.throws(() => f.run(date, { overrides: [first, first] }), { code: 'ROTATION_OVERRIDE_CONFLICT' });
  assert.throws(() => f.run(date, { overrides: [1, 3, 11].map(id => override(f, id, date, at)) }), { code: 'ROTATION_OVERRIDE_QUOTA' });
  assert.throws(() => f.run(date, { overrides: [override(f, 1, date, `${date}T13:00:00Z`)] }), { code: 'ROTATION_OVERRIDE' });
  assert.throws(() => f.run(date, { overrides: [first], qualificationChanges: { '9001': { financialFactor: '0' } } }), { code: 'ROTATION_OVERRIDE' });
});

test('U3 pin no-policy legacy full/early/valid carry/STOP and fingerprints are byte equal', assertLegacyEngine);
