import test from 'node:test';
import assert from 'node:assert/strict';
import { selectRotation, scoreCandidate } from '../rotation/select.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { createSeedState } from '../rotation/state.mjs';
import { buildCandidateMarket } from '../rotation/candidate-market.mjs';
import { candidateFilingsFromSources } from '../rotation/candidate-filings.mjs';
import { candidateMarketFixture } from './candidate-market-fixtures.mjs';
import { candidateFilingsFixture } from './candidate-filings-fixtures.mjs';
import { engineFixture, useR1Roster, week, direction, stateDirection, assertLegacyEngine } from './rotation-engine-fixtures.mjs';

test('TEST/SYNTHETIC U3: exact five wins at gap 8 freeze Friday; next successful full activates with holding day zero', t => {
  const f = engineFixture(t), friday = week(f, { scores: { '9001': '58' } });
  assert.equal(direction(friday).gap.exact, '8/1');
  assert.equal(direction(friday).streakDays, 5);
  assert.equal(stateDirection(friday).incumbent, '9000');
  assert.equal(stateDirection(friday).pendingDecision.effectiveDate, '2026-11-23');
  const early = f.run('2026-11-23', { state: friday.nextState, runMode: 'critical-early', commit: false });
  assert.equal(early.nextState.bytes, friday.nextState.bytes);
  const monday = f.run('2026-11-23', { state: friday.nextState, scores: { '9001': '58' } });
  assert.equal(stateDirection(monday).incumbent, '9001');
  assert.equal(stateDirection(monday).eligibleHoldingSessions, 0);
  assert.equal(stateDirection(monday).streak, 0);
  assert.equal(monday.transitions[0].value.action, 'rotate');
  console.log('U3 exact gap=8, streak=5; Friday pending old=9000; Monday full new=9001, holding=0');
});

