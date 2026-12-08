import { canonicalJson, sha256, dateValue, requireGate, GateError } from '../lib/core-data.mjs';
import { RENEWAL_VERSION } from '../lib/rubric-contract.mjs';
import { validateJudgment, validateRubric } from '../lib/judgment-validation.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { changedFields, directionChanges, ownerField } from '../lib/adoption-diff.mjs';
import { admitBaseline } from './baseline-admission.mjs';
import { renewalOwnerBinding, normalizedIdentity } from '../lib/renewal-owner-binding.mjs';

const CODE = 'G-ENG-02';
const same = (a, b) => canonicalJson(a) === canonicalJson(b);
export const REVIEW_START = '<!-- imap-review-binding\n';
export const REVIEW_END = '\n-->';

/** A pending template has no PASS and cannot be admitted by this parser. */
export function readReviewBinding(text) {
  requireGate(!/\bSYNTHETIC\b/i.test(text), CODE, 'synthetic review is not adoption evidence');
  const parts = text.split(REVIEW_START);
  requireGate(parts.length === 2 && parts[1].includes(REVIEW_END), CODE, 'missing/ambiguous review binding');
  requireGate(/結論[：:]\s*\*{0,2}PASS\b/.test(text) && !/結論[：:]\s*\*{0,2}FAIL\b/.test(text), CODE, 'review not PASS');
  return JSON.parse(parts[1].split(REVIEW_END)[0]);
}

