// Synthetic-only U5 assembly. Reopen U4 at the actual cutoff, including U4b carry.
import { admitRotation } from './admission.mjs';
import { memoryReceipt, need, sameRef } from './state.mjs';
import { publicationHeader, validatePublication } from './publication-contracts.mjs';
import { projectResearchDisclosure } from './research-disclosure.mjs';
import { calculateDirections } from '../../industry-map/pipeline/assemble.mjs';

export function assemble(options) {
  if (options.policy === null || options.policy === undefined) return null;
  const admitted = admitRotation(options);
  const { engineOptions: e } = options;
  const s = admitted.selection.value;
  need(e.date >= options.previous.rubric.value.effectiveFrom && e.date <= options.previous.rubric.value.effectiveTo,
    'ROTATION_RULE_INVALID', 'rubric outside effective window');
  const activeIds = new Set(s.directions.filter(d => d.availability === 'active').map(d => d.directionId));
  // Rank-dependent sensitivity must also exclude calculable-but-pending rows.
  const calculations = activeIds.size ? calculateDirections({ judgment: { ...admitted.judgment.value,
    directions: admitted.judgment.value.directions.filter(d => activeIds.has(d.id)) }, rubric: options.previous.rubric.value,
    market: admitted.calculationInputs.market.value, filings: admitted.calculationInputs.filings.value, evaluationDate: e.date }) : [];
  const evidenceByHash = new Map();
  const directions = s.directions.map(selection => {
    const id = selection.directionId, judgment = admitted.judgment.value.directions.find(r => r.id === id);
    const baseline = admitted.baseline.value.directions.find(r => r.directionId === id);
    const carry = admitted.carryView?.directions.find(r => r.directionId === id && r.status === 'carried') ?? null;
    const active = selection.availability === 'active';
    need(!active || baseline.status === 'calculated', 'ROTATION_BASELINE', 'active card needs reproducible calculation');
    const incumbent = selection.candidates.find(c => c.code === judgment.representative.code);
    const calculation = active ? calculations.find(c => c.directionId === id) : null;
    const diff = admitted.diff.value.directions.find(d => d.directionId === id);
    return { directionId: id, direction: judgment.direction, representative: judgment.representative,
      availability: carry ? 'carried' : selection.availability,
      reasonCodes: active ? [] : [...new Set([...selection.reasonCodes, ...(incumbent?.reasonCodes ?? []),
        ...(carry ? ['ROTATION_CARRIED_NOT_ACTIVE'] : [])])].sort(),
      lastCompleteDate: active ? e.date : carry?.sourceDate ?? selection.lastCompleteDate,
      close: calculation?.close ?? null,
      scores: calculation ? { total: calculation.scores.total, breakdown: calculation.scores.breakdown } : null,
      ...(active && incumbent.researchScoring ? { researchScoring: incumbent.researchScoring,
        researchDisclosure: projectResearchDisclosure(incumbent.researchScoring, { root: options.root, evidenceByHash }) } : {}),
      rank: null, valuation: calculation ? Object.fromEntries(['method', 'quality', 'comparable', 'fairValue', 'upsidePct', 'valuationScore']
        .map(k => [k, calculation.valuation[k]])) : null,
      details: calculation ? Object.fromEntries(['status', 'seat', 'seatExclusions', 'majorGaps', 'factorGaps', 'expiry',
        'headline', 'scenarios', 'rankingSensitivity', 'sources'].map(k => [k, calculation[k]])) : null,
      diff: Object.fromEntries(['fromCode', 'toCode', 'reasons', 'attribution', 'message', 'rotationEffect'].map(k => [k, diff[k]])),
      carry: carry ? { sourceDate: carry.sourceDate, sourceRef: carry.sourceRef,
        expectedQuarter: carry.expectedQuarter, carriedFromQuarter: carry.carriedFromQuarter,
        effectiveFrom: carry.effectiveFrom, effectiveUntil: carry.effectiveUntil, priorValues: carry.priorValues } : null };
  });
  const active = directions.filter(d => d.availability === 'active');
  for (const row of active) row.rank = 1 + active.filter(r => r.scores.total > row.scores.total).length;
  const carried = directions.filter(d => d.availability === 'carried').length;
  const value = { ...publicationHeader('assembled'), scope: active.length === 20 ? 'rotation-full' : 'rotation-partial',
    evaluationDate: e.date, cutoffAt: e.cutoffAt,
    coverage: { directions: 20, active: active.length, carried, pending: 20 - active.length - carried, label: `有效 ${active.length}/20` },
    rotationPolicyRef: options.policy.ref, poolRef: e.pool.ref, inputRef: options.result.input.ref,
    priorStateRef: e.state.ref, selectionRef: admitted.selection.ref, judgmentRef: admitted.judgment.ref,
    rubricRef: options.previous.rubric.ref, baselineRef: admitted.baseline.ref,
    priorBaselineRef: options.previous.baseline.ref, nextStateRef: admitted.nextState.ref,
    adoptionRef: admitted.adoption.ref, transitionRefs: admitted.adoption.value.eventRefs,
    sources: { marketRef: e.market.ref, filingsRef: e.filings.ref, calendarRef: e.calendar.ref,
      carryDecisionRef: admitted.carryView?.decisionRef ?? null, carryManifestRef: admitted.carryView?.manifestRef ?? null },
    ledgerObservationEligible: false, directions };
  need(sameRef(value.selectionRef, admitted.adoption.value.selectionRef), 'ROTATION_SHA', 'adoption selection mismatch');
  validatePublication('assembled', value);
  return { assembled: memoryReceipt(value, 'assembled'), admitted };
}
