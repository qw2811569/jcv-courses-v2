// U4a is deliberately TEST-only. It cannot authorize a real policy or persist state.
import { readFileSync } from 'node:fs';
import { readRef, parseJson, verifyReferences, validateChain, validateContract, canonicalSha256, sha256 } from './contracts.mjs';
import { memoryReceipt, verifyReceipt, same, sameRef, need, isTimestamp } from './state.mjs';
import { selectRotation } from './select.mjs';
import { revalidateCandidateFilings } from './candidate-filings.mjs';
import { readCandidateMarket } from './candidate-market.mjs';
import { decimalExact, compareExact } from './exact.mjs';
import { verifyIntakeV2Candidate } from './research-intake-v2.mjs';
import { calculationInputs, evaluateDirections, buildBaseline, verifyBaseline, u4Header } from './baseline.mjs';
import { directionDiff } from './diff.mjs';
import { buildTransitions, appendTransitions } from './transition.mjs';
import { validateJudgment } from '../../industry-map/lib/judgment-validation.mjs';
import { computeValuation, RUBRIC_V1, RUBRIC_V2 } from '../../industry-map/lib/valuation-math.mjs';
import { expiredPaths } from '../../industry-map/pipeline/assemble.mjs';
import { revalidateCarryBinding } from './carry-binding.mjs';
import { carrySelectionView, requireVerifiedCarry } from './carry-state.mjs';

const end = s => Date.parse(s?.length === 10 ? `${s}T23:59:59.999+08:00` : s);
/** TEST component binding; U4b still owns the complete R9/consumer manifest. */
export function admissionImplementation() {
  return { ...u4Header('admission-implementation'), files: ['admission', 'transition', 'diff', 'baseline', 'contracts', 'exact',
    'select', 'state', 'pin', 'candidate-market', 'price-dependencies', 'candidate-filings', 'carry-adapter',
    'carry-binding', 'carry-implementation', 'carry-state', 'research-intake-v2'].map(name => ({
    module: `rotation/${name}.mjs`, sha256: sha256(readFileSync(new URL(`./${name}.mjs`, import.meta.url))) })) };
}
function at(value, cutoff) { return isTimestamp(value) && Date.parse(value) <= cutoff; }
function researchSlice(candidate, direction, { root, cutoffAt, date, rubricVersion }) {
  const r = candidate.research, cutoff = Date.parse(cutoffAt), validity = candidate.validity;
  need(r.status === 'complete' && r.missingFields.length === 0 && candidate.reviewRefs.length > 0
    && [r.producedAt, r.reviewAvailableAt, r.availableAt, r.approvedAt, r.effectiveFrom, validity.availableAt].every(v => at(v, cutoff))
    && validity.validFrom <= date && cutoff <= end(validity.validUntil)
    && [r.invalidatedAt, validity.invalidatedAt].every(v => v === null || cutoff < Date.parse(v))
    && r.fieldEvidence.every(e => at(e.sourceAvailableAt, cutoff) && at(e.validFrom, cutoff)
      && cutoff <= end(e.validUntil) && (e.invalidatedAt === null || cutoff < Date.parse(e.invalidatedAt))),
  'ROTATION_RESEARCH', 'research is missing, future, expired or invalidated');
  const slice = parseJson(readRef(candidate.researchSliceRef, { root }));
  const v2 = slice.schema === 'imap.rotation-research-slice/TEST-v2';
  need((v2 || slice.schema === 'imap.rotation-research-slice/TEST-v1') && slice.provenance === 'TEST/SYNTHETIC'
    && slice.directionId === direction.directionId && slice.code === candidate.code && slice.market === candidate.market
    && r.researchVersionSha === candidate.researchSliceRef.sha256 && sameRef(r.locator?.artifactRef, candidate.researchSliceRef)
    && slice.rubricVersion === rubricVersion && slice.periodEnd === validity.periodEnd,
  'ROTATION_RESEARCH', 'full exact candidate slice identity/version required');
  const row = slice.direction;
  validateJudgment({ schema: 'imap.judgment/v2', bundleId: '2026-01-01-test-synthetic-validation', rubricVersion,
    basedOn: { kind: 'judgment-v2', ...candidate.researchSliceRef }, directions: [row] });
  need(row.id === direction.directionId && row.direction === direction.name && row.representative.code === candidate.code
    && row.representative.name === candidate.name && same([...row.members].sort(), direction.candidates.map(c => c.code).sort())
    && same(slice.factors, row.factors) && same(slice.valuation, row.valuation)
    && same(slice.catalyst, row.catalyst) && slice.headlineTemplate === row.headlineTemplate,
  'ROTATION_RESEARCH', 'complete research must travel with representative, members and direction');
  need(typeof slice.author === 'string' && slice.author.trim() && expiredPaths(row, date).length === 0,
    'ROTATION_RESEARCH', 'author identity or underlying research validity missing');
  const fields = ['factors', 'valuation', 'catalyst', 'headlineTemplate'];
  need(fields.every(field => sameRef(r[({ factors: 'factorsRef', valuation: 'valuationInputsRef', catalyst: 'catalystRef', headlineTemplate: 'headlineTemplateRef' })[field]], candidate.researchSliceRef)
    && r.fieldEvidence.some(e => e.jsonPointer === `/${field}` && sameRef(e.valueRef, candidate.researchSliceRef)
      && candidate.reviewRefs.some(ref => sameRef(ref, e.reviewRef)))), 'ROTATION_RESEARCH', 'field/review bindings incomplete');
  if (!v2) for (const ref of candidate.reviewRefs) {
    const review = parseJson(readRef(ref, { root }));
    need(review.schema === 'imap.rotation-research-review/TEST-v1' && review.provenance === 'TEST/SYNTHETIC'
      && review.result === 'pass' && typeof review.reviewer === 'string' && review.reviewer.trim()
      && review.reviewer.trim().toLowerCase() !== slice.author.trim().toLowerCase()
      && sameRef(review.researchRef, candidate.researchSliceRef)
      && at(review.availableAt, cutoff) && Date.parse(review.availableAt) <= Date.parse(r.reviewAvailableAt)
      && same([...review.fields].sort(), fields.sort()), 'ROTATION_REVIEW', 'independent exact full-slice review required');
  }
  return slice;
}

