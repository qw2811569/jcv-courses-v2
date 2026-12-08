// TEST/SYNTHETIC pin requests only; U4 must admit real owner evidence.
import { verifyReceipt, sameRef, holdingSessions, need, isTimestamp } from './state.mjs';

export function evaluatePin({ request = null, priorPinRef, policy, pool, direction, incumbent, date, cutoffAt, calendar, available }) {
  if (!request) return priorPinRef
    ? { status: 'invalid', ref: priorPinRef, reset: true, reasonCodes: ['ROTATION_PIN_INVALID'] }
    : { status: 'none', ref: null, reset: false, reasonCodes: [] };
  const pin = verifyReceipt(request);
  need(pin.provenance === 'TEST/SYNTHETIC' && pin.schema === 'imap.rotation-pin/TEST-v1'
    && pin.directionId === direction.directionId, 'ROTATION_PIN', 'synthetic pin identity required');
  const invalid = () => ({ status: 'invalid', ref: request.ref, reset: true, reasonCodes: ['ROTATION_PIN_INVALID'] });
  if (pin.action === 'release') {
    need(sameRef(pin.releasesRef, priorPinRef) && pin.policySha === policy.sha256 && pin.poolSha === pool.sha256
      && isTimestamp(pin.availableAt) && Date.parse(pin.availableAt) <= Date.parse(cutoffAt),
    'ROTATION_PIN', 'rejected release cannot replace or clear an accepted pin');
    return { status: 'none', ref: null, reset: true, reasonCodes: ['ROTATION_PIN_RELEASED'] };
  }
  need(pin.action === 'pin' && pin.policySha === policy.sha256 && pin.poolSha === pool.sha256
    && isTimestamp(pin.availableAt) && Date.parse(pin.availableAt) <= Date.parse(cutoffAt)
    && pin.code === incumbent && direction.candidates.some(c => c.code === pin.code)
    && typeof pin.startsOn === 'string' && typeof pin.endsOn === 'string' && pin.startsOn <= pin.endsOn
    && pin.startsOn >= policy.value.validFrom && pin.endsOn <= policy.value.validUntil,
  'ROTATION_PIN', 'pin request identity, binding, availability or period is invalid');
  let duration;
  try {
    duration = holdingSessions(calendar, pin.startsOn, pin.endsOn) + 1;
    // Both ends are sessions; duration includes the starting session.
    holdingSessions(calendar, pin.endsOn, pin.endsOn);
  } catch { need(false, 'ROTATION_PIN', 'pin endpoints must be valid trading sessions'); }
  need(duration <= policy.value.parameters.pinMaxSessions && pin.startsOn <= date, 'ROTATION_PIN', 'pin too long or not yet effective');
  const accepted = sameRef(request.ref, priorPinRef);
  if (date > pin.endsOn) {
    need(accepted, 'ROTATION_PIN', 'cannot install an expired pin');
    return { status: 'none', ref: null, reset: true, reasonCodes: ['ROTATION_PIN_EXPIRED'] };
  }
  if (!available) return invalid();
  return { status: 'active', ref: request.ref, reset: true, reasonCodes: ['ROTATION_PIN_ACTIVE'] };
}

/** Reserve seats only. U4 must admit/record the exempt handover: U0's automatic
 * handover contract requires five wins and cannot represent an owner override.
 * These TEST intents do not mutate the representative or pretend to be adoption.
 */
export function reserveOverrideSlots({ requests, policy, pool, state, directions, date, nextDate, cutoffAt, calendar }) {
  const slots = new Map(), seen = new Set();
  for (const receipt of requests) {
    const request = verifyReceipt(receipt);
    const direction = directions.find(d => d.directionId === request.directionId);
    const incumbent = state.value.directions.find(d => d.directionId === request.directionId);
    const target = direction?.candidates.find(c => c.code === request.toCode);
    need(request.schema === 'imap.rotation-override/TEST-v1' && request.provenance === 'TEST/SYNTHETIC'
      && request.policySha === policy.sha256 && request.poolSha === pool.sha256
      && incumbent?.incumbent === request.fromCode && request.toCode !== request.fromCode
      && target?.newWinnerEligible && sameRef(target.researchSliceRef, request.exactResearchRef)
      && request.reason && request.ownerRef?.sha256 && isTimestamp(request.availableAt)
      && Date.parse(request.availableAt) <= Date.parse(cutoffAt)
      && [date, nextDate].includes(request.targetEffectiveDate)
      && request.targetEffectiveDate <= policy.value.validUntil,
    'ROTATION_OVERRIDE', 'synthetic override must bind a qualified in-pool target, prior identity, policy and full cutoff');
    holdingSessions(calendar, request.targetEffectiveDate, request.targetEffectiveDate);
    need(!seen.has(request.directionId), 'ROTATION_OVERRIDE_CONFLICT', 'conflicting override directions require owner resolution');
    seen.add(request.directionId);
    const forDate = slots.get(request.targetEffectiveDate) ?? [];
    forDate.push(receipt.ref); slots.set(request.targetEffectiveDate, forDate);
    need(forDate.length <= policy.value.parameters.maxDirectionsPerEffectiveDate, 'ROTATION_OVERRIDE_QUOTA', 'extra seats require a separately admitted exception');
  }
  return slots;
}
