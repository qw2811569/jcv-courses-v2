// Pure, in-memory consumer boundary. No file IO, clock, authority callback or writer.
import { need, sameRef, verifyReceipt } from './state.mjs';

const verified = new WeakSet();
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
// Only the reader imports this producer. Consumers must retain the original object;
// a deserialized or caller-made status is not verified authority.
export function sealCarry(value) { freeze(value); verified.add(value); return value; }
export function requireVerifiedCarry(value) {
  need(value && verified.has(value), 'ROTATION_CARRY_BLOCKED', 'original verified carry result required');
  return value;
}

/** U3 computes replacement from the original absent input first. This read-only
 * view adds display status without changing its selection/state SHA or streaks.
 * U5 must use this view, not count an old filing as an active qualification.
 */
export function carrySelectionView({ verifiedCarry, selection, judgment, state, cutoffAt }) {
  const c = requireVerifiedCarry(verifiedCarry), s = verifyReceipt(selection, 'selection');
  verifyReceipt(judgment); verifyReceipt(state, 'state');
  need(sameRef(c.selectionRef, selection.ref) && sameRef(c.targetRef, judgment.ref)
    && sameRef(c.stateRef, state.ref) && cutoffAt === c.cutoffAt, 'ROTATION_CARRY_BINDING', 'carry consumer input drift');
  const directions = s.directions.map(row => {
    const carried = c.directions.find(d => d.directionId === row.directionId);
    if (!carried) return { directionId: row.directionId, status: row.availability, active: row.availability === 'active', carry: null };
    need(row.availability === 'pending' && row.selectedCode === null && row.pin.status === 'none'
      && row.candidates.find(r => r.code === carried.code)?.newWinnerEligible === false,
    'ROTATION_CARRY_BINDING', 'carry cannot replace an active selection, pin or winner');
    return { ...carried, status: 'carried', active: false, rank: null, currentScore: null, gap: null };
  });
  const active = directions.filter(d => d.active).length, carried = c.directions.length;
  return freeze({ selectionRef: selection.ref, judgmentRef: judgment.ref, decisionRef: c.decisionRef,
    manifestRef: c.manifestRef, cutoffAt, directions, counts: { active, carried, pending: directions.length - active - carried },
    ledgerObservationEligible: false });
}
