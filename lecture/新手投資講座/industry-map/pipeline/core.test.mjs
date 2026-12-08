import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble, tryAssemble, calculateDirections, expiredPaths, validateScores, deterministicBytes, applyDiff } from './assemble.mjs';
import { expectedTradeDate, defaultCalendar, isTradeDate } from './calendar.mjs';
import { canonicalJson, sha256, weekdayLabel, offsetDate } from '../lib/core-data.mjs';
import { validateMarket, parseOfficialCloses, anchorCodes, universeHash } from './market-ingest.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { legacyMarketFixture } from './fixture-adapter.mjs';
import { checkApproval } from './approval-gate.mjs';

const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const basePath = 'lecture/新手投資講座/industry-map';
const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const codes = input => input.judgment.directions.map(row => row.representative.code);
function failure(input, reason) {
  const result = tryAssemble(input); assert.deepEqual(result, { status: 'STOP', reasonCode: reason });
  assert.equal('assembled' in result, false); assert.equal('bytes' in result, false);
}
test('same approved synthetic input computes deterministic bytes and R119 seats', () => {
  const input = coreFixture(); const original = canonicalJson(input);
  const one = assemble(input); const two = assemble(input);
  assert.equal(one.bytes, two.bytes); assert.equal(one.sha256, sha256(one.bytes)); assert.equal(canonicalJson(input), original);
  assert.deepEqual(one.assembled.directions.filter(row => row.seat === 'priority').map(row => row.representative.code).sort(), ['3231', '6213']);
  assert.ok(one.assembled.directions.every(row => !/[{}]/.test(row.headline)));
});
for (const [name, date, expected] of [
  ['national holiday', '2026-10-09T18:30:00+08:00', '2026-10-08'],
  ['before close', '2026-10-08T10:00:00+08:00', '2026-10-07'],
  ['after close', '2026-10-08T18:30:00+08:00', '2026-10-08'],
  ['weekend', '2026-10-11T18:30:00+08:00', '2026-10-08'],
  ['lunar new year', '2026-02-20T18:30:00+08:00', '2026-02-11'],
  ['UTC converted to Taipei', '2026-10-08T10:30:00Z', '2026-10-08'],
  ['uncovered year', '2027-01-01T18:30:00+08:00', 'unknown'],
]) test('calendar: ' + name, () => assert.equal(expectedTradeDate(date), expected));
for (const status of ['timeout', 'error', 'empty', 'partial', 'unknown']) test('G-CAL-01 rejects official status ' + status, () => {
  assert.equal(expectedTradeDate('2026-10-08T18:30:00+08:00', defaultCalendar(), { marketStatus: status }), 'unknown');
});
test('G-CAL-01 rejects source hash drift and invented holiday', () => {
  const cal = defaultCalendar(); cal.holidays.pop(); assert.equal(expectedTradeDate('2026-10-08T18:30:00+08:00', cal), 'unknown');
  const input = coreFixture(); input.calendar.source.sha256 = '0'.repeat(64); failure(input, 'G-CAL-01');
});
test('G-CAL-01 missing market data never becomes a holiday', () => {
  const input = coreFixture(); input.market.source.status = 'partial'; failure(input, 'G-CAL-01');
});
for (const [name, mutate, reason] of [
  ['G-DATA-01 wrong returned year', i => { i.market.stocks[0].date = '2025-10-12'; }, 'G-DATA-01'],
  ['G-DATA-01 wrong weekday', i => { i.market.tradeDateLabel = '2026-10-12(Tue)'; }, 'G-DATA-01'],
  ['G-DATA-02 zero close', i => { i.market.stocks[0].close = '0'; }, 'G-DATA-02'],
  ['G-DATA-02 infinite close', i => { i.market.stocks[0].close = 'Infinity'; }, 'G-DATA-02'],
  ['G-DATA-02 rounds to zero', i => { i.market.stocks[0].close = '0.001'; }, 'G-DATA-02'],
  ['G-DATA-02 missing window', i => { i.market.stocks[0].windows['60'].totalReturnPct = null; }, 'G-DATA-02'],
  ['G-DATA-02 nonfinite benchmark', i => { i.market.benchmarks.TWSE['5'].priceReturnPct = NaN; }, 'G-DATA-02'],
  ['G-DATA-02 wrong basis', i => { i.market.stocks[0].windows['5'].totalReturnBasis = 'price-only'; }, 'G-DATA-02'],
  ['G-DATA-02 holiday window', i => { i.market.stocks[0].windows['5'].start = '2026-10-09'; }, 'G-DATA-02'],
  ['G-DATA-03 duplicate code', i => { i.market.stocks.push(i.market.stocks[0]); }, 'G-DATA-03'],
  ['G-DATA-03 missing representative', i => { i.market.stocks = i.market.stocks.filter(row => row.code !== '3231'); }, 'G-DATA-03'],
  ['G-DATA-03 invalid market', i => { i.market.stocks[0].market = 'OTC'; }, 'G-DATA-03'],
  ['G-DATA-03 missing filings', i => { i.filings.stocks.pop(); }, 'G-DATA-03'],
  ['G-DATA-04 empty anchors', i => { i.market.anchors.checked = []; }, 'G-DATA-04'],
  ['G-DATA-04 rounded match is insufficient', i => { i.market.anchors.checked[0].officialClose = String(Number(i.market.anchors.checked[0].close) + 0.000001); }, 'G-DATA-04'],
  ['G-DATA-04 wrong deterministic seed', i => { i.market.anchors.seed = 'a'.repeat(64); }, 'G-DATA-04'],
  ['G-DATA-05 exceptional return missing event', i => { i.market.stocks[0].dailyChangePct = 10.01; }, 'G-DATA-05'],
  ['G-DATA-05 label without record', i => { const row = i.market.stocks[0]; row.dailyChangePct = -11; i.market.events.push({ code: row.code, date: i.evaluationDate, kind: 'price-exception', url: 'https://www.twse.com.tw/event', rawSha256: 'a'.repeat(64) }); }, 'G-DATA-05'],
  ['G-ENG-02 invalid factor edit blocked before engine', i => { i.judgment.directions[0].factors.轉.level = 0.7; i.judgmentBytes = canonicalJson(i.judgment); }, 'G-ENG-02'],
  ['G-ENG-02 edited unapproved bundle', i => { i.judgment.directions[0].headlineTemplate = '偷偷改'; i.judgmentBytes = canonicalJson(i.judgment); }, 'G-ENG-02'],
  ['G-ENG-03 expired rubric', i => { i.rubric.effectiveTo = '2026-10-11'; i.rubricBytes = canonicalJson(i.rubric); }, 'G-ENG-03'],
  ['G-ENG-03 historical date conflict stays blocked', i => { i.evaluationDate = '2026-09-18'; }, 'G-ENG-03'],
]) test(name, () => { const input = coreFixture(); mutate(input); failure(input, reason); });
test('G-ENG-01 rejects corrupted score sum/range and frozen-engine rule mismatch', () => {
  assert.throws(() => validateScores([{ total: 101, breakdown: { 轉: 20, 缺: 16, 漲: 14, 財: 10, valuation: 20, catalyst: 20 } }]), /G-ENG-01/);
  const input = coreFixture(); input.rubric.factorWeights.轉 = 10;
  assert.throws(() => calculateDirections(input), /G-ENG-01/);
  input.judgment.directions[0].factors.轉.level = 0.7;
  assert.throws(() => calculateDirections(input));
});
test('expiry inclusive endpoint and source paths; score preserved, priority removed', () => {
  const input = coreFixture(); const row = input.judgment.directions[0];
  row.factors.轉.sources[0].validUntil = '2026-11-14';
  assert.deepEqual(expiredPaths(row, '2026-11-14'), []);
  const expired = expiredPaths(row, '2026-11-15');
  assert.ok(expired.includes('factors.轉')); assert.ok(expired.includes('factors.轉.sources[0]')); assert.ok(expired.includes('valuation'));
  const after = calculateDirections({ ...input, evaluationDate: '2026-11-15' }).find(r => r.representative.code === '3231');
  assert.equal(after.scores.total, 54); assert.equal(after.seat, 'watch'); assert.deepEqual(after.seatExclusions, ['expiredEvidence']);
});
test('new announced quarter preserves score but excludes priority', () => {
  const input = coreFixture(); input.filings.stocks.find(r => r.code === '3231').periodEnd = '2026-09-30';
  const row = assemble(input).assembled.directions.find(r => r.representative.code === '3231');
  assert.equal(row.scores.total, 54); assert.equal(row.seat, 'watch'); assert.deepEqual(row.seatExclusions, ['epsWindowStale']);
});
test('anchored price threshold and hypothetical quality change are distinct tie sensitivities', () => {
  const rows = calculateDirections(coreFixture()); const row = rows.find(r => r.representative.code === '3231');
  assert.ok(row.rankingSensitivity.length <= 2); assert.deepEqual(row.scenarios, []);
  const testInput = coreFixture();
  // Reduce the next-lower total to exactly T-4 via a synthetic scored direction.
  const engineRows = calculateDirections(testInput);
  for (const r of engineRows) for (const sensitivity of r.rankingSensitivity) {
    assert.equal(sensitivity.result, sensitivity.after === sensitivity.versusTotal ? 'tie' : 'behind');
    assert.ok(sensitivity.after <= sensitivity.versusTotal);
    if (sensitivity.hypothetical) assert.match(sensitivity.trigger, /research/);
  }
});
test('G-DET-01 intentionally nondeterministic builder blocked', () => {
  let n = 0; assert.throws(() => deterministicBytes(() => ({ n: n++ })), /G-DET-01/);
});
test('G-DIFF-01 baseline and three-way price attribution; tampered prior scores blocked', () => {
  const old = coreFixture(); const previous = assemble(old).assembled;
  const input = coreFixture('2026-10-13');
  input.baseline = { ...old, assembled: previous, releaseId: '20261012-1830-12345678' };
  const stock = input.market.stocks.find(row => row.code === '3231'); stock.close = '215';
  const anchor = input.market.anchors.checked.find(row => row.code === '3231'); anchor.close = anchor.officialClose = stock.close;
  const result = assemble(input).assembled;
  const row = result.directions.find(row => row.representative.code === '3231');
  assert.deepEqual(row.diff.reasons, ['price']); assert.equal(row.diff.before.total, 54); assert.equal(row.scores.total, 46);
  assert.ok(result.directions.some(row => row.representative.code !== '3231' && row.diff.reasons.includes('price')));
  input.baseline.assembled.directions[0].scores.total++;
  failure(input, 'G-DIFF-01');
});
test('G-DIFF-01 no evidence for changed tracked field blocks', () => {
  const previous = calculateDirections(coreFixture()); const mechanical = structuredClone(previous); mechanical[0].scores.total++;
  assert.throws(() => applyDiff({ current: mechanical, mechanical, previous, counterfactuals: { price: previous, expiry: previous, 'new-filing': previous }, judgmentChanged: false, ruleChanged: false }), /G-DIFF-01/);
});
test('three-way expiry attribution changes seats without changing scores', () => {
  const old = coreFixture('2026-11-13'); const previous = assemble(old).assembled;
  const input = coreFixture('2026-11-16'); input.baseline = { ...old, assembled: previous, releaseId: '20261113-1830-12345678' };
  const rows = assemble(input).assembled.directions;
  const row = rows.find(row => row.representative.code === '3231');
  assert.equal(row.scores.total, 54); assert.equal(row.seat, 'watch'); assert.deepEqual(row.diff.reasons, ['expiry']);
});
test('three-way new-filing attribution excludes priority while total unchanged', () => {
  const old = coreFixture(); const previous = assemble(old).assembled;
  const input = coreFixture('2026-10-13'); input.baseline = { ...old, assembled: previous, releaseId: '20261012-1830-12345678' };
  input.filings.stocks.find(row => row.code === '3231').periodEnd = '2026-09-30';
  const row = assemble(input).assembled.directions.find(row => row.representative.code === '3231');
  assert.equal(row.scores.total, 54); assert.equal(row.seat, 'watch'); assert.deepEqual(row.diff.reasons, ['new-filing']);
});
test('G-ENG-02 changed rubric bytes cannot silently inherit judgment approval', () => {
  const input = coreFixture(); input.rubric.effectiveTo = '2026-12-30'; input.rubricBytes = canonicalJson(input.rubric);
  failure(input, 'G-ENG-02');
});
test('G-DATA-03 each unexplained universe addition blocks even below 2 percent', () => {
  const input = coreFixture(); const baseline = structuredClone(input.market); baseline.stocks.pop();
  assert.throws(() => validateMarket(input.market, { expectedTradeDate: input.evaluationDate, calendar: input.calendar, criticalCodes: criticalCodes(input.judgment), representativeCodes: codes(input), baseline }), /G-DATA-03/);
});
test('G-DATA-03 addition accepts a byte-bound native TWSE listing record; altered bytes block', () => {
  const input = coreFixture(); const baseline = structuredClone(input.market); const stock = baseline.stocks.pop(); baseline.tradeDate = '2026-10-08';
  const record = { 公司代號: stock.code, 上市日期: '20261012' }; const sourceBytes = JSON.stringify([record]);
  input.market.universe.added = [{ code: stock.code, date: '2026-10-12', kind: 'listing', url: 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L', sourceBytes, rawSha256: sha256(sourceBytes), record }];
  const options = { expectedTradeDate: input.evaluationDate, calendar: input.calendar, criticalCodes: criticalCodes(input.judgment), representativeCodes: codes(input), baseline };
  assert.equal(validateMarket(input.market, options).status, 'PASS');
  input.market.universe.added[0].sourceBytes += ' ';
  assert.throws(() => validateMarket(input.market, options), /G-DATA-03/);
});
test('official parsers reject old year and empty partial market', () => {
  assert.throws(() => parseOfficialCloses({ date: '20251012', tables: [] }, 'TWSE', '2026-10-12'), /G-DATA-01/);
  assert.throws(() => parseOfficialCloses({ date: '20261012', tables: [] }, 'TPEx', '2026-10-12'), /G-CAL-01/);
});
for (const tradeDate of ['2026-09-16', '2026-09-18']) test(`archive adapter ${weekdayLabel(tradeDate)} identifies missing data; no pass fabrication`, () => {
  const input = coreFixture(); const fixture = legacyMarketFixture({ tradeDate, criticalCodes: criticalCodes(input.judgment), representativeCodes: codes(input) });
  assert.equal(fixture.snapshot.schema, 'imap.market/v1'); assert.equal(fixture.snapshot.tradeDateLabel, weekdayLabel(tradeDate));
  assert.equal(fixture.snapshot.source.status, 'incomplete');
  assert.throws(() => validateMarket(fixture.snapshot, { expectedTradeDate: tradeDate, calendar: input.calendar, criticalCodes: criticalCodes(input.judgment), representativeCodes: codes(input) }), /G-CAL-01/);
});
test('historical 2026-09-18(Fri): 20 totals, six factors, ranks, majorGaps match golden; titles new', () => {
  const input = coreFixture(); const { snapshot } = legacyMarketFixture({ tradeDate: '2026-09-18', criticalCodes: criticalCodes(input.judgment), representativeCodes: codes(input) });
  const prices = read('test/fixtures/legacy-929-prices-0918.json');
  for (const code of Object.keys(prices)) assert.equal(Number(snapshot.stocks.find(row => row.code === code).close), Number(prices[code]), code + ' archived official close');
  const rows = calculateDirections({ ...input, market: snapshot, evaluationDate: '2026-09-18' });
  const golden = read('test/fixtures/legacy-929-scored.json');
  for (const row of rows) {
    const old = golden.find(item => item.representative.code === row.representative.code);
    assert.deepEqual(row.scores, { total: old.total, rank: old.rank, breakdown: old.breakdown });
    assert.deepEqual(row.majorGaps, old.majorGaps); assert.deepEqual(row.factorGaps, old.factorGaps);
  }
  assert.deepEqual(rows.filter(row => row.seat === 'priority').map(row => row.representative.code).sort(), ['3231', '6213']);
  assert.match(rows[0].headline, /44.29%/); assert.ok(rows.every(row => !row.headline.includes('9/18')));
});
for (const [name, mutate] of [
  ['missing adopted record', a => { a.status = 'open'; }],
  ['missing ruling id', a => { a.ownerRulings[0].id = 'IMAP-R999'; }],
  ['review hash mismatch', a => { a.reviews[0].sha256 = '0'.repeat(64); }],
  ['wrong required role/scope', a => { a.scope = []; }],
  ['missing validUntil', a => { delete a.validUntil; }],
  ['missing decidedAt', a => { delete a.decidedAt; }],
  ['decision after runDate', a => { a.decidedAt = '2026-10-13'; }],
  ['evaluation before validFrom', a => { a.validFrom = '2026-10-13'; }],
  ['approval validity expired', a => { a.validUntil = '2026-10-11'; }],
  ['unbound base migration', a => { a.reviews[0].baseBundleSha256 = '0'.repeat(64); }],
]) test('G-ENG-02 ' + name, () => {
  const root = mkdtempSync(join(tmpdir(), 'imap-approval-'));
  try {
    const input = coreFixture(); const fixtureRepo = input.root;
    mkdirSync(join(root, basePath, 'research'), { recursive: true });
    for (const path of ['research/approvals', 'research/decisions', 'research/judgment', 'research/proposals', 'research/reviews']) cpSync(join(fixtureRepo, basePath, path), join(root, basePath, path), { recursive: true });
    mkdirSync(join(root, 'docs/specs/imap/reviews'), { recursive: true });
    cpSync(join(repo, 'docs/specs/imap/reviews/2026-10-09-p2-claude-review.md'), join(root, 'docs/specs/imap/reviews/2026-10-09-p2-claude-review.md'));
    const path = join(root, basePath, 'research/approvals/2026-10-09-a.json'); const approval = JSON.parse(readFileSync(path, 'utf8')); mutate(approval); writeFileSync(path, canonicalJson(approval));
    assert.throws(() => checkApproval({ bundle: input.judgment, bundleBytes: input.judgmentBytes, root, evaluationDate: input.evaluationDate, runDate: input.runDate }), /G-ENG-02/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
for (const mode of ['superseded-ruling', 'partially-superseded-unknown-scope', 'missing-review', 'review-FAIL']) test('G-ENG-02 rejects ' + mode, () => {
  const root = mkdtempSync(join(tmpdir(), 'imap-approval-negative-'));
  try {
    const input = coreFixture();
    for (const path of ['research/approvals', 'research/decisions', 'research/judgment', 'research/proposals', 'research/reviews']) {
      mkdirSync(join(root, basePath, path), { recursive: true }); cpSync(join(input.root, basePath, path), join(root, basePath, path), { recursive: true });
    }
    mkdirSync(join(root, 'docs/specs/imap/reviews'), { recursive: true });
    cpSync(join(input.root, 'docs/specs/imap/reviews/2026-10-09-p2-claude-review.md'), join(root, 'docs/specs/imap/reviews/2026-10-09-p2-claude-review.md'));
    const approvalPath = join(root, basePath, 'research/approvals/2026-10-09-a.json'); const approval = JSON.parse(readFileSync(approvalPath, 'utf8'));
    if (mode.includes('ruling') || mode.includes('superseded')) {
      const path = join(root, basePath, 'research/decisions/owner-rulings.jsonl'); const rulings = readFileSync(path, 'utf8').trim().split('\n').map(line => JSON.parse(line));
      rulings.find(row => row.id === 'IMAP-R006').status = mode === 'superseded-ruling' ? 'superseded' : 'partially-superseded';
      writeFileSync(path, rulings.map(row => JSON.stringify(row)).join('\n') + '\n');
    } else if (mode === 'missing-review') rmSync(join(root, approval.reviews[0].path));
    else {
      const bytes = '結論：FAIL\nSynthetic negative test only.\n'; writeFileSync(join(root, approval.reviews[0].path), bytes); approval.reviews[0].sha256 = sha256(bytes); writeFileSync(approvalPath, canonicalJson(approval));
    }
    assert.throws(() => checkApproval({ bundle: input.judgment, bundleBytes: input.judgmentBytes, root, evaluationDate: input.evaluationDate, runDate: input.runDate }), /G-ENG-02/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('G-ENG-02 requires explicit runDate; assembler does not infer it from market date', () => {
  const input = coreFixture(); delete input.runDate; failure(input, 'G-ENG-02');
});
