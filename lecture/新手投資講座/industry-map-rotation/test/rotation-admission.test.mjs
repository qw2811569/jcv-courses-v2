// TEST/SYNTHETIC only. No actual owner approval, live data, publication or state writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { admissionFixture, assertLegacyEngine } from './rotation-admission-fixtures.mjs';
import { admitRotation } from '../rotation/admission.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { appendTransitions } from '../rotation/transition.mjs';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';

const fails = (fn, code) => assert.throws(fn, e => e.code === code, code);
function files(root, prefix = '') {
  return Object.fromEntries(readdirSync(join(root, prefix), { withFileTypes: true }).flatMap(e => e.isDirectory()
    ? Object.entries(files(root, prefix + e.name + '/')) : [[prefix + e.name, sha256(readFileSync(join(root, prefix, e.name)))]]));
}

test('U4a no policy: no inputs, callbacks, reads, writes or judgment; U0 full/early/valid carry/STOP bytes equal', async t => {
  const options = new Proxy({ policy: null }, { get(o, key) { if (key !== 'policy') throw Error('disabled chain read input'); return o[key]; } });
  assert.equal(admitRotation(options), null);
  await assertLegacyEngine(t);
});

test('U4a positive exact delegation→pool→independent full research→input→state→selection→new bundle→baseline; identical retry bytes', t => {
  const f = admissionFixture(t), batch = f.day('2026-11-16'), request = f.request(batch);
  const before = files(f.root), prior = canonicalJson(batch.options.state);
  const result = admitRotation(request), again = admitRotation(request);
  assert.equal(canonicalJson(result), canonicalJson(again));
  assert.deepEqual(files(f.root), before, 'admission never writes a file');
  assert.equal(canonicalJson(batch.options.state), prior);
  assert.equal(result.effectiveState, batch.options.state);
  assert.equal(result.adoption.value.status, 'proposed');
  assert.notEqual(result.judgment.value.bundleId, f.priorJudgment.value.bundleId);
  assert.equal(result.baseline.value.judgmentRef.sha256, result.judgment.sha256);
  assert.equal(result.events.length, 20);
  assert.ok(result.events.every(r => r.value.eventType === 'decision' && r.value.action === 'hold'));
  const replay = admitRotation({ ...request, existingEvents: result.events });
  assert.equal(replay.appendedEvents.length, 0);
  assert.equal(replay.events.length, 20);
});

test('U4a automatic defer is a daily decision; successful next-session full records real fromCode→toCode handover', t => {
  const f = admissionFixture(t), friday = f.week(), deferred = f.admit(friday);
  assert.equal(deferred.events.find(e => e.value.directionId === 1).value.action, 'defer');
  assert.equal(deferred.events.find(e => e.value.directionId === 1).value.eventType, 'decision');
  const monday = f.day('2026-11-23', { state: friday.result.nextState, scores: { '9000': '50', '9001': '75' } });
  const adopted = f.admit(monday), event = adopted.events.find(e => e.value.directionId === 1).value;
  assert.equal(event.eventType, 'handover'); assert.equal(event.fromCode, '9000'); assert.equal(event.toCode, '9001');
  assert.deepEqual(event.reasonCodes, ['representative-rotation']);
  assert.equal(adopted.nextState.value.directions[0].incumbent, '9001');
  assert.equal(adopted.effectiveState.value.directions[0].incumbent, '9000');
  assert.equal(adopted.judgment.value.directions[0].headlineTemplate, 'TEST 9001 {close} {upsidePct}');
  assert.equal(adopted.diff.value.directions[0].fromCode, '9000');
  assert.equal(adopted.diff.value.directions[0].toCode, '9001');
});

test('U4a unsigned/fake model-role/future delegation and production policy are refused without state changes', t => {
  const f = admissionFixture(t), batch = f.day('2026-11-16'), req = f.request(batch), bytes = batch.options.state.bytes;
  fails(() => admitRotation({ ...req, delegation: null }), 'ROTATION_AUTHORIZATION');
  fails(() => admitRotation({ ...req, verifyTestAuthority: () => false }), 'ROTATION_AUTHORIZATION');
  const future = memoryReceipt({ ...req.delegation.value, availableAt: '2026-11-17T00:00:00Z', role: 'owner' }, 'delegation');
  fails(() => admitRotation({ ...req, delegation: future }), 'ROTATION_AUTHORIZATION');
  fails(() => admitRotation({ ...req, purpose: 'runtime' }), 'ROTATION_U4_SYNTHETIC_ONLY');
  assert.equal(batch.options.state.bytes, bytes);
});

