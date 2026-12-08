import { canonicalJson, sha256, dateValue } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';

export const A_DEFAULT_ENABLED = true;
export const measurementContract = Object.freeze({ schema: 'imap.measurement/v1', families: ['F', 'G'], version: 'v0a', purpose: 'calculation-check', diagnosticRecurrence: 'daily-asOfDate/v1' });
export const measurementApprovalSha256 = sha256(canonicalJson(measurementContract));
// Hash the exact reviewed implementation bytes; any semantic change changes the rule identity.
import { readFileSync } from 'node:fs';
import { RENEWAL_VERSION } from '../lib/rubric-contract.mjs';
const implementationBytes = Buffer.concat(['recompute.mjs', 'ranking.mjs'].map(name => readFileSync(new URL(name, import.meta.url))));
const implementationSha256 = sha256(implementationBytes);
// Only the new F domain includes the additional implementation bytes. Existing
// A/F/G identities and the signed A measurement approval keep their exact SHA.
const renewalImplementationSha256 = sha256(Buffer.concat([implementationBytes, readFileSync(new URL('./recompute-2027.mjs', import.meta.url))]));
export const defaultConfig = () => {
  const config = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
  if (config.aApprovalFile === 'measurement-approval.json') config.aApprovalBytes = readFileSync(new URL('./measurement-approval.json', import.meta.url), 'utf8');
  return config;
};
const definitions = {
  A: { id: 'relative-return-20d/v1', version: 'v1', operator: 'gt', rhs: '0', tolerance: null },
  F: { id: 'threshold-identity/v1', version: 'v1', operator: 'eq', rhs: null, tolerance: null },
  G: { id: 'expiry-inclusive/v1', version: 'v1', operator: 'eq', rhs: null, tolerance: null },
};
export function makeRule(family, parameters) {
  const definition = definitions[family];
  if (!definition) throw new TypeError('unsupported_rule');
  const selectedImplementation = family === 'F' && parameters?.rubricVersion === RENEWAL_VERSION ? renewalImplementationSha256 : implementationSha256;
  return { ...definition, sha256: sha256(canonicalJson({ ...definition, implementationSha256: selectedImplementation })), parameters };
}
export function ruleSupported(prediction) {
  try {
    validateSnapshot('prediction', prediction, 'unsupported_rule');
    const expected = makeRule(prediction.family, prediction.rule.parameters);
    return canonicalJson(expected) === canonicalJson(prediction.rule)
      && prediction.rule.version === 'v1'
      && (prediction.family !== 'G' || /^(?:factors\.(?:轉|缺|漲|財)|catalyst|valuation)(?:\.sources\[\d+\])?$|^valuation\.eps$/.test(prediction.rule.parameters.subjectPath));
  } catch { return false; }
}
export function expirySubjects(row) {
  const result = [];
  for (const [path, value] of [...Object.entries(row.factors).map(([name, item]) => ['factors.' + name, item]), ['valuation', row.valuation], ['catalyst', row.catalyst]]) {
    if (value.validUntil) result.push({ path, validUntil: value.validUntil });
    for (const [index, source] of (value.sources ?? []).entries()) if (source.validUntil) result.push({ path: `${path}.sources[${index}]`, validUntil: source.validUntil });
  }
  if (row.valuation.eps?.periodEnd) result.push({ path: 'valuation.eps', validUntil: row.valuation.validUntil });
  return result;
}
export function getSubject(row, path) {
  return path.replaceAll(/\[(\d+)\]/g, '.$1').split('.').reduce((value, key) => value?.[key], row);
}
export function diagnosticWindow(date) {
  dateValue(date);
  return { baselineDate: date, targetDate: date, dueAt: date + 'T00:00:00+08:00', settleBy: date + 'T23:59:59+08:00', periodStart: null, periodEnd: null, horizonSessions: null, calendarSha256: null };
}
