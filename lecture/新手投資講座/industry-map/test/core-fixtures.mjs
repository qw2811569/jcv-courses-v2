import { readFileSync, mkdtempSync, mkdirSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJson, sha256, weekdayLabel, offsetDate } from '../lib/core-data.mjs';
import { defaultCalendar, isTradeDate } from '../pipeline/calendar.mjs';
import { criticalCodes } from '../pipeline/critical-codes.mjs';
import { anchorCodes, universeHash } from '../pipeline/market-ingest.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const imapPath = 'lecture/新手投資講座/industry-map';
let testApprovalRoot;
function syntheticApproval(judgment, bytes) {
  if (testApprovalRoot) return testApprovalRoot;
  testApprovalRoot = mkdtempSync(join(tmpdir(), 'imap-synthetic-'));
  process.once('exit', () => rmSync(testApprovalRoot, { recursive: true, force: true }));
  for (const path of ['research/approvals', 'research/decisions', 'research/judgment', 'research/proposals', 'research/reviews']) {
    const target = join(testApprovalRoot, imapPath, path); mkdirSync(target, { recursive: true });
    cpSync(join(repo, imapPath, path), target, { recursive: true });
  }
  mkdirSync(join(testApprovalRoot, 'docs/specs/imap/reviews'), { recursive: true });
  cpSync(join(repo, 'docs/specs/imap/reviews/2026-10-09-p2-claude-review.md'), join(testApprovalRoot, 'docs/specs/imap/reviews/2026-10-09-p2-claude-review.md'));
  const approvalPath = join(testApprovalRoot, imapPath, 'research/approvals/2026-10-09-a.json');
  const approval = JSON.parse(readFileSync(approvalPath, 'utf8'));
  const changes = judgment.directions.filter(row => row.valuation.eps).map(row => ({ schema: 'imap.proposal/v1', id: 'SYNTHETIC-EPS-' + row.representative.code,
    field: `directions[code=${row.representative.code}].valuation.eps.periodEnd`, from: null, to: '2026-06-30', requiredRole: 'claude', author: 'codex', status: 'adopted' }));
  const proposalPath = imapPath + '/research/proposals/synthetic-test-only.json'; const proposalBytes = canonicalJson({ schema: 'imap.proposal/v1', changes });
  writeFileSync(join(testApprovalRoot, proposalPath), proposalBytes);
  const reviewPath = imapPath + '/research/reviews/synthetic-test-only.md'; const reviewBytes = '結論：PASS\nSynthetic testing fixture only; no actual Claude review or market evidence.\n';
  writeFileSync(join(testApprovalRoot, reviewPath), reviewBytes);
  approval.bundleSha256 = sha256(bytes); approval.scope.push(...changes.map(row => row.field)); approval.proposalIds.push(...changes.map(row => row.id));
  approval.proposals.push({ path: proposalPath, sha256: sha256(proposalBytes) });
  approval.reviews.push({ path: reviewPath, sha256: sha256(reviewBytes), role: 'claude', scope: changes.map(row => row.field) });
  writeFileSync(approvalPath, canonicalJson(approval));
  return testApprovalRoot;
}
/** Synthetic market rows for failure-injection tests. Never used as live evidence. */
export function coreFixture(tradeDate = '2026-10-12') {
  const judgment = JSON.parse(read('research/judgment/2026-10-09-a.json'));
  // Explicitly synthetic dates, proposed/approved only inside the temp test root.
  for (const row of judgment.directions) if (row.valuation.eps) row.valuation.eps.periodEnd = '2026-06-30';
  const judgmentBytes = canonicalJson(judgment); const root = syntheticApproval(judgment, judgmentBytes);
  const rubricBytes = read('research/rubric/2026-09-27-legacy929.json'); const rubric = JSON.parse(rubricBytes);
  const prices = JSON.parse(read('test/fixtures/legacy-929-prices-0918.json')); const calendar = defaultCalendar();
  const start = {}; let date = tradeDate; let count = 0;
  while (count < 60) { date = offsetDate(date, -1); if (isTradeDate(date, calendar)) { count++; if ([5, 20, 60].includes(count)) start[count] = date; } }
  const stocks = [...judgment.directions.map(row => row.representative), { code: '2882', name: 'fixture peer' },
    ...Array.from({ length: 25 }, (_, i) => ({ code: String(9000 + i), name: 'synthetic sample' }))]
    .map((row, index) => ({ ...row, market: index % 2 ? 'TPEx' : 'TWSE', industryCode: 'fixture', industry: 'synthetic',
      close: prices[row.code] ?? '100', date: tradeDate, dateLabel: weekdayLabel(tradeDate), dailyChangePct: 0,
      windows: Object.fromEntries([5, 20, 60].map(w => [w, { start: start[w], startLabel: weekdayLabel(start[w]), end: tradeDate, endLabel: weekdayLabel(tradeDate), priceReturnPct: 0, totalReturnPct: 0, totalReturnBasis: 'provider-adjusted', ownBenchmark: index % 2 ? 'TPEx' : 'TWSE' }])) })).sort((a, b) => a.code.localeCompare(b.code));
  const representativeCodes = judgment.directions.map(row => row.representative.code); const anchors = anchorCodes(stocks, representativeCodes, tradeDate, criticalCodes(judgment));
  const market = { schema: 'imap.market/v1', tradeDate, tradeDateLabel: weekdayLabel(tradeDate), calendarSha256: sha256(canonicalJson(calendar)),
    source: { provider: 'synthetic-test-only', status: 'complete', rawSha256: {} }, stocks,
    universe: { sha256: universeHash(stocks), n: stocks.length, listed: stocks.filter(row => row.market === 'TWSE').length, otc: stocks.filter(row => row.market === 'TPEx').length, added: [], removed: [], suspended: [] },
    benchmarks: Object.fromEntries(['TWSE', 'TPEx'].map(m => [m, Object.fromEntries([5, 20, 60].map(w => [w, { start: start[w], startLabel: weekdayLabel(start[w]), end: tradeDate, endLabel: weekdayLabel(tradeDate), priceReturnPct: 0, totalReturnPct: 0, totalReturnBasis: 'official-total-return-index' }]))])),
    anchors: { seed: anchors.seed, checked: anchors.codes.map(code => { const row = stocks.find(item => item.code === code); return { code, date: tradeDate, dateLabel: weekdayLabel(tradeDate), provider: row.market.toLowerCase(), close: row.close, officialClose: row.close, match: true }; }) }, events: [] };
  const filings = { schema: 'imap.filings/v1', status: 'complete', observedOn: tradeDate, stocks: judgment.directions.map(row => ({ code: row.representative.code, periodEnd: '2026-06-30', source: { url: 'https://openapi.twse.com.tw/v1/opendata/t187ap06_L_ci', rawSha256: 'a'.repeat(64) } })) };
  return { judgment, judgmentBytes, rubric, rubricBytes, market, filings, calendar, evaluationDate: tradeDate, runDate: tradeDate, baseline: null, root };
}
