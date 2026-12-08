import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { toLegacyScoreInput } from '../lib/to-legacy-score-input.mjs';
import { validateJudgment, validateRubric } from '../lib/judgment-validation.mjs';
import { scoreDirections } from '../../../../frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const imap = 'lecture/新手投資講座/industry-map/';
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const bundle = read(imap + 'research/judgment/2026-10-08-legacy929.json');
const prices = read(imap + 'test/fixtures/legacy-929-prices-0918.json');
const legacy = read(imap + 'test/fixtures/legacy-929-scored.json');
const rubric = read(imap + 'research/rubric/2026-09-27-legacy929.json');
const band = n => n === null ? null : n < 0 ? 'negative' : n < 10 ? 'below10' : n < 20 ? 10 : n < 30 ? 20 : n < 40 ? 30 : 40;

test('P2 bundle and R76 + 9/27 rubric pass their JSON schemas', () => {
  validateJudgment(bundle); validateRubric(rubric);
  assert.equal(bundle.directions.length, 20);
  assert.equal(Object.keys(prices).length, 21);
  assert.deepEqual(bundle.directions.filter(r => r.status === 'scored').map(r => r.representative.code), ['6213', '1303']);
  assert.deepEqual(bundle.directions.filter(r => r.status === 'provisional').map(r => r.representative.code), ['3231']);
});

for (const expected of legacy) {
  test(`2026-09-18(Fri) ${expected.representative.code}: every score, rank and gap equals frozen 9/29 oracle`, () => {
    const row = scoreDirections(toLegacyScoreInput(bundle, prices)).find(r => r.id === expected.id);
    for (const field of ['total', 'score', 'max', 'breakdown', 'rank', 'majorGaps', 'factorGaps', 'deductions']) {
      assert.deepEqual(row[field], expected[field], `${row.representative.code}.${field}`);
    }
    assert.equal(band(row.valuation.baseUpsidePct), band(expected.valuation.baseUpsidePct));
  });
}

test('R119 seats match exactly; price recomputation stays in every legacy band', () => {
  const rows = scoreDirections(toLegacyScoreInput(bundle, prices));
  const rule = rubric.seatRule;
  const priority = r => r.total >= rule.priority.minTotal && r.valuation.comparable === rule.priority.comparable
    && r.valuation.baseUpsidePct >= rule.priority.minUpsidePct && r.majorGaps.length <= rule.priority.maxMajorGaps;
  assert.deepEqual(rows.filter(priority).map(r => r.representative.code).sort(), ['3231', '6213']);
  assert.deepEqual(rows.filter(r => !priority(r) && r.total >= rule.watch.minTotal).map(r => r.representative.code).sort(), ['1303','1560','3017'].sort());
  const diffs = rows.map(r => Math.abs((r.valuation.baseUpsidePct ?? 0) - (legacy.find(x => x.id === r.id).valuation.baseUpsidePct ?? 0)));
  console.log(`2026-09-18(Fri) maximum absolute upside difference (percentage points): ${Math.max(...diffs)}`);
});

test('PB is recalculated from peer snapshot; none remains incomparable; adapter does not mutate inputs', () => {
  const before = structuredClone({ bundle, prices });
  const a = toLegacyScoreInput(bundle, prices);
  assert.deepEqual(toLegacyScoreInput(bundle, prices), a);
  assert.deepEqual({ bundle, prices }, before);
  const financial = a.directions.find(r => r.representative.code === '2883');
  assert.equal(financial.valuation.baseUpsidePct, legacy.find(r => r.representative.code === '2883').valuation.baseUpsidePct);
  const b = toLegacyScoreInput(bundle, { ...prices, '2882': '120' });
  assert.ok(b.directions.find(r => r.representative.code === '2883').valuation.baseUpsidePct > financial.valuation.baseUpsidePct);
  const none = a.directions.find(r => r.representative.code === '3491').valuation;
  assert.equal(none.baseUpsidePct, null); assert.equal(none.comparable, false);
  for (const row of a.directions) for (const field of [...Object.values(row.factors), row.valuation, row.catalyst]) {
    assert.ok(field.sources.every(s => typeof s === 'string' && s.trim()));
  }
});

