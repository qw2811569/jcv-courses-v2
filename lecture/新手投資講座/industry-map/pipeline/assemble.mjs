import { fileURLToPath } from 'node:url';
import { canonicalJson, sha256, dateValue, requireGate, GateError } from '../lib/core-data.mjs';
import { validateJudgment, validateRubric } from '../lib/judgment-validation.mjs';
import { toLegacyScoreInput } from '../lib/to-legacy-score-input.mjs';
import { computeValuation, parseDecimal, RUBRIC_V2 } from '../lib/valuation-math.mjs';
import { scoreDirections } from '../../../../frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs';
import { scoreDirections as scoreDirectionsV2 } from '../engine/score-engine-v2.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { validateMarket } from './market-ingest.mjs';
import { defaultCalendar } from './calendar.mjs';
import { checkApproval } from './approval-gate.mjs';
import { projectPacket } from '../lib/packet-projector.mjs';
import { validatePacket } from '../lib/packet-validation.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { negativeEngine, catalystLabel } from '../lib/rubric-contract.mjs';
import { selectRenewalBaseline } from './renewal-baseline.mjs';
import { validateCarriedFilings } from './filings.mjs';

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));
function exactAtLeast(exact, limit) {
  const [n, d] = exact.split('/').map(BigInt); const boundary = parseDecimal(String(limit));
  return n * boundary.d >= boundary.n * d;
}
export function expiredPaths(row, evaluationDate) {
  const paths = [];
  const walk = (value, path) => {
    if (!value || typeof value !== 'object') return;
    if (value.validUntil && evaluationDate > value.validUntil) paths.push(path);
    for (const [key, child] of Object.entries(value)) {
      if (key === 'validUntil') continue;
      if (Array.isArray(child)) child.forEach((item, index) => walk(item, `${path}.${key}[${index}]`));
      else if (child && typeof child === 'object') walk(child, path ? `${path}.${key}` : key);
    }
  };
  for (const key of ['factors', 'valuation', 'catalyst']) walk(row[key], key);
  return paths.sort();
}
export function validateScores(rows, v2 = false) {
  requireGate(rows.length > 0, 'G-ENG-01', 'engine empty');
  for (const row of rows) {
    const values = Object.values(row.breakdown);
    requireGate(values.length === 6 && Object.entries(row.breakdown).every(([key, value]) => Number.isFinite(value) && value >= (v2 && key === 'valuation' ? -20 : 0))
      && row.total === values.reduce((sum, value) => sum + value, 0) && row.total >= (v2 ? -20 : 0) && row.total <= 100, 'G-ENG-01', 'score sum/range mismatch');
  }
}
/** Pure calculation used by historical tests. It never returns an assembled envelope. */
export function calculateDirections({ judgment, rubric, market, filings, evaluationDate }) {
  dateValue(evaluationDate);
  try { validateJudgment(judgment); validateRubric(rubric); }
  catch { throw new GateError('G-ENG-01', 'judgment/rubric validation failed'); }
  requireGate(judgment.rubricVersion === rubric.version, 'G-ENG-01', 'bundle/rubric version mismatch');
  // The frozen engine is fixed. A different rubric needs a reviewed engine closure.
  requireGate(canonicalJson(rubric.factorWeights) === canonicalJson({ 轉: 20, 缺: 16, 漲: 14, 財: 10 })
    && canonicalJson(rubric.valuationBands) === canonicalJson([[10, 8], [20, 12], [30, 16], [40, 20]])
    && rubric.researchDeduction === 4 && canonicalJson(rubric.catalyst) === canonicalJson({ event: 8, dated: 6, profitLink: 6 }), 'G-ENG-01', 'rubric incompatible with frozen engine');
  const prices = Object.fromEntries(market.stocks.map(row => [row.code, String(row.close)]));
  const filingRows = new Map(filings.stocks.map(row => [row.code, row]));
  const v2 = negativeEngine(rubric.version);
  requireGate(v2 || rubric.version === '2026-09-27-legacy929', 'G-ENG-01', 'unknown engine version');
  const valuationRubric = v2 ? RUBRIC_V2 : { bands: rubric.valuationBands, researchDeduction: rubric.researchDeduction };
  let scored;
  try { scored = (v2 ? scoreDirectionsV2 : scoreDirections)(toLegacyScoreInput(judgment, prices, valuationRubric).directions, { catalystQuarter: rubric.catalystQuarter }); }
  catch { throw new GateError('G-ENG-01', 'adapter/engine exception'); }
  validateScores(scored, v2);
  const directions = scored.map(score => {
    const row = judgment.directions.find(item => item.id === score.id); const v = row.valuation;
    const input = { method: v.method === 'conditional' ? 'pe' : v.method, quality: v.quality, comparable: v.comparable, close: prices[row.representative.code] };
    if (input.method === 'pe') Object.assign(input, { eps: v.eps.value, multiple: v.multiple.value });
    if (input.method === 'pb') {
      input.bvps = v.bvps.value;
      if (v.pb.mode === 'fixed') input.pb = v.pb.value;
      else input.peer = { close: prices[v.pb.peer.code], bvps: v.pb.peerBvps.value };
    }
    const value = computeValuation(input, valuationRubric);
    requireGate(value.valuationScore === score.breakdown.valuation, 'G-ENG-01', 'exact valuation/engine discrepancy');
    const expired = expiredPaths(row, evaluationDate);
    const filing = filingRows.get(row.representative.code);
    requireGate(filing?.periodEnd, 'G-DATA-03', 'representative filing unknown', { affectedStockCodes: [row.representative.code] });
    const epsWindowStale = !!v.eps?.periodEnd && filing.periodEnd > v.eps.periodEnd;
    const seatExclusions = [...(expired.length ? ['expiredEvidence'] : []), ...(epsWindowStale ? ['epsWindowStale'] : [])];
    const rule = rubric.seatRule;
    const priority = score.total >= rule.priority.minTotal && value.upsidePct !== null
      && exactAtLeast(value.upsidePct.exact, rule.priority.minUpsidePct)
      && v.comparable === rule.priority.comparable && score.majorGaps.length <= rule.priority.maxMajorGaps
      && !rule.priority.excludeIf.some(reason => seatExclusions.includes(reason));
    const seat = priority ? 'priority' : score.total >= rule.watch.minTotal ? 'watch' : 'none';
    let headline = row.headlineTemplate;
    for (const [slot, text] of Object.entries({ upsidePct: value.upsidePct ? value.upsidePct.display + '%' : '未採用', close: prices[row.representative.code], fairValue: value.fairValue?.display ?? '未採用' })) headline = headline.replaceAll('{' + slot + '}', text);
    requireGate(!/[{}]/.test(headline), 'G-ENG-01', 'unresolved headline slot');
    const sources = [];
    for (const [scope, item] of [...Object.entries(row.factors), ['估值', v], [catalystLabel(rubric.catalystQuarter) + '催化', row.catalyst]]) {
      for (const source of item.sources) sources.push({ scope, ...source });
    }
    return { directionId: row.id, direction: row.direction, status: row.status, representative: { ...row.representative },
      close: { value: prices[row.representative.code], date: market.tradeDate }, scores: { total: score.total, rank: score.rank, breakdown: score.breakdown },
      seat, seatExclusions, valuation: { method: v.method, quality: v.quality, comparable: v.comparable, window: v.eps?.window ?? v.bvps?.periodEnd ?? null,
        fairValue: value.fairValue, upsidePct: value.upsidePct, bandPct: value.bandPct, valuationScore: value.valuationScore, thresholds: value.thresholds },
      majorGaps: score.majorGaps, factorGaps: score.factorGaps, expiry: { expired, epsWindowStale }, headline, scenarios: [], rankingSensitivity: [], diff: { reasons: [], before: null }, sources,
      ...(filing.carryForward ? { filingStatus: { label: filing.carryForward.label, periodEnd: filing.periodEnd, carryUntil: filing.carryForward.carryUntil } } : {}) };
  }).sort((a, b) => a.directionId - b.directionId);
  for (const row of directions) {
    const lower = directions.filter(item => item.scores.total < row.scores.total).sort((a, b) => b.scores.total - a.scores.total || a.directionId - b.directionId)[0];
    if (!lower) continue;
    const threshold = v2
      ? row.valuation.thresholds.find(item => item.scoreAtOrBelow === row.valuation.valuationScore && exactAtLeast(item.price.exact, row.close.value))
      : row.valuation.thresholds.find(item => item.bandPct === row.valuation.bandPct);
    const candidates = [];
    if (threshold) candidates.push({ d: threshold.scoreAtOrBelow - threshold.scoreAbove, trigger: `股價嚴格高於 ${threshold.price.display} 元（精確門檻 ${threshold.price.exact}）`, hypothetical: false });
    if (row.valuation.quality === 'anchored' && row.valuation.valuationScore > 0) candidates.push({ d: 4, trigger: '若倍數性質由 anchored 改列 research', hypothetical: true });
    for (const candidate of candidates) {
      const after = row.scores.total - candidate.d;
      if (after <= lower.scores.total) row.rankingSensitivity.push({ versusCode: lower.representative.code, trigger: candidate.trigger, hypothetical: candidate.hypothetical,
        before: row.scores.total, after, versusTotal: lower.scores.total, result: after === lower.scores.total ? 'tie' : 'behind' });
    }
  }
  return directions;
}
function tracked(row) { return { scores: row.scores, seat: row.seat, seatExclusions: row.seatExclusions, expiry: row.expiry }; }
/** Admit the provider-independent population and representative identity contract. */
export function admitDiffIdentity(current, previous) {
  requireGate(current.length === previous.length, 'G-DIFF-01', 'population changed without migration baseline');
  for (const row of current) {
    requireGate(previous.some(item => item.representative.code === row.representative.code), 'G-DIFF-01', 'baseline identity mismatch');
  }
}
export function applyDiff({ current, mechanical, previous, counterfactuals, judgmentChanged, ruleChanged }) {
  const reasonsOrder = ['price', 'judgment', 'expiry', 'new-filing', 'rule'];
  admitDiffIdentity(current, mechanical);
  admitDiffIdentity(current, previous);
  for (const row of current) {
    const lookup = group => group.find(item => item.representative.code === row.representative.code);
    const prior = lookup(previous); const mech = lookup(mechanical);
    requireGate(prior && mech, 'G-DIFF-01', 'baseline identity mismatch');
    const reasons = new Set();
    const walk = (before, after, path = '') => {
      if (canonicalJson(before) === canonicalJson(after)) return [];
      if (before && after && typeof before === 'object' && typeof after === 'object' && !Array.isArray(before) && !Array.isArray(after)) {
        return Object.keys(before).flatMap(key => walk(before[key], after[key], path ? path + '.' + key : key));
      }
      return [path];
    };
    const get = (object, path) => path.split('.').reduce((value, key) => value[key], object);
    for (const path of walk(tracked(prior), tracked(mech))) {
      const causes = Object.entries(counterfactuals).filter(([, rows]) => canonicalJson(get(tracked(lookup(rows)), path)) !== canonicalJson(get(tracked(prior), path))).map(([reason]) => reason);
      requireGate(causes.length > 0, 'G-DIFF-01', 'unattributed mechanical field: ' + path);
      for (const reason of causes) reasons.add(reason);
    }
    if (canonicalJson(tracked(mech)) !== canonicalJson(tracked(row))) {
      requireGate(judgmentChanged || ruleChanged, 'G-DIFF-01', 'unapproved judgment/rule drift');
      if (judgmentChanged) reasons.add('judgment');
      if (ruleChanged) reasons.add('rule');
    }
    row.diff = { reasons: reasonsOrder.filter(reason => reasons.has(reason)), before: { total: prior.scores.total, rank: prior.scores.rank, seat: prior.seat } };
  }
  return current;
}
export function deterministicBytes(build) {
  const first = canonicalJson(build()); const second = canonicalJson(build());
  requireGate(first === second, 'G-DET-01', 'repeated serialization differs'); return first;
}
export function validateFilings(filings, judgment, evaluationDate, evidenceRoot = null) {
  validateSnapshot('filings', filings, 'G-DATA-03');
  validateCarriedFilings(filings, judgment, evidenceRoot);
  requireGate(filings?.schema === 'imap.filings/v1' && filings.status === 'complete' && filings.observedOn >= evaluationDate, 'G-DATA-03', 'filings unavailable/unknown');
  requireGate(filings.stocks.length === judgment.directions.length && new Set(filings.stocks.map(row => row.code)).size === filings.stocks.length, 'G-DATA-03', 'filings coverage missing/duplicate');
  for (const row of filings.stocks) {
    dateValue(row.periodEnd);
    requireGate(row.periodEnd <= evaluationDate && /^https:\/\//.test(row.source?.url ?? '') && /^[0-9a-f]{64}$/.test(row.source?.rawSha256 ?? ''), 'G-DATA-03', 'filing period/source unknown', { affectedStockCodes: [row.code] });
  }
  for (const row of judgment.directions) {
    requireGate(!row.valuation.eps || !!row.valuation.eps.periodEnd, 'G-DATA-03', 'EPS periodEnd unknown; cannot evaluate filings', { affectedStockCodes: [row.representative.code] });
    if (row.valuation.eps) dateValue(row.valuation.eps.periodEnd);
  }
}
/** Fail-closed producer. baseline retains all inputs, not only displayed scores. */
export function assemble({ judgment, judgmentBytes, rubric, rubricBytes, market, filings, evaluationDate, runDate, baseline = null, calendar = defaultCalendar(), root = repositoryRoot, releaseId, scope = 'full', marketBaseline, evidenceRoot = null }) {
  dateValue(evaluationDate);
  requireGate(rubric.effectiveFrom <= evaluationDate && evaluationDate <= rubric.effectiveTo, 'G-ENG-03', 'rules outside effective window');
  requireGate(canonicalJson(JSON.parse(rubricBytes)) === canonicalJson(rubric), 'G-ENG-03', 'rubric bytes/object mismatch');
  validateMarket(market, { expectedTradeDate: evaluationDate, calendar, representativeCodes: judgment.directions.map(row => row.representative.code), criticalCodes: criticalCodes(judgment), scope, baseline: marketBaseline ?? (baseline?.scope === 'critical-early' ? baseline.fullMarket : baseline?.market) ?? null, evidenceRoot });
  validateFilings(filings, judgment, evaluationDate, evidenceRoot);
  const approval = checkApproval({ bundle: judgment, bundleBytes: judgmentBytes, rubricBytes, root, evaluationDate, runDate });
  baseline = selectRenewalBaseline({ baseline, judgmentBytes, rubric, approval, root, evidenceRoot });
  const build = () => {
    const current = calculateDirections({ judgment, rubric, market, filings, evaluationDate });
    let baselineRef = null;
    if (baseline) {
      requireGate(baseline.assembled?.schema === 'imap.assembled/v1' && baseline.judgmentBytes && baseline.rubricBytes
        && baseline.assembled.judgment.sha256 === sha256(baseline.judgmentBytes) && baseline.assembled.rubric.sha256 === sha256(baseline.rubricBytes)
        && canonicalJson(JSON.parse(baseline.judgmentBytes)) === canonicalJson(baseline.judgment)
        && canonicalJson(JSON.parse(baseline.rubricBytes)) === canonicalJson(baseline.rubric), 'G-DIFF-01', 'baseline inputs/hash missing');
      const previous = calculateDirections(baseline);
      requireGate(previous.every(row => canonicalJson(tracked(row)) === canonicalJson(tracked(baseline.assembled.directions.find(item => item.representative.code === row.representative.code)))), 'G-DIFF-01', 'baseline cannot be reproduced');
      const ruleChanged = sha256(rubricBytes) !== baseline.assembled.rubric.sha256;
      requireGate(!ruleChanged || (approval.approval.role === 'owner'
        && approval.approval.ownerRulings.some(ref => ref.id === rubric.ownerRuling && ref.scope === 'rubricVersion')
        && judgment.basedOn.sha256 === baseline.assembled.judgment.sha256
        && canonicalJson(judgment.directions) === canonicalJson(baseline.judgment.directions)), 'G-DIFF-01', 'rule revision requires owner-approved migration baseline');
      const mechanical = calculateDirections({ judgment: baseline.judgment, rubric: baseline.rubric, market, filings, evaluationDate });
      const counterfactuals = {
        price: calculateDirections({ ...baseline, market }),
        expiry: calculateDirections({ ...baseline, evaluationDate }),
        'new-filing': calculateDirections({ ...baseline, filings }),
      };
      applyDiff({ current, mechanical, previous, counterfactuals, judgmentChanged: !ruleChanged && sha256(judgmentBytes) !== baseline.assembled.judgment.sha256, ruleChanged });
      baselineRef = { releaseId: baseline.releaseId, marketTradeDate: baseline.market.tradeDate, judgmentSha256: baseline.assembled.judgment.sha256, rubricVersion: baseline.rubric.version };
    }
    return { schema: 'imap.assembled/v1', marketTradeDate: market.tradeDate, evaluationDate,
      judgment: { bundleId: judgment.bundleId, sha256: approval.bundleSha256, approvedAt: approval.approvedAt }, rubric: { version: rubric.version, sha256: sha256(rubricBytes) }, baseline: baselineRef,
      coverage: { directions: current.length, repriced: current.length, notRepriced: [] }, directions: current };
  };
  const bytes = deterministicBytes(build);
  const assembled = JSON.parse(bytes);
  validateSnapshot('assembled', assembled, 'G-ENG-01');
  const packetReleaseId = releaseId ?? `${market.tradeDate.replaceAll('-', '')}-0000-${sha256(bytes).slice(0, 8)}`;
  const packet = projectPacket(assembled, { releaseId: packetReleaseId }); validatePacket(packet.packet);
  const second = projectPacket(JSON.parse(deterministicBytes(build)), { releaseId: packetReleaseId }); validatePacket(second.packet);
  requireGate(packet.bytes === second.bytes && packet.sha256 === second.sha256, 'G-DET-01', 'packet projection nondeterministic');
  return { assembled, bytes, sha256: sha256(bytes), packet, gates: ['G-CAL-01', 'G-DATA-01', 'G-DATA-02', 'G-DATA-03', 'G-DATA-04', 'G-DATA-05', 'G-ENG-01', 'G-ENG-02', 'G-ENG-03', 'G-DET-01', ...(baseline ? ['G-DIFF-01'] : [])] };
}
export function tryAssemble(input) {
  try { return { status: 'PASS', ...assemble(input) }; }
  catch (error) { return { status: 'STOP', reasonCode: error instanceof GateError ? error.code : 'G-ENG-01' }; }
}
