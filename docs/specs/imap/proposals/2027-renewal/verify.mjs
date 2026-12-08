import { isMainModule } from '../../../../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot, imapPath, researchHashes, digest } from '../../../../../scripts/imap/renewal-inventory.mjs';
import { canonicalJson } from '../../../../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { validateSnapshot } from '../../../../../lecture/新手投資講座/industry-map/lib/snapshot-validation.mjs';
import { checkApproval } from '../../../../../lecture/新手投資講座/industry-map/pipeline/approval-gate.mjs';
import { assemble, tryAssemble, calculateDirections, validateFilings } from '../../../../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { coreFixture } from '../../../../../lecture/新手投資講座/industry-map/test/core-fixtures.mjs';
import { admitBaseline } from '../../../../../lecture/新手投資講座/industry-map/pipeline/baseline-admission.mjs';
import { validateRubric } from '../../../../../lecture/新手投資講座/industry-map/lib/judgment-validation.mjs';

const dir = fileURLToPath(new URL('./', import.meta.url));
const read = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const manifest = json(join(dir, 'manifest.json'));
const research = imapPath + '/research/';
const temporaryRoots = new Set();
const assertTemporary = root => assert.ok(temporaryRoots.has(resolve(root)), 'only a temporaryCopy root may be changed');
export function temporaryCopy() {
  const root = mkdtempSync(join(tmpdir(), 'jc55-renewal-'));
  cpSync(resolve(repoRoot, research), join(root, research), { recursive: true });
  mkdirSync(join(root, 'docs/specs/imap'), { recursive: true });
  cpSync(resolve(repoRoot, 'docs/specs/imap/reviews'), join(root, 'docs/specs/imap/reviews'), { recursive: true });
  temporaryRoots.add(resolve(root));
  return root;
}
export function applyExpiryDrafts(root) {
  assertTemporary(root);
  for (const entry of manifest.entries) {
    const target = join(root, entry.target); const bytes = read(target);
    assert.equal(digest(bytes), entry.sourceSha256, 'source drift: ' + entry.target);
    const proposal = json(join(dir, entry.proposal)); validateSnapshot('proposal', proposal, 'G-ENG-02');
    const value = JSON.parse(bytes);
    for (const change of proposal.changes) {
      assert.equal(change.status, 'open'); assert.equal(change.kind, 'validity-only');
      assert.ok(['effectiveTo', 'validUntil'].includes(change.field));
      assert.equal(value[change.field], change.from); assert.equal(change.to, manifest.proposedUntil);
      value[change.field] = change.to;
    }
    if (proposal.changes.length) writeFileSync(target, canonicalJson(value));
  }
}
/** Laboratory dependency closure ONLY. Never emit adopted files for import. */
export function bindSyntheticClosure(root, { syntheticReview = true } = {}) {
  assertTemporary(root);
  const approvals = manifest.entries.filter(entry => entry.target.includes('/approvals/'));
  const values = new Map(approvals.map(entry => [entry.target, json(join(root, entry.target))]));
  for (const approval of values.values()) {
    const bundle = manifest.entries.filter(entry => entry.target.includes('/judgment/'))
      .find(entry => entry.sourceSha256 === approval.bundleSha256);
    assert.ok(bundle, 'unknown bundle');
    const version = json(join(root, bundle.target)).rubricVersion;
    approval.rubricSha256 = digest(read(join(root, research, 'rubric/' + version + '.json')));
    if (version === '2026-10-09-negval' && syntheticReview) {
      const path = research + 'reviews/jc55-SYNTHETIC-NOT-AN-APPROVAL.md';
      const bytes = '結論：PASS\nSYNTHETIC TEST ONLY. No person reviewed or adopted this candidate.\n' + approval.rubricSha256 + '\n';
      writeFileSync(join(root, path), bytes);
      approval.reviews = approval.reviews.map(ref => ({ ...ref, path, sha256: digest(bytes) }));
    }
  }
  const written = new Set();
  const save = path => {
    if (written.has(path)) return;
    const value = values.get(path); assert.ok(value);
    if (value.supersedes) {
      save(value.supersedes.path);
      value.supersedes.sha256 = digest(read(join(root, value.supersedes.path)));
    }
    writeFileSync(join(root, path), canonicalJson(value)); written.add(path);
  };
  for (const path of values.keys()) save(path);
}
export function bundleInput(root, id = '2026-10-09-c', evaluationDate = manifest.evaluationDate) {
  const judgmentBytes = read(join(root, research, 'judgment/' + id + '.json')); const judgment = JSON.parse(judgmentBytes);
  const rubricBytes = read(join(root, research, 'rubric/' + judgment.rubricVersion + '.json'));
  return { root, judgment, judgmentBytes, rubric: JSON.parse(rubricBytes), rubricBytes, evaluationDate, runDate: evaluationDate };
}
export function approvalResult(input) {
  try { checkApproval({ ...input, bundle: input.judgment, bundleBytes: input.judgmentBytes }); return { status: 'PASS' }; }
  catch (error) { return { status: 'STOP', reasonCode: error.code, detail: error.message }; }
}
export function verifyRenewal() {
  const before = researchHashes(); const root = temporaryCopy();
  try {
    const original = bundleInput(root); const marketFixture = coreFixture();
    const beforeRule = tryAssemble({ ...marketFixture, ...original });
    const beforeApproval = approvalResult(original);
    assert.deepEqual(beforeRule, { status: 'STOP', reasonCode: 'G-ENG-03' });
    assert.equal(beforeApproval.reasonCode, 'G-ENG-02'); assert.match(beforeApproval.detail, /outside validity/);
    applyExpiryDrafts(root);
    const candidateHashes = Object.fromEntries(manifest.entries.map(entry => [entry.target, digest(read(join(root, entry.target)))]));
    const expiryOnly = approvalResult(bundleInput(root));
    assert.equal(expiryOnly.reasonCode, 'G-ENG-02'); assert.match(expiryOnly.detail, /rubric bytes not adopted/);
    bindSyntheticClosure(root, { syntheticReview: false });
    const staleReview = approvalResult(bundleInput(root));
    assert.equal(staleReview.reasonCode, 'G-ENG-02'); assert.match(staleReview.detail, /hash-bound independent review/);
    bindSyntheticClosure(root);
    const renewed = bundleInput(root); const afterApproval = approvalResult(renewed);
    assert.deepEqual(afterApproval, { status: 'PASS' });
    assert.deepEqual(approvalResult(bundleInput(root, '2026-10-09-b')), { status: 'PASS' });
    assert.deepEqual(approvalResult(bundleInput(root, '2026-10-09-a')), { status: 'PASS' });
    // Real assemble keeps the existing calendar gate. No stubs or gate replacements.
    const calendarStop = tryAssemble({ ...marketFixture, ...renewed });
    assert.deepEqual(calendarStop, { status: 'STOP', reasonCode: 'G-CAL-01' });
    const control = { ...marketFixture, ...original, evaluationDate: '2027-01-04' };
    assert.deepEqual(tryAssemble(control), beforeRule);
    // JC-56 contract update: the old schema rejection is a historical JC-55
    // receipt. Re-run the candidate under the current contract, never relabel it.
    const atCoveredDate = { ...marketFixture, ...bundleInput(root, '2026-10-09-c', '2026-10-12') };
    const coveredOriginal = { ...marketFixture, ...bundleInput(repoRoot, '2026-10-09-c', '2026-10-12') };
    const oldAssembled = assemble(coveredOriginal);
    const candidateAssembled = assemble(atCoveredDate);
    assert.deepEqual(candidateAssembled.assembled.directions, oldAssembled.assembled.directions);
    for (const version of ['2026-09-27-legacy929', '2026-10-09-negval']) {
      const rule = json(join(root, research, 'rubric/' + version + '.json'));
      validateRubric(rule);
      assert.ok(rule.effectiveFrom <= manifest.evaluationDate && manifest.evaluationDate <= rule.effectiveTo);
    }
    const mutations = [
      ['G-CAL-01', i => { i.market.source.status = 'partial'; }],
      ['G-DATA-01', i => { i.market.tradeDateLabel = '2026-10-12(Tue)'; }],
      ['G-DATA-02', i => { i.market.stocks[0].close = '0'; }],
      ['G-DATA-03', i => { i.filings.status = 'unknown'; }],
      ['G-DATA-04', i => { i.market.anchors.checked[0].match = false; }],
      ['G-DATA-05', i => { i.market.stocks[0].dailyChangePct = 31; }],
    ];
    const negativeControls = [];
    for (const [code, mutate] of mutations) {
      const beforeInput = structuredClone(coveredOriginal); const afterInput = structuredClone(atCoveredDate);
      mutate(beforeInput); mutate(afterInput);
      assert.deepEqual(tryAssemble(beforeInput), { status: 'STOP', reasonCode: code });
      assert.deepEqual(tryAssemble(afterInput), { status: 'STOP', reasonCode: code });
      negativeControls.push(code);
    }
    const oldDirections = calculateDirections({ ...marketFixture, ...original });
    const renewedDirections = calculateDirections({ ...marketFixture, ...renewed });
    assert.deepEqual(renewedDirections, oldDirections);
    assert.equal(oldDirections.filter(row => row.expiry.expired.length === 6).length, 20);
    assert.equal(renewedDirections.filter(row => row.seatExclusions.includes('expiredEvidence')).length, 20);
    assert.deepEqual(oldDirections.map(row => row.scores), oldAssembled.assembled.directions.map(row => row.scores));
    for (const entry of manifest.entries) {
      const prior = json(resolve(repoRoot, entry.target)); const after = json(join(root, entry.target));
      if (entry.target.includes('/rubric/')) { delete prior.effectiveTo; delete after.effectiveTo; assert.deepEqual(after, prior); }
      if (entry.target.includes('/judgment/')) assert.deepEqual(after, prior);
    }
    // A newer filing still excludes priority without rewriting EPS periodEnd.
    const filings = structuredClone(marketFixture.filings); filings.observedOn = '2027-01-04';
    for (const row of filings.stocks) row.periodEnd = '2026-09-30';
    validateFilings(filings, renewed.judgment, renewed.evaluationDate);
    const staleEPS = calculateDirections({ ...marketFixture, ...original, filings });
    assert.deepEqual(calculateDirections({ ...marketFixture, ...renewed, filings }), staleEPS);
    assert.equal(staleEPS.filter(row => row.expiry.epsWindowStale).length, 18);
    const baseline = { ...coveredOriginal, assembled: oldAssembled.assembled, releaseId: '20261012-1830-12345678' };
    const approved = checkApproval({ ...renewed, bundle: renewed.judgment, bundleBytes: renewed.judgmentBytes });
    assert.throws(() => admitBaseline({ ...renewed, baseline, approval: approved }), error => error.code === 'G-DIFF-01');
    const hashes = manifest.entries.map(entry => ({ target: entry.target, original: entry.sourceSha256,
      expiryCandidate: candidateHashes[entry.target], syntheticClosure: digest(read(join(root, entry.target))) }));
    return { status: 'PASS_FORMAT_COMPATIBLE_RENEWAL_BLOCKED', evaluationDate: manifest.evaluationDate,
      before: { rubric: beforeRule.reasonCode, approval: beforeApproval.reasonCode },
      expiryOnly: { reasonCode: expiryOnly.reasonCode, detail: expiryOnly.detail },
      hashReboundButOldReview: { reasonCode: staleReview.reasonCode, detail: staleReview.detail },
      afterSyntheticClosure: { approval: afterApproval.status, rubricWindow: 'PASS (real assemble progressed to G-CAL-01)', assemble: calendarStop.reasonCode },
      coveredDate: { evaluationDate: '2026-10-12', originalAssemble: 'PASS', candidateAssemble: 'PASS', unchangedNegativeControls: negativeControls },
      schemaContract: 'JC-56: both rubric schemas accept YYYY-MM-DD; calendar validity and effective window order remain required',
      historicalSchemaBlocker: manifest.adoptionBlockers.filter(item => item.startsWith('rubric-v1/v2 schema effectiveTo const=')),
      directions: { contentUnchanged: 20, scoresRanksValuationsSeatsUnchanged: true, originalScoresUnaffectedByExpiry: true, candidateExpiredEvidenceRetained: 20, staleEPSWithNewerFixtureFiling: 18 },
      preservedAdoptionBlocker: 'G-DIFF-01 against existing c baseline', hashes, researchWrites: 0, externalCalls: 0,
      notProven: manifest.adoptionBlockers.filter(item => !item.startsWith('rubric-v1/v2 schema effectiveTo const=')) };
  } finally {
    rmSync(root, { recursive: true, force: true });
    temporaryRoots.delete(resolve(root));
    assert.deepEqual(researchHashes(), before, 'research original bytes changed');
  }
}
if (isMainModule(import.meta.url)) {
  process.stdout.write(JSON.stringify(verifyRenewal(), null, 2) + '\n');
}
