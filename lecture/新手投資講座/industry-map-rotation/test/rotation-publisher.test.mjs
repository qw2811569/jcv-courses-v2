import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, rm, readdir, symlink } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { publisherFixture, assertLegacyEngine } from './rotation-publisher-fixtures.mjs';
import { carryBindingFixture } from './carry-binding-fixtures.mjs';
import { assemble } from '../rotation/assemble.mjs';
import { projectPacket } from '../rotation/packet-projector.mjs';
import { validatePublication } from '../rotation/publication-contracts.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';
import { selectRotation } from '../rotation/select.mjs';
import { createTestPublicationRoot, publish, tryPublish, recoverPublication, readCurrent, previousFromCommit, publicationInventory, preparePublication } from '../rotation/publish.mjs';

const purpose = 'synthetic-test';
const read = root => readCurrent({ root, purpose });
const inventory = root => publicationInventory({ root, purpose });
const fails = (fn, code) => assert.rejects(fn, e => code ? e.code === code : !!e.code);

test('U5 no policy touches nothing; U0 full/early/valid carry/STOP bytes and fingerprints BYTE_EQUAL', async t => {
  assert.equal(assemble({ policy: null, get root() { throw Error('unexpected read'); } }), null);
  await assertLegacyEngine(t);
});

test('U5 full raw yields 20 cards; only active ranks; public packet omits internal paths and review', async t => {
  const f = await publisherFixture(t), request = f.publication();
  const result = assemble(request.admissionRequest), a = result.assembled.value;
  assert.deepEqual(a.coverage, { directions: 20, active: 20, carried: 0, pending: 0, label: '有效 20/20' });
  assert.equal(a.scope, 'rotation-full');
  const p = projectPacket(result.assembled);
  assert.doesNotMatch(p.bytes, /"path"|internalRef|ownerRef|review|approvedAt/);
  const committed = await publish(request), current = await read(request.root);
  assert.equal(current.pointer.commitId, committed.commitId);
  assert.equal(current.manifest.lastCompleteCommitId, committed.commitId);
  assert.equal(current.artifacts.status.commitId, committed.commitId);
  assert.equal(current.artifacts['adoption-receipt'].state, 'effective-if-current');
});

test('U5 missing incumbent raw row gives 19/20; absent challenger alone keeps 20/20', async t => {
  for (const [code, active] of [['9000', 19], ['9001', 20]]) {
    const f = await publisherFixture(t, { absent: [code] }), options = f.publication();
    await publish(options); const a = (await read(options.root)).artifacts.assembled;
    assert.equal(a.coverage.active, active); assert.equal(a.directions.length, 20);
    const row = a.directions[0];
    if (active === 19) {
      assert.equal(a.scope, 'rotation-partial'); assert.equal(row.availability, 'pending');
      for (const key of ['close', 'scores', 'rank', 'valuation']) assert.equal(row[key], null);
      assert.ok(row.reasonCodes.length); assert.equal(row.lastCompleteDate, null);
      assert.ok(a.directions.slice(1).every(r => r.rank === 1));
    }
  }
});

test('U5 nonempty verifiable raw with every incumbent absent gives 0/20 and twenty pending reasons', async t => {
  const f = await publisherFixture(t, { absent: Array.from({ length: 20 }, (_, i) => String(9000 + i * 2)) });
  const options = f.publication(); await publish(options);
  const current = await read(options.root), a = current.artifacts.assembled;
  assert.equal(a.coverage.active, 0); assert.equal(a.coverage.pending, 20); assert.equal(a.scope, 'rotation-partial');
  assert.ok(a.directions.every(r => r.close === null && r.scores === null && r.rank === null && r.valuation === null && r.reasonCodes.length));
  assert.doesNotMatch(current.artifacts.page.html, /NaN|Infinity/);
});

