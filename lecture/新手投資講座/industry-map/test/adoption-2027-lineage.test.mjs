import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { nativeFixture, materializeNative } from './gdata03-native-fixtures.mjs';
import { coreFixture } from './core-fixtures.mjs';
import { validateMarket } from '../pipeline/market-ingest.mjs';
import { rebaseBaseline } from '../../../../scripts/imap/adoption-chain-2027.mjs';
import { canonicalJson } from '../lib/core-data.mjs';

test('2027 rebase preserves native officialContext lineage for the first early admission', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('OFFLINE_FIXTURE_MUST_NOT_FETCH'); });
  const root = await mkdtemp(join(tmpdir(), 'JC59-CANDIDATE-native-lineage-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // Existing archived business bytes are hash-verified. Only private CAS roots
  // and context references are re-materialized; this is not a production read.
  const fixture = await nativeFixture(); const native = await materializeNative(fixture, root);
  const input = coreFixture();
  const source = { ...input, scope: 'full', market: native.baseline, marketBaseline: native.lineage.marketBaseline,
    evidenceRoot: root, fullMarket: native.baseline, fullMarketLineage: native.lineage,
    calendar: fixture.options.calendar, evaluationDate: native.baseline.tradeDate, runDate: native.baseline.tradeDate,
    releaseId: '20261030-0000-12345678' };
  const options = { expectedTradeDate: source.market.tradeDate, calendar: source.calendar,
    representativeCodes: fixture.options.representativeCodes, criticalCodes: fixture.options.criticalCodes };
  const before = canonicalJson({ market: source.market, marketBaseline: source.marketBaseline, lineage: source.fullMarketLineage });
  assert.equal(validateMarket(source.market, { ...options, baseline: source.marketBaseline, evidenceRoot: source.evidenceRoot }).status, 'PASS');
  const rubric = JSON.parse(readFileSync(new URL('./fixtures/2027-adoption/CANDIDATE-rubric.json', import.meta.url)));
  const judgment = { ...input.judgment, rubricVersion: rubric.version };
  const rebased = rebaseBaseline(source, canonicalJson(judgment), canonicalJson(rubric));
  for (const field of ['market', 'marketBaseline', 'evidenceRoot', 'fullMarket', 'fullMarketLineage', 'calendar', 'scope']) assert.deepEqual(rebased[field], source[field], field);
  // Same predicate and lineage inputs used by run-live's first critical-early
  // admission. The missing lineage originally failed G-DATA-03 at this call.
  assert.equal(validateMarket(rebased.market, { ...options, baseline: rebased.marketBaseline, evidenceRoot: rebased.evidenceRoot }).status, 'PASS');
  assert.equal(canonicalJson({ market: source.market, marketBaseline: source.marketBaseline, lineage: source.fullMarketLineage }), before);
});
