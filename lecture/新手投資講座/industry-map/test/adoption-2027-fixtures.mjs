import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { coreFixture } from './core-fixtures.mjs';
import { calculateDirections } from '../pipeline/assemble.mjs';
import { renderPageV2 } from '../render/page-v2.mjs';
import { renderPageV3 } from '../render/page-v3.mjs';
import { renderCandidatePage } from '../render/candidate-page.mjs';
import { marketSummary } from '../render/market-summary.mjs';
import { prepareAdoption, rebaseBaseline } from '../../../../scripts/imap/adoption-chain-2027.mjs';
import { defaultCalendar, isTradeDate } from '../pipeline/calendar.mjs';
import { offsetDate, weekdayLabel } from '../lib/core-data.mjs';
import { anchorCodes } from '../pipeline/market-ingest.mjs';
import { criticalCodes } from '../pipeline/critical-codes.mjs';
import { REVIEW_START, REVIEW_END } from '../pipeline/renewal-admission.mjs';
import { renewalOwnerBinding } from '../lib/renewal-owner-binding.mjs';

export const imap = 'lecture/新手投資講座/industry-map';
export const readImap = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
export const candidateRubricBytes = () => readImap('test/fixtures/2027-adoption/CANDIDATE-rubric.json');

// Fixed existing inputs. The golden was recorded before any engine/render edits.
export function legacyOutputs() {
  return Object.fromEntries(['2026-09-27-legacy929', '2026-10-09-negval'].map(version => {
    const input = coreFixture();
    input.rubricBytes = readImap(`research/rubric/${version}.json`);
    input.rubric = JSON.parse(input.rubricBytes);
    input.judgment.rubricVersion = version;
    input.judgmentBytes = canonicalJson(input.judgment);
    const rows = calculateDirections(input);
    const assembled = { schema: 'imap.assembled/v1', marketTradeDate: input.evaluationDate, evaluationDate: input.evaluationDate,
      judgment: { bundleId: input.judgment.bundleId, sha256: sha256(input.judgmentBytes), approvedAt: '2026-10-09' },
      rubric: { version, sha256: sha256(input.rubricBytes) }, baseline: null,
      coverage: { directions: rows.length, repriced: rows.length, notRepriced: [] }, directions: rows };
    const options = { releaseId: '20261012-0000-12345678', rubric: input.rubric, rubricBytes: input.rubricBytes, marketSummary: marketSummary(input.market), fullMarketTradeDate: input.evaluationDate };
    return [version, { directions: canonicalJson(rows), pageV2: renderPageV2(assembled, options), pageV3: renderPageV3(assembled, options), candidatePage: renderCandidatePage(assembled, options) }];
  }));
}