test('U5 17 active + 3 carried consumes reopened U4b carryView, quarter/source/expiry persist; cached views refused', async t => {
  // Reuse U4b's fabricated fixed-scope fixture, not real data/a real candidate pool.
  const f = carryBindingFixture(t), verifiedCarry = f.read();
  const request = { ...f.request, verifiedCarry };
  const root = await createTestPublicationRoot({ purpose }); t.after(() => rm(root, { recursive: true, force: true }));
  const options = { root, purpose, admissionRequest: request, expectedCurrent: null, cutoffAt: f.batch.options.cutoffAt };
  await publish(options); const current = await read(root), a = current.artifacts.assembled;
  assert.deepEqual(a.coverage, { directions: 20, active: 17, carried: 3, pending: 0, label: '有效 17/20' });
  for (const row of a.directions.filter(r => r.carry)) {
    assert.equal(row.rank, null); assert.equal(row.scores, null); assert.equal(row.close, null); assert.equal(row.valuation, null);
    assert.equal(row.carry.expectedQuarter, '2026Q3'); assert.equal(row.carry.carriedFromQuarter, '2026Q2');
    assert.equal(row.carry.sourceDate, '2026-11-13'); assert.equal(row.lastCompleteDate, '2026-11-13');
    assert.equal(row.carry.effectiveUntil, '2026-11-18T23:59:59.999+08:00');
  }
  assert.equal(a.ledgerObservationEligible, false);
  assert.doesNotMatch(canonicalJson(current.artifacts.packet), /"path"|internalRef|review|ownerRef/);
  assert.throws(() => assemble({ ...request, verifiedCarry: structuredClone(verifiedCarry) }), { code: 'ROTATION_CARRY_BLOCKED' });
  await fails(() => publish({ ...options, cutoffAt: '2026-11-19T12:00:00Z' }), 'ROTATION_CUTOFF');
  writeFileSync(join(f.root, f.manifest.targets[0].source.rawSources[0].rawRef.path), '[]');
  await fails(() => publish(options)); // Same commit retry also reopens source originals.
});

test('U5 all global source empty/unverifiable, corrupt CAS, rubric expiry and supplied selection drift STOP', async t => {
  const empty = await publisherFixture(t, { change: f => { f.sourceData[0].splice(0); } });
  assert.throws(() => empty.publication(), e => !!e.code);
  for (const kind of ['raw', 'selection', 'rubric']) {
    const f = await publisherFixture(t), options = f.publication(), r = options.admissionRequest;
    if (kind === 'raw') writeFileSync(join(f.root, r.engineOptions.filings.value.sources[0].rawRef.path), '[]');
    if (kind === 'selection') r.result.selection.value.directions[0].selectedCode = '9999';
    if (kind === 'rubric') r.previous.rubric = memoryReceipt({ ...r.previous.rubric.value, effectiveTo: '2026-11-13' }, 'rubric');
    const stopped = await tryPublish(options);
    assert.equal(stopped.status, 'STOP'); validatePublication('status', stopped.statusReceipt.value);
    assert.equal(await read(options.root), null);
  }
});

test('U5 rejects partial marked full, extra public fields and nonnull pending values', async t => {
  const f = await publisherFixture(t, { absent: ['9000'] }), a = assemble(f.publication().admissionRequest).assembled.value;
  assert.throws(() => validatePublication('assembled', { ...a, scope: 'rotation-full' }), { code: 'ROTATION_COVERAGE' });
  const bad = structuredClone(a); bad.directions[0].rank = 1;
  assert.throws(() => validatePublication('assembled', bad), { code: 'ROTATION_NULL' });
  const p = projectPacket(memoryReceipt(a)).value; p.review = 'PRIVATE';
  assert.throws(() => validatePublication('packet', p), { code: 'ROTATION_PUBLICATION_SCHEMA' });
});

