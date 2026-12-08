// U2 offline adapter. JC-60 evidence never grants rotation authority.
import { filingCarryContext, carriedFiling } from '../../industry-map/pipeline/filing-carry-policy.mjs';
import { filingsFromResponses } from '../../industry-map/pipeline/filings.mjs';

/** Q7=B requires an independent signed rotation carry-binding. Its admission is
 * deferred to U4, so U2 accepts no rotation carry, including valid JC-60 evidence.
 * No boolean, callback or caller-supplied context can enable this path.
 */
export function candidateCarry() { return null; }

/** Read-only JC-60 evidence inspection for offline diagnostics and tests only.
 * This is not rotation admission; never attach its result as an accepted carry.
 * Reopen the original loader rather than accept a caller-supplied context.
 */
export function inspectLegacyCarryEvidence({ root, judgment, observedOn, cutoffAt, subject, status, researchValid }) {
  if (status !== 'absent' || !researchValid || !Array.isArray(judgment?.directions)) return null;
  const representatives = judgment.directions.filter(d => d.representative.code === subject.code);
  if (representatives.length !== 1 || representatives[0].representative.market !== subject.market) return null;
  const context = filingCarryContext({ root, judgment, observedOn, reparse: filingsFromResponses });
  if (!context || Date.parse(context.policy.decidedAt) > Date.parse(cutoffAt)) return null;
  const filing = carriedFiling(context, subject.code, observedOn);
  if (!filing || filing.market !== subject.market || filing.periodEnd !== subject.periodEnd) return null;
  return { label: '財報：上季（官方資料集未列新季）', filing, availableAt: context.policy.decidedAt,
    newWinnerEligible: false, streakEligible: false, ledgerObservationEligible: false };
}

/** All-or-nothing observation intake: one carry disqualifies the whole snapshot. */
export function filingObservationEligibility(candidates) {
  const hasCarry = candidates.some(c => c.carry !== null);
  return { eligible: !hasCarry && candidates.every(c => c.status === 'available'),
    reasonCode: hasCarry ? 'ROTATION_CARRY_OBSERVATION_BLOCKED'
      : candidates.some(c => c.status !== 'available') ? 'ROTATION_FILINGS_INCOMPLETE' : null };
}
