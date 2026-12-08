// U2 offline only. No fetch, writer, selection or runtime activation.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { ContractError, canonicalJson, canonicalSha256, sha256, parseJson, readRef, readPool, readPolicy } from './contracts.mjs';
import { FILINGS_SOURCES } from '../../industry-map/pipeline/filings.mjs';
import { candidateCarry, filingObservationEligibility } from './carry-adapter.mjs';

export const CANDIDATE_FILINGS_VERSION = 1;
const need = (ok, code, detail) => { if (!ok) throw new ContractError(code, detail); };
const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const timestamp = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s) && date(s.slice(0, 10)) && Number.isFinite(Date.parse(s));
const day = s => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(s));
const end = s => Date.parse(date(s) ? `${s}T23:59:59.999+08:00` : s);
const latest = values => values.filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? null;
const ajv = new Ajv2020({ strict: true, allErrors: true });
ajv.addFormat('date', date); ajv.addFormat('date-time', timestamp);
const schema = JSON.parse(readFileSync(new URL('../schema/rotation-candidate-filings-v1.schema.json', import.meta.url)));
const validate = ajv.compile(schema);

function alias(row, a, b) {
  const values = [row[a], row[b]].filter(v => v !== undefined && v !== null).map(String);
  if (!values.length || new Set(values).size !== 1) throw Error('conflicting/missing field');
  return values[0];
}
function rowSourceDate(row) {
  const text = alias(row, '出表日期', 'Date');
  if (!/^\d{7}$/.test(text)) throw Error('date');
  const value = `${Number(text.slice(0, 3)) + 1911}-${text.slice(3, 5)}-${text.slice(5)}`;
  if (!date(value)) throw Error('date');
  return value;
}
function record(row, source, index, observedOn, cutoffAt) {
  const base = { url: source.url, rawSha256: source.rawRef.sha256, rowIndex: index,
    market: source.market, periodEnd: null, period: null, dataDate: null, availableAt: source.fetchedAt,
    reasonCode: null, detailCode: null };
  try {
    alias(row, '公司代號', 'SecuritiesCompanyCode');
    const yearText = alias(row, '年度', 'Year'), quarterText = alias(row, '季別', 'Season');
    if (!/^\d{3}$/.test(yearText) || !/^[1-4]$/.test(quarterText)) throw Error('period');
    const year = Number(yearText) + 1911, quarter = Number(quarterText);
    if (year < 2000) throw Error('period');
    base.periodEnd = `${year}-${['03-31', '06-30', '09-30', '12-31'][quarter - 1]}`;
    base.period = `${year}Q${quarter}`;
  } catch { return { ...base, reasonCode: 'G-DATA-03', detailCode: 'FILINGS_ROW_CONTRADICTORY' }; }
  try { base.dataDate = rowSourceDate(row); }
  catch { return { ...base, dataDate: null, reasonCode: 'G-DATA-01', detailCode: 'FILINGS_SOURCE_DATE_INVALID' }; }
  if (base.periodEnd > base.dataDate || base.dataDate > observedOn || base.dataDate > day(source.fetchedAt) || base.dataDate > day(cutoffAt))
    return { ...base, reasonCode: 'G-DATA-01', detailCode: 'FILINGS_SOURCE_DATE_CONTRADICTORY' };
  if (base.dataDate < observedOn.slice(0, 7) + '-01' || day(source.fetchedAt) < observedOn.slice(0, 7) + '-01')
    return { ...base, reasonCode: 'G-DATA-01', detailCode: 'FILINGS_SOURCE_STALE' };
  return base;
}

function pointer(value, path) {
  if (path === '') return value;
  return path.slice(1).split('/').reduce((v, key) => v?.[key.replace(/~1/g, '/').replace(/~0/g, '~')], value);
}

/** Inspect the reviewed per-stock slice, never financial fields from official rows.
 * The synthetic normalized slice has directionId/code/market/periodEnd/valuation;
 * U4 must admit real research before runtime integration.
 */
