import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { calculateDirections } from '../pipeline/assemble.mjs';
import { coreFixture } from './core-fixtures.mjs';
import { validateRubric } from '../lib/judgment-validation.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { legacyOutputs, candidateChain } from './adoption-2027-fixtures.mjs';
import { assemble, tryAssemble } from '../pipeline/assemble.mjs';
import { checkApproval } from '../pipeline/approval-gate.mjs';
import { admitBaseline } from '../pipeline/baseline-admission.mjs';
import { readReviewBinding, REVIEW_START, REVIEW_END } from '../pipeline/renewal-admission.mjs';
import { verifyPrepared, verifyReview, prepareAdoption, rebaseBaseline } from '../../../../scripts/imap/adoption-chain-2027.mjs';
import { fComparable } from '../ledger/recompute.mjs';
import { recomputeRenewalF } from '../ledger/recompute-2027.mjs';
import { selectRenewalBaseline } from '../pipeline/renewal-baseline.mjs';
import { projectPacket } from '../lib/packet-projector.mjs';

const candidate = () => JSON.parse(readFileSync(new URL('./fixtures/2027-adoption/CANDIDATE-rubric.json', import.meta.url)));

test('G-ENG-01 repro: 2027 candidate version and reviewed quarters are recognized', () => {
  const input = coreFixture();
  input.rubric = candidate();
  input.judgment.rubricVersion = input.rubric.version;
  validateRubric(input.rubric);
  const rows = calculateDirections(input);
  assert.equal(rows.length, 20);
  assert.ok(rows.some(row => row.majorGaps.includes('缺2027Q1事件')));
  assert.ok(rows.every(row => !row.majorGaps.includes('缺Q4事件')));
});

