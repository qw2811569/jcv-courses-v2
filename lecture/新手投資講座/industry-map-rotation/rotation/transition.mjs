// U4a append-only event proposals. U8 owns storage and the effective-state commit.
import { memoryReceipt, verifyReceipt, same, sameRef, need } from './state.mjs';
import { u4Header } from './baseline.mjs';

export function buildTransitions({ result, overrides, overrideCommit, selection, nextState, judgment, baseline, delegation }) {
  return result.transitions.map(source => {
    const tr = verifyReceipt(source, 'transition'), override = overrides.find(r => r.value.directionId === tr.directionId);
    const action = override ? 'rotate' : tr.action;
    return memoryReceipt({ ...u4Header('admission-event'),
      eventType: action === 'rotate' ? 'handover' : action === 'cancel' ? 'cancellation' : 'decision',
      action, route: override ? 'owner-override' : 'automatic', directionId: tr.directionId,
      fromCode: tr.fromCode, toCode: override?.value.toCode ?? tr.toCode,
      evaluationDate: result.selection.value.evaluationDate,
      effectiveAt: action === 'rotate' ? result.selection.value.cutoffAt : null,
      reasonCodes: override ? ['representative-rotation', 'TEST_OVERRIDE']
        : action === 'rotate' ? ['representative-rotation'] : tr.reasonCodes,
      sourceTransitionRef: source.ref, overrideRef: override?.ref ?? null,
      commitRef: override ? overrideCommit.ref : tr.commitReceiptRef,
      policyRef: result.selection.value.policyRef, poolRef: result.selection.value.poolRef,
      inputRef: result.input.ref, priorStateRef: tr.priorStateRef, selectionRef: selection.ref,
      nextStateRef: nextState.ref, judgmentRef: judgment.ref, baselineRef: baseline.ref,
      delegationRef: delegation.ref }, 'admission-event');
  });
}

const key = e => [e.policyRef.sha256, e.priorStateRef.sha256, e.evaluationDate, e.directionId].join(':');
/** A replay is a no-op; a different event at the same logical slot is a conflict. */
export function appendTransitions(existing, proposed) {
  need(Array.isArray(existing) && Array.isArray(proposed), 'ROTATION_EVENT', 'event arrays required');
  const rows = [], slots = new Map();
  for (const [batch, events] of [['existing', existing], ['proposed', proposed]]) for (const receipt of events) {
    const e = verifyReceipt(receipt);
    need(e.schema === 'imap.rotation-admission-event/TEST-v1' && e.provenance === 'TEST/SYNTHETIC'
      && ['hold', 'defer', 'reject', 'cancel', 'rotate'].includes(e.action)
      && (e.eventType === 'handover') === (e.action === 'rotate')
      && (!['hold', 'reject', 'cancel'].includes(e.action) || e.fromCode === e.toCode)
      && (e.action !== 'rotate' || e.fromCode !== e.toCode), 'ROTATION_EVENT', 'event type/identity mismatch');
    const slot = key(e), previous = slots.get(slot);
    if (previous) {
      need(batch === 'proposed' && sameRef(previous.ref, receipt.ref) && same(previous.value, e),
        'ROTATION_EVENT_CONFLICT', 'duplicate existing event or attempt to overwrite an event');
      continue;
    }
    slots.set(slot, receipt); rows.push(receipt);
  }
  return { events: rows, appended: rows.slice(existing.length) };
}