function researchStatus(candidate, directionId, { root, observedOn, cutoffAt, filing }) {
  const r = candidate.research, v = candidate.validity, cutoff = Date.parse(cutoffAt);
  const fail = (detailCode, status = 'stale', reasonCode = 'G-DATA-03') => ({ valid: false, status, reasonCode, detailCode, epsPeriodEnd: null });
  if (r.status !== 'complete' || candidate.ownerPoolRuling.status !== 'approved' || !r.approvedAt || !r.effectiveFrom)
    return fail('FILINGS_RESEARCH_NOT_ADOPTED');
  if ([r.availableAt, r.approvedAt, r.effectiveFrom, v.availableAt].some(at => Date.parse(at) > cutoff)
    || v.validFrom > observedOn || cutoff > end(v.validUntil)
    || [r.invalidatedAt, v.invalidatedAt].some(at => at && Date.parse(at) <= cutoff)
    || r.fieldEvidence.some(e => Date.parse(e.sourceAvailableAt) > cutoff || Date.parse(e.validFrom) > cutoff
      || cutoff > end(e.validUntil) || (e.invalidatedAt && Date.parse(e.invalidatedAt) <= cutoff)))
    return fail('FILINGS_RESEARCH_STALE', 'stale', 'G-DATA-01');
  const artifact = parseJson(readRef(r.locator.artifactRef, { root }));
  const slice = pointer(artifact, r.locator.jsonPointer);
  if (r.locator.artifactRef.sha256 !== candidate.researchSliceRef.sha256 || r.researchVersionSha !== candidate.researchSliceRef.sha256
    || !slice || slice.directionId !== directionId || slice.code !== candidate.code || slice.market !== candidate.market
    || slice.periodEnd !== v.periodEnd || !slice.factors || !slice.valuation || typeof slice.valuation !== 'object'
    || Array.isArray(slice.valuation) || !slice.catalyst)
    return fail('FILINGS_RESEARCH_IDENTITY', 'ambiguous');
  const eps = slice.valuation.eps, hasEps = Object.hasOwn(slice.valuation, 'eps');
  if (hasEps && (!eps || typeof eps !== 'object' || Array.isArray(eps) || !date(eps.periodEnd) || eps.periodEnd > slice.periodEnd))
    return fail('FILINGS_EPS_WINDOW_INVALID', 'ambiguous');
  if ((hasEps && eps.periodEnd < v.periodEnd) || (filing && filing.periodEnd !== v.periodEnd))
    return fail('FILINGS_EPS_OR_PERIOD_STALE');
  return { valid: true, status: null, reasonCode: null, detailCode: null, epsPeriodEnd: eps?.periodEnd ?? null };
}

/** All source refs are reopened and hashed before classifying any stock.
 * Raw bytes, rather than a caller-supplied parsed `data`, are the evidence.
 */
