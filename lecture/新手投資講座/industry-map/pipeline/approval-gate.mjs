import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { canonicalJson, sha256, dateValue, requireGate, GateError } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { RENEWAL_VERSION } from '../lib/rubric-contract.mjs';
import { checkRenewal } from './renewal-admission.mjs';

const CODE = 'G-ENG-02';
function boundRead(root, ref) {
  const base = realpathSync(root); const path = realpathSync(resolve(base, ref.path));
  const rel = relative(base, path);
  requireGate(!rel.startsWith('..') && !isAbsolute(rel), CODE, 'reference outside repository');
  const bytes = readFileSync(path);
  requireGate(sha256(bytes) === ref.sha256, CODE, 'reference hash mismatch');
  return bytes;
}
function changedFields(before, after, prefix = '') {
  if (canonicalJson(before) === canonicalJson(after)) return [];
  if (!before || !after || typeof before !== 'object' || typeof after !== 'object' || Array.isArray(before) || Array.isArray(after)) return [{ field: prefix, from: before, to: after }];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().flatMap(key => {
    if (!(key in before) || !(key in after)) return [{ field: prefix ? prefix + '.' + key : key, from: before[key] ?? null, to: after[key] ?? null }];
    return changedFields(before[key], after[key], prefix ? prefix + '.' + key : key);
  });
}
export function checkApproval({ bundle, bundleBytes, rubricBytes, root, evaluationDate, runDate }) {
  try {
    dateValue(evaluationDate); dateValue(runDate);
    requireGate(canonicalJson(JSON.parse(bundleBytes)) === canonicalJson(bundle), CODE, 'bundle bytes/object mismatch');
    const hash = sha256(bundleBytes);
    const dir = resolve(root, 'lecture/新手投資講座/industry-map/research/approvals');
    const records = readdirSync(dir).filter(name => name.endsWith('.json')).map(name => ({
      path: 'lecture/新手投資講座/industry-map/research/approvals/' + name,
      bytes: readFileSync(resolve(dir, name)),
      approval: JSON.parse(readFileSync(resolve(dir, name), 'utf8')),
    })).filter(row => row.approval.schema === 'imap.approval/v1' && row.approval.bundleSha256 === hash && row.approval.status === 'adopted');
    const superseded = new Set();
    for (const row of records) {
      validateSnapshot('approval', row.approval, CODE);
      if (!row.approval.supersedes) continue;
      const ref = row.approval.supersedes;
      boundRead(root, ref);
      const prior = records.find(item => item.path === ref.path && sha256(item.bytes) === ref.sha256);
      requireGate(prior && prior.path !== row.path && prior.approval.role === row.approval.role
        && prior.approval.decidedAt <= row.approval.decidedAt, CODE, 'invalid approval supersession');
      const payload = item => { const { decidedAt, validFrom, validUntil, supersedes, ...rest } = item; return rest; };
      requireGate(canonicalJson(payload(prior.approval)) === canonicalJson(payload(row.approval)), CODE, 'date supersession changed approval scope');
      requireGate(!superseded.has(prior.path), CODE, 'ambiguous approval supersession');
      superseded.add(prior.path);
    }
    const approvals = records.filter(row => !superseded.has(row.path)).map(row => row.approval);
    requireGate(approvals.length === 1, CODE, 'missing or ambiguous adopted approval');
    const approval = approvals[0];
    validateSnapshot('approval', approval, CODE);
    if (rubricBytes !== undefined) requireGate(sha256(rubricBytes) === approval.rubricSha256, CODE, 'rubric bytes not adopted with bundle');
    dateValue(approval.validFrom); dateValue(approval.decidedAt);
    dateValue(approval.validUntil);
    requireGate(approval.validFrom <= evaluationDate && evaluationDate <= approval.validUntil, CODE, 'approval outside validity window');
    requireGate(approval.decidedAt <= runDate, CODE, 'approval decision after run date');
    const rulings = readFileSync(resolve(root, 'lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl'), 'utf8')
      .trim().split('\n').map(line => JSON.parse(line));
    requireGate(approval.ownerRulings?.length > 0, CODE, 'missing owner basis');
    for (const ref of approval.ownerRulings) {
      const ruling = rulings.find(row => row.id === ref.id);
      requireGate(ruling && ruling.owner_words_verbatim === true && ruling.owner_words?.trim() && ruling.evidence?.trim(), CODE, 'owner ruling/source missing');
      requireGate(ruling.status === 'current' || (ruling.status === 'partially-superseded' && ruling.activeScopes?.includes(ref.scope)), CODE, 'ruling superseded or active scope unconfirmed');
    }
    requireGate(approval.reviews?.length > 0, CODE, 'missing review');
    for (const ref of approval.reviews) {
      const text = boundRead(root, ref).toString('utf8');
      requireGate(/結論[：:]\s*\*{0,2}PASS\b/.test(text) && !/結論[：:]\s*\*{0,2}FAIL\b/.test(text), CODE, 'review not PASS');
    }
    const previous = JSON.parse(boundRead(root, bundle.basedOn));
    requireGate(bundle.basedOn.kind === 'judgment-v2', CODE, 'unsupported adoption ancestry');
    if (bundle.rubricVersion === RENEWAL_VERSION) return checkRenewal({ bundle, bundleBytes, rubricBytes, approval, previous, root, evaluationDate, runDate, boundRead, checkApproval, rulings });
    requireGate(!approval.renewal, CODE, 'renewal contract not supported by historical chain');
    const ruleOnly = previous.rubricVersion !== bundle.rubricVersion
      && canonicalJson(previous.directions) === canonicalJson(bundle.directions);
    if (ruleOnly) {
      requireGate(approval.role === 'owner' && approval.ownerRulings.some(ref => ref.scope === 'rubricVersion'), CODE, 'rule adoption requires owner');
      const rule = JSON.parse(rubricBytes);
      requireGate(rule.ownerRuling && approval.ownerRulings.some(ref => ref.id === rule.ownerRuling && ref.scope === 'rubricVersion'), CODE, 'rule owner basis mismatch');
      requireGate(approval.reviews.some(ref => ref.role === 'codex' && Array.isArray(ref.scope) && ref.scope.includes('rubricVersion')
        && boundRead(root, ref).toString('utf8').includes(sha256(rubricBytes))), CODE, 'rule adoption requires hash-bound independent review');
      requireGate(previous.rubricVersion === '2026-09-27-legacy929' && bundle.rubricVersion === '2026-10-09-negval', CODE, 'unreviewed rule migration');
      const oldRubric = readFileSync(resolve(root, 'lecture/新手投資講座/industry-map/research/rubric/' + previous.rubricVersion + '.json'));
      checkApproval({ bundle: previous, bundleBytes: boundRead(root, bundle.basedOn), rubricBytes: oldRubric, root, evaluationDate, runDate });
    } else {
      requireGate(approval.reviews.some(ref => ref.role === 'claude' && ref.scope === 'mechanical-migration' && ref.baseBundleSha256 === bundle.basedOn.sha256), CODE, 'base migration not bound to Claude review');
    }
    const oldCodes = previous.directions.map(row => row.representative.code).sort();
    requireGate(canonicalJson(oldCodes) === canonicalJson(bundle.directions.map(row => row.representative.code).sort()), CODE, 'direction membership change requires owner proposal');
    const changes = [];
    for (const row of bundle.directions) {
      const old = previous.directions.find(item => item.representative.code === row.representative.code);
      changes.push(...changedFields(old, row, `directions[code=${row.representative.code}]`));
    }
    if (previous.rubricVersion !== bundle.rubricVersion) changes.push({ field: 'rubricVersion', from: previous.rubricVersion, to: bundle.rubricVersion });
    const proposals = (approval.proposals ?? []).flatMap(ref => {
      const proposal = JSON.parse(boundRead(root, ref));
      validateSnapshot('proposal', proposal, CODE);
      return proposal.changes ?? [proposal];
    });
    for (const change of changes) {
      const proposal = proposals.find(item => item.field === change.field && canonicalJson(item.from) === canonicalJson(change.from) && canonicalJson(item.to) === canonicalJson(change.to));
      requireGate(proposal?.schema === 'imap.proposal/v1' && proposal.status === 'adopted' && approval.proposalIds?.includes(proposal.id) && approval.scope?.includes(change.field), CODE, 'unapproved changed field');
      const ownerOnly = /(?:representative|members|\.direction$|\.id$)|^rubricVersion$/.test(change.field);
      const review = approval.reviews.find(ref => ref.role === proposal.requiredRole && Array.isArray(ref.scope) && ref.scope.includes(change.field));
      requireGate(ownerOnly ? proposal.requiredRole === 'owner' && approval.ownerRulings.some(ref => ref.scope === change.field) : !!review, CODE, 'role/scope mismatch');
      requireGate(proposal.author !== proposal.requiredRole.replace('-review', ''), CODE, 'author cannot approve own change');
    }
    return { status: 'PASS', bundleSha256: hash, approvedAt: approval.decidedAt, approval };
  } catch (error) {
    if (error instanceof GateError) throw error;
    throw new GateError(CODE, 'approval/reference unavailable or invalid');
  }
}
