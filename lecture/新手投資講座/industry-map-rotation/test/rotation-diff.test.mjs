// TEST/SYNTHETIC counterfactuals. Reuse unchanged legacy scoring, no new scoring model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { admissionFixture, assertLegacyEngine } from './rotation-admission-fixtures.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { directionDiff } from '../rotation/diff.mjs';
import { buildBaseline, evaluateDirections, calculationInputs, verifyBaseline } from '../rotation/baseline.mjs';
import { admitRotation } from '../rotation/admission.mjs';
import { canonicalJson } from '../rotation/contracts.mjs';

function diffFixture(t, mutateOld = () => {}) {
  const f = admissionFixture(t), old = structuredClone(f.priorJudgment.value);
  mutateOld(old);
  const oldJudgment = memoryReceipt(old, 'judgment'), prior = f.previous(f.seed, oldJudgment);
  const batch = f.day('2026-11-16', { scores: { '9000': '75' } }), calc = calculationInputs(batch.options);
  const next = structuredClone(old);
  // Candidate 9001's entire admitted research travels with it, never just its code.
  const candidate = f.pool.value.directions[0].candidates[1];
  const row = structuredClone(f.priorJudgment.value.directions[0]);
  row.representative = { code: candidate.code, name: candidate.name };
  row.headlineTemplate = 'TEST 9001 {close} {upsidePct}';
  next.directions[0] = row;
  const newJudgment = memoryReceipt(next, 'judgment');
  const args = { previous: prior.baseline, oldJudgment, newJudgment, oldRubric: f.rubric, newRubric: f.rubric,
    oldMarket: prior.market, oldFilings: prior.filings, ...calc, date: '2026-11-16' };
  args.current = evaluateDirections({ judgment: newJudgment, rubric: f.rubric, ...calc, date: args.date });
  return { f, prior, batch, args };
}

test('U4a diff no-policy U0 full/early/valid carry/STOP legacy bytes and old fingerprints unchanged', async t => {
  assert.equal(admitRotation({ policy: null }), null);
  await assertLegacyEngine(t);
});

test('U4a directionId follows old/new codes; reprice the old stock first, then identify representative-rotation', t => {
  const { args } = diffFixture(t), r = directionDiff(args), row = r.value.directions[0];
  assert.equal(row.directionId, 1); assert.equal(row.fromCode, '9000'); assert.equal(row.toCode, '9001');
  assert.equal(row.oldAtCurrent.code, '9000');
  assert.equal(row.oldAtCurrent.calculation.close.value, '125');
  assert.ok(row.reasons.includes('price')); assert.ok(row.reasons.includes('representative-rotation'));
  assert.ok(!row.reasons.includes('rule')); assert.equal(row.attribution, 'calculated');
  assert.equal(canonicalJson(r), canonicalJson(directionDiff(args)));
});

test('U4a same-day expiry and filing counterfactuals keep the old representative and separate their causes', t => {
  const { args } = diffFixture(t, j => {
    j.directions[0].factors.轉.validUntil = '2026-11-14';
    j.directions[0].factors.轉.observedAt = '2026-11-13';
    j.directions[0].valuation.eps.periodEnd = '2026-06-30';
  });
  const oldFilings = structuredClone(args.oldFilings.value);
  oldFilings.stocks.find(s => s.code === '9000').periodEnd = '2026-06-30';
  args.oldFilings = memoryReceipt(oldFilings, 'calculation-filings');
  const before = evaluateDirections({ judgment: args.oldJudgment, rubric: args.oldRubric,
    market: args.oldMarket, filings: args.oldFilings, date: args.previous.value.date });
  args.previous = memoryReceipt({ ...args.previous.value, directions: before, filingsRef: args.oldFilings.ref }, 'baseline');
  const row = directionDiff(args).value.directions[0];
  assert.ok(row.reasons.includes('expiry')); assert.ok(row.reasons.includes('new-filing'));
  assert.equal(row.counterfactuals.expiry.result.code, '9000');
  assert.ok(row.oldAtCurrent.calculation.expiry.expired.includes('factors.轉'));
  assert.equal(row.oldAtCurrent.calculation.expiry.epsWindowStale, true);
});

