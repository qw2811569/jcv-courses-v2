// U3 pure TEST/SYNTHETIC engine. No runtime wiring, file IO, fetch, clock or RNG.
import r1 from '../../../../scripts/imap/rotation-research-intake-r1.json' with { type: 'json' };
import { validateContract, validateQualificationV2, nextStreak, validateCancellation } from './contracts.mjs';
import { parseExact, decimalExact, compareExact, exactValue, windowMetrics, compareDecisionOrder } from './exact.mjs';
import { validateCandidateMarket } from './candidate-market.mjs';
import { validateCandidateFilings } from './candidate-filings.mjs';
import { evaluatePin, reserveOverrideSlots } from './pin.mjs';
import { need, sameRef, same, header, memoryReceipt, verifyReceipt, syntheticContext, verifyPriorState,
  sessionContext, holdingSessions, streakIdentity, isTimestamp } from './state.mjs';

// General fraction operations keep policy numbers out of binary floating point.
const fraction = (n, d) => {
  let a = n < 0n ? -n : n, b = d;
  while (b) [a, b] = [b, a % b];
  return `${n / a}/${d / a}`;
};
const add = (x, y) => { const a = parseExact(x), b = parseExact(y); return fraction(a.n * b.d + b.n * a.d, a.d * b.d); };
const subtract = (x, y) => { const b = parseExact(y); return add(x, `${-b.n}/${b.d}`); };
const multiply = (x, y) => { const a = parseExact(x), b = parseExact(y); return fraction(a.n * b.n, a.d * b.d); };
const compareCode = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const rosterKeys = (directions, candidatesKey) => directions
  .flatMap(d => d[candidatesKey].map(c => `${d.directionId}/${c.code}/${c.market}`)).sort();
const r1Roster = rosterKeys(r1.directions, 'stocks');
const clearStreak = () => ({ route: 'none', challengerCode: null, gap: null, selectionMargin: null, priority: null,
  streakDays: 0, streakKey: null, streakKeySha: null, streakQualified: false });

/** U1 provides exact endpoint returns. Policy supplies clamping and weighting. */
export function scoreCandidate(stock, parameters) {
  const project = window => {
    const { stockReturn, benchmarkReturn, excessReturn } = windowMetrics(Object.fromEntries(
      Object.entries(window.endpoints).map(([k, endpoint]) => [k, endpoint.value])));
    const raw = add(decimalExact(parameters.momentumOffset), excessReturn.exact);
    const min = decimalExact(parameters.momentumMin), max = decimalExact(parameters.momentumMax);
    const momentum = exactValue(compareExact(raw, min) < 0 ? min : compareExact(raw, max) > 0 ? max : raw);
    return { start: window.start, end: window.end, endpoints: window.endpoints,
      stockBasis: window.stockBasis, benchmarkBasis: window.benchmarkBasis,
      compatibilityTotalReturnPct8: null, stockReturn, benchmarkReturn, excessReturn, momentum };
  };
  const short = project(stock[`window${parameters.windows.short}`]), long = project(stock[`window${parameters.windows.long}`]);
  return { window20: short, window60: long, score: exactValue(add(
    multiply(short.momentum.exact, decimalExact(parameters.weights.short)),
    multiply(long.momentum.exact, decimalExact(parameters.weights.long)))) };
}

