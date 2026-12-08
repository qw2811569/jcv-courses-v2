// U6 synthetic-only consumer. U5 remains the authority for availability and rank.
import { assemble } from '../rotation/assemble.mjs';
import { projectPacket } from '../rotation/packet-projector.mjs';
import { validatePublication } from '../rotation/publication-contracts.mjs';
import { need, verifyReceipt, sameRef } from '../rotation/state.mjs';
import { publicFiles as legacyPublicFiles } from '../../industry-map/pipeline/publish.mjs';
import { renderPageRotation } from './page-rotation.mjs';

/** Public display fields only; no owner, review, research text or internal refs. */
export function rotationLabels(packet, { selection, nextState, events = [], pins = [] }) {
  validatePublication('packet', packet);
  const s = verifyReceipt(selection, 'selection'), state = verifyReceipt(nextState, 'state');
  need(packet.selectionRef.sha256 === selection.sha256 && sameRef(state.selectionRef, selection.ref)
    && packet.rotationPolicyRef.sha256 === s.policyRef.sha256 && packet.poolRef.sha256 === s.poolRef.sha256
    && s.evaluationDate === packet.evaluationDate && s.cutoffAt === packet.cutoffAt,
  'ROTATION_PAGE_BINDING', 'packet/selection/state must belong to one generation');
  const verifiedEvents = events.map(e => verifyReceipt(e));
  return packet.directions.map(row => {
    const chosen = s.directions.find(d => d.directionId === row.directionId);
    const current = state.directions.find(d => d.directionId === row.directionId);
    need(chosen && current?.incumbent === row.representative.code
      && current.lastEvaluatedDate === packet.evaluationDate
      && state.policySha === packet.rotationPolicyRef.sha256 && state.poolSha === packet.poolRef.sha256,
    'ROTATION_PAGE_BINDING', 'representative/date differs from state');
    let pin = null;
    if (chosen.pin.status !== 'none') {
      const receipt = pins.find(p => sameRef(p.ref, chosen.pin.ref));
      if (receipt) {
        const p = verifyReceipt(receipt);
        need(p.schema === 'imap.rotation-pin/TEST-v1' && p.provenance === 'TEST/SYNTHETIC'
          && p.directionId === row.directionId && p.code === row.representative.code
          && p.policySha === state.policySha && p.poolSha === state.poolSha,
        'ROTATION_PAGE_BINDING', 'pin differs from selection');
        pin = { status: chosen.pin.status, startsOn: p.startsOn, endsOn: p.endsOn };
      } else {
        need(chosen.pin.status === 'invalid', 'ROTATION_PAGE_BINDING', 'active pin period required');
        pin = { status: 'invalid', startsOn: null, endsOn: null };
      }
    }
    const handover = verifiedEvents.filter(e => e.eventType === 'handover' && e.directionId === row.directionId
      && e.toCode === current.incumbent && e.evaluationDate === current.selectedAt
      && e.policyRef?.sha256 === state.policySha && e.poolRef?.sha256 === state.poolSha).at(-1);
    if (handover && current.selectedAt === packet.evaluationDate) need(sameRef(handover.selectionRef, selection.ref)
      && sameRef(handover.nextStateRef, nextState.ref), 'ROTATION_PAGE_BINDING', 'handover differs from current generation');
    need(!row.diff.reasons.includes('representative-rotation') || handover,
      'ROTATION_PAGE_BINDING', 'changed representative needs its handover receipt');
    return { directionId: row.directionId, pin,
      previousCode: handover?.fromCode ?? null, switchedOn: handover ? current.selectedAt : null };
  });
}

/** No renderer, U5 read, asset or state is added to an absent-policy legacy run. */
export function pageRotationFiles(options) {
  if (options.policy === null || options.policy === undefined)
    return legacyPublicFiles(options.legacyResult, options.legacyMarket, options.legacyOptions);
  const { policy, ...request } = options;
  const result = assemble({ ...request, policy });
  const packet = projectPacket(result.assembled);
  const labels = rotationLabels(packet.value, { ...result.admitted, pins: request.engineOptions.pins });
  return { 'index.html': renderPageRotation(packet.value, { labels }) };
}
