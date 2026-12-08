#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs';
import { resolve, relative, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { canonicalJson, sha256, requireGate } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { validateJudgment, validateRubric } from '../../lecture/新手投資講座/industry-map/lib/judgment-validation.mjs';
import { changedFields, directionChanges, ownerField } from '../../lecture/新手投資講座/industry-map/lib/adoption-diff.mjs';
import { RENEWAL_VERSION } from '../../lecture/新手投資講座/industry-map/lib/rubric-contract.mjs';
import { calculateDirections } from '../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { checkApproval } from '../../lecture/新手投資講座/industry-map/pipeline/approval-gate.mjs';
import { admitBaseline } from '../../lecture/新手投資講座/industry-map/pipeline/baseline-admission.mjs';
import { readReviewBinding, REVIEW_START, REVIEW_END } from '../../lecture/新手投資講座/industry-map/pipeline/renewal-admission.mjs';
import { validateCalendar } from '../../lecture/新手投資講座/industry-map/pipeline/calendar.mjs';
import { renewalOwnerBinding, normalizedIdentity } from '../../lecture/新手投資講座/industry-map/lib/renewal-owner-binding.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const allowed = 'docs/specs/imap/proposals/2027-adoption/';
const equal = (a, b) => canonicalJson(a) === canonicalJson(b);
function inside(root, path) {
  const result = realpathSync(resolve(root, path)); const rel = relative(realpathSync(root), result);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('path outside repository');
  return { absolute: result, path: rel };
}
function read(root, path) {
  const ref = inside(root, path); const bytes = readFileSync(ref.absolute, 'utf8');
  return { ...ref, bytes, sha256: sha256(bytes) };
}
const refOf = item => ({ path: item.path, sha256: item.sha256 });

/** Pure recomputation envelope. No new approval date or publication is invented. */
export function rebaseBaseline(baseline, judgmentBytes, rubricBytes) {
  const judgment = JSON.parse(judgmentBytes); const rubric = JSON.parse(rubricBytes);
  const input = { judgment, judgmentBytes, rubric, rubricBytes, market: baseline.market, filings: baseline.filings,
    evaluationDate: baseline.evaluationDate, runDate: baseline.runDate, releaseId: baseline.releaseId };
  const directions = calculateDirections(input);
  return { ...baseline, ...input, purpose: 'CANDIDATE_REBASE_NOT_PUBLISHED', assembled: { schema: 'imap.assembled/v1',
    evaluationDate: input.evaluationDate, marketTradeDate: input.market.tradeDate,
    judgment: { bundleId: judgment.bundleId, sha256: sha256(judgmentBytes) },
    rubric: { version: rubric.version, sha256: sha256(rubricBytes) }, directions } };
}

/** Generate only open/pending material. Final approval and review stay human work. */
export function prepareAdoption({ root = repo, rubricPath, judgmentPath, calendarProposalPath, baselinePath, out }) {
  root = realpathSync(root);
  const sources = Object.fromEntries(Object.entries({ rubric: rubricPath, judgment: judgmentPath, calendar: calendarProposalPath, baseline: baselinePath }).map(([name, path]) => [name, read(root, path)]));
  const rubric = validateRubric(JSON.parse(sources.rubric.bytes));
  const candidate = validateJudgment(JSON.parse(sources.judgment.bytes));
  requireGate(rubric.version === RENEWAL_VERSION && candidate.rubricVersion === rubric.version, 'G-ENG-01', 'candidate version mismatch');
  const calendar = validateCalendar(JSON.parse(sources.calendar.bytes));
  requireGate(calendar.year === 2027, 'G-CAL-01', '2027 calendar proposal required');
  const original = JSON.parse(sources.baseline.bytes);
  requireGate(original.scope !== 'critical-early', 'G-DIFF-01', 'renewal requires a full historical baseline');
  requireGate(sources.baseline.bytes === canonicalJson(original), 'G-DIFF-01', 'baseline must use canonical exact bytes');
  const oldRubricBytes = read(root, rubric.derivedFrom.path).bytes;
  requireGate(sha256(oldRubricBytes) === rubric.derivedFrom.sha256 && original.rubricBytes === oldRubricBytes, 'G-DIFF-01', 'historical rubric mismatch');
  const previous = validateJudgment(JSON.parse(original.judgmentBytes));
  requireGate(candidate.basedOn.kind === 'judgment-v2' && candidate.basedOn.sha256 === sha256(original.judgmentBytes), 'G-DIFF-01', 'input judgment must bind historical base SHA');
  requireGate(equal(previous, original.judgment) && equal(previous.directions.map(row => row.representative.code).sort(), candidate.directions.map(row => row.representative.code).sort()), 'G-DIFF-01', 'candidate identity mismatch');
  const historyApproval = checkApproval({ bundle: previous, bundleBytes: original.judgmentBytes, rubricBytes: oldRubricBytes,
    root, evaluationDate: original.evaluationDate, runDate: original.runDate });
  admitBaseline({ baseline: original, judgment: previous, judgmentBytes: original.judgmentBytes, rubric: original.rubric,
    rubricBytes: original.rubricBytes, approval: historyApproval, evaluationDate: original.evaluationDate });
  // Resolve before mkdir so an existing path or symlink cannot overwrite inputs.
  const dest = resolve(root, out); const destination = relative(root, dest);
  if (!destination.startsWith(allowed) || destination === allowed.slice(0, -1) || existsSync(dest)) throw new Error('output must be a new 2027-adoption child directory');
  const parent = inside(root, dirname(dest));
  if (parent.absolute !== dirname(dest)) throw new Error('output parent must not be a symlink');
  mkdirSync(dest);
  const files = [];
  const save = (name, bytes) => {
    const path = destination + '/' + name;
    writeFileSync(resolve(root, path), bytes, { flag: 'wx' });
    const ref = { path, sha256: sha256(bytes) }; files.push(ref); return ref;
  };
  const json = (name, object) => save(name, canonicalJson(object));
  const ruleRef = save('rubric.json', sources.rubric.bytes);
  save('input-judgment.json', sources.judgment.bytes);
  const calendarRef = save('calendar-proposal.json', sources.calendar.bytes);
  const historyRef = save('historical-baseline.json', sources.baseline.bytes);
  const migration = { schema: 'imap.judgment/v2', bundleId: '2027-01-04-candidate-rule-migration', rubricVersion: rubric.version,
    basedOn: { kind: 'judgment-v2', path: candidate.basedOn.path, sha256: sha256(original.judgmentBytes) }, directions: previous.directions };
  requireGate(sha256(read(root, migration.basedOn.path).bytes) === migration.basedOn.sha256, 'G-DIFF-01', 'input judgment must point to exact historical base');
  const migrationBytes = canonicalJson(migration); const migrationRef = save('rule-judgment.json', migrationBytes);
  const rebased = rebaseBaseline(original, migrationBytes, sources.rubric.bytes);
  const migrationBaseline = json('migration-baseline.json', rebased);
  // Only the engineering provenance pointer changes; all research fields and
  // the original incoming bytes are preserved and listed for explicit review.
  const research = { ...candidate, basedOn: { kind: 'judgment-v2', ...migrationRef } };
  requireGate(research.bundleId !== migration.bundleId && research.bundleId !== previous.bundleId, 'G-ENG-01', 'new bundle IDs must be distinct');
  const researchRef = json('research-judgment.json', research);
  const stages = [];
  for (const [stage, bundle, bundleRef, baselineRef, prior, changes] of [
    ['rule-migration', migration, migrationRef, historyRef, previous,
      [{ field: 'rubricVersion', from: previous.rubricVersion, to: rubric.version }, ...changedFields(JSON.parse(oldRubricBytes), rubric, 'rubric')]],
    ['research-update', research, researchRef, migrationBaseline, migration, directionChanges(migration, research)],
  ]) {
    requireGate(changes.length > 0, 'G-ENG-02', 'research update requires actual field changes');
    const proposals = changes.map((change, index) => ({ schema: 'imap.proposal/v1', id: `2027-${stage}-${index + 1}`, author: 'PENDING_AUTHOR',
      requiredRole: ownerField(change.field) ? 'owner' : 'claude', ...change, status: 'open' }));
    const proposalRef = json(stage + '-proposal.json', { schema: 'imap.proposal/v1', changes: proposals });
    const reviewRefs = [];
    for (const role of ['codex', ...(changes.some(change => !ownerField(change.field)) ? ['claude'] : [])]) {
      const scope = [...new Set(role === 'codex' ? ['rubricVersion', ...changes.filter(change => ownerField(change.field)).map(change => change.field)]
        : changes.filter(change => !ownerField(change.field)).map(change => change.field))].sort();
      const binding = { schema: 'imap.review-binding/v1', role, reviewer: null, scope, bundle: bundleRef, rubric: ruleRef,
        baseBundle: bundle.basedOn, baseline: baselineRef, proposal: proposalRef,
        transition: { from: prior.rubricVersion, to: bundle.rubricVersion, stage } };
      const name = stage + '-' + role + '-review.md';
      const ref = save(name, '# 待填獨立審查\n\n結論：PENDING\n\n需由獨立審查者核對逐欄差異、角色、效期及所有 exact bytes；本範本不構成批准。\n\n' + REVIEW_START + canonicalJson(binding).trimEnd() + REVIEW_END + '\n');
      json(stage + '-' + role + '-request.json', { reviewPath: ref.path, binding });
      reviewRefs.push({ ...ref, role, scope });
    }
    const renewal = { kind: 'imap.renewal/v1', stage, bundle: bundleRef, rubric: ruleRef, baseline: baselineRef,
      ...(stage === 'rule-migration' ? { history: { evaluationDate: original.evaluationDate, runDate: original.runDate } } : {}) };
    const approval = { schema: 'imap.approval/v1', bundleSha256: bundleRef.sha256, rubricSha256: ruleRef.sha256, role: 'owner',
      status: 'open', scope: changes.map(change => change.field), proposalIds: proposals.map(p => p.id),
      validFrom: rubric.effectiveFrom, validUntil: rubric.effectiveTo, ownerRulings: [], reviews: reviewRefs, proposals: [proposalRef], renewal };
    const approvalRef = json(stage + '-approval.template.json', approval);
    json(stage + '-owner-signature-request.json', { status: 'PENDING_OWNER_SIGNATURE', binding: renewalOwnerBinding(approval),
      note: '待真實提案／review 完稿後重新固定 binding；本人新裁示需有真實 date 與 renewalAdoptions，不能沿用舊裁示。這不是 ownerRuling。' });
    stages.push({ stage, bundle: bundleRef, baseline: baselineRef, proposal: proposalRef, approval: approvalRef });
  }
  const repeat = rebaseBaseline(original, migrationBytes, sources.rubric.bytes);
  requireGate(canonicalJson(repeat) === canonicalJson(rebased), 'G-DIFF-01', 'rebase not deterministic');
  json('recompute.json', { status: 'CANDIDATE_RECOMPUTED_PENDING_SIGNATURES', historicalBaseline: historyRef, migrationBaseline,
    directionCount: repeat.assembled.directions.length, directionsSha256: sha256(canonicalJson(repeat.assembled.directions)),
    note: '同一歷史行情的純規則重算；不是新研究、新行情或已發布版本。G-ENG-02 仍待真實簽核與獨立審查。' });
  save('owner-summary.md', '# 2027 採用候選｜待真實內容與本人一次簽核\n\n引擎與採用工具已產生候選 exact bytes，尚未採用。\n本人現在不用動手；12 月中研究層交真實內容後，Assistant 另開第二段，再請本人 1/4 前一次簽。\n\n- O1～O4：確認新季度、效期及 rubric 全部 bytes。\n- O5：另簽 JC-54 日曆提案；本工具只固定其 bytes，不採用日曆。\n- O6：核准以下兩步及 exact baseline；舊 a／b／c 原件只保全，沒有重新綁 SHA。\n- 一般研究由 Claude 審；規則綁定由 Codex 審。待填範本沒有任何通過結論。\n- input-judgment.json 保留輸入原件；research-judgment.json 僅重建 basedOn 工程指標，必須一併審查。\n\n' + stages.map(s => `- ${s.stage}: bundle ${s.bundle.sha256}; baseline ${s.baseline.sha256}; proposal ${s.proposal.sha256}`).join('\n') + '\n\n全部 path／SHA 見 manifest.json；proposal／review 填寫後 bytes 會變，須重新固定 hash 與重新審查，再產生採用批准。\n');
  const manifest = { schema: 'imap.adoption-plan/v1', status: 'CANDIDATE_PENDING', inputs: Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, refOf(v)])),
    calendarProposal: calendarRef, stages, files, notProven: ['真實研究內容', '本人 O1～O6 與日曆簽核', '真實獨立 review', '正式採用與發布', '部署'] };
  writeFileSync(resolve(dest, 'manifest.json'), canonicalJson(manifest), { flag: 'wx' });
  return manifest;
}