function assess(candidate, direction, context) {
  const { market, filings, qualifications, date, cutoffAt, parameters: p, inputRefs, sessions } = context;
  const identity = r => r.directionId === direction.directionId && r.code === candidate.code && r.market === candidate.market;
  const quotes = market.candidates.filter(identity), reports = filings.candidates.filter(identity);
  need(quotes.length === 1 && reports.length === 1, 'ROTATION_INPUT', 'one market/filings assessment per pool candidate required');
  const quote = quotes[0], filing = reports[0];
  const stock = market.stocks.find(s => s.code === candidate.code && s.market === candidate.market);
  need(stock && sameRef(filing.researchSliceRef, candidate.researchSliceRef), 'ROTATION_INPUT', 'stock or exact filing research binding missing');
  const qualification = qualifications.find(q => identity(q.value));
  need(qualification, 'ROTATION_INPUT', 'explicit synthetic qualification required for every candidate');
  const q = verifyReceipt(qualification);
  const v2 = q.schema === 'imap.rotation-qualification/TEST-v2';
  if (v2) validateQualificationV2(q);
  need((v2 || q.schema === 'imap.rotation-qualification/TEST-v1') && q.provenance === 'TEST/SYNTHETIC'
    && sameRef(q.researchSliceRef, candidate.researchSliceRef)
    && typeof q.valuationComparable === 'boolean' && typeof q.epsWindowStale === 'boolean'
    && typeof q.financialFactor === 'string' && (q.upsidePct === null || typeof q.upsidePct === 'string')
    && isTimestamp(q.availableAt) && Date.parse(q.availableAt) <= Date.parse(cutoffAt),
  'ROTATION_QUALIFICATION', 'invalid, future or unbound qualification');
  decimalExact(q.financialFactor);
  const upside = q.upsidePct === null || v2 ? q.upsidePct : decimalExact(q.upsidePct);
  const reasonCodes = [...quote.reasonCodes, ...stock.reasonCodes];
  let dataAvailability = 'available';
  if (filing.carry !== null) { dataAvailability = 'carry'; reasonCodes.push('ROTATION_CARRY_BLOCKED'); }
  else if (filing.status !== 'available') { dataAvailability = filing.status; reasonCodes.push(filing.detailCode); }
  else if (quote.dataAvailability !== 'available' || stock.dataAvailability !== 'available') dataAvailability = 'absent';
  if (filing.researchStatus !== 'valid' || candidate.research.status !== 'complete'
    || candidate.peerDependencies.status === 'pending') reasonCodes.push('ROTATION_RESEARCH_INVALID');
  const end = v => Date.parse(v?.length === 10 ? `${v}T23:59:59.999+08:00` : v);
  const research = candidate.research, validity = candidate.validity, cutoff = Date.parse(cutoffAt);
  if (!research.availableAt || !research.approvedAt || !research.effectiveFrom
    || [research.availableAt, research.approvedAt, research.effectiveFrom, validity.availableAt].some(v => Date.parse(v) > cutoff)
    || validity.validFrom > date || cutoff > end(validity.validUntil)
    || [research.invalidatedAt, validity.invalidatedAt].some(v => v && Date.parse(v) <= cutoff)
    || research.fieldEvidence.some(e => Date.parse(e.sourceAvailableAt) > cutoff || Date.parse(e.validFrom) > cutoff
      || cutoff > end(e.validUntil) || (e.invalidatedAt && Date.parse(e.invalidatedAt) <= cutoff))) reasonCodes.push('ROTATION_RESEARCH_STALE');
  if (stock.dataDate !== date || Date.parse(stock.availableAt) > cutoff || Date.parse(filing.availableAt) > cutoff) reasonCodes.push('ROTATION_INPUT_STALE');
  for (const w of [p.windows.short, p.windows.long]) {
    const window = stock[`window${w}`];
    if (!window || window.start !== sessions.dates.at(-w - 1) || window.end !== date) reasonCodes.push('ROTATION_WINDOW_MISSING');
  }
  const expectedPeers = candidate.peerDependencies.peers.map(peer => `${peer.market}:${peer.code}`).sort();
  need(same([...quote.peerKeys].sort(), expectedPeers), 'ROTATION_INPUT', 'peer set differs from policy-bound pool');
  for (const peer of candidate.peerDependencies.peers) {
    const price = market.stocks.find(s => s.code === peer.code && s.market === peer.market);
    if (!price || price.dataAvailability !== 'available' || price.dataDate !== date
      || Date.parse(price.availableAt) > cutoff || peer.validity.validFrom > date || cutoff > end(peer.validity.validUntil)) reasonCodes.push('ROTATION_PEER_UNAVAILABLE');
  }
  if (reasonCodes.length && dataAvailability === 'available') dataAvailability = 'stale';
  const qualified = reasonCodes.length === 0;
  const eligibilityReasons = [];
  if (compareExact(decimalExact(q.financialFactor), decimalExact(p.newWinner.financialFactorMin)) < 0) eligibilityReasons.push('ROTATION_FINANCIAL_FACTOR');
  if (p.newWinner.requireComparable && !q.valuationComparable) eligibilityReasons.push('ROTATION_NOT_COMPARABLE');
  if (upside === null || compareExact(upside, decimalExact(p.newWinner.upsidePctMin)) < 0) eligibilityReasons.push('ROTATION_NEGATIVE_UPSIDE');
  if (p.newWinner.requireFreshEpsWindow && q.epsWindowStale) eligibilityReasons.push('ROTATION_EPS_STALE');
  const newWinnerEligible = qualified && filing.newWinnerEligible && filing.streakEligible && !eligibilityReasons.length;
  return { code: candidate.code, market: candidate.market, researchSliceRef: candidate.researchSliceRef,
    researchEvidenceRef: candidate.researchSliceRef, qualificationRef: qualification.ref,
    status: qualified ? 'qualified' : 'excluded', reasonCodes: [...new Set(reasonCodes)].sort(),
    qualifiedReasons: qualified ? ['TEST_SYNTHETIC_DATA_RESEARCH_VALID'] : [], dataAvailability,
    newWinnerEligible, eligibilityReasons: newWinnerEligible ? ['TEST_SYNTHETIC_NEW_WINNER_QUALIFIED'] : [...eligibilityReasons, ...reasonCodes],
    ...(qualified ? scoreCandidate(stock, p) : { window20: null, window60: null, score: null }),
    ...(qualified && v2 ? { researchScoring: q.researchScoring } : {}),
    dataDate: date, availableAt: cutoffAt, inputRefs };
}

