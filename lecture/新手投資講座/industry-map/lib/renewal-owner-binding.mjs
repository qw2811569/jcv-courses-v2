export const normalizedIdentity = value => typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ') : '';

/** The actual owner record must contain this exact subject, after final reviews. */
export function renewalOwnerBinding(approval) {
  return { kind: 'imap.renewal-owner-binding/v1', stage: approval.renewal.stage,
    bundle: approval.renewal.bundle, rubric: approval.renewal.rubric, baseline: approval.renewal.baseline,
    proposals: approval.proposals, reviews: [...approval.reviews].sort((a, b) => a.path.localeCompare(b.path)),
    validFrom: approval.validFrom, validUntil: approval.validUntil };
}