export function verifyPrepared({ root = repo, directory }) {
  const manifest = JSON.parse(read(root, directory + '/manifest.json').bytes);
  if (manifest.inputs == null) throw new TypeError(`${directory}/manifest.json: check requires a prepare-generated manifest with inputs; pass research files to prepare via --rubric and --judgment`);
  for (const ref of [...Object.values(manifest.inputs), ...manifest.files]) requireGate(read(root, ref.path).sha256 === ref.sha256, 'G-ENG-02', 'prepared path/hash drift: ' + ref.path);
  return { status: 'MATCH_PENDING_SIGNATURES', files: manifest.files.length, notProven: manifest.notProven };
}

export function verifyReview({ root = repo, requestPath, reviewPath }) {
  const request = JSON.parse(read(root, requestPath).bytes); const review = read(root, reviewPath);
  requireGate(review.path === request.reviewPath, 'G-ENG-02', 'review path mismatch');
  const binding = readReviewBinding(review.bytes);
  requireGate(normalizedIdentity(binding.reviewer) && equal({ ...binding, reviewer: null }, request.binding), 'G-ENG-02', 'review binding mismatch');
  for (const name of ['bundle', 'rubric', 'baseBundle', 'baseline', 'proposal']) requireGate(read(root, binding[name].path).sha256 === binding[name].sha256, 'G-ENG-02', 'review subject drift');
  const proposal = JSON.parse(read(root, binding.proposal.path).bytes);
  requireGate((proposal.changes ?? []).every(p => normalizedIdentity(p.author) !== normalizedIdentity(binding.reviewer))
    && normalizedIdentity(proposal.author) !== normalizedIdentity(binding.reviewer), 'G-ENG-02', 'author cannot review own change');
  return { status: 'MATCH_REVIEW_BYTES_ONLY', review: refOf(review), note: '只核對 bytes，不產生 approval。' };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: Object.fromEntries(['root', 'rubric', 'judgment', 'calendar-proposal', 'baseline', 'out', 'directory', 'request', 'review'].map(key => [key, { type: 'string' }])) });
    const result = positionals[0] === 'prepare' ? prepareAdoption({ root: values.root, rubricPath: values.rubric, judgmentPath: values.judgment,
      calendarProposalPath: values['calendar-proposal'], baselinePath: values.baseline, out: values.out })
      : positionals[0] === 'check' ? verifyPrepared({ root: values.root, directory: values.directory })
        : positionals[0] === 'check-review' ? verifyReview({ root: values.root, requestPath: values.request, reviewPath: values.review })
          : (() => { throw new Error('use prepare --rubric --judgment --calendar-proposal --baseline --out; check --directory; check-review --request --review'); })();
    console.log(canonicalJson(result));
  } catch (error) { console.error(error.code ? `${error.code}: ${error.message}` : error.message); process.exitCode = 1; }
}
