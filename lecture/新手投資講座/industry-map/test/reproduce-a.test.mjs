import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreDirections } from '../../../../frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs';
import { appendixRows, scoreCells, rankNumber } from './spec-oracle.mjs';

const pipeline = new URL('../../../../frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/', import.meta.url);
const read = name => JSON.parse(fs.readFileSync(new URL(name, pipeline), 'utf8'));

test('reproduction A: frozen input + code-merged turn/price overlays equal every appendix D cell', () => {
  const input = read('direction-score-inputs.json');
  const original = structuredClone(input);
  const turn = read('turn-factor-overlay-20260927.json');
  const price = read('price-factor-overlay-20260929.json');
  const byCode = rows => new Map(rows.map(row => [String(row.code), row]));
  const turns = byCode(turn.cases);
  const prices = byCode(price.cases);
  assert.equal(turns.size, input.directions.length);
  assert.equal(prices.size, 3);
  for (const row of input.directions) {
    const code = String(row.representative.code);
    assert.ok(turns.has(code), `turn overlay covers ${code}`);
    row.factors['轉'].level = turns.get(code).level;
    if (prices.has(code)) row.factors['漲'].level = prices.get(code).level;
    for (const factor of Object.values(row.factors)) if (factor.level >= 1) delete factor.gapStatus;
  }
  const scored = scoreDirections(input);
  const expected = appendixRows('D').map(cells => [rankNumber(cells[0]), cells[1], ...cells.slice(2, 9).map(Number),
    cells[9] === '—' ? null : Number(cells[9].replace('−', '-')), cells[10] === '—' ? null : cells[10]]);
  // Appendix D prints space to at most two decimals and missing quality as —;
  // scoring above always consumes the original unrounded values.
  assert.deepEqual(scored.map(row => [...scoreCells(row),
    Number.isFinite(row.valuation?.baseUpsidePct) ? Number(row.valuation.baseUpsidePct.toFixed(2)) : null,
    row.valuation?.multipleQuality === 'missing' ? null : row.valuation?.multipleQuality ?? null]), expected);
  assert.equal(scored.find(row => row.representative.code === '6446').valuation.baseUpsidePct, -5.0757);
  // The overlay changes only factor levels (and removes invalid full-score gaps).
  for (const row of input.directions) {
    const before = original.directions.find(item => item.representative.code === row.representative.code);
    assert.deepEqual(row.valuation, before.valuation);
    assert.deepEqual(row.catalyst, before.catalyst);
    if (!prices.has(row.representative.code)) assert.equal(row.factors['漲'].level, before.factors['漲'].level);
  }
  assert.deepEqual(read('direction-score-inputs.json'), original);
});
