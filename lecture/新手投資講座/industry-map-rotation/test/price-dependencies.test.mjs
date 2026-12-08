import test from 'node:test';
import assert from 'node:assert/strict';
import { unlinkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { priceDependencies, priceKey } from '../rotation/price-dependencies.mjs';
import { candidateMarket } from '../rotation/candidate-market.mjs';
import { candidateMarketFixture, evaluationDate, asOf, assertLegacyEqual } from './candidate-market-fixtures.mjs';
const project = f => priceDependencies({ ...f.options, obligationsRef: f.input.obligationsRef });

test('TEST/SYNTHETIC dependencies cover every candidate, cross-market PB peer and original unexpired prediction', async t => {
  const f = await candidateMarketFixture(t), result = project(f);
  assert.equal(result.candidates.length, 40);
  assert.equal(result.instruments.length, 42);
  assert.deepEqual(result.candidates[0].peerKeys, ['TPEx:9100']);
  assert.equal(result.instruments.find(p => p.code === '9100').roles[0].kind, 'pb-peer');
  assert.equal(result.instruments.find(p => p.code === '9200').roles[0].kind, 'prediction');
  assert.ok(!f.pool.directions.some(d => d.candidates.some(c => c.code === '9200')));
  assert.equal(new Set(result.instruments.map(priceKey)).size, 42);
});

test('dependency deduplication preserves candidate/peer/prediction consumers and original market', async t => {
  const f = await candidateMarketFixture(t, f => {
    f.obligations.predictions[0].code = '9000';
    f.prediction.subject.code = '9000';
    f.obligations.predictions[0].predictionRef = f.save('TEST-original-prediction.json', f.prediction);
  });
  const result = project(f);
  assert.equal(result.instruments.length, 41);
  assert.deepEqual(result.instruments.find(p => p.code === '9000').roles.map(r => r.kind), ['candidate', 'prediction']);
});

for (const [label, targetDate, status, included] of [
  ['due today is retained', evaluationDate, 'pending', true],
  ['expired is omitted', '2026-11-16', 'pending', false],
  ['already settled is omitted', '2026-11-18', 'settled', false],
]) test(`prediction obligation: ${label}`, async t => {
  const f = await candidateMarketFixture(t, f => {
    Object.assign(f.obligations.predictions[0], { targetDate, status });
    f.prediction.window.targetDate = targetDate;
    f.obligations.predictions[0].predictionRef = f.save('TEST-original-prediction.json', f.prediction);
  });
  assert.equal(project(f).instruments.some(p => p.code === '9200'), included);
});

test('broken prediction evidence and conflicting original identity fail the dependency set', async t => {
  const f = await candidateMarketFixture(t);
  f.obligations.predictions[0].market = 'TPEx';
  f.input.obligationsRef = f.save('TEST-obligations.json', f.obligations);
  assert.throws(() => project(f), { code: 'ROTATION_DEPENDENCIES' });
  f.obligations.predictions[0].market = 'TWSE';
  f.input.obligationsRef = f.save('TEST-obligations.json', f.obligations);
  unlinkSync(join(f.root, f.predictionRef.path));
  assert.throws(() => project(f));
  assert.throws(() => priceDependencies({ ...f.options, obligationsRef: f.input.obligationsRef, purpose: 'runtime' }), { code: 'ROTATION_U1_SYNTHETIC_ONLY' });
});

test('an invalid evaluation date cannot silently omit original prediction dependencies', async t => {
  const f = await candidateMarketFixture(t);
  f.obligations.evaluationDate = '2026-11-31';
  const obligationsRef = f.save('TEST-obligations.json', f.obligations);
  assert.throws(() => priceDependencies({ ...f.options, evaluationDate: '2026-11-31', obligationsRef }), { code: 'ROTATION_DEPENDENCIES' });
});

test('missing policy does not read candidate/raw dependencies, request, or write; pending policy does not silently fall back', async t => {
  const f = await candidateMarketFixture(t);
  unlinkSync(join(f.root, 'rotation-policy.json')); unlinkSync(join(f.root, 'candidate-library.json'));
  unlinkSync(join(f.root, f.inputRef.path));
  const before = readdirSync(f.root), original = globalThis.fetch;
  globalThis.fetch = () => { throw Error('unexpected network'); }; t.after(() => { globalThis.fetch = original; });
  assert.equal(candidateMarket({ root: f.root, asOf }), null);
  assert.deepEqual(readdirSync(f.root), before);
  f.save('rotation-policy.json', f.policy);
  assert.throws(() => candidateMarket({ root: f.root, asOf }), { code: 'ROTATION_AUTHORIZATION' });
  assert.deepEqual(readdirSync(f.root).filter(p => p !== 'rotation-policy.json'), before);
});

test('no-policy U0 full / early / valid carry / STOP bytes and fingerprints remain identical', assertLegacyEqual);
