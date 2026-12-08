import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreDirections } from '../../../../frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs';
import { canonicalJson } from '../engine/legacy-929/run-sandbox.mjs';
import { appendixRows, scoreCells, rankNumber } from './spec-oracle.mjs';

const read = name => JSON.parse(fs.readFileSync(new URL('fixtures/' + name, import.meta.url), 'utf8'));
const input = read('legacy-929-assembled-input.json');
const scored = read('legacy-929-scored.json');

test('assembled input and scored oracle are canonical JSON; frozen engine recomputes every field', () => {
  for (const name of ['legacy-929-assembled-input.json', 'legacy-929-scored.json']) {
    assert.equal(fs.readFileSync(new URL('fixtures/' + name, import.meta.url), 'utf8'), canonicalJson(read(name)));
  }
  assert.deepEqual(scoreDirections(input), scored);
  assert.equal(input.price_date, '2026-09-18(Fri)');
});

test('reproduction B: all 20 ranks, directions, representatives, totals and six components equal appendix A', () => {
  const expected = appendixRows('A').map(cells => [rankNumber(cells[0]), cells[2], ...cells.slice(3).map(Number)]);
  assert.deepEqual(scored.map(scoreCells), expected);
  assert.deepEqual(scored.map(row => row.direction), appendixRows('A').map(cells => cells[1]));
});

test('R119 seats equal the 9/29 page: priority 6213/3231, watch 1303/1560/3017', () => {
  const priority = row => row.total >= 50 && row.valuation.baseUpsidePct >= 10 && row.majorGaps.length === 0;
  assert.deepEqual(scored.filter(priority).map(row => row.representative.code), ['6213', '3231']);
  assert.deepEqual(scored.filter(row => !priority(row) && row.total >= 40).map(row => row.representative.code), ['1303', '1560', '3017']);
});