function editApproval(chain, stage, mutate) {
  const path = chain.refs[stage]; const value = chain.load(path); mutate(value); chain.write(path, value);
}
function editReview(chain, stage, role, mutate) {
  editApproval(chain, stage, approval => {
    const ref = approval.reviews.find(r => r.role === role);
    const binding = readReviewBinding(readFileSync(resolve(chain.root, ref.path), 'utf8'));
    mutate(binding);
    const bytes = '# CANDIDATE TEST ONLY；假設審查\n結論：PASS\n' + REVIEW_START + canonicalJson(binding).trimEnd() + REVIEW_END + '\n';
    writeFileSync(resolve(chain.root, ref.path), bytes); ref.sha256 = sha256(bytes);
  });
}
function editProposal(chain, stage, mutate) {
  editApproval(chain, stage, approval => {
    const ref = approval.proposals[0]; const proposal = chain.load(ref.path); mutate(proposal); chain.write(ref.path, proposal); ref.sha256 = sha256(canonicalJson(proposal));
  });
  const proposalRef = chain.load(chain.refs[stage]).proposals[0];
  for (const role of chain.load(chain.refs[stage]).reviews.map(r => r.role)) editReview(chain, stage, role, b => { b.proposal = proposalRef; });
}
function editDecision(chain, mutate) {
  const path = resolve(chain.root, 'lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl');
  const rows = readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
  mutate(rows.find(row => row.id === 'PENDING_OWNER_RULING'));
  writeFileSync(path, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
}

const negatives = [
  ['missing adopted signature', c => editApproval(c, 'research-update', a => { a.status = 'open'; })],
  ['old owner decision date cannot authorize renewal', c => editDecision(c, r => { r.date = '2026-10-09'; })],
  ['new decision after declared approval date', c => editDecision(c, r => { r.date = '2027-01-05'; })],
  ['new owner decision without exact adoption bindings', c => editDecision(c, r => { r.renewalAdoptions = []; })],
  ['owner exact baseline binding mismatch', c => editDecision(c, r => { r.renewalAdoptions[1].baseline.sha256 = '0'.repeat(64); })],
  ['missing rule-stage signature', c => editApproval(c, 'rule-migration', a => { a.status = 'open'; })],
  ['missing owner source', c => writeFileSync(resolve(c.root, 'lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl'), '')],
  ['missing baseline owner scope', c => editApproval(c, 'research-update', a => { a.ownerRulings = a.ownerRulings.filter(r => r.scope !== 'renewalBaseline'); })],
  ['missing rubric owner scope', c => editApproval(c, 'rule-migration', a => { a.ownerRulings = a.ownerRulings.filter(r => r.scope !== 'rubricVersion'); })],
  ['wrong rubric SHA', c => editApproval(c, 'research-update', a => { a.rubricSha256 = '0'.repeat(64); })],
  ['wrong bundle SHA', c => editApproval(c, 'research-update', a => { a.bundleSha256 = '0'.repeat(64); })],
  ['approval not yet valid', c => editApproval(c, 'research-update', a => { a.validFrom = '2027-01-05'; })],
  ['approval expired', c => editApproval(c, 'research-update', a => { a.validUntil = '2027-01-03'; })],
  ['decision after run', c => editApproval(c, 'research-update', a => { a.decidedAt = '2027-01-05'; })],
  ['backdated renewal start', c => editApproval(c, 'research-update', a => { a.validFrom = '2027-01-03'; })],
  ['historical witness moved into 2027', c => editApproval(c, 'rule-migration', a => { a.renewal.history.evaluationDate = '2027-01-04'; a.renewal.history.runDate = '2027-01-04'; })],
  ['historical ancestor bytes drift', c => writeFileSync(resolve(c.root, 'lecture/新手投資講座/industry-map/research/approvals/2026-10-09-b.json'), '{}')],
  ['missing Codex review', c => editApproval(c, 'research-update', a => { a.reviews = a.reviews.filter(r => r.role !== 'codex'); })],
  ['missing Claude review', c => editApproval(c, 'research-update', a => { a.reviews = a.reviews.filter(r => r.role !== 'claude'); })],
  ['review wrong SHA', c => editApproval(c, 'research-update', a => { a.reviews[0].sha256 = '0'.repeat(64); })],
  ['review wrong path', c => editApproval(c, 'research-update', a => { a.reviews[0].path = '../outside-review.md'; })],
  ['review binds wrong rubric path', c => editReview(c, 'research-update', 'codex', b => { b.rubric.path = 'elsewhere.json'; })],
  ['review binds wrong rubric SHA', c => editReview(c, 'research-update', 'codex', b => { b.rubric.sha256 = '0'.repeat(64); })],
  ['review wrong transition', c => editReview(c, 'rule-migration', 'codex', b => { b.transition.from = '2026-09-27-legacy929'; })],
  ['author self-review', c => editReview(c, 'research-update', 'claude', b => { b.reviewer = 'candidate-research-author'; })],
  ['author self-review with whitespace and case', c => editReview(c, 'research-update', 'claude', b => { b.reviewer = '  CANDIDATE-RESEARCH-AUTHOR  '; })],
  ['research masquerades as rule-only', c => editApproval(c, 'research-update', a => { a.renewal.stage = 'rule-migration'; })],
  ['proposal wrong field value', c => editProposal(c, 'research-update', p => { p.changes[0].to = 'unreviewed'; })],
  ['proposal wrong role for ordinary research', c => editProposal(c, 'research-update', p => { p.changes.find(p => p.requiredRole === 'claude').requiredRole = 'codex'; })],
  ['proposal missing changed field', c => editProposal(c, 'research-update', p => { p.changes.pop(); })],
  ['proposal remains open', c => editProposal(c, 'research-update', p => { p.changes[0].status = 'open'; })],
  ['SYNTHETIC review cannot approve new chain', c => editApproval(c, 'research-update', a => {
    const ref = a.reviews[0]; const bytes = 'SYNTHETIC\n' + readFileSync(resolve(c.root, ref.path), 'utf8');
    writeFileSync(resolve(c.root, ref.path), bytes); ref.sha256 = sha256(bytes);
  })],
];
for (const [name, mutate] of negatives) test('G-ENG-02 negative: ' + name, t => {
  const chain = candidateChain(t); mutate(chain);
  assert.equal(tryAssemble(chain.inputs['research-update']).reasonCode, 'G-ENG-02');
});

test('G-ENG-03 negative: evaluation date outside candidate rule window', t => {
  const { inputs } = candidateChain(t);
  for (const evaluationDate of ['2027-01-03', '2027-04-01']) assert.equal(tryAssemble({ ...inputs['research-update'], evaluationDate }).reasonCode, 'G-ENG-03');
});

test('G-ENG-01 negative: hash-matching wrong new rubric contract keeps engine reasonCode', t => {
  const chain = candidateChain(t); const input = chain.inputs['rule-migration'];
  input.rubric.catalystQuarter = '2027Q2'; input.rubricBytes = canonicalJson(input.rubric);
  const sha = sha256(input.rubricBytes);
  editApproval(chain, 'rule-migration', a => {
    writeFileSync(resolve(chain.root, a.renewal.rubric.path), input.rubricBytes);
    a.rubricSha256 = sha; a.renewal.rubric.sha256 = sha;
  });
  editReview(chain, 'rule-migration', 'codex', b => { b.rubric.sha256 = sha; });
  assert.equal(tryAssemble(input).reasonCode, 'G-ENG-01');
});

test('G-DIFF-01 negative: clearing baseline or using an unapproved old c baseline cannot bypass migration', t => {
  const chain = candidateChain(t); const input = chain.inputs['research-update'];
  const wrong = structuredClone(chain.inputs['rule-migration'].baseline); wrong.releaseId = '20261012-0000-ffffffff';
  for (const baseline of [null, wrong]) assert.equal(tryAssemble({ ...input, baseline }).reasonCode, 'G-DIFF-01');
  const approval = checkApproval({ ...input, bundle: input.judgment, bundleBytes: input.judgmentBytes });
  assert.throws(() => admitBaseline({ ...input, approval, baseline: null }), e => e.code === 'G-DIFF-01');
});

test('signed two-step rebase can consume exact original c baseline without changing its bytes', t => {
  const chain = candidateChain(t); const original = chain.inputs['rule-migration'].baseline;
  const before = canonicalJson(original); const input = { ...chain.inputs['research-update'], baseline: original };
  assert.equal(tryAssemble(input).status, 'PASS'); assert.equal(canonicalJson(original), before);
  const approval = checkApproval({ ...input, bundle: input.judgment, bundleBytes: input.judgmentBytes });
  assert.doesNotThrow(() => admitBaseline({ ...input, approval }));
});

test('G-DIFF-01 negative: recomputing current judgment cannot forge a daily baseline', t => {
  const chain = candidateChain(t); const input = chain.inputs['research-update'];
  const forged = rebaseBaseline(input.baseline, input.judgmentBytes, input.rubricBytes);
  assert.equal(tryAssemble({ ...input, baseline: forged }).reasonCode, 'G-DIFF-01');
  const approval = checkApproval({ ...input, bundle: input.judgment, bundleBytes: input.judgmentBytes });
  assert.throws(() => admitBaseline({ ...input, baseline: forged, approval }), e => e.code === 'G-DIFF-01');
});

test('daily same-judgment baseline requires current pointer, exact saved inputs and published packet', t => {
  const chain = candidateChain(t); const input = chain.inputs['research-update']; const result = assemble(input);
  const releaseId = result.packet.packet.releaseId; const evidenceRoot = resolve(chain.root, 'CANDIDATE-runtime');
  const baseline = { ...input, baseline: null, assembled: result.assembled, releaseId };
  const calculation = resolve(evidenceRoot, 'calculations', releaseId); const release = resolve(evidenceRoot, 'site/releases', releaseId);
  mkdirSync(calculation, { recursive: true }); mkdirSync(release, { recursive: true });
  writeFileSync(resolve(calculation, 'inputs.json'), canonicalJson(baseline)); writeFileSync(resolve(release, 'packet.json'), result.packet.bytes);
  symlinkSync('releases/' + releaseId, resolve(evidenceRoot, 'site/current'));
  assert.equal(tryAssemble({ ...input, baseline, evidenceRoot }).status, 'PASS');
  writeFileSync(resolve(release, 'packet.json'), '{}');
  assert.equal(tryAssemble({ ...input, baseline, evidenceRoot }).reasonCode, 'G-DIFF-01');
});

test('G-DIFF-01 negative: exact bound baseline with fabricated totals cannot reproduce', t => {
  const chain = candidateChain(t); const input = chain.inputs['research-update'];
  input.baseline.assembled.directions[0].scores.total++;
  const stage = chain.manifest.stages.find(s => s.stage === 'research-update');
  chain.write(stage.baseline.path, input.baseline); const sha = sha256(canonicalJson(input.baseline));
  editApproval(chain, 'research-update', a => { a.renewal.baseline.sha256 = sha; });
  for (const role of ['codex', 'claude']) editReview(chain, 'research-update', role, b => { b.baseline.sha256 = sha; });
  assert.equal(tryAssemble(input).reasonCode, 'G-DIFF-01');
});

test('pending templates: no generated adopted status, decision date, owner words, or PASS review', t => {
  const chain = candidateChain(t, { signed: false });
  assert.equal(verifyPrepared({ root: chain.root, directory: chain.out }).status, 'MATCH_PENDING_SIGNATURES');
  for (const stage of chain.manifest.stages) {
    const approval = chain.load(stage.approval.path);
    assert.equal(approval.status, 'open'); assert.equal(approval.decidedAt, undefined); assert.deepEqual(approval.ownerRulings, []);
    assert.ok(chain.load(stage.proposal.path).changes.every(c => c.status === 'open'));
    for (const ref of approval.reviews) {
      assert.doesNotMatch(readFileSync(resolve(chain.root, ref.path), 'utf8'), /結論[：:]\s*PASS/);
      assert.throws(() => verifyReview({ root: chain.root, reviewPath: ref.path, requestPath: chain.out + '/' + stage.stage + '-' + ref.role + '-request.json' }), e => e.code === 'G-ENG-02');
    }
  }
  assert.equal(tryAssemble(chain.inputs['research-update']).reasonCode, 'G-ENG-02');
  const artifact = chain.manifest.files[0]; writeFileSync(resolve(chain.root, artifact.path), '{}');
  assert.throws(() => verifyPrepared({ root: chain.root, directory: chain.out }), e => e.code === 'G-ENG-02');
});

test('prepare rejects existing output and research output; no original approvals are rewritten', t => {
  const chain = candidateChain(t, { signed: false });
  const params = { root: chain.root, rubricPath: chain.manifest.inputs.rubric.path, judgmentPath: chain.manifest.inputs.judgment.path,
    baselinePath: chain.manifest.inputs.baseline.path, calendarProposalPath: chain.manifest.inputs.calendar.path };
  for (const out of [chain.out, 'lecture/新手投資講座/industry-map/research/new-chain']) assert.throws(() => prepareAdoption({ ...params, out }), /output must be a new/);
  assert.equal(existsSync(resolve(chain.root, 'lecture/新手投資講座/industry-map/research/new-chain')), false);
  for (const name of ['2026-10-09-a.json', '2026-10-09-a-dates-v2.json', '2026-10-09-b.json', '2026-10-09-b-dates-v2.json', '2026-10-09-c.json']) {
    assert.equal(readFileSync(resolve(chain.root, 'lecture/新手投資講座/industry-map/research/approvals', name), 'utf8'), readFileSync(new URL('../research/approvals/' + name, import.meta.url), 'utf8'));
  }
});

test('prepare rejects an early-only historical baseline instead of dropping its full-market lineage', t => {
  const chain = candidateChain(t, { signed: false }); const baseline = chain.load(chain.manifest.inputs.baseline.path);
  baseline.scope = 'critical-early'; chain.write(chain.manifest.inputs.baseline.path, baseline);
  assert.throws(() => prepareAdoption({ root: chain.root, rubricPath: chain.manifest.inputs.rubric.path,
    judgmentPath: chain.manifest.inputs.judgment.path, baselinePath: chain.manifest.inputs.baseline.path,
    calendarProposalPath: chain.manifest.inputs.calendar.path, out: chain.out + '-early' }), e => e.code === 'G-DIFF-01');
  assert.equal(existsSync(resolve(chain.root, chain.out + '-early')), false);
});

test('review checker reports exact filled review path/SHA and refuses a copied path', t => {
  const chain = candidateChain(t); const stage = chain.load(chain.refs['research-update']);
  const ref = stage.reviews.find(r => r.role === 'claude'); const requestPath = chain.out + '/research-update-claude-request.json';
  const request = chain.load(requestPath); request.binding.proposal = stage.proposals[0]; chain.write(requestPath, request);
  assert.deepEqual(verifyReview({ root: chain.root, requestPath, reviewPath: ref.path }).review, { path: ref.path, sha256: ref.sha256 });
  const copied = chain.out + '/copied-review.md'; writeFileSync(resolve(chain.root, copied), readFileSync(resolve(chain.root, ref.path)));
  assert.throws(() => verifyReview({ root: chain.root, requestPath, reviewPath: copied }), e => e.code === 'G-ENG-02');
});

test('CANDIDATE assumed signatures: both 2027-01-04 steps pass G-ENG-01/02/03 and G-DIFF-01', t => {
  const chain = candidateChain(t);
  for (const [stage, input] of Object.entries(chain.inputs)) {
    const result = tryAssemble(input);
    assert.equal(result.status, 'PASS', stage + ': ' + JSON.stringify(result));
    for (const code of ['G-ENG-01', 'G-ENG-02', 'G-ENG-03', 'G-DIFF-01']) assert.ok(result.gates.includes(code), stage + '/' + code);
    const independent = recomputeRenewalF(input);
    for (const row of result.assembled.directions) assert.deepEqual(fComparable(independent.find(r => r.directionId === row.directionId)), fComparable(row));
    if (stage === 'rule-migration') assert.ok(result.assembled.directions.every(row => row.seatExclusions.includes('expiredEvidence')));
    else assert.ok(result.assembled.directions.every(row => !row.seatExclusions.includes('expiredEvidence')));
  }
});

test('legacy and negval: complete directions and all three rendered pages retain exact pre-change bytes', () => {
  const { golden } = JSON.parse(readFileSync(new URL('./fixtures/2027-adoption/legacy-golden.json', import.meta.url)));
  for (const [version, outputs] of Object.entries(legacyOutputs())) {
    for (const [kind, bytes] of Object.entries(outputs)) {
      assert.deepEqual({ sha256: sha256(bytes), bytes: Buffer.byteLength(bytes) }, golden[version][kind], `${version}/${kind}`);
    }
  }
});

test('2027 never falls back to legacy: exact negative boundaries and quarter source scope', () => {
  const input = coreFixture(); input.rubric = candidate(); input.judgment.rubricVersion = input.rubric.version;
  const row = input.judgment.directions[0];
  row.valuation = { ...row.valuation, method: 'pe', quality: 'anchored', comparable: true,
    eps: { value: '1', window: 'CANDIDATE TEST ONLY', periodEnd: '2026-06-30' }, multiple: { value: '1', sourceTier: 'test' } };
  for (const [close, expected] of [['1.111111111111111111111', 0], ['1.111111111111111111112', -8], ['2', -20]]) {
    input.market.stocks.find(item => item.code === row.representative.code).close = close;
    const scored = calculateDirections(input).find(item => item.representative.code === row.representative.code);
    assert.equal(scored.scores.breakdown.valuation, expected);
    assert.ok(scored.sources.some(source => source.scope === '2027Q1催化'));
  }
  for (const mutate of [r => { r.catalystQuarter = '2027Q2'; }, r => { r.financialFactor.periods.to = '2026Q4'; }, r => { r.factorWeights.財 = 20; }, r => { r.version = '2027-unknown'; }]) {
    const rubric = candidate(); mutate(rubric);
    assert.throws(() => calculateDirections({ ...input, rubric }), error => error.code === 'G-ENG-01');
  }
});