test('U5 stock-local ambiguous/stale raw retains the original reason and never fills current values', async t => {
  for (const status of ['ambiguous', 'stale']) {
    const f = await publisherFixture(t, { change: f => {
      const rows = f.sourceData.find(rows => rows.some(r => r['公司代號'] === '9000'));
      const row = rows.find(r => r['公司代號'] === '9000');
      if (status === 'ambiguous') rows.push({ ...row }); else row['季別'] = '2';
    } });
    const options = f.publication(), report = options.admissionRequest.engineOptions.filings.value.candidates.find(r => r.code === '9000');
    assert.equal(report.status, status);
    const a = assemble(options.admissionRequest).assembled.value;
    assert.equal(a.coverage.active, 19); assert.ok(a.directions[0].reasonCodes.includes(report.detailCode));
    assert.equal(a.directions[0].valuation, null); assert.equal(a.directions[0].scores, null);
  }
});

test('U5 partial next day preserves full history/baseline and last complete dates; prior-state CAS refuses drift', async t => {
  const f = await publisherFixture(t), first = f.publication(), full = await publish(first), before = await read(first.root);
  f.remove('9000');
  const batch = f.day('2026-11-17', { state: memoryReceipt(before.artifacts.state, 'state'), judgment: memoryReceipt(before.artifacts.judgment, 'judgment') });
  const uncommitted = f.publication(batch, full.commitId, f.previous(batch.options.state, memoryReceipt(before.artifacts.judgment, 'judgment')));
  await fails(() => publish(uncommitted), 'ROTATION_CAS');
  const next = f.publication(batch, full.commitId, previousFromCommit(before));
  next.admissionRequest.existingEvents = before.eventHistory;
  await publish(next); const after = await read(first.root);
  assert.equal(after.priorEvents.length, 20); assert.equal(after.eventHistory.length, 40);
  assert.equal(after.artifacts.transitions.length, 20);
  assert.equal(after.record.priorPointer.commitId, full.commitId);
  await recoverPublication(next);
  assert.equal((await read(first.root)).eventHistory.length, 40);
  assert.equal(after.manifest.lastCompleteCommitId, full.commitId);
  const fullManifest = JSON.parse(await readFile(join(first.root, before.pointer.manifestRef.path)));
  assert.deepEqual(fullManifest, before.manifest);
  assert.deepEqual(after.artifacts['prior-baseline'], next.admissionRequest.previous.baseline.value);
  assert.equal(after.artifacts.assembled.coverage.active, 19);
  assert.equal(after.artifacts.assembled.directions[0].lastCompleteDate, '2026-11-16');
  const stale = f.publication(f.day('2026-11-18'), after.pointer.commitId);
  await fails(() => publish(stale), 'ROTATION_CAS');
});

test('U5 changed current CAS, source SHA drift before switch and rename failure leave prior effective state', async t => {
  for (const mode of ['cas', 'raw', 'rename', 'candidate']) {
    const f = await publisherFixture(t), options = f.publication();
    options.checkpoint = async (phase, { candidate }) => {
      if (mode === 'cas' && phase === 'before-switch') await writeFile(join(options.root, 'current.json'), canonicalJson({ unexpected: true }));
      if (mode === 'raw' && phase === 'before-switch') writeFileSync(join(f.root, options.admissionRequest.engineOptions.filings.value.sources[0].rawRef.path), '[]');
      if (mode === 'rename' && phase === 'before-rename') await mkdir(join(options.root, 'current.json'));
      if (mode === 'candidate' && phase === 'prepared') await writeFile(join(options.root, candidate.manifest.artifacts.state.path), '{}');
    };
    await fails(() => publish(options), mode === 'rename' ? 'EISDIR' : null);
    const inv = await inventory(options.root).catch(() => null);
    assert.ok(!inv || inv.completed.length === 0);
    if (mode === 'raw' || mode === 'candidate') assert.equal(await read(options.root), null);
    if (mode === 'rename') {
      await rm(join(options.root, 'current.json'), { recursive: true });
      assert.equal(await read(options.root), null);
      await publish({ ...options, checkpoint: undefined });
      assert.equal((await inventory(options.root)).completed.length, 1);
    }
  }
});