test('schema and adapter fail closed on missing components, empty evidence, invalid dates and prices', () => {
  const mutations = [
    b => { delete b.directions[0].valuation.eps; },
    b => { b.directions[0].factors.財.sources = []; },
    b => { b.directions[0].factors.財.validUntil = '2026-02-30'; },
    b => { b.directions[0].factors.財.sources[0].validUntil = '2026-10-01'; },
    b => { b.directions[0].valuation.eps.value = 10; },
    b => { b.directions[1].id = b.directions[0].id; },
    b => { b.directions[0].catalyst.event = false; },
  ];
  for (const mutate of mutations) { const b = structuredClone(bundle); mutate(b); assert.throws(() => toLegacyScoreInput(b, prices)); }
  for (const value of [undefined, 184.5, '0', 'NaN', '1e2', '1\n']) assert.throws(() => toLegacyScoreInput(bundle, { ...prices, '3231': value }));
  const missingPeer = { ...prices }; delete missingPeer['2882'];
  assert.throws(() => toLegacyScoreInput(bundle, missingPeer));
  const brokenRubric = structuredClone(rubric); brokenRubric.factorWeights.轉 = 21;
  assert.throws(() => validateRubric(brokenRubric));
});

test('conversion preserves boundary comparisons without rounding display values', () => {
  const b = structuredClone(bundle); b.directions = [b.directions[0]];
  Object.assign(b.directions[0].valuation, { method: 'pe', quality: 'anchored', eps: {value:'1.399999999999999999999', window:'test'}, multiple: {value:'1',sourceTier:'test'} });
  const input = toLegacyScoreInput(b, {'3231':'1'});
  assert.ok(input.directions[0].valuation.baseUpsidePct < 40);
  assert.equal(scoreDirections(input)[0].breakdown.valuation, 16);
  b.directions[0].valuation.eps.value = '1.4';
  assert.equal(scoreDirections(toLegacyScoreInput(b, {'3231':'1'}))[0].breakdown.valuation, 20);
});

test('offline mechanical migration regenerates byte-identical artifacts', () => {
  const files = [imap+'research/judgment/2026-10-08-legacy929.json', imap+'research/rubric/2026-09-27-legacy929.json', imap+'test/fixtures/legacy-929-prices-0918.json', 'migration/industry-map/p2-value-provenance.json', 'migration/industry-map/p2-manual-items.json'];
  const before = files.map(f => fs.readFileSync(path.join(root, f)));
  const result = spawnSync('python3', ['migration/industry-map/migrate-p2.py'], { cwd:root, encoding:'utf8' });
  assert.equal(result.status, 0, result.stderr);
  files.forEach((f,i) => assert.deepEqual(fs.readFileSync(path.join(root,f)), before[i], f));
});

test('every migrated numeric component reads back from its pinned source JSON path', () => {
  const provenance = read('migration/industry-map/p2-value-provenance.json');
  for (const entry of provenance.values) {
    const source = read(entry.sourceFile);
    const value = entry.jsonPath.slice(1).split('/').reduce((item, key) => item[key], source);
    assert.equal(value, entry.originalValue, `${entry.code}.${entry.field} original value`);
    assert.equal(Number(entry.decimalValue), value, `${entry.code}.${entry.field} decimal serialization`);
    const row = bundle.directions.find(r => r.representative.code === entry.code);
    const actual = entry.field.split('.').reduce((item, key) => item[key], row);
    assert.equal(actual, entry.decimalValue);
  }
  assert.equal(provenance.values.length, 38); // 18 PE/conditional pairs + 2 PB book values.
});