export function candidateFilingsFromSources({ root, poolRef, sources, observedOn, cutoffAt }) {
  need(date(observedOn) && timestamp(cutoffAt) && day(cutoffAt) === observedOn, 'G-DATA-01', 'filings observation/cutoff invalid');
  const pool = readPool(poolRef, { root }).value;
  need(Array.isArray(sources) && sources.length === FILINGS_SOURCES.length, 'G-DATA-03', 'filings market coverage unknown');
  const documents = FILINGS_SOURCES.map(expected => {
    const matches = sources.filter(s => s.url === expected.url);
    need(matches.length === 1, 'G-DATA-03', 'filings source missing/duplicate');
    const source = matches[0];
    need(source.market === expected.market && timestamp(source.fetchedAt) && Date.parse(source.fetchedAt) <= Date.parse(cutoffAt), 'G-DATA-01', 'filings source market/time invalid');
    let data;
    try { data = parseJson(readRef(source.rawRef, { root })); }
    catch { throw new ContractError('G-DATA-03', 'filings source SHA/JSON unverifiable'); }
    need(Array.isArray(data) && data.length > 0, 'G-DATA-03', 'filings source missing/empty');
    for (const row of data) need(row && typeof row === 'object' && !Array.isArray(row)
      && [row['公司代號'], row.SecuritiesCompanyCode].some(code => /^\d{4}$/.test(String(code))), 'G-DATA-03', 'filings unlocatable row');
    // A new fetch cannot freshen an entirely old document. Current content needs
    // a valid current-month output date; locatable old/bad rows remain per stock.
    const contentDates = data.flatMap(row => {
      try { const value = rowSourceDate(row); return value <= observedOn && value <= day(source.fetchedAt) && value <= day(cutoffAt) ? [value] : []; }
      catch { return []; }
    }).sort();
    return { source: { url: source.url, market: source.market, rawRef: source.rawRef,
      fetchedAt: source.fetchedAt, dataDate: contentDates.at(-1) ?? null }, data };
  });
  const candidates = pool.directions.flatMap(d => d.candidates.map(c => {
    const evidence = documents.flatMap(({ source, data }) => data.flatMap((row, index) =>
      [row['公司代號'], row.SecuritiesCompanyCode].map(String).includes(c.code) ? [record(row, source, index, observedOn, cutoffAt)] : []));
    let status = 'available', reasonCode = null, detailCode = 'FILINGS_UNIQUE', message = '唯一財報列，期別與已審研究有效';
    const filing = evidence.length === 1 ? evidence[0] : null;
    const relevantDocuments = documents.filter(({ source }) => source.market === c.market);
    const relevantSources = relevantDocuments.map(({ source }) => source.fetchedAt);
    const research = researchStatus(c, d.directionId, { root, observedOn, cutoffAt, filing });
    if (evidence.length > 1 || (filing && filing.market !== c.market)) { status = 'ambiguous'; reasonCode = 'G-DATA-03'; detailCode = 'FILINGS_MULTIPLE_OR_MARKET_CONFLICT'; message = '財報列重複或市場矛盾'; }
    else if (filing?.detailCode && filing.detailCode !== 'FILINGS_SOURCE_STALE') {
      status = 'ambiguous'; reasonCode = filing.reasonCode; detailCode = filing.detailCode; message = '財報列可定位但欄位矛盾';
    }
    else if (relevantDocuments.some(({ source }) => day(source.fetchedAt) < observedOn.slice(0, 7) + '-01'
      || source.dataDate === null || source.dataDate < observedOn.slice(0, 7) + '-01')) {
      status = 'stale'; reasonCode = 'G-DATA-01'; detailCode = 'FILINGS_SOURCE_STALE'; message = '來源過舊，不能判定當期是否缺列';
    }
    else if (evidence.length === 0) { status = 'absent'; reasonCode = 'G-DATA-03'; detailCode = 'FILINGS_ABSENT'; message = '官方資料集未列'; }
    else if (filing.detailCode) { status = filing.detailCode === 'FILINGS_SOURCE_STALE' ? 'stale' : 'ambiguous'; reasonCode = filing.reasonCode; detailCode = filing.detailCode; message = status === 'stale' ? '財報來源過舊' : '財報列可定位但欄位矛盾'; }
    else if (!research.valid) { ({ status, reasonCode, detailCode } = research); message = '該股研究或 EPS 窗口不可採用'; }
    const carried = candidateCarry(); // Q7=B: U4 must admit the independent carry-binding first.
    return { directionId: d.directionId, code: c.code, market: c.market, status, reasonCode, detailCode, message,
      rawSha256s: [...new Set((evidence.length ? evidence : documents.filter(x => x.source.market === c.market).map(x => ({ rawSha256: x.source.rawRef.sha256 }))).map(e => e.rawSha256))].sort(),
      dataDate: filing?.dataDate ?? null, availableAt: latest([...relevantSources, ...evidence.map(e => e.availableAt),
        c.research.availableAt, c.research.approvedAt, c.research.effectiveFrom, c.validity.availableAt,
        `${c.validity.validFrom}T00:00:00+08:00`, ...c.research.fieldEvidence.map(e => e.validFrom), carried?.availableAt]),
      researchSliceRef: c.researchSliceRef, researchStatus: research.valid ? 'valid' : research.detailCode,
      epsPeriodEnd: research.epsPeriodEnd, evidence, carry: carried,
      newWinnerEligible: status === 'available' && !carried, streakEligible: status === 'available' && !carried };
  }));
  const snapshot = { schema: 'imap.rotation-candidate-filings/v1', version: CANDIDATE_FILINGS_VERSION, provenance: pool.provenance,
    observedOn, cutoffAt, poolRef, sources: documents.map(d => d.source), candidates,
    ledgerObservation: filingObservationEligibility(candidates) };
  validateCandidateFilings(snapshot);
  const bytes = canonicalJson(snapshot);
  return { snapshot, bytes, sha256: sha256(bytes), canonicalSha256: canonicalSha256(snapshot) };
}