test('7.999 and raw 7.999999999 display as 8.00 but cannot qualify; four days cannot decide', t => {
  const f = engineFixture(t);
  for (const score of ['57.999', '57.999999999']) {
    const r = week(f, { scores: { '9001': score } });
    assert.equal(direction(r).gap.display, '8.00'); assert.equal(direction(r).streakDays, 0);
    assert.equal(stateDirection(r).pendingDecision, null);
  }
  let state = f.seed;
  for (const date of ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']) state = f.run(date, { state, scores: { '9001': '58' } }).nextState;
  assert.equal(state.value.directions[0].streak, 4); assert.equal(state.value.directions[0].pendingDecision, null);
});

test('policy formula uses raw endpoints, own market, clamp before weighting; never reads display or rounded compatibility return', t => {
  const f = engineFixture(t), options = f.day('2026-11-16');
  const stock = structuredClone(options.market.value.stocks[0]);
  stock.window60.endpoints.stockEnd.value = '180'; stock.window20.endpoints.stockEnd.value = '40';
  stock.window20.momentum.display = 'FAKE'; stock.window60.momentum.exact = '999/1';
  assert.equal(scoreCandidate(stock, f.policy.value.parameters).score.exact, '60/1');
  stock.window60.endpoints.stockEnd.value = '110'; stock.window20.endpoints.stockEnd.value = '110';
  stock.window60.endpoints.indexEnd.value = '102'; stock.window20.endpoints.indexEnd.value = '102';
  assert.equal(scoreCandidate(stock, f.policy.value.parameters).score.exact, '58/1');
  const alternate = structuredClone(f.policy.value.parameters);
  alternate.momentumOffset = '40'; alternate.weights.short = '0.25'; alternate.weights.long = '0.75';
  assert.equal(scoreCandidate(stock, alternate).score.exact, '48/1'); // Policy argument is the numeric source.
});

test('new-winner financial factor 0.5/upside 0 accepted; 0.4999, negative upside, incomparable valuation, stale EPS rejected', t => {
  const f = engineFixture(t);
  for (const change of [{ financialFactor: '0.4999' }, { upsidePct: '-0.001' }, { upsidePct: null },
    { valuationComparable: false }, { epsWindowStale: true }]) {
    const r = f.run('2026-11-16', { scores: { '9001': '80' }, qualificationChanges: { '9001': change } });
    assert.equal(direction(r).candidates[1].newWinnerEligible, false); assert.equal(direction(r).streakDays, 0);
  }
  const r = f.run('2026-11-16', { scores: { '9001': '58' }, qualificationChanges: { '9000': { financialFactor: '0' } } });
  assert.equal(direction(r).route, 'normal'); assert.equal(direction(r).gap.exact, '8/1');
});

test('replacement standard answers: 60 qualifies for five days; 59.999 fails, incumbent gap stays null, cooldown exempt', t => {
  const f = engineFixture(t, f => { f.pool.directions[0].seed.effectiveFrom = '2026-11-13'; });
  const r = week(f, { scores: { '9001': '60' }, unavailable: ['9000'] });
  assert.equal(direction(r).route, 'replacement'); assert.equal(direction(r).gap, null);
  assert.equal(direction(r).selectionMargin.exact, '0/1'); assert.equal(direction(r).streakDays, 5);
  assert.equal(stateDirection(r).pendingDecision.status, 'pending');
  const bad = week(f, { scores: { '9001': '59.999' }, unavailable: ['9000'] });
  assert.equal(direction(bad).streakDays, 0); assert.equal(stateDirection(bad).pendingDecision, null);
});

test('missing candidate session and global full batch reset streak; normal and replacement do not concatenate', t => {
  const f = engineFixture(t), scores = { '9001': '64' };
  let r = f.run('2026-11-16', { scores });
  r = f.run('2026-11-17', { scores, state: r.nextState }); assert.equal(direction(r).streakDays, 2);
  r = f.run('2026-11-18', { scores, state: r.nextState, unavailable: ['9001'] }); assert.equal(direction(r).streakDays, 0);
  r = f.run('2026-11-19', { scores, state: r.nextState }); assert.equal(direction(r).streakDays, 1);
  r = f.run('2026-11-20', { scores, state: r.nextState, unavailable: ['9000'] }); assert.equal(direction(r).streakDays, 1);
  assert.equal(direction(r).route, 'replacement');
  const failed = f.run('2026-11-23', { state: r.nextState, fullStatus: 'unavailable' });
  assert.equal(failed.nextState.bytes, r.nextState.bytes);
  r = f.run('2026-11-24', { state: failed.nextState, scores, unavailable: ['9000'] }); assert.equal(direction(r).streakDays, 1);
  r = f.run('2026-11-25', { state: r.nextState, scores }); assert.equal(direction(r).route, 'normal'); assert.equal(direction(r).streakDays, 1);
});

test('weekly quota freezes two directions; replacement priority then streak, margin and numeric directionId; third keeps wins', t => {
  const f = engineFixture(t), scores = { '9001': '64', '9005': '70', '9021': '80' }, unavailable = ['9000', '9004'];
  const r = week(f, { scores, unavailable });
  assert.deepEqual([1, 3, 11].map(id => direction(r, id).pendingOrder), [2, 1, 3]);
  assert.deepEqual(r.pendingDecisions.map(p => p.value.toCode), ['9005', '9001']);
  const monday = f.run('2026-11-23', { scores, unavailable: ['9000', '9004', '9005'], state: r.nextState });
  assert.equal(stateDirection(monday, 3).pendingDecision.status, 'cancelled');
  assert.equal(stateDirection(monday, 11).incumbent, '9020'); assert.equal(direction(monday, 11).streakDays, 6);
  assert.equal(stateDirection(monday, 11).pendingDecision, null);
  console.log('U3 frozen two slots; cancelled slot does not promote third; third streak=6 retained');
});

test('effective-day changed leader/route or missing data cancels pending; Tuesday recovery cannot roll Monday slot forward', t => {
  const f = engineFixture(t), friday = week(f, { scores: { '9001': '58' } });
  for (const change of [{ unavailable: ['9001'] }, { scores: { '9001': '57.999' } }, { unavailable: ['9000'], scores: { '9001': '64' } }]) {
    const monday = f.run('2026-11-23', { state: friday.nextState, ...change });
    assert.equal(stateDirection(monday).incumbent, '9000'); assert.equal(stateDirection(monday).pendingDecision.status, 'cancelled');
    const tuesday = f.run('2026-11-24', { state: monday.nextState, scores: { '9001': '58' } });
    assert.equal(stateDirection(tuesday).incumbent, '9000'); assert.equal(stateDirection(tuesday).pendingDecision, null);
  }
});

test('same input and prior state produce identical selection/state/event bytes without time, random or network', t => {
  const f = engineFixture(t), opts = f.day('2026-11-16', { scores: { '9001': '58' } });
  const saved = { now: Date.now, random: Math.random, fetch: globalThis.fetch };
  Date.now = Math.random = globalThis.fetch = () => { throw Error('impure engine'); };
  try {
    const first = selectRotation(opts), second = selectRotation(opts);
    assert.equal(first.selection.bytes, second.selection.bytes); assert.equal(first.nextState.bytes, second.nextState.bytes);
    assert.deepEqual(first.transitions.map(t => t.bytes), second.transitions.map(t => t.bytes));
    const replay = selectRotation({ ...opts, state: first.nextState });
    assert.equal(replay.nextState.bytes, first.nextState.bytes); assert.equal(replay.transitions.length, 0);
    console.log(`U3 repeat BYTE_EQUAL selection=${first.selection.sha256} state=${first.nextState.sha256}`);
  } finally { Object.assign(Date, { now: saved.now }); Math.random = saved.random; globalThis.fetch = saved.fetch; }
});

test('same score prefers incumbent, then code lexicographic order; leader changes restart at one', t => {
  const f = engineFixture(t, f => {
    const direction = f.pool.directions[0], other = structuredClone(direction.candidates[1]);
    other.code = '9099'; direction.candidates.push(other);
    for (const e of other.research.fieldEvidence) e.candidateCode = other.code;
  });
  const tie = f.run('2026-11-16', { scores: { '9000': '64', '9001': '64', '9099': '64' } });
  assert.equal(direction(tie).route, 'none');
  let r = f.run('2026-11-16', { scores: { '9001': '64', '9099': '64' } }); assert.equal(direction(r).challengerCode, '9001');
  r = f.run('2026-11-17', { state: r.nextState, scores: { '9001': '64', '9099': '65' } });
  assert.equal(direction(r).challengerCode, '9099'); assert.equal(direction(r).streakDays, 1);
});

test('wrong window day/global receipt SHA rejects; no policy reads neither state nor data', t => {
  assert.equal(selectRotation({ policy: null, get state() { throw Error('state touched'); }, get market() { throw Error('data touched'); } }), null);
  const f = engineFixture(t), opts = f.day('2026-11-16');
  const market = structuredClone(opts.market.value); market.stocks[0].window20.start = '2026-10-01';
  assert.throws(() => selectRotation({ ...opts, market: memoryReceipt(market, 'market') }));
  assert.throws(() => selectRotation({ ...opts, market: { ...opts.market, sha256: '0'.repeat(64) } }), { code: 'ROTATION_SHA' });
  assert.throws(() => selectRotation({ ...opts, purpose: 'runtime' }), { code: 'ROTATION_U3_SYNTHETIC_ONLY' });
});

test('U3 consumes actual offline U1/U2 producer outputs using one exact pool and calendar, with no copied producer parsing', async t => {
  const marketFixture = await candidateMarketFixture(t), filingsFixture = candidateFilingsFixture(t), template = engineFixture(t);
  const poolValue = structuredClone(filingsFixture.pool);
  for (const d of poolValue.directions) {
    d.competition = 'enabled'; d.comparisonStatus = 'comparable'; d.seed.effectiveFrom = '2026-10-12';
    for (const c of d.candidates) {
      c.peerDependencies = { status: 'none', reason: 'TEST explicit no peers', contractRef: marketFixture.evidence, peers: [] };
      marketFixture.save(c.researchSliceRef.path, filingsFixture.slices.get(c.code));
    }
  }
  const poolRef = marketFixture.save('TEST-U3-shared-pool.json', poolValue);
  const market = memoryReceipt(buildCandidateMarket({ ...marketFixture.options, poolRef }).value, 'market');
  const sources = filingsFixture.sources().map((s, i) => ({ ...s, rawRef: marketFixture.save(`TEST-U3-filings-source-${i}.json`, filingsFixture.sourceData[i]) }));
  const filings = memoryReceipt(candidateFilingsFromSources({ root: marketFixture.root, poolRef, sources,
    observedOn: '2026-11-17', cutoffAt: '2026-11-17T12:00:00Z' }).snapshot, 'filings');
  const pool = { ...memoryReceipt(poolValue, 'pool'), ref: poolRef };
  const calendar = { ...memoryReceipt(marketFixture.calendar, 'calendar'), ref: market.value.calendarRef };
  const policy = memoryReceipt({ ...template.policy.value, poolRef }, 'policy');
  const qualifications = template.qualifications.map(r => memoryReceipt({ ...r.value,
    researchSliceRef: poolValue.directions.flatMap(d => d.candidates).find(c => c.code === r.value.code).researchSliceRef }, 'qualification'));
  const state = createSeedState({ policy, pool, calendar, date: '2026-11-16', purpose: 'synthetic-test' });
  const result = selectRotation({ policy, pool, calendar, market, filings, qualifications, state,
    date: '2026-11-17', cutoffAt: '2026-11-17T12:00:00Z', purpose: 'synthetic-test', judgmentRef: marketFixture.evidence });
  assert.equal(result.selection.value.directions.filter(d => d.availability === 'active').length, 20);
  assert.equal(direction(result).candidates[0].score.exact, '68/1');
  assert.equal(direction(result, 2).candidates[0].score.exact, '65/1');
  console.log('U3 actual U1/U2 synthetic producer outputs: 20 directions; TWSE score 68, TPEx score 65');
});

test('U3 select no-policy legacy full/early/valid carry/STOP and fingerprints are byte equal', assertLegacyEngine);

test('v2 qualification preserves exact upside for R2 and leaves momentum unchanged', t => {
  const f = engineFixture(t, useR1Roster);
  const v2 = { schema: 'imap.rotation-qualification/TEST-v2', upsidePct: '1900/101',
    intakeManifestRef: f.evidence, researchScoring: { fieldEvidenceRef: f.evidence,
      valuationSources: { valuePointer: '/rows/1/value', targetObservationPointer: '/marketObservations/0',
        peerObservationPointer: '/marketObservations/1' },
      disclosures: [
      { field: '漲', status: 'proxy', points: 7, sourcePointer: '/rows/0/disclosures/漲/proxy/original' },
      { field: '缺', status: 'no-proxy', points: 0, sourcePointer: '/rows/0/disclosures/缺/queries' },
      { field: 'profitLink', status: 'proxy', points: 0, sourcePointer: '/rows/2/disclosures/profitLink/proxy/original' },
    ] } };
  const options = { scores: { '2382': '80' } };
  const assess = changes => f.run('2026-11-16', { ...options, qualificationChanges: {
    '2382': { ...v2, ...changes },
  } }).selection.value.directions[0].candidates.find(c => c.code === '2382');
  const accepted = assess({});
  assert.equal(accepted.score.exact, '80/1');
  assert.equal(accepted.newWinnerEligible, true);
  assert.deepEqual(accepted.researchScoring, v2.researchScoring);
  for (const change of [{ valuationComparable: false, upsidePct: null }, { epsWindowStale: true }, { upsidePct: '-1/10000' }]) {
    assert.equal(assess(change).newWinnerEligible, false);
  }
  const mixed = engineFixture(t, f => useR1Roster(f, 1));
  assert.throws(() => mixed.run('2026-11-16', { ...options, qualificationChanges: { '2382': v2 } }),
    { code: 'ROTATION_RESEARCH' });
  for (const upsidePct of ['18.81', '3800/202', '0/2']) {
    assert.throws(() => assess({ upsidePct }), /ROTATION_QUALIFICATION/);
  }
});