async function worker(t, options, phase, behavior = 'kill') {
  const file = join(options.root, `TEST-child-${phase}.json`);
  await writeFile(file, JSON.stringify(options));
  const child = fork(fileURLToPath(new URL('./rotation-publisher-worker.mjs', import.meta.url)), [file, phase, behavior],
    { stdio: ['ignore', 'pipe', 'pipe', 'ipc'], execArgv: [] });
  let stderr = ''; child.stderr.on('data', b => { stderr += b; });
  const exit = once(child, 'exit', { signal: AbortSignal.timeout(60_000) });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  return { child, exit, stderr: () => stderr };
}

test('U5 real SIGKILL during candidate/prepared/switched; restart has one coherent adoption and unchanged identity', async t => {
  for (const phase of ['candidate', 'prepared', 'switched']) {
    const f = await publisherFixture(t), options = f.publication(), expected = preparePublication(options);
    const w = await worker(t, options, phase), [code, signal] = await w.exit;
    assert.equal(code, null, w.stderr()); assert.equal(signal, 'SIGKILL');
    const before = await inventory(options.root);
    assert.equal(before.completed.length, 0);
    assert.equal(before.current?.commitId ?? null, phase === 'switched' ? expected.intent.commitId : null);
    const recovered = await recoverPublication(options), again = await recoverPublication(options);
    assert.equal(recovered.commitId, expected.intent.commitId); assert.equal(again.replayed, true);
    const current = await read(options.root), inv = await inventory(options.root);
    assert.equal(inv.completed.length, 1); assert.equal(inv.commits.length, 1);
    assert.equal(current.manifest.nextStateSha, current.artifacts.assembled.nextStateRef.sha256);
    console.log(`CRASH ${phase}: SIGKILL -> recovered ${current.artifacts.assembled.coverage.label}; commits=1 completed=1 same commitId`);
  }
});

test('U5 two real writers compete: kernel lock refuses second; killed writer releases lock and resumes once', async t => {
  const f = await publisherFixture(t), options = f.publication(), w = await worker(t, options, 'prepared', 'hold');
  const [message] = await once(w.child, 'message', { signal: AbortSignal.timeout(60_000) }); assert.equal(message.phase, 'prepared');
  await fails(() => publish(options), 'ROTATION_WRITER_BUSY');
  w.child.kill('SIGKILL'); await w.exit;
  await recoverPublication(options);
  assert.equal((await inventory(options.root)).completed.length, 1);
  console.log('CONTENTION: writer2 ROTATION_WRITER_BUSY; writer1 SIGKILL -> lock released -> one commit/adoption');
});

test('U5 automatic handover uses same intent/id as selection, events, adoption, page and state; crash retry never duplicates', async t => {
  const f = await publisherFixture(t, { absent: ['9002'] }), friday = f.week(), batch = f.day('2026-11-23', { state: friday.result.nextState, scores: { '9001': '75' } });
  const options = f.publication(batch), candidate = preparePublication(options), event = candidate.objects.transitions.value.find(e => e.eventType === 'handover');
  assert.ok(event);
  assert.equal(options.admissionRequest.engineOptions.commit.value.commitId, candidate.intent.commitId);
  const w = await worker(t, options, 'switched'); assert.equal((await w.exit)[1], 'SIGKILL', w.stderr());
  await recoverPublication(options); await recoverPublication(options);
  const current = await read(options.root);
  assert.equal(current.artifacts.state.directions[0].incumbent, '9001');
  assert.equal(current.artifacts.selection.directions[0].selectedCode, '9001');
  assert.equal(current.artifacts.transitions.filter(e => e.eventType === 'handover').length, 1);
  assert.equal(current.artifacts.assembled.scope, 'rotation-partial');
  assert.equal(current.artifacts.assembled.coverage.active, 19);
  assert.equal((await inventory(options.root)).completed.length, 1);
  const wrong = JSON.parse(JSON.stringify(options)); wrong.admissionRequest.verifyTestAuthority = options.admissionRequest.verifyTestAuthority;
  wrong.admissionRequest.engineOptions.commit = memoryReceipt({ ...options.admissionRequest.engineOptions.commit.value, commitId: 'foreign' }, 'commit');
  await fails(() => publish(wrong));
});

