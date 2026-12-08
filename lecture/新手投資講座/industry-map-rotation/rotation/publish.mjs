// U5 isolated TEST publisher. There is deliberately no live writer/CLI dispatcher.
import { mkdtemp, open, mkdir, readFile, lstat, realpath, link, unlink, rename, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { withFileLock } from '../../industry-map/pipeline/run-lock.mjs';
import { canonicalJson, sha256, parseJson } from './contracts.mjs';
import { need, same, sameRef, memoryReceipt, verifyReceipt } from './state.mjs';
import { assemble } from './assemble.mjs';
import { projectPacket } from './packet-projector.mjs';
import { publicationHeader, publicationIdentity, validatePublication } from './publication-contracts.mjs';
import { rotationImplementation } from './implementation.mjs';
import { appendTransitions } from './transition.mjs';
import { rotationLabels } from '../render/page-rotation-adapter.mjs';
import { renderPageRotation } from '../render/page-rotation.mjs';

const prefix = 'imap-U5-TEST-SYNTHETIC-';
const marker = { schema: 'imap.rotation-test-root/TEST-v1', provenance: 'TEST/SYNTHETIC' };
const objectRef = bytes => ({ path: `objects/${sha256(bytes)}.json`, sha256: sha256(bytes) });
const jsonRef = value => objectRef(canonicalJson(value));
const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Diagnostic only, not the U6 reader UI. It deliberately contains no research text. */
export function renderTestPage(packet, commitId) {
  validatePublication('packet', packet);
  return `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>TEST/SYNTHETIC U5</title><body><h1>TEST/SYNTHETIC · ${escape(packet.coverage.label)}</h1><p>U5 transaction inspection; U6 renderer is not connected.</p><p>${escape(packet.evaluationDate)} · ${escape(commitId)}</p><ol>${packet.directions.map(r => `<li>${r.directionId} ${escape(r.direction)} · ${escape(r.representative.code)} · ${escape(r.availability)} · rank ${r.rank ?? 'null'} · score ${r.scores?.total ?? 'null'}</li>`).join('')}</ol></body></html>\n`;
}

export async function createTestPublicationRoot({ purpose }) {
  need(purpose === 'synthetic-test', 'ROTATION_WRITER_CLOSED', 'only isolated synthetic output is allowed');
  const root = await mkdtemp(join(tmpdir(), prefix));
  await durableFile(join(root, 'TEST-SYNTHETIC.json'), canonicalJson(marker));
  return root;
}
async function testRoot(root, purpose) {
  need(purpose === 'synthetic-test', 'ROTATION_WRITER_CLOSED', 'U6/U7/U8/R9 integration remains closed');
  need(typeof root === 'string' && resolve(root) === root && (await realpath(root)) === root
    && dirname(root) === await realpath(tmpdir()) && basename(root).startsWith(prefix),
  'ROTATION_WRITER_CLOSED', 'writer is restricted to its marked temporary root');
  const mark = await lstat(join(root, 'TEST-SYNTHETIC.json'));
  need(mark.isFile() && !mark.isSymbolicLink(), 'ROTATION_PATH', 'root marker must be a regular file');
  need(same(parseJson(await readFile(join(root, 'TEST-SYNTHETIC.json'))), marker), 'ROTATION_WRITER_CLOSED', 'synthetic root marker required');
  return root;
}
async function syncDirectory(path) {
  const h = await open(path, 'r'); try { await h.sync(); } finally { await h.close(); }
}
async function durableFile(path, bytes) {
  const h = await open(path, 'wx', 0o600);
  try { await h.writeFile(bytes); await h.sync(); } finally { await h.close(); }
}
async function directory(root, name) {
  const path = join(root, name);
  try { await mkdir(path, { mode: 0o700 }); await syncDirectory(root); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const stat = await lstat(path);
  need(stat.isDirectory() && !stat.isSymbolicLink(), 'ROTATION_PATH', 'publication directory must not be a symlink');
  return path;
}
async function immutable(root, ref, bytes) {
  need(sha256(bytes) === ref.sha256, 'ROTATION_SHA', 'immutable bytes differ');
  await directory(root, dirname(ref.path));
  const target = join(root, ref.path), temporary = join(dirname(target), `.tmp-${randomUUID()}`);
  // A killed/partial write leaves only an unreferenced temp. Never expose a partial CAS object.
  try {
    await durableFile(temporary, bytes);
    try { await link(temporary, target); await syncDirectory(dirname(target)); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    const stat = await lstat(target);
    need(stat.isFile() && !stat.isSymbolicLink() && sha256(await readFile(target)) === ref.sha256,
      'ROTATION_SHA', 'immutable collision, partial object or SHA drift');
  } finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}
async function readImmutable(root, ref) {
  need(/^(objects\/[a-f0-9]{64}|commits\/[a-f0-9]{64}|intents\/[a-f0-9]{64}|completed\/[a-f0-9]{64})\.json$/.test(ref?.path ?? ''),
    'ROTATION_PATH', 'unexpected transaction reference');
  const parent = await lstat(join(root, dirname(ref.path))), stat = await lstat(join(root, ref.path));
  need(parent.isDirectory() && !parent.isSymbolicLink() && stat.isFile() && !stat.isSymbolicLink(), 'ROTATION_PATH', 'symlink or non-file refused');
  const bytes = await readFile(join(root, ref.path));
  need(sha256(bytes) === ref.sha256, 'ROTATION_SHA', 'published candidate drifted');
  return parseJson(bytes);
}

function codeClosure() {
  const inventory = rotationImplementation();
  // U7 exports the manifest through its unchanged secret scanner. Keep code
  // paths in the separate engineering inventory, never in prediction payloads.
  // Each digest key is reproducible from that inventory's exact path bytes.
  return { inventory: inventory.closureSha256,
    ...Object.fromEntries(inventory.files.map(r => [`path-${sha256(r.path)}`, r.sha256])) };
}

function classroomPage(packet, selection, state, events, pins) {
  const labels = rotationLabels(packet, { selection: memoryReceipt(selection, 'selection'),
    nextState: memoryReceipt(state, 'state'), events: events.map(e => memoryReceipt(e, 'admission-event')), pins });
  return renderPageRotation(packet, { labels });
}

/** Rebuild admission every call. A cached caller-made carryView is never accepted. */
export function preparePublication({ admissionRequest, expectedCurrent, lastCompleteCommitId = null, cutoffAt,
  priorPointer = null, committedEvents = [] }) {
  need(admissionRequest?.policy && cutoffAt === admissionRequest.engineOptions.cutoffAt,
    'ROTATION_CUTOFF', 'publication must use the original actual cutoff');
  need((priorPointer?.commitId ?? null) === expectedCurrent, 'ROTATION_CAS', 'exact committed parent pointer required');
  const knownEvents = new Map(committedEvents.map(r => [r.sha256, r]));
  for (const receipt of admissionRequest.existingEvents ?? []) {
    verifyReceipt(receipt);
    const known = knownEvents.get(receipt.sha256);
    need(known && sameRef(known.ref, receipt.ref) && same(known.value, receipt.value),
      'ROTATION_EVENT_HISTORY', 'existingEvents must come from the verified committed parent chain');
  }
  const result = assemble(admissionRequest), { admitted, assembled } = result, e = admissionRequest.engineOptions;
  // U4's appendedEvents is only a storage delta, not this adoption's event set.
  const events = admitted.adoption.value.eventRefs.map(ref => {
    const event = admitted.events.find(r => sameRef(r.ref, ref));
    need(event, 'ROTATION_COMMIT_EVENTS', 'adoption event missing from admitted output');
    return event;
  });
  const intent = publicationIdentity({ policy: admissionRequest.policy, pool: e.pool, input: admissionRequest.result.input,
    state: e.state, cutoffAt, expectedCurrent });
  const { commitId } = intent;
  // U3/override full receipts are proposals, never proof of activation on their own.
  const handovers = events.filter(r => r.value.eventType === 'handover');
  for (const event of handovers) {
    const source = event.value.route === 'owner-override' ? admissionRequest.overrideCommit : e.commit;
    const c = verifyReceipt(source);
    need(c.commitId === commitId && sameRef(c.intentRef, intent.ref), 'ROTATION_COMMIT_ID', 'handover must bind this publication intent/id');
  }
  const packet = projectPacket(assembled), a = assembled.value;
  const status = { ...publicationHeader('status'), scope: a.scope, evaluationDate: a.evaluationDate, cutoffAt,
    coverage: a.coverage, commitId, state: 'effective-if-current', ledgerObservationEligible: false };
  validatePublication('status', status);
  const values = {
    selection: admitted.selection.value, transitions: events.map(r => r.value), pins: e.pins ?? [],
    'page-events': [...committedEvents, ...events].map(r => r.value),
    'prior-state': e.state.value,
    'full-commit-evidence': { automatic: e.commit ?? null, override: admissionRequest.overrideCommit ?? null },
    'adoption-intent': admitted.adoption.value,
    'adoption-receipt': { schema: 'imap.rotation-publication-adoption/TEST-v1', provenance: 'TEST/SYNTHETIC',
      commitId, state: 'effective-if-current', intentRef: intent.ref, adoptionRef: admitted.adoption.ref,
      selectionRef: admitted.selection.ref, priorStateRef: e.state.ref, nextStateRef: admitted.nextState.ref },
    state: admitted.nextState.value, judgment: admitted.judgment.value, baseline: admitted.baseline.value,
    'calculation-market': admitted.calculationInputs.market.value,
    'calculation-filings': admitted.calculationInputs.filings.value,
    'prior-baseline': admissionRequest.previous.baseline.value,
    'prior-judgment': admissionRequest.previous.judgment.value, 'prior-market': admissionRequest.previous.market.value,
    'prior-filings': admissionRequest.previous.filings.value, rubric: admissionRequest.previous.rubric.value,
    diff: admitted.diff.value, assembled: a, packet: packet.value, status,
    page: { mime: 'text/html; charset=utf-8', html: classroomPage(packet.value, admitted.selection.value,
      admitted.nextState.value, [...committedEvents, ...events].map(r => r.value), e.pins ?? []) },
  };
  const objects = Object.fromEntries(Object.entries(values).map(([kind, value]) => {
    const envelope = { schema: 'imap.rotation-publication-artifact/TEST-v1', provenance: 'TEST/SYNTHETIC', commitId, kind, value };
    const bytes = canonicalJson(envelope); return [kind, { bytes, ref: objectRef(bytes), value }];
  }));
  const manifest = { ...publicationHeader('release'), scope: a.scope, evaluationDate: a.evaluationDate, cutoffAt,
    coverage: a.coverage, commitId, priorCommitId: expectedCurrent, priorStateSha: e.state.sha256,
    nextStateSha: admitted.nextState.sha256, intentRef: intent.ref,
    lastCompleteCommitId: a.scope === 'rotation-full' ? commitId : lastCompleteCommitId,
    artifacts: Object.fromEntries(Object.entries(objects).map(([kind, r]) => [kind, r.ref])), codeClosure: codeClosure() };
  validatePublication('release', manifest);
  const manifestBytes = canonicalJson(manifest), manifestRef = objectRef(manifestBytes);
  const record = { schema: 'imap.rotation-publication-commit/TEST-v1', provenance: 'TEST/SYNTHETIC', commitId,
    priorStateSha: manifest.priorStateSha, nextStateSha: manifest.nextStateSha, expectedCurrent, priorPointer,
    intentRef: intent.ref, manifestRef };
  const recordBytes = canonicalJson(record), recordRef = { path: `commits/${commitId}.json`, sha256: sha256(recordBytes) };
  const pointer = { schema: 'imap.rotation-current/TEST-v1', commitId, recordRef, manifestRef, priorStateSha: manifest.priorStateSha };
  return { intent, objects, manifest, manifestBytes, manifestRef, record, recordBytes, recordRef, pointer };
}

async function currentPointer(root) {
  try {
    const stat = await lstat(join(root, 'current.json'));
    need(stat.isFile() && !stat.isSymbolicLink(), 'ROTATION_PATH', 'current must be a regular pointer file');
    return parseJson(await readFile(join(root, 'current.json')));
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function verifyEventSet({ artifacts, intent, manifest }) {
  const a = artifacts.assembled, adoption = artifacts['adoption-intent'], receipt = artifacts['adoption-receipt'];
  const prior = verifyReceipt(memoryReceipt(artifacts['prior-state']), 'state');
  const state = verifyReceipt(memoryReceipt(artifacts.state), 'state');
  need(sha256(canonicalJson(prior)) === manifest.priorStateSha
    && sha256(canonicalJson(adoption)) === a.adoptionRef.sha256
    && sameRef(receipt.adoptionRef, a.adoptionRef) && sameRef(receipt.intentRef, manifest.intentRef)
    && sameRef(adoption.priorStateRef, intent.priorStateRef) && sameRef(adoption.nextStateRef, a.nextStateRef)
    && sameRef(adoption.selectionRef, a.selectionRef) && sameRef(adoption.inputRef, intent.inputRef),
  'ROTATION_COMMIT_EVENTS', 'adoption/prior state must bind this transaction');
  const events = artifacts.transitions;
  need(Array.isArray(events) && Array.isArray(adoption.eventRefs) && events.length === state.directions.length
    && events.length === adoption.eventRefs.length && same(a.transitionRefs, adoption.eventRefs)
    && new Set(events.map(e => e.directionId)).size === state.directions.length,
  'ROTATION_COMMIT_EVENTS', 'complete per-direction adoption event set required');
  return events.map((event, index) => {
    const r = memoryReceipt(event, 'admission-event');
    const before = prior.directions.find(d => d.directionId === event.directionId);
    const after = state.directions.find(d => d.directionId === event.directionId);
    const handover = event.eventType === 'handover';
    need(sameRef(r.ref, adoption.eventRefs[index]) && before && after
      && event.fromCode === before.incumbent && handover === (before.incumbent !== after.incumbent)
      && sameRef(event.priorStateRef, intent.priorStateRef) && sameRef(event.nextStateRef, a.nextStateRef)
      && sameRef(event.selectionRef, a.selectionRef) && sameRef(event.inputRef, intent.inputRef)
      && sameRef(event.judgmentRef, a.judgmentRef) && sameRef(event.baselineRef, a.baselineRef)
      && event.evaluationDate === manifest.evaluationDate,
    'ROTATION_COMMIT_EVENTS', 'event identity/ref/state does not match adoption');
    if (handover) {
      const source = event.route === 'owner-override' ? artifacts['full-commit-evidence'].override : artifacts['full-commit-evidence'].automatic;
      const c = verifyReceipt(source);
      need(c.schema === (event.route === 'owner-override' ? 'imap.rotation-override-full/TEST-v1' : 'imap.rotation-full-commit/TEST-v1')
        && c.provenance === 'TEST/SYNTHETIC' && event.action === 'rotate' && event.toCode === after.incumbent && event.effectiveAt === manifest.cutoffAt
        && sameRef(event.commitRef, source.ref) && c.commitId === manifest.commitId
        && sameRef(c.intentRef, manifest.intentRef) && sameRef(c.inputRef, intent.inputRef)
        && sameRef(c.priorStateRef, intent.priorStateRef) && c.effectiveAt === manifest.cutoffAt,
      'ROTATION_COMMIT_EVENTS', 'handover must retain its exact full commit evidence/intent/id');
    }
    return r;
  });
}
async function verifyCommit(root, pointer, ancestors = new Set()) {
  need(pointer?.schema === 'imap.rotation-current/TEST-v1' && /^[a-f0-9]{64}$/.test(pointer.commitId), 'ROTATION_COMMIT_ID', 'invalid pointer');
  need(!ancestors.has(pointer.commitId), 'ROTATION_EVENT_HISTORY', 'committed parent chain contains a cycle');
  ancestors.add(pointer.commitId);
  const record = await readImmutable(root, pointer.recordRef), manifest = validatePublication('release', await readImmutable(root, pointer.manifestRef));
  const intent = await readImmutable(root, record.intentRef);
  need(sameRef(pointer.manifestRef, record.manifestRef) && pointer.commitId === record.commitId
    && record.commitId === manifest.commitId && record.commitId === intent.commitId
    && pointer.priorStateSha === record.priorStateSha && record.priorStateSha === manifest.priorStateSha
    && manifest.nextStateSha === record.nextStateSha && manifest.priorCommitId === record.expectedCurrent,
  'ROTATION_COMMIT_ID', 'pointer/record/manifest/intent identities differ');
  const artifacts = {};
  for (const [kind, ref] of Object.entries(manifest.artifacts)) {
    const envelope = await readImmutable(root, ref);
    need(envelope.schema === 'imap.rotation-publication-artifact/TEST-v1' && envelope.provenance === 'TEST/SYNTHETIC'
      && envelope.commitId === pointer.commitId && envelope.kind === kind, 'ROTATION_COMMIT_ID', 'mixed-commit candidate');
    artifacts[kind] = envelope.value;
  }
  const a = validatePublication('assembled', artifacts.assembled), p = validatePublication('packet', artifacts.packet);
  validatePublication('status', artifacts.status);
  need(same(projectPacket(memoryReceipt(a)).value, p) && same(a.coverage, manifest.coverage)
    && same(a.coverage, artifacts.status.coverage) && a.scope === manifest.scope && artifacts.status.scope === a.scope
    && sha256(canonicalJson(artifacts.state)) === manifest.nextStateSha
    && sha256(canonicalJson(artifacts.selection)) === a.selectionRef.sha256
    && sha256(canonicalJson(artifacts.baseline)) === a.baselineRef.sha256
    && sha256(canonicalJson(artifacts.judgment)) === a.judgmentRef.sha256
    && sha256(canonicalJson(artifacts.rubric)) === a.rubricRef.sha256
    && sha256(canonicalJson(artifacts['calculation-market'])) === artifacts.baseline.marketRef.sha256
    && sha256(canonicalJson(artifacts['calculation-filings'])) === artifacts.baseline.filingsRef.sha256
    && artifacts.page.html === classroomPage(p, artifacts.selection, artifacts.state, artifacts['page-events'], artifacts.pins)
    && artifacts['adoption-receipt'].commitId === pointer.commitId,
  'ROTATION_COMMIT_ID', 'committed outputs or state disagree');
  const events = verifyEventSet({ artifacts, intent, manifest });
  need((record.priorPointer?.commitId ?? null) === record.expectedCurrent,
    'ROTATION_EVENT_HISTORY', 'commit must retain its exact committed parent pointer');
  const parent = record.priorPointer ? await verifyCommit(root, record.priorPointer, ancestors) : null;
  need(!parent || parent.manifest.nextStateSha === manifest.priorStateSha,
    'ROTATION_EVENT_HISTORY', 'parent committed state differs from this prior state');
  const priorEvents = parent?.eventHistory ?? [], append = appendTransitions(priorEvents, events);
  need(append.appended.length === events.length, 'ROTATION_EVENT_HISTORY', 'commit cannot readopt a historical event');
  need(same(artifacts['page-events'], append.events.map(r => r.value)),
    'ROTATION_EVENT_HISTORY', 'classroom history must be the verified committed event chain');
  return { pointer, record, manifest, artifacts, priorEvents, eventHistory: append.events };
}
async function finalize(root, commit) {
  const value = { schema: 'imap.rotation-publication-completed/TEST-v1', provenance: 'TEST/SYNTHETIC',
    commitId: commit.pointer.commitId, recordRef: commit.pointer.recordRef, manifestRef: commit.pointer.manifestRef };
  const bytes = canonicalJson(value);
  await immutable(root, { path: `completed/${value.commitId}.json`, sha256: sha256(bytes) }, bytes);
}

/** Readers derive page, status, state and adoption from ONE pointer generation. */
export async function readCurrent({ root, purpose }) {
  await testRoot(root, purpose);
  const pointer = await currentPointer(root);
  return pointer ? verifyCommit(root, pointer) : null;
}

/** Exact previously committed inputs for the next U4 admission. */
export function previousFromCommit(current) {
  const a = current.artifacts;
  return { judgment: memoryReceipt(a.judgment, 'judgment'), rubric: memoryReceipt(a.rubric, 'rubric'),
    baseline: memoryReceipt(a.baseline, 'baseline'), market: memoryReceipt(a['calculation-market'], 'calculation-market'),
    filings: memoryReceipt(a['calculation-filings'], 'calculation-filings') };
}

/** Recovery uses the original intent/input/prior state. No blind roll-forward scan. */
export async function publish({ root, purpose, admissionRequest, expectedCurrent, cutoffAt, checkpoint = async () => {} }) {
  await testRoot(root, purpose);
  try {
    const lock = await lstat(join(root, 'writer.flock'));
    need(lock.isFile() && !lock.isSymbolicLink(), 'ROTATION_PATH', 'writer lock inode must not be redirected');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return withFileLock(join(root, 'writer.flock'), async () => {
    const current = await currentPointer(root), prior = current ? await verifyCommit(root, current) : null;
    const lastCompleteCommitId = prior?.manifest.lastCompleteCommitId ?? null;
    const e = admissionRequest.engineOptions;
    const id = publicationIdentity({ policy: admissionRequest.policy, pool: e.pool, input: admissionRequest.result.input,
      state: e.state, cutoffAt, expectedCurrent }).commitId;
    const retry = current?.commitId === id;
    const priorPointer = retry ? prior.record.priorPointer : current;
    const committedEvents = retry ? prior.priorEvents : prior?.eventHistory ?? [];
    const candidate = preparePublication({ admissionRequest, expectedCurrent, cutoffAt, lastCompleteCommitId, priorPointer, committedEvents });
    need(retry || (current?.commitId ?? null) === expectedCurrent, 'ROTATION_CAS', 'current advanced since this intent');
    need(retry || !prior || prior.manifest.nextStateSha === candidate.manifest.priorStateSha,
      'ROTATION_CAS', 'prior state differs from active committed state');
    if (!retry && prior) {
      const a = prior.artifacts.assembled, previous = admissionRequest.previous;
      need(sameRef(previous.baseline.ref, a.baselineRef) && sameRef(previous.judgment.ref, a.judgmentRef)
        && sameRef(previous.rubric.ref, a.rubricRef), 'ROTATION_CAS', 'baseline/judgment/rubric must be the active committed generation');
    }
    if (retry) {
      need(sameRef(current.manifestRef, candidate.manifestRef), 'ROTATION_SHA', 'same intent produced different candidate');
      await finalize(root, prior);
      return { status: 'TEST_COMMITTED', commitId: current.commitId, replayed: true };
    }
    await immutable(root, candidate.intent.ref, candidate.intent.bytes);
    for (const [kind, object] of Object.entries(candidate.objects)) {
      await immutable(root, object.ref, object.bytes); await checkpoint('candidate', { kind, candidate });
    }
    await immutable(root, candidate.manifestRef, candidate.manifestBytes);
    // Write-ahead record is durable before current can name ANY new effective output.
    await immutable(root, candidate.recordRef, candidate.recordBytes);
    await checkpoint('prepared', { candidate });
    await verifyCommit(root, candidate.pointer);
    await checkpoint('before-switch', { candidate });
    const rebuilt = preparePublication({ admissionRequest, expectedCurrent, cutoffAt, lastCompleteCommitId, priorPointer, committedEvents });
    need(sameRef(rebuilt.manifestRef, candidate.manifestRef), 'ROTATION_SHA', 'source or implementation drift before switch');
    await verifyCommit(root, candidate.pointer);
    need(same(await currentPointer(root), current), 'ROTATION_CAS', 'current pointer changed under writer');
    const temporary = join(root, `.current-${randomUUID()}`);
    try {
      await durableFile(temporary, canonicalJson(candidate.pointer));
      await checkpoint('before-rename', { candidate });
      await rename(temporary, join(root, 'current.json')); await syncDirectory(root);
    } finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
    await checkpoint('switched', { candidate });
    const committed = await verifyCommit(root, candidate.pointer);
    await finalize(root, committed); await checkpoint('completed', { candidate });
    return { status: 'TEST_COMMITTED', commitId: candidate.intent.commitId, replayed: false };
  }, { busyCode: 'ROTATION_WRITER_BUSY' });
}
export const recoverPublication = publish;

/** Explicit whole-batch STOP result for the future orchestrator. It never
 * overwrites the effective generation's status/page/state with failed outputs. */
export async function tryPublish(options) {
  try { return await publish(options); }
  catch (error) {
    const status = { ...publicationHeader('status'), scope: null, evaluationDate: options.admissionRequest.engineOptions.date,
      cutoffAt: options.cutoffAt, coverage: null, commitId: null, state: 'STOP',
      ledgerObservationEligible: false, reasonCode: error.code ?? 'ROTATION_PUBLICATION_FAILED' };
    validatePublication('status', status);
    return { status: 'STOP', reasonCode: status.reasonCode, statusReceipt: memoryReceipt(status, 'publication-stop') };
  }
}

/** Audit helper: candidates/prepared records are not effective adoptions. */
export async function publicationInventory({ root, purpose }) {
  await testRoot(root, purpose);
  const names = async path => { try { return (await readdir(join(root, path))).filter(n => /^[a-f0-9]{64}\.json$/.test(n)); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; } };
  return { commits: await names('commits'), completed: await names('completed'), current: await currentPointer(root) };
}
