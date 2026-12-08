// U0 contracts only. No runtime dispatch, network, writer or owner approval producer.
import { readFileSync, realpathSync, lstatSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import Ajv2020 from 'ajv/dist/2020.js';
import { parseExact, decimalExact, compareExact, displayExact, windowMetrics, rotationScore, routeMargin, nextStreak } from './exact.mjs';
export { decimalExact, compareExact, displayExact, windowMetrics, rotationScore, routeMargin, compareDecisionOrder, nextStreak, validateShadowMetrics } from './exact.mjs';

export const CONTRACT_VERSION = 1;
export const POLICY_TIME_ZONE = 'Asia/Taipei';
export const CONTRACT_KINDS = Object.freeze(['policy', 'pool', 'state', 'selection', 'transition']);
export class ContractError extends Error {
  constructor(code, detail) { super(`${code}: ${detail}`); this.name = 'ContractError'; this.code = code; }
}
const need = (ok, code, detail) => { if (!ok) throw new ContractError(code, detail); };
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const validTimestamp = s => /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s) && validDate(s.slice(0, 10)) && Number.isFinite(Date.parse(s));
const businessDate = timestamp => new Intl.DateTimeFormat('en-CA', { timeZone: POLICY_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(timestamp));
const ajv = new Ajv2020({ strict: true, allErrors: true });
ajv.addFormat('date', validDate); ajv.addFormat('date-time', validTimestamp);
for (const kind of CONTRACT_KINDS) ajv.addSchema(JSON.parse(readFileSync(new URL(`../schema/rotation-${kind}-v1.schema.json`, import.meta.url), 'utf8')));
const qualificationV2Id = 'https://schemas.jcv.invalid/imap/rotation-qualification/TEST-v2';
ajv.addSchema(JSON.parse(readFileSync(new URL('../schema/rotation-qualification-test-v2.schema.json', import.meta.url), 'utf8')));

function validateResearchScoring(scoring, code) {
  const fields = ['漲', '缺', 'profitLink'];
  const maximum = [14, 16, 6];
  for (const [index, item] of scoring.disclosures.entries()) {
    const group = index === 2 ? 'catalyst' : 'factors';
    const suffix = { direct: 'originals', 'no-proxy': 'queries', proxy: 'proxy/original' }[item.status];
    const allowed = item.status === 'direct' ? (index === 2 ? [0, 6] : [0, maximum[index] / 2, maximum[index]])
      : [item.status === 'proxy' && index !== 2 ? maximum[index] / 2 : 0];
    need(item.field === fields[index] && allowed.includes(item.points)
      && new RegExp(`^/rows/(0|[1-9]\\d*)/disclosures/${item.field}/${suffix}$`).test(item.sourcePointer),
    code, `invalid ${group} disclosure score or source pointer`);
  }
}
export function validateQualificationV2(value) {
  const validate = ajv.getSchema(qualificationV2Id);
  need(validate(value), 'ROTATION_QUALIFICATION', JSON.stringify(validate.errors));
  if (value.upsidePct !== null) {
    try { parseExact(value.upsidePct); }
    catch { throw new ContractError('ROTATION_QUALIFICATION', 'v2 upside must be a reduced exact fraction'); }
  }
  validateResearchScoring(value.researchScoring, 'ROTATION_QUALIFICATION');
}


/** Sorted keys, UTF-8 JSON, one LF; arrays preserve order. Raw refs hash original bytes. */
export function canonicalJson(value) {
  const seen = new Set();
  const clean = v => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') { need(Number.isFinite(v), 'ROTATION_JSON', 'non-finite number'); return v; }
    need(v && typeof v === 'object' && !seen.has(v), 'ROTATION_JSON', 'non-JSON or cyclic value');
    need(Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null, 'ROTATION_JSON', 'plain JSON required');
    seen.add(v);
    let out;
    if (Array.isArray(v)) {
      need(Object.keys(v).length === v.length, 'ROTATION_JSON', 'sparse or decorated array');
      out = Array.from(v, clean);
    } else out = Object.fromEntries(Object.keys(v).sort().map(k => [k, clean(v[k])]));
    seen.delete(v); return out;
  };
  return JSON.stringify(clean(value)) + '\n';
}
export const canonicalSha256 = value => sha256(canonicalJson(value));