test('U5 uncommitted existingEvents cannot erase this run handovers or bypass commit binding', async t => {
  for (const foreignCommit of [false, true]) {
    const f = await publisherFixture(t), friday = f.week();
    const batch = f.day('2026-11-23', { state: friday.result.nextState, scores: { '9001': '75' } });
    const options = f.publication(batch);
    if (foreignCommit) {
      batch.options.commit = f.saveReceipt(memoryReceipt({ ...batch.options.commit.value, commitId: 'TEST-FOREIGN' }, 'commit'));
      batch.result = selectRotation(batch.options);
      [batch.result.selection, batch.result.nextState, ...batch.result.transitions, ...batch.result.pendingDecisions].forEach(f.saveReceipt);
      options.admissionRequest = f.request(batch, options.admissionRequest.previous);
    }
    const admission = assemble(options.admissionRequest).admitted;
    assert.equal(admission.nextState.value.directions[0].incumbent, '9001');
    options.admissionRequest.existingEvents = admission.events;
    await fails(() => publish(options), 'ROTATION_EVENT_HISTORY');
    assert.equal(await read(options.root), null);
  }
  console.log('EVENT HISTORY: uncommitted current-run events rejected before dedupe; no handover/state became effective');
});

test('U5 readback rejects incomplete adoption events even when all edited CAS hashes agree', async t => {
  const f = await publisherFixture(t), options = f.publication();
  await publish(options); const current = await read(options.root);
  const saveObject = async value => {
    const bytes = canonicalJson(value), hash = sha256(bytes), ref = { path: `objects/${hash}.json`, sha256: hash };
    await writeFile(join(options.root, ref.path), bytes); return ref;
  };
  const transitions = JSON.parse(await readFile(join(options.root, current.manifest.artifacts.transitions.path), 'utf8'));
  transitions.value = []; // Reproduce the orphan event set, not a mere bad SHA.
  const manifest = { ...current.manifest, artifacts: { ...current.manifest.artifacts, transitions: await saveObject(transitions) } };
  const manifestRef = await saveObject(manifest), record = { ...current.record, manifestRef }, bytes = canonicalJson(record);
  await writeFile(join(options.root, current.pointer.recordRef.path), bytes);
  await writeFile(join(options.root, 'current.json'), canonicalJson({ ...current.pointer, manifestRef,
    recordRef: { ...current.pointer.recordRef, sha256: sha256(bytes) } }));
  await fails(() => read(options.root), 'ROTATION_COMMIT_EVENTS');
  console.log('EVENT READBACK: hash-consistent empty transitions rejected against full adoption eventRefs');
});

test('U5 writer remains closed for runtime/approved policy, arbitrary root, symlink and early full', async t => {
  const f = await publisherFixture(t), options = f.publication();
  await fails(() => publish({ ...options, purpose: 'runtime' }), 'ROTATION_WRITER_CLOSED');
  await fails(() => publish({ ...options, root: f.root }), 'ROTATION_WRITER_CLOSED');
  const request = options.admissionRequest;
  const approved = memoryReceipt({ ...request.policy.value, status: 'approved' }, 'policy');
  await fails(() => publish({ ...options, admissionRequest: { ...request, policy: approved } }));
  await fails(() => publish({ ...options, admissionRequest: { ...request, engineOptions: { ...request.engineOptions, runMode: 'critical-early' } } }));
  await symlink(f.root, join(options.root, 'objects'));
  await fails(() => publish(options), 'ROTATION_PATH');
  assert.equal((await readdir(options.root)).includes('current.json'), false);
});