/** Null policy returns before *any* other option is inspected. */
export function selectRotation(options) {
  if (options.policy === null || options.policy === undefined) return null;
  const { policy, pool, state, calendar, market: marketReceipt, filings: filingsReceipt,
    qualifications, judgmentRef, date, cutoffAt, purpose, pins = [], overrides = [], decisionSelections = [],
    fullStatus = 'succeeded', runMode = 'full', commit = null } = options;
  const ctx = syntheticContext(policy, pool, purpose), p = ctx.parameters;
  const sessions = sessionContext(calendar, date, p.windows.long);
  const prior = verifyPriorState(state, { policy, pool, calendar, date });
  need(isTimestamp(cutoffAt) && new Intl.DateTimeFormat('en-CA', { timeZone: ctx.policy.timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(cutoffAt)) === date, 'ROTATION_INPUT', 'explicit same-day cutoff required');
  need(['full', 'critical-early'].includes(runMode) && ['succeeded', 'unavailable'].includes(fullStatus), 'ROTATION_INPUT', 'unknown full status/run mode');
  const decisionAt = pending => {
    const original = decisionSelections.find(r => sameRef(r.ref, pending.decisionRef));
    need(original, 'ROTATION_PENDING_EVIDENCE', 'frozen decision selection receipt required');
    const decision = verifyReceipt(original, 'selection');
    need(decision.evaluationDate === pending.decisionDate && sameRef(decision.policyRef, policy.ref)
      && sameRef(decision.poolRef, pool.ref), 'ROTATION_PENDING_EVIDENCE', 'original decision binding differs');
    return decision.cutoffAt;
  };
  if (runMode !== 'full') return { blocked: true, reasonCode: 'ROTATION_FULL_REQUIRED',
    selection: null, nextState: state, transitions: [], pendingDecisions: [] };
  if (date < ctx.policy.validFrom || date > ctx.policy.validUntil) {
    const due = prior.directions.some(row => row.pendingDecision?.status === 'pending' && row.pendingDecision.effectiveDate <= date);
    need(due, 'ROTATION_VALIDITY', 'evaluation outside policy period');
    return cancelUnavailable({ state, date, cutoffAt, policy, pool, decisionAt, reason: 'ROTATION_POLICY_EXPIRED' });
  }
  // Early/failed global batches cannot increment even one direction or reset a champion.
  if (fullStatus !== 'succeeded') return cancelUnavailable({ state, date, cutoffAt, policy, pool, decisionAt, reason: 'ROTATION_FULL_REQUIRED' });
  const market = verifyReceipt(marketReceipt), filings = verifyReceipt(filingsReceipt);
  validateCandidateMarket(market); validateCandidateFilings(filings);
  need(market.provenance === 'TEST/SYNTHETIC' && filings.provenance === market.provenance
    && sameRef(market.poolRef, pool.ref) && sameRef(filings.poolRef, pool.ref) && sameRef(market.calendarRef, calendar.ref)
    && market.tradeDate === date && filings.observedOn === date && market.cutoffAt === cutoffAt && filings.cutoffAt === cutoffAt,
  'ROTATION_INPUT', 'U1/U2 pool/calendar/date/cutoff mismatch');
  need(Array.isArray(qualifications) && qualifications.length === market.candidates.length
    && new Set(qualifications.map(q => `${q.value.directionId}:${q.value.code}`)).size === qualifications.length,
  'ROTATION_INPUT', 'unique complete qualification set required');
  if (qualifications.some(q => q.value.schema === 'imap.rotation-qualification/TEST-v2')) {
    need(same(rosterKeys(ctx.pool.directions, 'candidates'), r1Roster),
      'ROTATION_RESEARCH', 'v2 selections require the complete R1 direction, code and market roster');
  }
  need(new Set(pins.map(pin => pin.value.directionId)).size === pins.length
    && pins.every(pin => ctx.pool.directions.some(d => d.directionId === pin.value.directionId)), 'ROTATION_PIN', 'duplicate/unknown pin direction');
  const sortedQualifications = [...qualifications].sort((a, b) => compareCode(a.ref.path, b.ref.path));
  const sortedPins = [...pins].sort((a, b) => a.value.directionId - b.value.directionId);
  const sortedOverrides = [...overrides].sort((a, b) => a.value.directionId - b.value.directionId);
  const input = memoryReceipt({ provenance: 'TEST/SYNTHETIC', date, cutoffAt, marketRef: marketReceipt.ref,
    filingsRef: filingsReceipt.ref, calendarRef: calendar.ref, judgmentRef,
    qualificationRefs: sortedQualifications.map(q => q.ref), pinRefs: sortedPins.map(pin => pin.ref),
    overrideRefs: sortedOverrides.map(r => r.ref) }, 'input');
  if (prior.directions[0].lastEvaluatedDate === date) {
    need(sameRef(prior.canonicalInputRef, input.ref), 'ROTATION_SAME_DAY', 'first canonical full already evaluated; changed same-day input refused');
    return { replayed: true, selection: null, nextState: state, transitions: [], pendingDecisions: [], input };
  }
  const inputRefs = [marketReceipt.ref, filingsReceipt.ref, ...sortedQualifications.map(q => q.ref), ...sortedPins.map(pin => pin.ref), ...sortedOverrides.map(r => r.ref)];
  const pendingDecisions = [], actions = new Map();
  const lastSelection = decisionSelections.find(r => sameRef(r.ref, prior.selectionRef));
  if (lastSelection) verifyReceipt(lastSelection, 'selection');
  const directions = [...ctx.pool.directions].sort((a, b) => a.directionId - b.directionId).map(direction => {
    const old = prior.directions.find(r => r.directionId === direction.directionId);
    const candidates = [...direction.candidates].sort((a, b) => compareCode(a.code, b.code)).map(c => assess(c, direction,
      { market, filings, qualifications, date, cutoffAt, parameters: p, inputRefs, sessions }));
    const incumbent = candidates.find(c => c.code === old.incumbent), incumbentComparable = incumbent.status === 'qualified';
    const pin = evaluatePin({ request: pins.find(pin => pin.value.directionId === direction.directionId), priorPinRef: old.pinRef,
      policy, pool, direction, incumbent: old.incumbent, date, cutoffAt, calendar, available: incumbentComparable });
    const row = { directionId: direction.directionId, candidates, incumbentComparable,
      availability: pin.status === 'invalid' ? 'pin-invalid' : incumbentComparable ? 'active' : 'pending',
      selectedCode: incumbentComparable && pin.status !== 'invalid' ? old.incumbent : null,
      researchSliceRef: incumbentComparable && pin.status !== 'invalid' ? incumbent.researchSliceRef : null,
      dataDate: date, availableAt: cutoffAt, lastCompleteDate: incumbentComparable ? date
        : lastSelection?.value.directions.find(d => d.directionId === direction.directionId)?.lastCompleteDate ?? null,
      reasonCodes: pin.status === 'invalid' ? ['ROTATION_PIN_INVALID'] : incumbentComparable ? [] : ['ROTATION_INCUMBENT_UNAVAILABLE'],
      pendingOrder: null, pin: { status: pin.status, ref: pin.ref }, ...clearStreak() };
    // First unpinned qualified full can begin at one; nextStreak sees priorPin.
    if (pin.status !== 'none' || direction.competition !== 'enabled') return row;
    const leader = candidates.filter(c => c.newWinnerEligible).sort((a, b) => -compareExact(a.score.exact, b.score.exact)
      || (a.code === old.incumbent ? -1 : b.code === old.incumbent ? 1 : compareCode(a.code, b.code)))[0];
    if (!leader || leader.code === old.incumbent) return row;
    const route = incumbentComparable ? 'normal' : 'replacement';
    const gap = route === 'normal' ? exactValue(subtract(leader.score.exact, incumbent.score.exact)) : p.streak.replacementGap;
    const selectionMargin = route === 'normal' ? gap : exactValue(subtract(leader.score.exact, decimalExact(p.replacementMinScore)));
    const involved = direction.candidates.filter(c => c.code === leader.code || (route === 'normal' && c.code === old.incumbent));
    const researchRefs = involved.flatMap(c => [c.researchSliceRef, ...c.reviewRefs, ...c.peerDependencies.peers.flatMap(peer => [peer.bvpsRef, ...peer.sourceRefs])]);
    const key = streakIdentity({ policy, pool, directionId: direction.directionId, incumbentCode: old.incumbent, toCode: leader.code, route, researchRefs });
    const streakQualified = route === 'normal' ? compareExact(gap.exact, decimalExact(p.minLeadPoints)) >= 0
      : compareExact(leader.score.exact, decimalExact(p.replacementMinScore)) >= 0;
    Object.assign(row, { route, challengerCode: leader.code, gap, selectionMargin, priority: route === 'replacement' ? 0 : 1,
      ...key, streakQualified, streakDays: nextStreak({ priorStreak: old.streak, sameKey: old.streakKeySha === key.streakKeySha,
        consecutiveSession: old.lastEvaluatedDate === sessions.previous, qualified: streakQualified, pinBlocked: false, priorPin: old.pinRef !== null }) });
    return row;
  });
  const qualifies = row => row.streakQualified && row.streakDays >= p.winningSessions
    && (row.route === 'replacement' || holdingSessions(calendar,
      prior.directions.find(d => d.directionId === row.directionId).selectedAt, date) >= p.cooldownSessions);
  const reserved = reserveOverrideSlots({ requests: sortedOverrides, policy, pool, state, directions, date, nextDate: sessions.next, cutoffAt, calendar });
  let remainingToday = p.maxDirectionsPerEffectiveDate - (reserved.get(date)?.length ?? 0);
  // A frozen slot cannot be promoted, rerouted or moved to a later session.
  const effectiveOrder = [...directions].sort((a, b) =>
    (prior.directions.find(d => d.directionId === a.directionId).pendingDecision?.frozenRank ?? Infinity)
    - (prior.directions.find(d => d.directionId === b.directionId).pendingDecision?.frozenRank ?? Infinity));
  for (const row of effectiveOrder) {
    const old = prior.directions.find(d => d.directionId === row.directionId), pending = old.pendingDecision;
    if (pending?.status !== 'pending') continue;
    if (pending.effectiveDate > date) continue;
    const superseded = overrides.some(r => r.value.directionId === row.directionId && r.value.targetEffectiveDate === date);
    const valid = !superseded && remainingToday > 0 && pending.effectiveDate === date && pending.toCode === row.challengerCode && pending.route === row.route
      && old.streakKeySha === row.streakKeySha && qualifies(row) && old.lastEvaluatedDate === sessions.previous;
    actions.set(row.directionId, { action: valid ? 'rotate' : 'cancel', old, row, pending,
      reason: superseded ? 'ROTATION_PENDING_SUPERSEDED' : remainingToday === 0 ? 'ROTATION_OVERRIDE_QUOTA_RESERVED' : 'ROTATION_EFFECTIVE_REVALIDATION_FAILED' });
    if (valid) {
      remainingToday--;
      need(commit, 'ROTATION_COMMIT_REQUIRED', 'effective proposed state requires explicit synthetic full commit evidence');
      const c = verifyReceipt(commit);
      need(c.schema === 'imap.rotation-full-commit/TEST-v1' && c.provenance === 'TEST/SYNTHETIC'
        && sameRef(c.inputRef, input.ref) && sameRef(c.priorStateRef, state.ref) && c.intentRef && c.commitId
        && c.effectiveAt === cutoffAt && c.pendingRefs.some(ref => sameRef(ref, old.pendingDecisionRef)),
      'ROTATION_COMMIT', 'commit evidence must bind canonical full, prior state and frozen slot');
      const chosen = row.candidates.find(c => c.code === pending.toCode);
      row.selectedCode = chosen.code; row.researchSliceRef = chosen.researchSliceRef; row.availability = 'active'; row.reasonCodes = [];
      row.pendingOrder = pending.frozenRank;
    }
  }
  const deciding = sessions.lastOfWeek ? directions.filter(row => qualifies(row)
    && prior.directions.find(d => d.directionId === row.directionId).pendingDecision?.status !== 'pending'
    && !overrides.some(r => r.value.directionId === row.directionId)
    && !actions.has(row.directionId)).sort(compareDecisionOrder) : [];
  deciding.forEach((row, index) => { row.pendingOrder = index + 1; });
  const selected = { ...header('selection'), evaluationDate: date, availableAt: cutoffAt, cutoffAt, runMode: 'full',
    priorSessionDate: sessions.previous, canonicalInputRef: input.ref, correctionOfRef: null,
    policyRef: policy.ref, poolRef: pool.ref, priorStateRef: state.ref, calendarRef: calendar.ref, inputRefs, judgmentRef, directions };
  validateContract('selection', selected);
  const selection = memoryReceipt(selected, 'selection');
  for (const row of deciding.slice(0, p.maxDirectionsPerEffectiveDate - (reserved.get(sessions.next)?.length ?? 0))) {
    const old = prior.directions.find(d => d.directionId === row.directionId);
    const pending = { status: 'pending', toCode: row.challengerCode, route: row.route, decisionDate: date,
      effectiveDate: sessions.next, frozenRank: row.pendingOrder, decisionRef: selection.ref,
      researchRefs: directionResearchRefs(ctx.pool, row), reasonCodes: ['TEST_SYNTHETIC_WEEKLY_DECISION'], commitIntentRef: null, commitReceiptRef: null };
    const receipt = memoryReceipt(pending, 'pending'); pendingDecisions.push(receipt);
    actions.set(row.directionId, { action: 'defer', old, row, pending, pendingRef: receipt.ref });
  }
  const nextValue = { ...header('state'), policySha: policy.sha256, poolSha: pool.sha256, priorStateSha: state.sha256,
    priorStateRef: state.ref, seedRef: null, calendarRef: calendar.ref, canonicalInputRef: input.ref, inputRefs, selectionRef: selection.ref,
    directions: directions.map(row => {
      const old = prior.directions.find(d => d.directionId === row.directionId), action = actions.get(row.directionId);
      let pendingDecision = old.pendingDecision?.status === 'pending' ? old.pendingDecision : null;
      let pendingDecisionRef = pendingDecision ? old.pendingDecisionRef : null;
      if (action?.action === 'defer') { pendingDecision = action.pending; pendingDecisionRef = action.pendingRef; }
      if (action?.action === 'cancel') pendingDecision = { ...action.pending, status: 'cancelled', reasonCodes: [action.reason] };
      if (action?.action === 'rotate') pendingDecision = { ...action.pending, status: 'effective', commitIntentRef: commit.value.intentRef, commitReceiptRef: commit.ref };
      const handover = action?.action === 'rotate';
      return { directionId: row.directionId, incumbent: handover ? action.pending.toCode : old.incumbent,
        selectedAt: handover ? date : old.selectedAt, eligibleHoldingSessions: handover ? p.streak.effectiveHoldingDay : holdingSessions(calendar, old.selectedAt, date),
        lastEvaluatedDate: date, route: handover ? 'none' : row.route, challenger: handover ? null : row.challengerCode,
        streak: handover ? 0 : row.streakDays, streakKey: handover ? null : row.streakKey, streakKeySha: handover ? null : row.streakKeySha,
        pinRef: row.pin.ref, pendingDecision, pendingDecisionRef };
    }) };
  validateContract('state', nextValue);
  const nextState = memoryReceipt(nextValue, 'state');
  const transitions = directions.map(row => {
    const old = prior.directions.find(d => d.directionId === row.directionId), action = actions.get(row.directionId);
    const type = action?.action ?? 'hold', pending = action?.pending;
    const value = { ...header('transition'), runMode: 'full', fullStatus: 'succeeded',
      eventType: type === 'rotate' ? 'handover' : type === 'cancel' ? 'cancellation' : 'decision', action: type,
      directionId: row.directionId, fromCode: old.incumbent, toCode: ['rotate', 'defer'].includes(type) ? pending.toCode : old.incumbent,
      decidedOn: type === 'rotate' || type === 'cancel' ? pending.decisionDate : date,
      decidedAt: type === 'rotate' || type === 'cancel' ? decisionAt(pending) : cutoffAt,
      effectiveOn: pending?.effectiveDate ?? null, effectiveAt: type === 'rotate' ? cutoffAt : null,
      cancelledOn: type === 'cancel' ? date : null, cancelledAt: type === 'cancel' ? cutoffAt : null,
      decisionStatus: ({ rotate: 'effective', defer: 'pending', cancel: 'cancelled' })[type] ?? 'decided',
      pendingDecisionRef: action ? (action.pendingRef ?? old.pendingDecisionRef) : null,
      commitIntentRef: type === 'rotate' ? commit.value.intentRef : null, commitReceiptRef: type === 'rotate' ? commit.ref : null,
      commitId: type === 'rotate' ? commit.value.commitId : null,
      reasonCodes: [type === 'hold' ? 'ROTATION_HOLD' : type === 'cancel' ? action.reason : 'TEST_SYNTHETIC_ROTATION'],
      streak: row.streakDays, leadPoints: row.gap, policyRef: policy.ref, poolRef: pool.ref,
      selectionRef: selection.ref, priorStateRef: state.ref, nextStateRef: nextState.ref, inputRefs };
    validateContract('transition', value); return memoryReceipt(value, 'transition');
  });
  return { selection, nextState, transitions, pendingDecisions, input,
    overrideIntents: sortedOverrides.map(r => ({ requestRef: r.ref, targetEffectiveDate: r.value.targetEffectiveDate,
      effectivePhase: p.activation.effectivePhase, status: 'pending-U4-admission', applied: false })),
    pendingQuestions: Object.entries(ctx.policy.questions).filter(([, q]) => q.status !== 'resolved').map(([id]) => id) };
}

function directionResearchRefs(pool, row) {
  const direction = pool.directions.find(d => d.directionId === row.directionId);
  return direction.candidates.filter(c => c.code === row.challengerCode || (row.route === 'normal' && c.code === row.streakKey.incumbentCode))
    .map(c => c.researchSliceRef);
}

// Cancellation can preserve the last successful full without inventing a new
// evaluation. Each cancellation has its own verifiable state link (U0 contract).
function cancelUnavailable({ state, date, cutoffAt, policy, pool, decisionAt, reason }) {
  let nextState = state;
  const transitions = [], cancellations = [];
  for (const old of state.value.directions) {
    const pending = old.pendingDecision;
    if (pending?.status !== 'pending' || pending.effectiveDate > date) continue;
    const before = nextState, value = structuredClone(before.value);
    value.priorStateRef = before.ref; value.priorStateSha = before.sha256; value.seedRef = null;
    value.directions.find(row => row.directionId === old.directionId).pendingDecision = {
      ...pending, status: 'cancelled', reasonCodes: [reason] };
    validateContract('state', value); nextState = memoryReceipt(value, 'state');
    const event = { ...header('transition'), eventType: 'cancellation', action: 'cancel', runMode: 'full', fullStatus: 'unavailable',
      decisionStatus: 'cancelled', directionId: old.directionId, fromCode: old.incumbent, toCode: old.incumbent,
      decidedOn: pending.decisionDate, decidedAt: decisionAt(pending), effectiveOn: pending.effectiveDate, effectiveAt: null,
      cancelledOn: date, cancelledAt: cutoffAt, reasonCodes: [reason], streak: old.streak, leadPoints: null,
      policyRef: policy.ref, poolRef: pool.ref, priorStateRef: before.ref, nextStateRef: nextState.ref,
      selectionRef: before.value.selectionRef, inputRefs: before.value.inputRefs, pendingDecisionRef: old.pendingDecisionRef,
      commitIntentRef: null, commitReceiptRef: null, commitId: null };
    const transition = memoryReceipt(event, 'transition');
    validateCancellation({ state: before, transition, nextState });
    transitions.push(transition); cancellations.push({ state: before, transition, nextState });
  }
  return { blocked: true, reasonCode: reason, selection: null, nextState, transitions, cancellations, pendingDecisions: [] };
}