test('U4a wrong SHA/ref, corrupted prior state and fabricated/out-of-pool selection fail', t => {
  const f = admissionFixture(t), batch = f.day('2026-11-16'), req = f.request(batch);
  fails(() => admitRotation({ ...req, policy: { ...f.policy, bytes: f.policy.bytes + ' ' } }), 'ROTATION_SHA');
  const broken = structuredClone(batch.result); broken.selection.ref.path = 'TEST-wrong-ref.json';
  fails(() => admitRotation({ ...req, result: broken }), 'ROTATION_REBUILD');
  const state = structuredClone(batch.options.state); state.value.directions[0].incumbent = '9999';
  fails(() => admitRotation({ ...req, engineOptions: { ...batch.options, state } }), 'ROTATION_SHA');
  const bad = structuredClone(batch.result.selection.value); bad.directions[0].selectedCode = '9999';
  fails(() => admitRotation({ ...req, result: { ...batch.result, selection: memoryReceipt(bad, 'selection') } }), 'ROTATION_REBUILD');
});

test('U4a missing/nonreproducible baseline and representative-only judgment are refused', t => {
  const f = admissionFixture(t), batch = f.day('2026-11-16'), req = f.request(batch);
  fails(() => admitRotation({ ...req, previous: { ...req.previous, baseline: null } }), 'ROTATION_AUTHORIZATION');
  const altered = structuredClone(req.previous.baseline.value); altered.directions[0].calculation.scores.total++;
  const baseline = memoryReceipt(altered, 'baseline'), d = memoryReceipt({ ...req.delegation.value, baselineRef: baseline.ref }, 'delegation');
  fails(() => admitRotation({ ...req, previous: { ...req.previous, baseline }, delegation: d, verifyTestAuthority: () => true }), 'ROTATION_BASELINE');
  const onlyRepresentative = structuredClone(f.priorJudgment.value); onlyRepresentative.directions[0].representative.code = '9001';
  fails(() => admitRotation({ ...req, proposedJudgment: memoryReceipt(onlyRepresentative, 'judgment') }), 'ROTATION_JUDGMENT');
});

test('U4a expired independent review and stale research cannot become adopted winners', t => {
  const f = admissionFixture(t), batch = f.day('2026-11-16'), req = f.request(batch);
  const c = f.pool.value.directions[0].candidates[0];
  // Correct file hash is preserved in the pool; editing bytes alone is independently rejected.
  f.save(c.reviewRefs[0].path, { schema: 'imap.rotation-research-review/TEST-v1', provenance: 'TEST/SYNTHETIC',
    result: 'pass', reviewer: 'TEST author', researchRef: c.researchSliceRef, availableAt: '2027-01-01T00:00:00Z', fields: [] });
  fails(() => admitRotation(req), 'ROTATION_SHA');
  const stale = admissionFixture(t, f => { f.pool.directions[0].candidates[0].research.invalidatedAt = '2026-11-16T00:00:00Z'; });
  const b = stale.day('2026-11-16');
  const result = stale.admit(b);
  assert.equal(result.selection.value.directions[0].selectedCode, null);
  assert.equal(result.nextState.value.directions[0].incumbent, '9000');
});

test('U4a carry parameter and unverified carry metadata are always refused', t => {
  const f = admissionFixture(t), batch = f.day('2026-11-16'), req = f.request(batch);
  for (const carry of [{}, false, [], { status: 'verified' }]) fails(() => admitRotation({ ...req, verifiedCarry: carry }), 'ROTATION_CARRY_BLOCKED');
});

test('U4a append-only rejects overwritten events and preexisting duplicates; retry only appends zero', t => {
  const f = admissionFixture(t), r = f.admit(f.day('2026-11-16'));
  assert.equal(appendTransitions(r.events, r.events).appended.length, 0);
  const changed = memoryReceipt({ ...r.events[0].value, reasonCodes: ['TEST overwrite'] }, 'admission-event');
  fails(() => appendTransitions(r.events, [changed]), 'ROTATION_EVENT_CONFLICT');
  fails(() => appendTransitions([...r.events, r.events[0]], []), 'ROTATION_EVENT_CONFLICT');
  const rejected = memoryReceipt({ ...r.events[0].value, action: 'reject', reasonCodes: ['TEST_REJECT'] }, 'admission-event');
  assert.equal(appendTransitions([], [rejected]).events[0].value.eventType, 'decision');
});