test('U4a rule bytes changed are a distinct counterfactual; rotation alone never claims a rule change', t => {
  const { args } = diffFixture(t, j => { j.directions[0].valuation.eps.value = '1'; });
  const rubric = JSON.parse(readFileSync(new URL('../../industry-map/research/rubric/2026-10-09-negval.json', import.meta.url)));
  args.newRubric = memoryReceipt(rubric, 'rubric');
  args.newJudgment = memoryReceipt({ ...args.newJudgment.value, rubricVersion: rubric.version }, 'judgment');
  args.current = evaluateDirections({ judgment: args.newJudgment, rubric: args.newRubric, market: args.market, filings: args.filings, date: args.date });
  const row = directionDiff(args).value.directions[0];
  assert.ok(row.reasons.includes('rule')); assert.ok(row.reasons.includes('representative-rotation'));
  assert.notEqual(row.ruleOnly.calculation.seat, row.oldAtCurrent.calculation.seat);
});

test('U4a absent old-stock price/filing explicitly means uncomputable; no invented price attribution or delta', t => {
  const { args } = diffFixture(t);
  args.market = memoryReceipt({ ...args.market.value, stocks: args.market.value.stocks.filter(s => s.code !== '9000') }, 'calculation-market');
  args.filings = memoryReceipt({ ...args.filings.value, stocks: args.filings.value.stocks.filter(s => s.code !== '9000') }, 'calculation-filings');
  const row = directionDiff(args).value.directions[0];
  assert.equal(row.attribution, 'uncomputable'); assert.match(row.message, /不可計算/);
  assert.equal(row.oldAtCurrent.calculation, null); assert.equal(row.rotationEffect, null);
  assert.deepEqual(row.reasons, ['representative-rotation']);
  assert.equal(row.counterfactuals.price.changed, null);
});

test('U4a baseline binds full inputs/state/judgment and rejects missing/tampered evidence; direction rename rejected', t => {
  const { f, prior, args } = diffFixture(t);
  assert.equal(verifyBaseline({ ...prior, state: f.seed, originRef: f.policy.value.baselineRef }).date, '2026-11-13');
  const state = structuredClone(f.seed.value); state.directions[0].incumbent = '9001';
  assert.throws(() => buildBaseline({ ...prior, state: memoryReceipt(state, 'state'), date: prior.baseline.value.date,
    originRef: f.policy.value.baselineRef }), e => e.code === 'ROTATION_BASELINE');
  assert.throws(() => verifyBaseline({ ...prior, baseline: null, state: f.seed, originRef: f.policy.value.baselineRef }), e => e.code === 'ROTATION_BASELINE_REQUIRED');
  const next = structuredClone(args.newJudgment.value); next.directions[0].direction = 'TEST renamed direction';
  assert.throws(() => directionDiff({ ...args, newJudgment: memoryReceipt(next, 'judgment') }), e => e.code === 'ROTATION_DIFF_IDENTITY');
});

test('U4a regression: identical stocks under a changed rubric have zero rotation effect', t => {
  const { args } = diffFixture(t, j => { j.directions[0].valuation.eps.value = '1'; });
  const rubric = JSON.parse(readFileSync(new URL('../../industry-map/research/rubric/2026-10-09-negval.json', import.meta.url)));
  args.newRubric = memoryReceipt(rubric, 'rubric');
  const next = structuredClone(args.oldJudgment.value), row = next.directions[0];
  next.rubricVersion = rubric.version;
  row.representative = { code: '9001', name: 'TEST identical stock' };
  args.newJudgment = memoryReceipt(next, 'judgment');
  const current = structuredClone(args.market.value), oldPrice = current.stocks.find(s => s.code === '9000').close;
  current.stocks.find(s => s.code === '9001').close = oldPrice;
  args.market = memoryReceipt(current, 'calculation-market');
  args.current = evaluateDirections({ judgment: args.newJudgment, rubric: args.newRubric, market: args.market, filings: args.filings, date: args.date });
  const diff = directionDiff(args).value.directions[0];
  assert.equal(diff.oldAtCurrent.calculation.scores.total, 50);
  assert.equal(diff.ruleOnly.calculation.scores.total, 30);
  assert.equal(diff.after.calculation.scores.total, 30);
  assert.deepEqual(diff.rotationEffect, { oldTotal: 30, newTotal: 30 });
});