/** Schema checks alone are not evidence admission. Recompute at consumer boundary. */
export function validateCandidateFilings(snapshot) {
  need(validate(snapshot), 'ROTATION_SCHEMA', JSON.stringify(validate.errors));
  need(new Set(snapshot.candidates.map(c => `${c.directionId}:${c.code}`)).size === snapshot.candidates.length, 'ROTATION_IDENTITY', 'duplicate stock assessment');
  for (const c of snapshot.candidates) {
    need(c.newWinnerEligible === (c.status === 'available' && c.carry === null) && c.streakEligible === c.newWinnerEligible, 'ROTATION_FILINGS', 'availability/eligibility mismatch');
    need((c.status === 'available') === (c.reasonCode === null), 'ROTATION_FILINGS', 'reason/status mismatch');
    need(c.carry === null || (c.status === 'absent' && c.carry.filing.code === c.code && c.carry.filing.market === c.market), 'ROTATION_FILINGS', 'carry must be separate and same stock/market');
  }
  need(canonicalJson(snapshot.ledgerObservation) === canonicalJson(filingObservationEligibility(snapshot.candidates)), 'ROTATION_FILINGS', 'snapshot observation eligibility mismatch');
  return snapshot;
}
export function revalidateCandidateFilings(snapshot, { root }) {
  validateCandidateFilings(snapshot);
  const rebuilt = candidateFilingsFromSources({ root, poolRef: snapshot.poolRef, sources: snapshot.sources,
    observedOn: snapshot.observedOn, cutoffAt: snapshot.cutoffAt });
  need(canonicalJson(rebuilt.snapshot) === canonicalJson(snapshot), 'ROTATION_FILINGS', 'candidate filings recomputation mismatch');
  return rebuilt;
}

/** Missing policy returns before pool/raw/carry reads. Invalid present policy throws.
 * This prepares offline inputs only; no existing runtime imports this module.
 */
export function readCandidateFilings(options) {
  const { root, asOf, path, purpose, verifyOwnerEvidence } = options;
  const policy = readPolicy({ root, asOf, path, purpose, verifyOwnerEvidence });
  if (!policy) return null;
  const { sources, observedOn, cutoffAt } = options;
  need(timestamp(cutoffAt) && Date.parse(cutoffAt) <= Date.parse(asOf), 'G-DATA-01', 'cutoff after policy evaluation');
  need(Date.parse(policy.value.approvedAt) <= Date.parse(cutoffAt) && policy.value.validFrom <= day(cutoffAt)
    && day(cutoffAt) <= policy.value.validUntil, 'ROTATION_VALIDITY', 'rotation policy inactive at filing cutoff');
  return candidateFilingsFromSources({ root, poolRef: policy.value.poolRef, sources, observedOn, cutoffAt });
}