function verifyQualification(slice, candidate, direction, options, calculations, intake) {
  const { directionId } = direction;
  const row = slice.direction;
  const stock = calculations.market.value.stocks.find(s => s.code === candidate.code && s.market === candidate.market);
  const filing = calculations.filings.value.stocks.find(s => s.code === candidate.code && s.market === candidate.market);
  // This function is called only for U3-qualified candidates. Missing required
  // calculation inputs must reject that claim, never skip its verification.
  need(stock?.close && filing, 'ROTATION_QUALIFICATION', 'qualified candidate lacks same-day calculation inputs');
  const q = options.qualifications.find(r => r.value.directionId === directionId
    && r.value.code === candidate.code && r.value.market === candidate.market).value;
  const v2 = q.schema === 'imap.rotation-qualification/TEST-v2';
  need(v2 === (slice.schema === 'imap.rotation-research-slice/TEST-v2'),
    'ROTATION_QUALIFICATION', 'qualification version must match the research slice');
  if (v2) verifyIntakeV2Candidate({ ...intake, qualification: q, candidate, direction, slice, date: options.date, cutoffAt: options.cutoffAt });
  const v = row.valuation, input = { method: v.method === 'conditional' ? 'pe' : v.method, quality: v.quality, comparable: v.comparable, close: stock.close };
  if (input.method === 'pe') Object.assign(input, { eps: v.eps.value, multiple: v.multiple.value });
  if (input.method === 'pb') {
    input.bvps = v.bvps.value;
    if (v.pb.mode === 'fixed') input.pb = v.pb.value;
    else {
      const declared = candidate.peerDependencies.peers.filter(p => p.code === v.pb.peer.code);
      need(candidate.peerDependencies.status === 'complete' && declared.length === 1,
        'ROTATION_PEER_BINDING', 'reviewed PB valuation needs its exact peer declared in the pool');
      const prices = calculations.market.value.stocks.filter(s => s.code === declared[0].code && s.market === declared[0].market);
      need(prices.length === 1 && prices[0].close, 'ROTATION_PEER_MISSING', 'required PB peer has no same-day price');
      const peer = prices[0];
      input.peer = { close: peer.close, bvps: v.pb.peerBvps.value };
    }
  }
  const value = computeValuation(input, options.rubricVersion === '2026-10-09-negval' ? RUBRIC_V2 : RUBRIC_V1);
  const upside = q.upsidePct === null || v2 ? q.upsidePct : decimalExact(q.upsidePct);
  need(decimalExact(q.financialFactor) === decimalExact(String(row.factors.財.level))
    && q.valuationComparable === v.comparable && (upside === null ? value.upsidePct === null
      : value.upsidePct && compareExact(upside, value.upsidePct.exact) === 0)
    && q.epsWindowStale === (!!v.eps?.periodEnd && filing.periodEnd > v.eps.periodEnd),
  'ROTATION_QUALIFICATION', 'U3 qualifications must recompute from the exact research and same-day inputs');
}