test('U4a override reservation alone cannot adopt; exact request and successful original full commit produce exempt event', t => {
  const f = admissionFixture(t), override = f.override('2026-11-16');
  const batch = f.day('2026-11-16', { overrides: [override] }), req = f.request(batch);
  assert.equal(batch.result.overrideIntents[0].applied, false);
  fails(() => admitRotation(req), 'ROTATION_OVERRIDE_COMMIT');
  const commit = f.saveReceipt(memoryReceipt({ schema: 'imap.rotation-override-full/TEST-v1', provenance: 'TEST/SYNTHETIC',
    inputRef: batch.result.input.ref, priorStateRef: batch.options.state.ref, selectionRef: batch.result.selection.ref,
    overrideRefs: [override.ref], intentRef: f.evidence, commitId: 'TEST override full', effectiveAt: batch.options.cutoffAt }, 'override-commit'));
  const result = admitRotation({ ...req, overrideCommit: commit });
  assert.equal(result.nextState.value.directions[0].incumbent, '9001');
  assert.equal(result.effectiveState.value.directions[0].incumbent, '9000');
  assert.equal(result.events[0].value.route, 'owner-override');
  assert.equal(result.events[0].value.overrideRef.sha256, override.sha256);
  assert.equal(result.adoption.value.overrideCommitRef.sha256, commit.sha256);
  const unbound = memoryReceipt({ ...commit.value, priorStateRef: f.evidence }, 'override-commit');
  fails(() => admitRotation({ ...req, overrideCommit: unbound }), 'ROTATION_OVERRIDE_COMMIT');
  const early = memoryReceipt({ ...commit.value, effectiveAt: '2026-11-16T03:00:00Z' }, 'override-commit');
  fails(() => admitRotation({ ...req, overrideCommit: early }), 'ROTATION_OVERRIDE_COMMIT');
  const missing = memoryReceipt({ ...req.delegation.value, overrideRefs: [] }, 'delegation');
  fails(() => admitRotation({ ...req, delegation: missing, verifyTestAuthority: () => true, overrideCommit: commit }), 'ROTATION_OVERRIDE');
});

test('U4a failed/early/replayed full cannot produce adoption', t => {
  const f = admissionFixture(t), batch = f.day('2026-11-16'), req = f.request(batch);
  for (const patch of [{ runMode: 'critical-early' }, { fullStatus: 'failed' }])
    fails(() => admitRotation({ ...req, engineOptions: { ...batch.options, ...patch } }), 'ROTATION_FULL_REQUIRED');
  fails(() => admitRotation({ ...req, result: { ...batch.result, replayed: true } }), 'ROTATION_FULL_REQUIRED');
});

