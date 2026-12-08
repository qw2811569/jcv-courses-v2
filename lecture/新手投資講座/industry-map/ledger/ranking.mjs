import { canonicalJson, sha256, offsetDate } from '../lib/core-data.mjs';
import { isTradeDate } from '../pipeline/calendar.mjs';
import { parseDecimal } from '../lib/valuation-math.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { appendRecord } from './store.mjs';
import { makeRule } from './rules.mjs';
const hash = value => sha256(canonicalJson(value));
export const rankingParameters = Object.freeze({ horizonSessions: 20, benchmarkPolicy: 'own-market', returnBasis: 'provider-adjusted-vs-official-total-return-index' });
export function approvedRanking(config, now) {
  if (config.enableA !== true) return null;
  try {
    if (sha256(config.aApprovalBytes) !== config.aApprovalSha256) return null;
    const approval = JSON.parse(config.aApprovalBytes);
    if (approval.schema !== 'imap.measurement-approval/v1' || approval.role !== 'owner' || approval.status !== 'adopted'
        || approval.ruleSha256 !== makeRule('A', rankingParameters).sha256 || !Number.isFinite(Date.parse(approval.decidedAt))
        || Date.parse(approval.decidedAt) > Date.parse(now) || typeof approval.allowRepeat !== 'boolean') return null;
    return approval;
  } catch { return null; }
}
export async function registerRanking({ ledgerRoot, adoption, snapshot, source, now, asOfDate, config, existing }) {
  const approval = approvedRanking(config, now); if (!approval) return [];
  await appendRecord(ledgerRoot, 'measurement', { sha256: config.aApprovalSha256, bytes: config.aApprovalBytes });
  const calendar = snapshot.input.calendar;
  const next = start => {
    let date = start;
    for (let i = 0; i < 40; i++) { date = offsetDate(date, 1); if (isTradeDate(date, calendar)) return date; }
    throw new Error('calendar_unavailable');
  };
  const registrationDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
  const baselineDate = next(registrationDate); let targetDate = baselineDate;
  for (let i = 0; i < 20; i++) targetDate = next(targetDate);
  const rule = makeRule('A', rankingParameters), coverage = [];
  for (const row of snapshot.input.judgment.directions) {
    const stock = snapshot.input.market.stocks.find(item => item.code === row.representative.code);
    if (!stock) continue;
    const subject = { directionId: row.id, code: row.representative.code, factor: null };
    const semantic = { factors: row.factors, catalyst: row.catalyst, valuation: row.valuation, rubric: source.rubricSha256, representative: row.representative, members: row.members, market: stock.market };
    const claimKey = hash(['A', subject, 'forecast', rule.sha256, null, semantic]);
    const candidates = existing.filter(item => item.value.claimKey === claimKey);
    const prior = candidates.find(item => item.value.window.targetDate >= registrationDate);
    let prediction = prior?.value;
    if (!prediction && (!candidates.length || approval.allowRepeat)) {
      const window = { baselineDate, targetDate, dueAt: targetDate + 'T14:00:00+08:00', settleBy: next(targetDate) + 'T19:30:00+08:00', periodStart: null, periodEnd: null, horizonSessions: 20, calendarSha256: hash(calendar) };
      prediction = { schema: 'imap.prediction/v1', id: hash([claimKey, baselineDate, targetDate, config.aApprovalSha256]), createdAt: now, registeredAt: now,
        source, measurementApprovalSha256: config.aApprovalSha256, purpose: 'forecast', family: 'A', subject, window,
        dataSelector: { snapshotSchema: 'imap.market/v1', metric: 'relativeTotalReturnPct', benchmark: stock.market, basis: rankingParameters.returnBasis }, rule, confidence: null,
        cohortKey: source.bundleSha256, independenceKey: hash([claimKey, baselineDate, targetDate]), backfill: 'none',
        evaluationRole: snapshot.assembled.directions.find(d => d.directionId === row.id).seat === 'priority' ? 'primary' : 'comparison', claimKey,
        clusterKey: hash(['A', rule.sha256, 20, rankingParameters.returnBasis, baselineDate, targetDate]) };
      if (Date.parse(now) >= Date.parse(baselineDate + 'T09:00:00+08:00')) throw new Error('registration after baseline');
      validateSnapshot('prediction', prediction, 'unsupported_rule');
      await appendRecord(ledgerRoot, 'prediction', prediction); existing.push({ value: prediction });
    }
    if (prediction) {
      await appendRecord(ledgerRoot, 'adoption-link', { schema: 'imap.adoption-link/v1', predictionId: prediction.id, adoptionSha256: hash(adoption), source });
      coverage.push({ directionId: row.id, family: 'A', field: 'scores.rank', status: 'registered', predictionId: prediction.id });
    }
  }
  return coverage;
}
export function measureRanking(p, snapshot) {
  const stock = snapshot.input.market.stocks.find(row => row.code === p.subject.code);
  if (!stock || stock.market !== p.dataSelector.benchmark) throw new Error('identity_change');
  const value = stock.windows?.[20], benchmark = snapshot.input.market.benchmarks?.[p.dataSelector.benchmark]?.[20];
  if (!value || !benchmark || value.start !== p.window.baselineDate || benchmark.start !== p.window.baselineDate
      || value.end !== p.window.targetDate || benchmark.end !== p.window.targetDate) throw new Error('incomplete_window');
  if (value.ownBenchmark !== p.dataSelector.benchmark || value.totalReturnBasis !== 'provider-adjusted' || benchmark.totalReturnBasis !== 'official-total-return-index') throw new Error('missing_metric');
  if (![value.totalReturnPct, benchmark.totalReturnPct].every(x => x !== null && x !== undefined && Number.isFinite(Number(x)))) throw new Error('missing_metric');
  const a = parseDecimal(String(value.totalReturnPct)), b = parseDecimal(String(benchmark.totalReturnPct));
  return { result: a.n * b.d > b.n * a.d ? 'hit' : 'miss', value: canonicalJson({ stock: String(value.totalReturnPct), benchmark: String(benchmark.totalReturnPct), stockBasis: value.totalReturnBasis, benchmarkBasis: benchmark.totalReturnBasis }) };
}
export function rankingAccuracy(predictions, results, config) {
  if (!config.enableA) return { status: '尚無樣本', n: 0, value: null, aEnabled: false, reason: 'disabled' };
  const eligible = predictions.filter(p => p.family === 'A' && p.backfill === 'none');
  const groups = new Map();
  for (const p of eligible) { const group = groups.get(p.clusterKey) ?? []; group.push(p); groups.set(p.clusterKey, group); }
  const candidates = [];
  for (const group of groups.values()) {
    // Last pre-baseline revision per direction, never choose by outcome.
    const chosen = [...new Set(group.map(p => p.subject.directionId))].map(id => group.filter(p => p.subject.directionId === id).sort((a, b) => Date.parse(a.registeredAt) - Date.parse(b.registeredAt) || a.id.localeCompare(b.id)).at(-1)).filter(p => p.evaluationRole === 'primary');
    if (!chosen.length) continue;
    const settlements = chosen.map(p => results.find(r => r.predictionId === p.id && r.result !== null));
    if (settlements.some(r => !r || !['hit', 'miss'].includes(r.result))) continue;
    candidates.push({ ...group[0].window, cluster: group[0].clusterKey, value: settlements.filter(r => r.result === 'hit').length / settlements.length });
  }
  candidates.sort((a, b) => a.targetDate.localeCompare(b.targetDate) || a.baselineDate.localeCompare(b.baselineDate) || a.cluster.localeCompare(b.cluster));
  const kept = []; for (const c of candidates) if (!kept.length || c.baselineDate > kept.at(-1).targetDate) kept.push(c);
  return { status: kept.length ? kept.length < 10 ? '樣本不足，不下結論' : '描述性對照' : '尚無樣本', n: kept.length,
    value: kept.length < 10 ? null : kept.reduce((sum, c) => sum + c.value, 0) / kept.length, aEnabled: true, reason: kept.length ? null : 'missing_contract_or_data' };
}