/** Only the explicitly reviewed 2027 two-step transition enters this branch. */
export function checkRenewal({ bundle, bundleBytes, rubricBytes, approval, previous, root, evaluationDate, runDate, boundRead, checkApproval, rulings }) {
  requireGate(typeof rubricBytes === 'string' || Buffer.isBuffer(rubricBytes), CODE, 'renewal rubric bytes missing');
  let rule;
  try { rule = validateRubric(JSON.parse(rubricBytes)); validateJudgment(bundle); }
  catch { throw new GateError('G-ENG-01', 'judgment/rubric validation failed'); }
  validateJudgment(previous);
  const adoption = approval.renewal;
  requireGate(rule.version === RENEWAL_VERSION && adoption?.kind === 'imap.renewal/v1'
    && bundle.basedOn.kind === 'judgment-v2', CODE, 'new chain requires explicit renewal contract');
  requireGate(approval.role === 'owner' && approval.validFrom >= rule.effectiveFrom && approval.validUntil <= rule.effectiveTo
    && approval.validFrom <= approval.validUntil && approval.decidedAt <= approval.validFrom, CODE, 'renewal owner/window mismatch');
  requireGate(approval.ownerRulings.some(ref => ref.id === rule.ownerRuling && ref.scope === 'rubricVersion')
    && approval.ownerRulings.some(ref => ref.id === rule.ownerRuling && ref.scope === 'renewalBaseline'), CODE, 'renewal adoption/baseline owner basis missing');
  requireGate(sha256(boundRead(root, adoption.bundle)) === sha256(bundleBytes)
    && sha256(boundRead(root, adoption.rubric)) === sha256(rubricBytes), CODE, 'renewal subject path/hash mismatch');
  const baseline = JSON.parse(boundRead(root, adoption.baseline));
  requireGate(baseline.judgmentBytes && sha256(baseline.judgmentBytes) === bundle.basedOn.sha256, CODE, 'renewal baseline/base mismatch');
  let changes; let historyDate; let predecessor;
  if (adoption.stage === 'rule-migration') {
    requireGate(previous.rubricVersion === rule.derivedFrom.version && same(previous.directions, bundle.directions), CODE, 'renewal rule step must preserve directions');
    const oldRubricBytes = boundRead(root, rule.derivedFrom);
    const oldRule = validateRubric(JSON.parse(oldRubricBytes));
    requireGate(oldRule.version === previous.rubricVersion && sha256(oldRubricBytes) === sha256(baseline.rubricBytes), CODE, 'historical rubric mismatch');
    const history = adoption.history;
    historyDate = history.runDate;
    dateValue(history.evaluationDate); dateValue(history.runDate);
    requireGate(oldRule.effectiveFrom <= history.evaluationDate && history.evaluationDate <= oldRule.effectiveTo
      && history.evaluationDate <= history.runDate && history.runDate < rule.effectiveFrom && history.runDate <= runDate
      && baseline.evaluationDate === history.evaluationDate && baseline.runDate === history.runDate, CODE, 'invalid historical witness date');
    // Validate the original exact bytes at their historical date. No ancestor is
    // renewed, rebound to a different rubric, or used as current 2027 evidence.
    checkApproval({ bundle: previous, bundleBytes: boundRead(root, bundle.basedOn), rubricBytes: oldRubricBytes,
      root, evaluationDate: history.evaluationDate, runDate: history.runDate });
    changes = [{ field: 'rubricVersion', from: previous.rubricVersion, to: bundle.rubricVersion }, ...changedFields(oldRule, rule, 'rubric')];
  } else {
    requireGate(adoption.stage === 'research-update' && previous.rubricVersion === bundle.rubricVersion
      && sha256(baseline.rubricBytes) === sha256(rubricBytes), CODE, 'unsupported renewal transition');
    requireGate(same(previous.directions.map(row => row.representative.code).sort(), bundle.directions.map(row => row.representative.code).sort()), CODE, 'direction membership change requires owner proposal');
    const prior = checkApproval({ bundle: previous, bundleBytes: boundRead(root, bundle.basedOn), rubricBytes, root, evaluationDate, runDate });
    historyDate = prior.renewalHistoryDate;
    predecessor = { stage: prior.approval.renewal.stage, baseline: prior.approval.renewal.baseline };
    changes = directionChanges(previous, bundle);
    requireGate(changes.length > 0, CODE, 'empty research update');
  }
  // Reuse the original G-DIFF-01 predicates; never clear or rewrite the baseline.
  admitBaseline({ baseline, judgment: bundle, judgmentBytes: bundleBytes, rubric: rule, rubricBytes,
    approval: { approval }, evaluationDate });
  const proposalRefs = approval.proposals ?? [];
  requireGate(proposalRefs.length === 1, CODE, 'renewal requires one exact proposal');
  const proposal = JSON.parse(boundRead(root, proposalRefs[0])); validateSnapshot('proposal', proposal, CODE);
  requireGate(proposal.changes.length === changes.length && new Set(proposal.changes.map(item => item.field)).size === changes.length
    && approval.scope.length === changes.length && approval.proposalIds.length === changes.length, CODE, 'renewal diff coverage mismatch');
  for (const change of changes) {
    const p = proposal.changes.find(item => item.field === change.field && same(item.from, change.from) && same(item.to, change.to));
    const role = ownerField(change.field) ? 'owner' : 'claude';
    requireGate(p?.schema === 'imap.proposal/v1' && p.status === 'adopted' && p.requiredRole === role
      && normalizedIdentity(p.author) && normalizedIdentity(p.author) !== role && approval.scope.includes(change.field) && approval.proposalIds.includes(p.id), CODE, 'unapproved changed field/role');
    if (role === 'owner') requireGate(approval.ownerRulings.some(ref => ref.id === rule.ownerRuling && ref.scope === change.field), CODE, 'renewal owner scope missing');
  }
  const roles = ['codex', ...(changes.some(change => !ownerField(change.field)) ? ['claude'] : [])];
  for (const role of roles) {
    const fields = role === 'codex' ? ['rubricVersion', ...changes.filter(change => ownerField(change.field)).map(change => change.field)]
      : changes.filter(change => !ownerField(change.field)).map(change => change.field);
    const required = [...new Set(fields)].sort();
    const refs = approval.reviews.filter(ref => ref.role === role);
    requireGate(refs.length === 1, CODE, 'missing/ambiguous independent review');
    const binding = readReviewBinding(boundRead(root, refs[0]).toString('utf8'));
    const reviewer = normalizedIdentity(binding.reviewer);
    requireGate(binding.schema === 'imap.review-binding/v1' && binding.role === role && reviewer
      && proposal.changes.every(p => normalizedIdentity(p.author) !== reviewer) && reviewer !== normalizedIdentity(proposal.author)
      && same(binding.scope, required) && same(refs[0].scope, required)
      && same(binding.bundle, adoption.bundle) && same(binding.rubric, adoption.rubric)
      && same(binding.baseBundle, bundle.basedOn) && same(binding.baseline, adoption.baseline)
      && same(binding.proposal, proposalRefs[0])
      && same(binding.transition, { from: previous.rubricVersion, to: bundle.rubricVersion, stage: adoption.stage }), CODE, 'independent review path/hash/scope/identity mismatch');
  }
  const decisions = rulings.filter(row => row.id === rule.ownerRuling);
  requireGate(decisions.length === 1, CODE, 'missing/ambiguous renewal owner decision');
  const decision = decisions[0]; dateValue(decision.date);
  requireGate(decision.date > historyDate && decision.date <= approval.decidedAt
    && decision.renewalAdoptions?.some(binding => same(binding, renewalOwnerBinding(approval))), CODE, 'new owner decision must bind exact renewal subjects');
  return { status: 'PASS', bundleSha256: sha256(bundleBytes), approvedAt: approval.decidedAt, approval,
    renewalHistoryDate: historyDate, ...(predecessor ? { renewalPredecessor: predecessor } : {}) };
}
