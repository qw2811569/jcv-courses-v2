// Public whitelist projection. No filesystem paths, review or authority text.
import { verifyReceipt, memoryReceipt } from './state.mjs';
import { publicationHeader, validatePublication } from './publication-contracts.mjs';
import { publicResearchLink } from './research-disclosure.mjs';

const identifier = ref => ({ sha256: ref.sha256 });
function legacyPublicLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password
      && ![...url.searchParams.keys()].some(k => /(^|[_.-])(access_?token|token|api_?key|key|secret|sig|signature|auth|session|session_?id|password|pwd)($|[_.-])/i.test(k))) return value;
  } catch { /* private/unusable source */ }
  return null;
}

function publicDetails(details, hasResearchDisclosure) {
  if (!details) return null;
  const publicLink = hasResearchDisclosure ? publicResearchLink : legacyPublicLink;
  const sources = [], seen = new Set(); let internalSourceCount = 0;
  for (const source of details.sources) {
    const publicUrl = Object.hasOwn(source, 'internalRef') ? null : publicLink(source.url);
    if (!publicUrl) { internalSourceCount++; continue; }
    if (seen.has(publicUrl)) continue;
    seen.add(publicUrl); sources.push({ scope: source.scope, label: source.label, url: publicUrl });
  }
  return { ...Object.fromEntries(['status', 'seat', 'seatExclusions', 'majorGaps', 'factorGaps', 'expiry',
    'headline', 'scenarios', 'rankingSensitivity'].map(k => [k, details[k]])), sources, internalSourceCount };
}
function priorValues(row) {
  const v = row.valuation;
  return { factors: Object.fromEntries(Object.entries(row.factors).map(([k, f]) => [k, f.level])),
    valuation: { method: v.method, quality: v.quality, comparable: v.comparable,
      eps: v.eps ? { value: v.eps.value, periodEnd: v.eps.periodEnd } : null,
      bvps: v.bvps ? { value: v.bvps.value, periodEnd: v.bvps.periodEnd } : null,
      multiple: v.multiple?.value ?? null } };
}
export function projectPacket(assembled) {
  const a = validatePublication('assembled', verifyReceipt(assembled));
  const value = { ...publicationHeader('packet'), scope: a.scope, evaluationDate: a.evaluationDate, cutoffAt: a.cutoffAt,
    coverage: a.coverage, selectionRef: identifier(a.selectionRef), rotationPolicyRef: identifier(a.rotationPolicyRef), poolRef: identifier(a.poolRef),
    ledgerObservationEligible: false,
    directions: a.directions.map(row => ({ directionId: row.directionId, direction: row.direction,
      representative: row.representative, availability: row.availability, reasonCodes: row.reasonCodes,
      lastCompleteDate: row.lastCompleteDate, close: row.close, scores: row.scores, rank: row.rank, valuation: row.valuation,
      ...(row.researchDisclosure ? { researchDisclosure: row.researchDisclosure } : {}),
      details: publicDetails(row.details, Boolean(row.researchDisclosure)), diff: row.diff,
      carry: row.carry ? { sourceDate: row.carry.sourceDate, sourceRef: identifier(row.carry.sourceRef),
        expectedQuarter: row.carry.expectedQuarter, carriedFromQuarter: row.carry.carriedFromQuarter,
        effectiveFrom: row.carry.effectiveFrom, effectiveUntil: row.carry.effectiveUntil,
        priorValues: priorValues(row.carry.priorValues) } : null })) };
  validatePublication('packet', value);
  return memoryReceipt(value, 'packet');
}