/** Reject duplicate keys before JSON.parse can erase ambiguous evidence. */
export function parseJson(bytes) {
  let source;
  try { source = Buffer.isBuffer(bytes) ? new TextDecoder('utf-8', { fatal: true }).decode(bytes) : bytes; }
  catch { throw new ContractError('ROTATION_JSON', 'invalid UTF-8'); }
  need(typeof source === 'string', 'ROTATION_JSON', 'UTF-8 JSON required');
  let i = 0;
  const ws = () => { while (/[\x20\t\n\r]/.test(source[i] ?? '') && i < source.length) i++; };
  const string = () => {
    const start = i++;
    while (i < source.length) {
      const c = source[i++];
      if (c === '\\') i++;
      else if (c === '"') return JSON.parse(source.slice(start, i));
    }
    throw new ContractError('ROTATION_JSON', 'unterminated string');
  };
  const scan = () => {
    ws(); const c = source[i];
    if (c === '{') {
      i++; ws(); const keys = new Set();
      if (source[i] === '}') { i++; return; }
      while (i < source.length) {
        need(source[i] === '"', 'ROTATION_JSON', 'object key required');
        const key = string(); need(!keys.has(key), 'ROTATION_JSON', 'duplicate key'); keys.add(key);
        ws(); need(source[i++] === ':', 'ROTATION_JSON', 'colon required'); scan(); ws();
        if (source[i] === '}') { i++; return; }
        need(source[i++] === ',', 'ROTATION_JSON', 'comma required'); ws();
      }
    } else if (c === '[') {
      i++; ws(); if (source[i] === ']') { i++; return; }
      while (i < source.length) { scan(); ws(); if (source[i] === ']') { i++; return; } need(source[i++] === ',', 'ROTATION_JSON', 'comma required'); }
    } else if (c === '"') string();
    else {
      const token = source.slice(i).match(/^(?:null|true|false|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/)?.[0];
      need(token, 'ROTATION_JSON', 'value required'); i += token.length;
    }
  };
  try { scan(); ws(); need(i === source.length, 'ROTATION_JSON', 'trailing input'); const value = JSON.parse(source); canonicalJson(value); return value; }
  catch (error) { if (error instanceof ContractError) throw error; throw new ContractError('ROTATION_JSON', 'invalid JSON'); }
}

function uniqueDirections(rows) {
  need(new Set(rows.map(r => r.directionId)).size === 20, 'ROTATION_SCHEMA', '20 distinct direction ids required');
}
function sameFrozenDecision(a, b) {
  if (!a || !b) return false;
  const frozen = d => Object.fromEntries(['toCode','route','decisionDate','effectiveDate','frozenRank','decisionRef','researchRefs'].map(k => [k, d[k]]));
  return canonicalJson(frozen(a)) === canonicalJson(frozen(b));
}
export function validateContract(kind, value) {
  need(CONTRACT_KINDS.includes(kind), 'ROTATION_VERSION', 'unknown contract kind');
  canonicalJson(value);
  const validate = ajv.getSchema(`https://schemas.jcv.invalid/imap/rotation-${kind}/v1`);
  need(validate(value), 'ROTATION_SCHEMA', JSON.stringify(validate.errors));
  const verifyExact = v => {
    if (!v || typeof v !== 'object') return;
    if (Object.hasOwn(v, 'exact') && Object.hasOwn(v, 'display')) {
      try { parseExact(v.exact); need(displayExact(v.exact) === v.display, 'ROTATION_PRECISION', 'display must be decimal half-up of exact'); }
      catch (error) { if (error instanceof ContractError) throw error; throw new ContractError('ROTATION_PRECISION', 'reduced exact fraction required'); }
    } else Object.values(v).forEach(verifyExact);
  };
  verifyExact(value);
  if (value.directions) uniqueDirections(value.directions);
  const validity = v => {
    need(v.validFrom <= v.validUntil, 'ROTATION_VALIDITY', 'reversed validity');
    if (v.availableAt) need(v.announcedAt === null || Date.parse(v.announcedAt) <= Date.parse(v.availableAt), 'ROTATION_VALIDITY', 'available before announcement');
  };
  const authorization = a => need((a.status === 'approved') === (a.ref !== null), 'ROTATION_AUTHORIZATION', 'authorization ref/status mismatch');
  if (kind === 'policy') {
    validity(value); Object.values(value.authorizations).forEach(authorization);
    need(value.parameters.windows.short < value.parameters.windows.long, 'ROTATION_SCHEMA', 'window order');
    need(decimalExact(value.parameters.weights.short) === '2/5' && decimalExact(value.parameters.weights.long) === '3/5', 'ROTATION_PRECISION', 'RS-36 v1 exact weights');
    if (value.status === 'approved') {
      need(value.ownerRuling && value.approvedAt, 'ROTATION_AUTHORIZATION', 'owner evidence required');
      need(Object.values(value.authorizations).every(a => a.status === 'approved'), 'ROTATION_AUTHORIZATION', 'R1-R9 pending');
      need(Object.values(value.questions).every(q => q.status === 'resolved') && value.parameters.precision.status === 'resolved', 'ROTATION_PENDING', 'research recommendation is not owner adoption');
      const shadow = value.parameters.shadow;
      need(shadow.status === 'resolved' && ['manifestRef','plannedTradingDates','quotaRef','requestCap','costCap'].every(k => shadow[k] !== null), 'ROTATION_PENDING', 'shadow manifest, fixed dates and quota remain pending');
    } else need(value.ownerRuling === null && value.approvedAt === null, 'ROTATION_AUTHORIZATION', 'pending policy must not imply approval');
  }
  if (kind === 'pool') {
    authorization(value.ownerPoolRuling);
    for (const row of value.directions) {
      const codes = row.candidates.map(c => c.code);
      need(new Set(codes).size === codes.length && codes.includes(row.initialSeed), 'ROTATION_IDENTITY', 'duplicate candidate or missing initial seed');
      need(row.seed.code === row.initialSeed && row.candidates.some(c => c.code === row.seed.code && c.market === row.seed.market), 'ROTATION_IDENTITY', 'seed identity mismatch');
      need(row.seed.status !== 'approved' || (row.seed.ownerRef && row.seed.baselineRef && row.seed.effectiveFrom), 'ROTATION_AUTHORIZATION', 'exact seed approval required');
      need(row.competition !== 'enabled' || codes.length >= 2, 'ROTATION_IDENTITY', 'competition requires at least two candidates');
      need(row.competition !== 'enabled' || row.comparisonStatus === 'comparable', 'ROTATION_IDENTITY', 'unresolved comparability cannot enable competition');
      for (const c of row.candidates) {
        validity(c.validity); authorization(c.ownerPoolRuling);
        need(c.exposureStatus !== 'declared' || c.exposureRefs.length > 0, 'ROTATION_SCHEMA', 'declared exposure needs evidence');
        need(c.peerDependencies.status !== 'none' || c.peerDependencies.peers.length === 0, 'ROTATION_SCHEMA', 'explicit no-peer declaration');
        need(c.peerDependencies.status !== 'complete' || c.peerDependencies.peers.length > 0, 'ROTATION_SCHEMA', 'complete peer dependencies required');
        const research = c.research;
        if (research.status === 'pending') need(research.missingFields.length > 0, 'ROTATION_PENDING', 'pending research must list missing fields');
        else {
          need(research.missingFields.length === 0 && ['locator','factorsRef','valuationInputsRef','catalystRef','headlineTemplateRef','producedAt','reviewAvailableAt','availableAt','researchVersionSha'].every(k => research[k] !== null) && research.fieldEvidence.length > 0, 'ROTATION_PENDING', 'complete research contract lacks fields');
          const times = [research.producedAt, research.reviewAvailableAt];
          const keys = new Set();
          for (const e of research.fieldEvidence) {
            const key = `${e.directionId}+${e.candidateCode}+${e.jsonPointer}`;
            need(e.directionId === row.directionId && e.candidateCode === c.code && !keys.has(key), 'ROTATION_IDENTITY', 'field-evidence composite identity'); keys.add(key);
            const sourceAt = validTimestamp(e.publishedAt) ? e.publishedAt : e.firstObservedAt;
            need(sourceAt !== null && e.sourceAvailableAt !== null && e.validFrom !== null && e.validUntil !== null && Date.parse(sourceAt) === Date.parse(e.sourceAvailableAt), 'ROTATION_VALIDITY', 'unknown source time cannot qualify');
            times.push(e.sourceAvailableAt);
          }
          need(Date.parse(research.availableAt) === Math.max(...times.map(Date.parse)), 'ROTATION_VALIDITY', 'research availability must include production and independent review');
        }
      }
    }
  }
  if (kind === 'state') {
    need(value.priorStateSha === (value.priorStateRef?.sha256 ?? null), 'ROTATION_SHA', 'prior state mismatch');
    need(value.priorStateRef !== null || value.seedRef !== null, 'ROTATION_STATE', 'explicit owner seed required');
    for (const row of value.directions) {
      need(row.challenger !== null || row.streak === 0, 'ROTATION_STATE', 'streak without challenger');
      need(row.selectedAt <= row.lastEvaluatedDate, 'ROTATION_VALIDITY', 'state date order');
      need((row.streakKey === null) === (row.streakKeySha === null) && (row.streakKey === null || canonicalSha256(row.streakKey) === row.streakKeySha), 'ROTATION_SHA', 'streak key hash');
      need(row.route !== 'none' || (row.streak === 0 && row.streakKey === null), 'ROTATION_STATE', 'no-route streak must be zero');
      need(row.streakKey === null || row.streakKey.route === row.route, 'ROTATION_STATE', 'streak route differs');
      need(row.route === 'none' || (row.streakKey && row.streakKey.toCode === row.challenger && row.streakKey.incumbentCode === row.incumbent && row.streakKey.directionId === row.directionId && row.streakKey.policySha === value.policySha && row.streakKey.poolSha === value.poolSha), 'ROTATION_STATE', 'state streak identity');
      need((row.pendingDecision === null) === (row.pendingDecisionRef === null), 'ROTATION_STATE', 'pending decision ref/status');
      if (row.pendingDecision) {
        const d = row.pendingDecision;
        need(d.effectiveDate > d.decisionDate && (d.toCode !== row.incumbent || d.status === 'effective'), 'ROTATION_STATE', 'pending decision dates/identity');
        need(d.status !== 'cancelled' || d.reasonCodes.length > 0, 'ROTATION_STATE', 'cancellation reason required');
      }
    }
    const pending = value.directions.map(r => r.pendingDecision).filter(d => d?.status === 'pending');
    need(pending.length <= 2 && new Set(pending.map(d => d.frozenRank)).size === pending.length, 'ROTATION_STATE', 'weekly pending slots must be distinct and frozen');
  }
  if (kind === 'selection') for (const row of value.directions) {
    need((row.pin.status === 'none') === (row.pin.ref === null), 'ROTATION_SCHEMA', 'pin ref/status mismatch');
    need((row.pin.status === 'invalid') === (row.availability === 'pin-invalid'), 'ROTATION_SCHEMA', 'invalid pin must be unavailable');
    need(row.availability !== 'pin-invalid' || row.reasonCodes.includes('ROTATION_PIN_INVALID'), 'ROTATION_SCHEMA', 'invalid pin reason required');
    need(value.priorSessionDate < value.evaluationDate && Date.parse(value.cutoffAt) <= Date.parse(value.availableAt), 'ROTATION_VALIDITY', 'evaluation cutoff/order');
    need(new Set(row.candidates.map(c => c.code)).size === row.candidates.length, 'ROTATION_IDENTITY', 'duplicate assessment');
    for (const c of row.candidates) {
      if (c.researchScoring) {
        need(c.status === 'qualified', 'ROTATION_SCHEMA', 'research scoring requires a qualified assessment');
        validateResearchScoring(c.researchScoring, 'ROTATION_SCHEMA');
      }
      need(c.status !== 'qualified' || (c.window20 && c.window60 && c.score && c.reasonCodes.length === 0 && c.qualifiedReasons.length > 0), 'ROTATION_SCHEMA', 'qualified candidate lacks evidence or exact values');
      need(c.status !== 'excluded' || c.reasonCodes.length > 0, 'ROTATION_SCHEMA', 'exclusion reason required');
      need(c.status !== 'qualified' || (c.dataDate === value.evaluationDate && Date.parse(c.availableAt) <= Date.parse(value.availableAt)), 'ROTATION_VALIDITY', 'qualified candidate not available for this evaluation');
      need(c.status !== 'qualified' || c.dataAvailability === 'available', 'ROTATION_SCHEMA', 'unavailable data cannot qualify');
      need(!c.newWinnerEligible || (c.status === 'qualified' && c.eligibilityReasons.length > 0), 'ROTATION_SCHEMA', 'new-winner qualification evidence required');
      need(c.status !== 'qualified' || Date.parse(c.availableAt) <= Date.parse(value.cutoffAt), 'ROTATION_VALIDITY', 'future candidate input');
      for (const w of [c.window20, c.window60].filter(Boolean)) {
        need(w.start < w.end && w.end === value.evaluationDate, 'ROTATION_VALIDITY', 'window date mismatch');
        for (const [name, endpoint] of Object.entries(w.endpoints)) need(endpoint.date === (name.endsWith('Start') ? w.start : w.end) && endpoint.market === c.market && endpoint.basis === (name.startsWith('stock') ? 'provider-adjusted' : 'official-total-return-index'), 'ROTATION_VALIDITY', 'endpoint date/market/basis mismatch');
        let computed;
        try { computed = windowMetrics(Object.fromEntries(Object.entries(w.endpoints).map(([k, e]) => [k, e.value]))); }
        catch { throw new ContractError('ROTATION_PRECISION', 'positive raw endpoints required'); }
        need(Object.entries(computed).every(([k, v]) => canonicalJson(v) === canonicalJson(w[k])), 'ROTATION_PRECISION', 'window must recompute from raw endpoints');
      }
      if (c.window20 && c.window60 && c.score) need(canonicalJson(rotationScore(c.window20.momentum.exact, c.window60.momentum.exact)) === canonicalJson(c.score), 'ROTATION_PRECISION', 'score must use clamped exact windows');
    }
    if (row.availability === 'active') need(row.selectedCode && row.researchSliceRef && row.dataDate === value.evaluationDate && row.candidates.some(c => c.code === row.selectedCode && c.status === 'qualified' && c.researchSliceRef.sha256 === row.researchSliceRef.sha256), 'ROTATION_IDENTITY', 'active selection must be a qualified same-day candidate with exact research');
    else need(row.reasonCodes.length > 0, 'ROTATION_SCHEMA', 'unavailable direction reason required');
    if (row.route === 'none') need(row.streakKey === null && row.streakKeySha === null && row.challengerCode === null && row.gap === null && row.selectionMargin === null && row.priority === null && row.streakDays === 0 && !row.streakQualified, 'ROTATION_STATE', 'no-route decision must not invent streak or margin');
    else {
      need(row.streakKey && row.streakKeySha === canonicalSha256(row.streakKey) && row.streakKey.route === row.route && row.streakKey.directionId === row.directionId && row.streakKey.toCode === row.challengerCode && row.streakKey.policySha === value.policyRef.sha256 && row.streakKey.poolSha === value.poolRef.sha256, 'ROTATION_SHA', 'selection streak identity');
      const challenger = row.candidates.find(c => c.code === row.challengerCode), incumbent = row.candidates.find(c => c.code === row.streakKey.incumbentCode);
      need(challenger?.score && incumbent, 'ROTATION_IDENTITY', 'route candidate identity');
      need(row.incumbentComparable === (incumbent.status === 'qualified'), 'ROTATION_STATE', 'qualification failure alone is not replacement');
      need((row.route === 'normal') === row.incumbentComparable && row.priority === (row.route === 'normal' ? 1 : 0), 'ROTATION_STATE', 'normal/replacement route');
      const margin = routeMargin(row.route, challenger.score.exact, incumbent.score?.exact ?? null);
      need(canonicalJson(margin.gap) === canonicalJson(row.gap) && canonicalJson(margin.selectionMargin) === canonicalJson(row.selectionMargin), 'ROTATION_PRECISION', 'route margin differs');
      const qualifies = challenger.newWinnerEligible && row.pin.status === 'none' && (row.route === 'replacement' ? compareExact(challenger.score.exact, '60/1') >= 0 : compareExact(row.gap.exact, '8/1') >= 0);
      need(row.streakQualified === qualifies, 'ROTATION_STATE', 'exact threshold/pin qualification differs');
    }
  }
  if (kind === 'transition') {
    need((value.eventType === 'handover') === (value.action === 'rotate'), 'ROTATION_TRANSITION', 'daily decision and handover are different types');
    need(value.action !== 'rotate' || (value.fromCode !== value.toCode && value.effectiveOn > value.decidedOn), 'ROTATION_TRANSITION', 'handover identity/date invalid');
    need(!['hold', 'reject'].includes(value.action) || value.fromCode === value.toCode, 'ROTATION_TRANSITION', 'hold/reject cannot change identity');
    need(businessDate(value.decidedAt) === value.decidedOn, 'ROTATION_VALIDITY', 'decision timestamp day');
    need((value.action === 'cancel') === (value.eventType === 'cancellation'), 'ROTATION_TRANSITION', 'cancellation is a distinct record');
    need(value.action === 'cancel' || value.fullStatus === 'succeeded', 'ROTATION_TRANSITION', 'only a successful canonical full may decide or hand over');
    if (value.action === 'rotate') need(value.decisionStatus === 'effective' && value.pendingDecisionRef && value.commitIntentRef && value.commitReceiptRef && value.commitId && value.effectiveAt && businessDate(value.effectiveAt) === value.effectiveOn && Date.parse(value.decidedAt) < Date.parse(value.effectiveAt), 'ROTATION_TRANSITION', 'handover needs successful full commit refs');
    if (value.action === 'defer') need(value.decisionStatus === 'pending' && value.pendingDecisionRef && value.effectiveOn > value.decidedOn && value.effectiveAt === null, 'ROTATION_TRANSITION', 'pending decision must freeze the next date');
    if (value.action === 'cancel') need(value.decisionStatus === 'cancelled' && value.pendingDecisionRef && value.cancelledOn && value.cancelledAt && businessDate(value.cancelledAt) === value.cancelledOn && value.fromCode === value.toCode && value.effectiveAt === null, 'ROTATION_TRANSITION', 'cancellation must preserve identity and original refs');
  }
  return value;
}

function inside(root, path) {
  need(typeof path === 'string' && !isAbsolute(path) && !path.split(/[\\/]/).some(p => p === '..' || p === '.') && !/[\x00-\x1f\\]/.test(path), 'ROTATION_REF', 'relative path required');
  const base = realpathSync(root), target = realpathSync(resolve(base, path)), rel = relative(base, target);
  need(rel !== '' && !rel.startsWith('..') && !isAbsolute(rel), 'ROTATION_REF', 'reference escapes root');
  need(lstatSync(target).isFile(), 'ROTATION_REF', 'reference must be a file'); return target;
}
export function readRef(ref, { root }) {
  need(ajv.getSchema('https://schemas.jcv.invalid/imap/rotation-policy/v1#/$defs/ref')(ref), 'ROTATION_REF', 'path and SHA required');
  const bytes = readFileSync(inside(root, ref.path));
  need(sha256(bytes) === ref.sha256, 'ROTATION_SHA', ref.path); return bytes;
}
export function verifyReferences(value, options) {
  const visit = v => {
    if (!v || typeof v !== 'object') return;
    if (!Array.isArray(v) && Object.hasOwn(v, 'path') && Object.hasOwn(v, 'sha256')) readRef(v, options);
    else for (const child of Object.values(v)) visit(child);
  };
  visit(value); return value;
}
export function readContract(kind, ref, options) {
  const bytes = readRef(ref, options), value = validateContract(kind, parseJson(bytes));
  verifyReferences(value, options);
  return { value, bytes, sha256: sha256(bytes), canonicalSha256: canonicalSha256(value) };
}
export const readPool = (ref, options) => readContract('pool', ref, options);
export const readState = (ref, options) => readContract('state', ref, options);
export const readSelection = (ref, options) => readContract('selection', ref, options);
export const readTransition = (ref, options) => readContract('transition', ref, options);

/** Missing policy alone returns null. Existing invalid policy throws before any pool read.
 * U4 must supply an independent owner-evidence verifier; this module cannot mint approval.
 */
export function readPolicy({ root, path = 'rotation-policy.json', asOf, verifyOwnerEvidence, purpose = 'runtime' }) {
  need(validTimestamp(asOf), 'ROTATION_VALIDITY', 'explicit asOf timestamp required');
  // Validate lexical containment before probing absence (broken symlinks are not absence).
  need(typeof path === 'string' && !isAbsolute(path) && !path.split(/[\\/]/).some(p => p === '..' || p === '.') && !/[\x00-\x1f\\]/.test(path), 'ROTATION_REF', 'relative policy path required');
  const absolute = resolve(root, path);
  try { lstatSync(absolute); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  const bytes = readFileSync(inside(root, path)), value = validateContract('policy', parseJson(bytes));
  need(value.status === 'approved', 'ROTATION_AUTHORIZATION', 'policy not approved');
  const asOfDate = businessDate(asOf);
  need(Date.parse(value.approvedAt) <= Date.parse(asOf) && value.validFrom <= asOfDate && asOfDate <= value.validUntil, 'ROTATION_VALIDITY', 'future approval or inactive policy');
  need(value.provenance === 'PRODUCTION' || (purpose === 'synthetic-test' && value.provenance === 'TEST/SYNTHETIC'), 'ROTATION_AUTHORIZATION', 'candidate/test is not runtime authority');
  need(typeof verifyOwnerEvidence === 'function', 'ROTATION_AUTHORIZATION', 'U4 owner verifier required');
  // Verify the approval evidence first; a forged claim must not cause candidate reads.
  readRef(value.ownerRuling, { root });
  for (const a of Object.values(value.authorizations)) readRef(a.ref, { root });
  need(verifyOwnerEvidence(value, { root, asOf }) === true, 'ROTATION_AUTHORIZATION', 'owner evidence rejected');
  verifyReferences(value, { root });
  return { value, bytes, sha256: sha256(bytes), canonicalSha256: canonicalSha256(value) };
}

/** Verify bindings between already read receipts. No IO and no selection algorithm. */
export function validateChain({ policy, pool, state, selection, transition, transitions, nextState }) {
  need(!(transition && transitions), 'ROTATION_REF', 'supply transition or transitions, not both');
  const events = transitions ?? (transition ? [transition] : []);
  need(Array.isArray(events) && events.length > 0, 'ROTATION_REF', 'transition receipts required');
  const entries = [...Object.entries({ policy, pool, state, selection, nextState }), ...events.map((r, i) => [`transition${i}`, r])];
  for (const [name, receipt] of entries) {
    need(receipt, 'ROTATION_REF', `${name} receipt required`);
    const kind = name === 'nextState' ? 'state' : name.startsWith('transition') ? 'transition' : name;
    validateContract(kind, receipt.value);
    need(sha256(receipt.bytes) === receipt.sha256 && canonicalJson(parseJson(receipt.bytes)) === canonicalJson(receipt.value), 'ROTATION_SHA', `${kind} receipt drift`);
    need(receipt.value.provenance === policy.value.provenance, 'ROTATION_AUTHORIZATION', 'mixed provenance');
  }
  const p = policy.value, s = state.value, selected = selection.value, next = nextState.value;
  const eq = (sha, receipt) => need(sha === receipt.sha256, 'ROTATION_SHA', 'chain reference mismatch');
  const sameRefs = (a, b) => canonicalJson(a.map(r => [r.path, r.sha256]).sort()) === canonicalJson(b.map(r => [r.path, r.sha256]).sort());
  eq(p.poolRef.sha256, pool); eq(s.policySha, policy); eq(s.poolSha, pool);
  eq(selected.policyRef.sha256, policy); eq(selected.poolRef.sha256, pool); eq(selected.priorStateRef.sha256, state);
  eq(next.priorStateRef?.sha256, state); eq(next.policySha, policy); eq(next.poolSha, pool); eq(next.selectionRef?.sha256, selection);
  need(sameRefs(selected.inputRefs, next.inputRefs), 'ROTATION_INPUT', 'selection/next-state inputs differ');
  need(sameRefs([s.calendarRef], [selected.calendarRef]) && sameRefs([selected.calendarRef], [next.calendarRef]), 'ROTATION_INPUT', 'calendar generation differs');
  need(sameRefs([next.canonicalInputRef], [selected.canonicalInputRef]), 'ROTATION_INPUT', 'canonical full input differs');
  if (s.directions.some(r => r.lastEvaluatedDate === selected.evaluationDate) && !sameRefs(s.inputRefs, selected.inputRefs)) need(selected.correctionOfRef?.sha256 === s.canonicalInputRef.sha256, 'ROTATION_INPUT', 'same-day changed raw needs a correction chain');
  const handovers = new Map(), directionEvents = new Map();
  for (const event of events) {
    const tr = event.value;
    need(!directionEvents.has(tr.directionId), 'ROTATION_TRANSITION', 'one decision or handover per direction in a batch');
    directionEvents.set(tr.directionId, tr);
    need(tr.fullStatus === 'succeeded', 'ROTATION_TRANSITION', 'no-full cancellation needs validateCancellation');
    eq(tr.policyRef.sha256, policy); eq(tr.poolRef.sha256, pool); eq(tr.selectionRef.sha256, selection); eq(tr.priorStateRef.sha256, state); eq(tr.nextStateRef.sha256, nextState);
    need(sameRefs(selected.inputRefs, tr.inputRefs), 'ROTATION_INPUT', 'selection/transition inputs differ');
    const eventDay = tr.action === 'cancel' ? tr.cancelledOn : tr.eventType === 'decision' ? tr.decidedOn : tr.effectiveOn;
    need(eventDay === selected.evaluationDate, 'ROTATION_VALIDITY', 'transition evaluation day differs');
    const row = s.directions.find(r => r.directionId === tr.directionId), chosen = selected.directions.find(r => r.directionId === tr.directionId);
    const directionPool = pool.value.directions.find(r => r.directionId === tr.directionId);
    need(tr.fromCode === row.incumbent && directionPool.candidates.some(c => c.code === tr.toCode) && (tr.action !== 'rotate' || tr.toCode === chosen.selectedCode), 'ROTATION_IDENTITY', 'transition identity mismatch');
    if (tr.action === 'rotate') {
      const pending = row.pendingDecision;
      need(pending?.status === 'pending' && row.pendingDecisionRef?.sha256 === tr.pendingDecisionRef?.sha256 && pending.toCode === tr.toCode && pending.route === chosen.route && pending.decisionDate === tr.decidedOn && pending.effectiveDate === tr.effectiveOn, 'ROTATION_TRANSITION', 'handover must consume its exact frozen pending');
      need(chosen.streakQualified && chosen.streakDays >= p.parameters.winningSessions && row.streakKeySha === chosen.streakKeySha && tr.streak === chosen.streakDays && canonicalJson(tr.leadPoints) === canonicalJson(chosen.gap), 'ROTATION_TRANSITION', 'pending challenger/route/continuous threshold must remain qualified');
      need(pending.route !== 'normal' || row.eligibleHoldingSessions >= p.parameters.cooldownSessions, 'ROTATION_TRANSITION', 'normal pending remains subject to cooldown');
      need(!handovers.has(tr.directionId), 'ROTATION_TRANSITION', 'duplicate handover direction'); handovers.set(tr.directionId, tr);
    }
  }
  for (const row of pool.value.directions) {
    const st = s.directions.find(r => r.directionId === row.directionId), sl = selected.directions.find(r => r.directionId === row.directionId);
    const ns = next.directions.find(r => r.directionId === row.directionId), handover = handovers.get(row.directionId);
    const codes = row.candidates.map(c => c.code);
    if (p.status === 'approved') need(pool.value.ownerPoolRuling.status === 'approved' && row.seed.status === 'approved', 'ROTATION_AUTHORIZATION', 'R1 pool and exact seed required');
    need(codes.includes(st.incumbent) && (st.challenger === null || codes.includes(st.challenger)) && (sl.selectedCode === null || codes.includes(sl.selectedCode)), 'ROTATION_IDENTITY', 'pool/state/selection identity mismatch');
    need(codes.includes(ns.incumbent) && (ns.challenger === null || codes.includes(ns.challenger)), 'ROTATION_IDENTITY', 'next state outside pool');
    need(sl.selectedCode === null || sl.selectedCode === ns.incumbent, 'ROTATION_IDENTITY', 'published selection and persisted representative differ');
    need(ns.incumbent === (handover?.toCode ?? st.incumbent) && ns.selectedAt === (handover?.effectiveOn ?? st.selectedAt), 'ROTATION_IDENTITY', 'next identity changes without matching handover');
    need(st.lastEvaluatedDate <= selected.evaluationDate && ns.lastEvaluatedDate === selected.evaluationDate, 'ROTATION_VALIDITY', 'state evaluation day differs');
    const expected = nextStreak({ priorStreak: st.streak, sameKey: st.streakKeySha === sl.streakKeySha,
      consecutiveSession: st.lastEvaluatedDate === selected.priorSessionDate, sameSession: st.lastEvaluatedDate === selected.evaluationDate,
      qualified: sl.streakQualified, pinBlocked: sl.pin.status !== 'none', priorPin: st.pinRef !== null });
    need(sl.streakDays === expected, 'ROTATION_STATE', 'selection must prove the daily streak step before any handover reset');
    if (handover) {
      need(ns.streak === 0 && ns.route === 'none' && ns.eligibleHoldingSessions === 0, 'ROTATION_STATE', 'effective day is holding day zero and resets streak');
      need(ns.pendingDecision?.status === 'effective' && ns.pendingDecisionRef?.sha256 === st.pendingDecisionRef.sha256 && sameFrozenDecision(st.pendingDecision, ns.pendingDecision) && ns.pendingDecision.commitIntentRef?.sha256 === handover.commitIntentRef.sha256 && ns.pendingDecision.commitReceiptRef?.sha256 === handover.commitReceiptRef.sha256, 'ROTATION_TRANSITION', 'next-state completion must retain the frozen pending and commit');
    }
    else {
      need(ns.streak === expected && ns.route === sl.route && ns.streakKeySha === sl.streakKeySha, 'ROTATION_STATE', 'declared streak step differs');
      const tr = directionEvents.get(row.directionId), before = st.pendingDecision, after = ns.pendingDecision;
      if (tr?.action === 'defer') {
        need(before?.status !== 'pending' && after?.status === 'pending' && ns.pendingDecisionRef?.sha256 === tr.pendingDecisionRef.sha256 && after.toCode === tr.toCode && after.toCode === sl.challengerCode && after.route === sl.route && after.decisionDate === tr.decidedOn && after.effectiveDate === tr.effectiveOn && after.frozenRank === sl.pendingOrder, 'ROTATION_TRANSITION', 'pending creation needs its matching frozen decision event');
        need(sl.streakQualified && expected >= p.parameters.winningSessions && tr.streak === expected && canonicalJson(tr.leadPoints) === canonicalJson(sl.gap) && (after.route !== 'normal' || ns.eligibleHoldingSessions >= p.parameters.cooldownSessions), 'ROTATION_TRANSITION', 'pending decision thresholds and cooldown');
      } else if (tr?.action === 'cancel') {
        need(before?.status === 'pending' && after?.status === 'cancelled' && st.pendingDecisionRef.sha256 === tr.pendingDecisionRef.sha256 && ns.pendingDecisionRef?.sha256 === st.pendingDecisionRef.sha256 && sameFrozenDecision(before, after) && before.decisionDate === tr.decidedOn && before.effectiveDate === tr.effectiveOn, 'ROTATION_TRANSITION', 'full cancellation needs its matching frozen pending');
      } else {
        const unchanged = canonicalJson(before) === canonicalJson(after) && canonicalJson(st.pendingDecisionRef) === canonicalJson(ns.pendingDecisionRef);
        // Completed records remain reachable through priorStateRef when their active slot is cleared.
        const archived = before !== null && before.status !== 'pending' && after === null;
        need(unchanged || archived, 'ROTATION_TRANSITION', 'hold cannot invent, rewrite or erase a frozen pending');
      }
    }
    need(sl.candidates.length === codes.length && sl.candidates.every(c => codes.includes(c.code)), 'ROTATION_IDENTITY', 'candidate assessment coverage mismatch');
    for (const c of sl.candidates) {
      const candidate = row.candidates.find(r => r.code === c.code);
      eq(c.researchSliceRef.sha256, { sha256: candidate.researchSliceRef.sha256 });
      need(c.market === candidate.market, 'ROTATION_IDENTITY', 'candidate market mismatch');
      if (p.status === 'approved' && c.status === 'qualified') {
        const research = candidate.research, cutoff = Date.parse(selected.cutoffAt);
        const end = v => Date.parse(validDate(v) ? `${v}T23:59:59.999+08:00` : v);
        need(candidate.ownerPoolRuling.status === 'approved' && research.status === 'complete' && candidate.peerDependencies.status !== 'pending' && research.approvedAt !== null && research.effectiveFrom !== null, 'ROTATION_PENDING', 'qualified candidate lacks adopted research/dependencies');
        need(Date.parse(research.availableAt) <= cutoff && Date.parse(research.approvedAt) <= cutoff && Date.parse(research.effectiveFrom) <= cutoff && candidate.validity.validFrom <= selected.evaluationDate && cutoff <= end(candidate.validity.validUntil), 'ROTATION_VALIDITY', 'research availability/effectivity intersection');
        need((research.invalidatedAt === null || cutoff < Date.parse(research.invalidatedAt)) && research.fieldEvidence.every(e => Date.parse(e.sourceAvailableAt) <= cutoff && Date.parse(e.validFrom) <= cutoff && cutoff <= end(e.validUntil) && (e.invalidatedAt === null || cutoff < Date.parse(e.invalidatedAt))), 'ROTATION_VALIDITY', 'stale/future field evidence');
      }
    }
  }
  return true;
}

/** No-full cancellation records a failed scheduled attempt; it cannot publish or reprice.
 * The last canonical full and all evaluated values remain unchanged.
 */
export function validateCancellation({ state, transition, nextState }) {
  for (const [kind, receipt] of [['state', state], ['transition', transition], ['state', nextState]]) {
    need(receipt && sha256(receipt.bytes) === receipt.sha256 && canonicalJson(parseJson(receipt.bytes)) === canonicalJson(receipt.value), 'ROTATION_SHA', 'cancellation receipt drift');
    validateContract(kind, receipt.value);
  }
  const tr = transition.value, before = state.value, after = nextState.value;
  need(tr.action === 'cancel' && tr.fullStatus === 'unavailable' && tr.priorStateRef.sha256 === state.sha256 && tr.nextStateRef.sha256 === nextState.sha256 && after.priorStateRef?.sha256 === state.sha256, 'ROTATION_TRANSITION', 'no-full cancellation bindings');
  need(before.policySha === tr.policyRef.sha256 && before.poolSha === tr.poolRef.sha256 && before.provenance === tr.provenance && after.provenance === tr.provenance, 'ROTATION_SHA', 'cancellation source identity');
  need(before.selectionRef !== null && before.selectionRef.sha256 === tr.selectionRef.sha256, 'ROTATION_SHA', 'cancellation must retain the frozen selection');
  const keep = v => Object.fromEntries(['policySha','poolSha','canonicalInputRef','calendarRef','inputRefs','selectionRef'].map(k => [k, v[k]]));
  need(canonicalJson(keep(before)) === canonicalJson(keep(after)), 'ROTATION_STATE', 'no-full cancellation cannot advance canonical input');
  for (const old of before.directions) {
    const current = after.directions.find(d => d.directionId === old.directionId);
    const withoutDecision = v => Object.fromEntries(Object.entries(v).filter(([k]) => !['pendingDecision','pendingDecisionRef'].includes(k)));
    need(canonicalJson(withoutDecision(old)) === canonicalJson(withoutDecision(current)), 'ROTATION_STATE', 'no-full cancellation cannot advance evaluated state');
    if (old.directionId === tr.directionId) {
      need(old.pendingDecision?.status === 'pending' && old.pendingDecisionRef.sha256 === tr.pendingDecisionRef.sha256 && current.pendingDecision?.status === 'cancelled' && old.pendingDecision.decisionDate === tr.decidedOn && old.pendingDecision.effectiveDate === tr.effectiveOn && tr.cancelledOn >= tr.effectiveOn && tr.fromCode === old.incumbent && tr.toCode === old.incumbent, 'ROTATION_TRANSITION', 'cancel the frozen pending; never roll forward');
      need(sameFrozenDecision(old.pendingDecision, current.pendingDecision) && current.pendingDecisionRef.sha256 === old.pendingDecisionRef.sha256, 'ROTATION_TRANSITION', 'cancelled decision cannot be rescheduled');
    }
    else need(canonicalJson(old) === canonicalJson(current), 'ROTATION_STATE', 'unrelated pending changed');
  }
  return true;
}