/** Returns candidates only. Null policy touches no other argument, file or callback. */
export function admitRotation(options) {
  if (options.policy === null || options.policy === undefined) return null;
  const { policy, purpose, root, engineOptions, result, delegation, verifyTestAuthority, previous,
    verifiedCarry = null, overrideCommit = null, existingEvents = [], proposedJudgment = null } = options;
  const p = verifyReceipt(policy, 'policy');
  need(purpose === 'synthetic-test' && p.provenance === 'TEST/SYNTHETIC' && p.status === 'pending' && p.ownerRuling === null,
    'ROTATION_U4_SYNTHETIC_ONLY', 'production and approved policies remain closed pending U4b/R9');
  if (verifiedCarry !== null) requireVerifiedCarry(verifiedCarry);
  need(delegation && typeof verifyTestAuthority === 'function', 'ROTATION_AUTHORIZATION', 'independently verified TEST delegation required');
  const d = verifyReceipt(delegation), cutoff = Date.parse(engineOptions.cutoffAt);
  need(d.schema === 'imap.rotation-delegation/TEST-v1' && d.provenance === 'TEST/SYNTHETIC' && d.mode === 'simulation'
    && at(d.availableAt, cutoff) && d.validFrom <= engineOptions.date && engineOptions.date <= d.validUntil
    && p.validFrom <= engineOptions.date && engineOptions.date <= p.validUntil
    && sameRef(d.policyRef, policy.ref) && sameRef(d.poolRef, engineOptions.pool.ref)
    && sameRef(d.implementationRef, p.implementationRef) && sameRef(d.calendarRef, engineOptions.calendar.ref)
    && sameRef(d.priorStateRef, engineOptions.state.ref) && sameRef(d.baselineRef, previous?.baseline?.ref),
  'ROTATION_AUTHORIZATION', 'delegation exact bindings, availability or validity differ');
  need(verifyTestAuthority(delegation, { policy, engineOptions, previous }) === true,
    'ROTATION_AUTHORIZATION', 'role/model names are not owner authority');
  need(same(parseJson(readRef(p.implementationRef, { root })), admissionImplementation()),
    'ROTATION_IMPLEMENTATION', 'TEST delegated implementation bytes differ');
  need(sameRef(policy.ref, engineOptions.policy.ref) && purpose === engineOptions.purpose
    && engineOptions.runMode === 'full' && engineOptions.fullStatus === 'succeeded'
    && result?.selection && result?.nextState && !result.replayed,
  'ROTATION_FULL_REQUIRED', 'original successful U3 full proposal required');
  verifyReferences(p, { root }); verifyReferences(engineOptions.pool.value, { root });
  for (const receipt of [engineOptions.policy, engineOptions.pool, engineOptions.calendar, engineOptions.state,
    engineOptions.market, engineOptions.filings, ...engineOptions.qualifications, ...(engineOptions.pins ?? []),
    ...(engineOptions.overrides ?? []), ...(engineOptions.decisionSelections ?? []), ...(engineOptions.commit ? [engineOptions.commit] : [])]) {
    verifyReceipt(receipt); verifyReferences(receipt.value, { root });
  }
  need(engineOptions.filings.value.candidates.every(c => c.carry === null), 'ROTATION_CARRY_BLOCKED', 'carry metadata is not verified carry authority');
  const marketReadback = readCandidateMarket(engineOptions.market.ref, { root });
  need(same(marketReadback.value, engineOptions.market.value), 'ROTATION_REBUILD', 'U1 raw readback differs');
  revalidateCandidateFilings(engineOptions.filings.value, { root });
  const recomputed = selectRotation(engineOptions);
  need(same(result, recomputed), 'ROTATION_REBUILD', 'U3 result differs from deterministic rebuild');
  validateChain({ policy, pool: engineOptions.pool, state: engineOptions.state, selection: result.selection,
    nextState: result.nextState, transitions: result.transitions });
  verifyBaseline({ ...previous, state: engineOptions.state, originRef: p.baselineRef });
  need(sameRef(result.selection.value.judgmentRef, previous.judgment.ref), 'ROTATION_SHA', 'selection must bind the previous judgment');
  const calc = calculationInputs(engineOptions), slices = new Map(), intake = { root, cache: new Map() };
  for (const direction of engineOptions.pool.value.directions) for (const candidate of direction.candidates) {
    const assessment = result.selection.value.directions.find(r => r.directionId === direction.directionId).candidates.find(r => r.code === candidate.code);
    // Expired/missing non-winners remain excluded; any adopted slice must pass below.
    if (assessment.status !== 'qualified') continue;
    const slice = researchSlice(candidate, direction, { root, cutoffAt: engineOptions.cutoffAt, date: engineOptions.date, rubricVersion: previous.rubric.value.version });
    verifyQualification(slice, candidate, direction, { ...engineOptions, rubricVersion: previous.rubric.value.version }, calc, intake);
    slices.set(`${direction.directionId}:${candidate.code}`, slice.direction);
  }
  const requests = engineOptions.overrides ?? [], due = requests.filter(r => r.value.targetEffectiveDate === engineOptions.date);
  need(same(d.overrideRefs, requests.map(r => r.ref)), 'ROTATION_OVERRIDE', 'every original override needs exact TEST delegation');
  let selection = result.selection, nextState = result.nextState;
  if (due.length) {
    need(overrideCommit, 'ROTATION_OVERRIDE_COMMIT', 'override needs successful full commit evidence');
    const c = verifyReceipt(overrideCommit);
    need(c.schema === 'imap.rotation-override-full/TEST-v1' && c.provenance === 'TEST/SYNTHETIC'
      && sameRef(c.inputRef, result.input.ref) && sameRef(c.priorStateRef, engineOptions.state.ref)
      && sameRef(c.selectionRef, result.selection.ref) && same(c.overrideRefs, due.map(r => r.ref))
      && c.effectiveAt === engineOptions.cutoffAt && c.commitId && c.intentRef,
    'ROTATION_OVERRIDE_COMMIT', 'override commit must bind the original proposal, requests and prior state');
    verifyReferences(c, { root });
    const selected = structuredClone(selection.value), state = structuredClone(nextState.value);
    for (const request of due) {
      const r = request.value, row = selected.directions.find(d => d.directionId === r.directionId);
      need(row.pin.status === 'none' && row.candidates.find(c => c.code === r.toCode)?.newWinnerEligible
        && slices.has(`${r.directionId}:${r.toCode}`), 'ROTATION_OVERRIDE', 'override cannot bypass pin or candidate qualification');
      Object.assign(row, { selectedCode: r.toCode, researchSliceRef: r.exactResearchRef, availability: 'active', reasonCodes: [] });
      Object.assign(state.directions.find(d => d.directionId === r.directionId), { incumbent: r.toCode, selectedAt: engineOptions.date,
        eligibleHoldingSessions: 0, route: 'none', challenger: null, streak: 0, streakKey: null, streakKeySha: null,
        pendingDecision: null, pendingDecisionRef: null });
    }
    validateContract('selection', selected); selection = memoryReceipt(selected, 'selection');
    state.selectionRef = selection.ref; validateContract('state', state); nextState = memoryReceipt(state, 'state');
  }
  const handovers = result.transitions.filter(t => t.value.action === 'rotate').length + due.length;
  need(handovers <= p.parameters.maxDirectionsPerEffectiveDate, 'ROTATION_OVERRIDE_QUOTA', 'combined automatic/override quota exceeded');
  const directions = selection.value.directions.map(row => {
    const prior = previous.judgment.value.directions.find(d => d.id === row.directionId);
    need(prior, 'ROTATION_IDENTITY', 'stable direction history missing');
    if (row.selectedCode === null) return structuredClone(prior);
    const slice = slices.get(`${row.directionId}:${row.selectedCode}`);
    need(slice, 'ROTATION_RESEARCH', 'selected candidate lacks an independently reviewed full slice');
    return structuredClone(slice);
  });
  const identity = canonicalSha256({ delegationRef: delegation.ref, selectionRef: selection.ref, priorJudgmentRef: previous.judgment.ref });
  const judgment = memoryReceipt({ schema: 'imap.judgment/v2', bundleId: `${engineOptions.date}-test-synthetic-rotation-${identity}`,
    rubricVersion: previous.rubric.value.version, basedOn: { kind: 'judgment-v2', ...previous.judgment.ref }, directions }, 'judgment');
  validateJudgment(judgment.value);
  if (proposedJudgment) need(same(verifyReceipt(proposedJudgment), judgment.value), 'ROTATION_JUDGMENT', 'representative-only or other unbound judgment edit refused');
  let carryView = null;
  if (verifiedCarry !== null) {
    revalidateCarryBinding(verifiedCarry, { root, policy, pool: engineOptions.pool, selection, state: engineOptions.state,
      calendar: engineOptions.calendar, market: engineOptions.market, filings: engineOptions.filings,
      targetJudgment: judgment, cutoffAt: engineOptions.cutoffAt, delegationRef: delegation.ref, baselineRef: previous.baseline.ref });
    carryView = carrySelectionView({ verifiedCarry, selection, judgment, state: engineOptions.state, cutoffAt: engineOptions.cutoffAt });
  }
  const baseline = buildBaseline({ judgment, rubric: previous.rubric, ...calc, state: nextState, date: engineOptions.date,
    originRef: p.baselineRef, priorBaselineRef: previous.baseline.ref });
  need(selection.value.directions.filter(d => d.availability === 'active').every(d =>
    baseline.value.directions.find(b => b.directionId === d.directionId)?.status === 'calculated'),
  'ROTATION_BASELINE', 'active admitted representatives require a calculable baseline');
  const diff = directionDiff({ previous: previous.baseline, current: baseline.value.directions, oldJudgment: previous.judgment,
    newJudgment: judgment, oldRubric: previous.rubric, newRubric: previous.rubric,
    oldMarket: previous.market, oldFilings: previous.filings, ...calc, date: engineOptions.date });
  const events = buildTransitions({ result, overrides: due, overrideCommit, selection, nextState, judgment, baseline, delegation });
  const append = appendTransitions(existingEvents, events);
  const adoption = memoryReceipt({ ...u4Header('adoption'), status: 'proposed', delegationRef: delegation.ref,
    policyRef: policy.ref, poolRef: engineOptions.pool.ref, priorStateRef: engineOptions.state.ref,
    inputRef: result.input.ref, sourceSelectionRef: result.selection.ref, selectionRef: selection.ref,
    judgmentRef: judgment.ref, baselineRef: baseline.ref, nextStateRef: nextState.ref, diffRef: diff.ref,
    eventRefs: events.map(e => e.ref), overrideCommitRef: overrideCommit?.ref ?? null,
    ...(carryView ? { carryBindingRef: carryView.manifestRef, carryDecisionRef: carryView.decisionRef } : {}) }, 'adoption');
  return { adoption, judgment, baseline, diff, selection, nextState, events: append.events, appendedEvents: append.appended,
    calculationInputs: calc, effectiveState: engineOptions.state, ...(carryView ? { carryView } : {}) };
}