/** Temporary assumed-signature scenario only; never produces formal adoption. */
export function candidateChain(t, { signed = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'imap-CANDIDATE-2027-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repository = fileURLToPath(new URL('../../../../', import.meta.url));
  cpSync(resolve(repository, imap, 'research'), resolve(root, imap, 'research'), { recursive: true });
  cpSync(resolve(repository, 'docs/specs/imap/reviews'), resolve(root, 'docs/specs/imap/reviews'), { recursive: true });
  const prefix = 'docs/specs/imap/proposals/2027-adoption';
  mkdirSync(resolve(root, prefix), { recursive: true });
  const save = (name, bytes) => { const path = prefix + '/' + name; writeFileSync(resolve(root, path), bytes); return path; };
  const rubricBytes = candidateRubricBytes(); const rubricPath = save('CANDIDATE-rubric.json', rubricBytes);
  const priorBytes = readImap('research/judgment/2026-10-09-c.json'); const previous = JSON.parse(priorBytes);
  const historical = coreFixture();
  const baseInput = { market: historical.market, filings: historical.filings, evaluationDate: historical.evaluationDate, runDate: historical.runDate, releaseId: '20261012-0000-12345678' };
  const baseline = rebaseBaseline(baseInput, priorBytes, readImap('research/rubric/2026-10-09-negval.json'));
  const baselinePath = save('CANDIDATE-historical-baseline.json', canonicalJson(baseline));
  const source = JSON.parse(readImap('test/fixtures/2027-adoption/CANDIDATE-judgment.json'));
  const judgmentPath = save('CANDIDATE-input-judgment.json', canonicalJson(source));
  const calendarProposalPath = save('CANDIDATE-calendar-proposal.json', readFileSync(resolve(repository, 'docs/specs/imap/proposals/2027-calendar/2027.json'), 'utf8'));
  const out = prefix + '/prepared';
  const manifest = prepareAdoption({ root, rubricPath, judgmentPath, calendarProposalPath, baselinePath, out });
  const load = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
  const write = (path, object) => writeFileSync(resolve(root, path), canonicalJson(object));
  const refs = {};
  if (signed) {
    // Assumed owner record is confined to this new OS test root. It explicitly
    // states that the text is not the owner's words and has no real authority.
    const decision = { id: 'PENDING_OWNER_RULING', date: '2027-01-04', status: 'current', owner_words_verbatim: true, renewalAdoptions: [],
      owner_words: 'CANDIDATE TEST ASSUMPTION ONLY；假設已簽，這不是本人原話。', evidence: 'CANDIDATE TEST ONLY, NOT A REAL APPROVAL' };
    for (const stage of manifest.stages) {
      const approval = load(stage.approval.path); const proposal = load(stage.proposal.path);
      for (const p of proposal.changes) { p.status = 'adopted'; p.author = 'candidate-research-author'; }
      write(stage.proposal.path, proposal); approval.proposals[0].sha256 = sha256(canonicalJson(proposal));
      for (const review of approval.reviews) {
        const request = load(out + '/' + stage.stage + '-' + review.role + '-request.json');
        const binding = { ...request.binding, reviewer: 'independent-' + review.role + '-test-assumption', proposal: approval.proposals[0] };
        // A test assumption, never emitted by the adoption tool or used as a
        // genuine independent review. Tests exercise the exact binding bytes.
        const bytes = '# CANDIDATE 測試假設，非正式審查\n\n結論：PASS\n\n只在假設已簽的離線測試中有效，不代表任何模型完成研究審查。\n' + REVIEW_START + canonicalJson(binding).trimEnd() + REVIEW_END + '\n';
        writeFileSync(resolve(root, review.path), bytes); review.sha256 = sha256(bytes);
      }
      approval.status = 'adopted'; approval.decidedAt = '2027-01-04';
      approval.ownerRulings = [...new Set(['rubricVersion', 'renewalBaseline', ...proposal.changes.filter(p => p.requiredRole === 'owner').map(p => p.field)])].map(scope => ({ id: decision.id, scope }));
      const path = imap + '/research/approvals/CANDIDATE-' + stage.stage + '.json';
      write(path, approval); refs[stage.stage] = path;
      decision.renewalAdoptions.push(renewalOwnerBinding(approval));
    }
    writeFileSync(resolve(root, imap, 'research/decisions/owner-rulings.jsonl'), readFileSync(resolve(root, imap, 'research/decisions/owner-rulings.jsonl'), 'utf8').trimEnd() + '\n' + JSON.stringify(decision) + '\n');
  }
  const input = coreFixture();
  const date = '2027-01-04'; const calendar = { schema: 'imap.calendar-set/v1', calendars: [defaultCalendar(), JSON.parse(readImap('test/fixtures/calendar/synthetic-2027.json'))] };
  const market = input.market; market.tradeDate = date; market.tradeDateLabel = weekdayLabel(date); market.calendarSha256 = sha256(canonicalJson(calendar));
  const start = {}; let cursor = date; let n = 0;
  while (n < 60) { cursor = offsetDate(cursor, -1); if (isTradeDate(cursor, calendar)) { n++; if ([5, 20, 60].includes(n)) start[n] = cursor; } }
  const windows = object => { for (const [w, row] of Object.entries(object)) Object.assign(row, { start: start[w], startLabel: weekdayLabel(start[w]), end: date, endLabel: weekdayLabel(date) }); };
  for (const row of market.stocks) { row.date = date; row.dateLabel = weekdayLabel(date); windows(row.windows); }
  Object.values(market.benchmarks).forEach(windows);
  const anchors = anchorCodes(market.stocks, source.directions.map(row => row.representative.code), date, criticalCodes(source));
  market.anchors = { seed: anchors.seed, checked: anchors.codes.map(code => { const row = market.stocks.find(s => s.code === code); return { code, date, dateLabel: weekdayLabel(date), provider: row.market.toLowerCase(), close: row.close, officialClose: row.close, match: true }; }) };
  const filings = { ...input.filings, observedOn: date, stocks: input.filings.stocks.map(row => ({ ...row, periodEnd: '2026-09-30' })) };
  const inputs = Object.fromEntries(manifest.stages.map(stage => {
    const judgmentBytes = readFileSync(resolve(root, stage.bundle.path), 'utf8');
    return [stage.stage, { judgment: JSON.parse(judgmentBytes), judgmentBytes, rubric: JSON.parse(rubricBytes), rubricBytes,
      market, filings, calendar, evaluationDate: date, runDate: date, root, baseline: load(stage.baseline.path) }];
  }));
  return { root, manifest, inputs, refs, out, load, write };
}