test('U4a replacement with absent old-stock data records uncomputable counterfactual without price claims', t => {
  const f = admissionFixture(t); let state = f.seed;
  for (const date of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'])
    state = f.day(date, { state, scores: { '9001': '75' }, unavailable: ['9000'] }).result.nextState;
  const batch = f.day('2026-11-23', { state, scores: { '9001': '75' }, unavailable: ['9000'] });
  const result = f.admit(batch), diff = result.diff.value.directions[0];
  assert.equal(result.nextState.value.directions[0].incumbent, '9001');
  assert.equal(diff.attribution, 'uncomputable'); assert.equal(diff.rotationEffect, null);
  assert.deepEqual(diff.reasons, ['representative-rotation']);
});

test('U4a no independent review and underlying expired full research are refused despite eligible U3 metadata', t => {
  assert.throws(() => admissionFixture(t, f => { f.pool.directions[0].candidates[0].reviewRefs = []; }),
    e => e.code === 'ROTATION_SCHEMA');
  const expired = admissionFixture(t, f => {
    const c = f.pool.directions[0].candidates[0];
    const slice = JSON.parse(readFileSync(join(f.root, c.researchSliceRef.path)));
    slice.direction.factors.財.observedAt = '2026-11-13'; slice.direction.factors.財.validUntil = '2026-11-14';
    slice.factors = slice.direction.factors;
    const ref = f.save(c.researchSliceRef.path, slice);
    const review = JSON.parse(readFileSync(join(f.root, c.reviewRefs[0].path)));
    review.researchRef = ref; const reviewRef = f.save(c.reviewRefs[0].path, review);
    c.researchSliceRef = ref; c.reviewRefs = [reviewRef]; c.research.researchVersionSha = ref.sha256;
    for (const k of ['factorsRef', 'valuationInputsRef', 'catalystRef', 'headlineTemplateRef']) c.research[k] = ref;
    c.research.locator.artifactRef = ref;
    for (const e of c.research.fieldEvidence) { e.valueRef = ref; e.rawRef = ref; e.reviewRef = reviewRef; }
  });
  assert.throws(() => expired.admit(expired.day('2026-11-16')), e => e.code === 'ROTATION_RESEARCH');
});

test('U4a U1 endpoint edits with coherent hashes still fail raw reconstruction; implementation drift fails', t => {
  const f = admissionFixture(t), batch = f.day('2026-11-16'), req = f.request(batch);
  const market = structuredClone(batch.options.market.value);
  market.stocks.find(s => s.code === '9000').window20.rawPrices.end.value = '101';
  const forged = f.saveReceipt(memoryReceipt(market, 'market'));
  assert.throws(() => admitRotation({ ...req, engineOptions: { ...batch.options, market: forged } }));
  const manifest = JSON.parse(readFileSync(join(f.root, f.policy.value.implementationRef.path)));
  manifest.files[0].sha256 = '0'.repeat(64);
  f.save(f.policy.value.implementationRef.path, manifest);
  assert.throws(() => admitRotation(req), e => e.code === 'ROTATION_SHA');
});

test('U4a regression: full override admission rejects a reviewed PB target whose necessary peer is undeclared', t => {
  const configure = (f, declared = false) => {
    const c = f.pool.directions[0].candidates[1];
    const slice = JSON.parse(readFileSync(join(f.root, c.researchSliceRef.path)));
    const old = slice.direction.valuation;
    slice.direction.valuation = { method: 'pb', comparable: true, quality: 'anchored', sources: old.sources, validUntil: old.validUntil,
      bvps: { value: '10', periodEnd: '2026-09-30' }, pb: { mode: 'peer-same-day', peer: { code: '9100', name: 'TEST necessary peer' },
        peerBvps: { value: '10', periodEnd: '2026-09-30' } } };
    slice.valuation = slice.direction.valuation;
    const ref = f.save(c.researchSliceRef.path, slice);
    const review = JSON.parse(readFileSync(join(f.root, c.reviewRefs[0].path)));
    review.researchRef = ref; const reviewRef = f.save(c.reviewRefs[0].path, review);
    c.researchSliceRef = ref; c.reviewRefs = [reviewRef]; c.research.researchVersionSha = ref.sha256;
    for (const k of ['factorsRef', 'valuationInputsRef', 'catalystRef', 'headlineTemplateRef']) c.research[k] = ref;
    c.research.locator.artifactRef = ref;
    for (const e of c.research.fieldEvidence) { e.valueRef = ref; e.rawRef = ref; e.reviewRef = reviewRef; }
    assert.equal(c.peerDependencies.status, 'none');
    if (declared) c.peerDependencies = { status: 'complete', reason: 'TEST necessary PB peer', contractRef: f.evidence,
      peers: [{ code: '9100', market: 'TPEx', bvpsRef: f.evidence, sameWindowPriceRef: f.evidence,
        sourceRefs: [f.evidence], validity: c.validity }] };
  };
  const f = admissionFixture(t, configure);
  const override = f.override('2026-11-16'), batch = f.day('2026-11-16', { overrides: [override] }), req = f.request(batch);
  const commit = f.saveReceipt(memoryReceipt({ schema: 'imap.rotation-override-full/TEST-v1', provenance: 'TEST/SYNTHETIC',
    inputRef: batch.result.input.ref, priorStateRef: batch.options.state.ref, selectionRef: batch.result.selection.ref,
    overrideRefs: [override.ref], intentRef: f.evidence, commitId: 'TEST missing peer full', effectiveAt: batch.options.cutoffAt }, 'override-commit'));
  const before = files(f.root), state = batch.options.state.bytes;
  assert.equal(batch.result.selection.value.directions[0].candidates[1].newWinnerEligible, true, 'U3 metadata alone wrongly looks eligible');
  assert.throws(() => admitRotation({ ...req, overrideCommit: commit }), e => e.code === 'ROTATION_PEER_BINDING');
  assert.deepEqual(files(f.root), before);
  assert.equal(batch.options.state.bytes, state);
  // A declared-but-absent peer is isolated by U1/U3, rather than admitted active.
  const declared = admissionFixture(t, f => configure(f, true));
  const excluded = declared.day('2026-11-16');
  const target = excluded.result.selection.value.directions[0].candidates[1];
  assert.equal(target.newWinnerEligible, false);
  assert.ok(target.reasonCodes.includes('ROTATION_PEER_UNAVAILABLE'));
  const held = declared.admit(excluded);
  assert.equal(held.nextState.value.directions[0].incumbent, '9000');
});
