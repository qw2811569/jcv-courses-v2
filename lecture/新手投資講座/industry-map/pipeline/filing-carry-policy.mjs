import { readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { canonicalJson, dateValue, offsetDate, sha256 } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { readStoredReceiptBytes } from './raw-store.mjs';

export const CARRY_LABEL = '財報：上季（新季尚未公布）';
const proposal = 'docs/specs/imap/proposals/2026-11-filing-season-carry-forward/README.md';
const imap = 'lecture/新手投資講座/industry-map/';
const implementation = [
  'pipeline/filing-carry-policy.mjs', 'pipeline/filings.mjs', 'pipeline/assemble.mjs', 'pipeline/run-live.mjs',
  'schema/filing-carry-policy-v1.schema.json', 'schema/filings-v1.schema.json',
  'schema/assembled-v1.schema.json', 'schema/packet-v1.schema.json',
  'lib/core-data.mjs', 'lib/snapshot-validation.mjs', 'pipeline/raw-store.mjs',
  'lib/packet-validation.mjs', 'lib/packet-projector.mjs', 'render/page-v2.css', 'render/page-v3.mjs', 'render/page-v3.css', 'ledger/accepted-snapshot.mjs',
];
export function filingPolicyBindings() {
  const bytes = path => readFileSync(new URL('../../../../' + path, import.meta.url));
  return { proposalSha256: sha256(bytes(proposal)), implementationSha256: sha256(canonicalJson(
    Object.fromEntries(implementation.map(path => [imap + path, sha256(bytes(imap + path))])))) };
}
const checkedDate = value => { dateValue(value); return value; };
export function carryDeadline(decision, category) {
  const end = checkedDate(decision.targetPeriodEnd);
  // Annual statements have a different statutory contract; they are excluded.
  if (!/^\d{4}-(03-31|06-30|09-30)$/.test(end)) throw Error('quarter unsupported');
  const days = { general: 45, 'first-listed': 45, 'financial-holding': 60 }[category];
  if (!days) throw Error('category unknown');
  const calendar = decision.calendar;
  checkedDate(calendar.from); checkedDate(calendar.through);
  calendar.holidays.forEach(checkedDate);
  const statutoryDeadline = offsetDate(end, days);
  if (calendar.from > statutoryDeadline || calendar.from > calendar.through) throw Error('calendar invalid');
  // Article 48 treats a Saturday deadline specially, even on a make-up workday.
  const working = date => ![0, 6].includes(new Date(date + 'T00:00:00Z').getUTCDay()) && !calendar.holidays.includes(date);
  let legalDeadline = statutoryDeadline;
  // Bounded by the explicitly signed administrative calendar, not trading days.
  while (legalDeadline <= calendar.through && !working(legalDeadline)) legalDeadline = offsetDate(legalDeadline, 1);
  const carryUntil = offsetDate(legalDeadline, decision.graceDays);
  if (carryUntil > calendar.through) throw Error('calendar coverage missing');
  return { legalDeadline, carryUntil };
}
export function readFilingRaw(root, source) {
  if (!/^[a-f0-9]{64}$/.test(source.rawSha256)) throw Error('raw hash invalid');
  const bytes = gunzipSync(readFileSync(join(root, 'raw', source.rawSha256 + '.json.gz')));
  if (sha256(bytes) !== source.rawSha256) throw Error('raw hash mismatch');
  return { ...source, data: JSON.parse(bytes) };
}
/** A policy is a local owner ruling with exact document/code/decision bindings.
 * Invalid or absent evidence disables the exception; the caller keeps C11.
 * Like the existing approval gate, this trusts the controlled local writer,
 * not a cryptographic signature against a malicious same-account writer. */
export function filingCarryContext({ root, judgment, observedOn, reparse }) {
  if (!root) return null;
  try {
    const policyBytes = readFileSync(join(root, 'policies/filing-season-carry-forward.json'));
    const policy = JSON.parse(policyBytes);
    validateSnapshot('filing-carry-policy', policy, 'G-DATA-03');
    const bindings = filingPolicyBindings();
    checkedDate(observedOn); checkedDate(policy.validFrom); checkedDate(policy.validUntil);
    if (policy.status !== 'approved' || policy.role !== 'owner'
      || !policy.ownerRuling.trim() || !policy.ownerWords.trim()
      || Date.parse(policy.decidedAt) > Date.parse(observedOn + 'T23:59:59+08:00')
      || Date.parse(policy.decidedAt) > Date.now()
      || new Date(Date.parse(policy.decidedAt) + 8 * 3600000).toISOString().slice(0, 10) > policy.validFrom
      || observedOn < policy.validFrom || observedOn > policy.validUntil
      || policy.judgmentSha256 !== sha256(canonicalJson(judgment))
      || policy.proposalSha256 !== bindings.proposalSha256 || policy.implementationSha256 !== bindings.implementationSha256
      || policy.decisionSha256 !== sha256(canonicalJson(policy.decision))) return null;
    const decision = policy.decision, prior = decision.prior;
    if (new Set(decision.representatives.map(row => row.code)).size !== decision.representatives.length
      || decision.representatives.some(row => !judgment.directions.some(d => d.representative.code === row.code))) return null;
    const read = path => readFileSync(join(root, path));
    const receiptBytes = read(prior.receiptPath), inputBytes = read('calculations/' + prior.releaseId + '/inputs.json');
    const manifestBytes = read('manifests/' + prior.releaseId + '.json');
    if (sha256(receiptBytes) !== prior.receiptSha256 || sha256(inputBytes) !== prior.inputSha256
      || sha256(manifestBytes) !== prior.manifestSha256) return null;
    const finish = JSON.parse(receiptBytes), report = finish.report, input = JSON.parse(inputBytes), manifest = JSON.parse(manifestBytes);
    if (finish.schema !== 'imap.attempt/v1' || finish.state !== 'finished' || report.status !== 'LOCAL_PUBLISHED' || report.scope !== 'full' || report.historicalReplay !== false
      || report.releaseId !== prior.releaseId || !report.gates?.includes('G-PUB-01')
      || manifest.schema !== 'imap.internal-release/v1' || manifest.scope !== 'full' || input.scope !== 'full'
      || input.releaseId !== prior.releaseId || manifest.releaseId !== prior.releaseId
      || input.runDate !== report.runDate || input.evaluationDate !== report.date || manifest.marketTradeDate !== report.date
      || !['G-DATA-01', 'G-DATA-03', 'G-ENG-02', 'G-DET-01'].every(gate => manifest.gates?.includes(gate))
      || input.filings.observedOn !== input.runDate || input.runDate >= observedOn
      || manifest.inputs.filingsSha256 !== sha256(canonicalJson(input.filings))
      || input.filings.stocks.some(row => row.carryForward)) return null;
    const sources = input.filings.sources.map(source => {
      const receipt = report.filingsFetches?.find(row => row.url === source.url && row.rawSha256 === source.rawSha256);
      const bytes = receipt && readStoredReceiptBytes({ root, ...receipt });
      if (!bytes) throw Error('prior fetch receipt unavailable');
      return { ...source, data: JSON.parse(bytes) };
    });
    const rebuilt = reparse({ responses: sources, judgment, observedOn: input.filings.observedOn }).snapshot;
    if (canonicalJson(rebuilt) !== canonicalJson(input.filings)) return null;
    // The selected origin must still be the last adopted filing for this stock.
    // A newer adopted quarter can never fall back again to the older origin.
    const pointer = readlinkSync(join(root, 'site/current'));
    if (!/^releases\/[0-9]{8}-[0-9]{4}-[a-f0-9]{8}$/.test(pointer)) return null;
    const activeId = pointer.slice('releases/'.length);
    const active = JSON.parse(read('calculations/' + activeId + '/inputs.json'));
    const activeManifest = JSON.parse(read('manifests/' + activeId + '.json'));
    if (active.releaseId !== activeId || activeManifest.releaseId !== activeId || active.runDate > observedOn
      || activeManifest.inputs.filingsSha256 !== sha256(canonicalJson(active.filings))) return null;
    return { policy, policySha256: sha256(policyBytes), prior: rebuilt, active: active.filings };
  } catch { return null; }
}
export function carriedFiling(context, code, observedOn) {
  if (!context) return null;
  try {
    const { policy, prior, active } = context, decision = policy.decision;
    const representative = decision.representatives.find(row => row.code === code);
    if (!representative) return null;
    const dates = carryDeadline(decision, representative.category);
    if (observedOn <= decision.targetPeriodEnd || observedOn > dates.carryUntil) return null;
    const old = prior.stocks.filter(row => row.code === code), latest = active.stocks.filter(row => row.code === code);
    const target = new Date(decision.targetPeriodEnd + 'T00:00:00Z');
    const previousEnd = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() - 2, 0)).toISOString().slice(0, 10);
    if (old.length !== 1 || latest.length !== 1 || old[0].periodEnd !== previousEnd
      || latest[0].periodEnd !== old[0].periodEnd || canonicalJson(latest[0].source) !== canonicalJson(old[0].source)) return null;
    if ((representative.category === 'financial-holding') !== old[0].source.url.endsWith('/t187ap06_L_fh')) return null;
    dates.carryUntil = dates.carryUntil < policy.validUntil ? dates.carryUntil : policy.validUntil;
    return { ...old[0], carryForward: { label: CARRY_LABEL, targetPeriodEnd: decision.targetPeriodEnd, ...dates,
      policySha256: context.policySha256, priorReleaseId: decision.prior.releaseId } };
  } catch { return null; }
}
