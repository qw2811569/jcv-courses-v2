// Independent 2027 oracle extension. The reviewed legacy implementation stays
// byte-identical because its bytes bind the existing measurement approval.
import { recomputeF } from './recompute.mjs';
import { validateRubric } from '../lib/judgment-validation.mjs';
import { RENEWAL_VERSION } from '../lib/rubric-contract.mjs';

export function recomputeRenewalF(input) {
  if (input.rubric.version !== RENEWAL_VERSION) throw new Error('unsupported_rule');
  validateRubric(input.rubric);
  // RS-29 retains every numerical negval rule. Only the research window and
  // version change; this local mathematical projection never changes inputs,
  // adopted bytes, source metadata or the producer's engine selection.
  return recomputeF({ ...input, rubric: { ...input.rubric, version: '2026-10-09-negval' } });
}
