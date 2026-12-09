import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { canonicalJson } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { readRecords, appendRecord, withLedgerWriter } from './store.mjs';
import { readAcceptedSnapshot, hashObject } from './accepted-snapshot.mjs';
import { captureAdoption, registerDiagnostics } from './registration.mjs';
import { runLedgerDaily, reconcilePrediction, ledgerSidecar } from './daily.mjs';
import { recomputeF, fComparable } from './recompute.mjs';
import { defaultConfig, makeRule } from './rules.mjs';
import { rankingParameters, rankingAccuracy } from './ranking.mjs';
import { ledgerFixture } from './fixtures.mjs';

async function fixture(t, config) { const f = await ledgerFixture({ config }); t.after(f.clean); return f; }
async function registered(f, config = {}) {
  const snapshot = await readAcceptedSnapshot(f.root, f.receipt, f.asOfDate);
  await withLedgerWriter(f.ledgerRoot, async () => {
    for (const { value: adoption } of await readRecords(f.ledgerRoot, 'adoption')) await registerDiagnostics({ ...f, adoption, snapshot, config });
  });
  return { snapshot, predictions: (await readRecords(f.ledgerRoot, 'prediction')).map(row => row.value) };
}
test('F independent recomputation matches all frozen directions, including rational thresholds and ties', async t => {
  const f = await fixture(t), recomputed = recomputeF(f.input);
  for (const row of f.input.assembled.directions) assert.deepEqual(fComparable(recomputed.find(d => d.directionId === row.directionId)), fComparable(row));
});
test('formal schemas reject extra rule parameters and invalid phase/result combinations', async t => {
  const f = await fixture(t), { predictions } = await registered(f);
  for (const p of predictions) validateSnapshot('prediction', p, 'schema');
  const bad = structuredClone(predictions[0]); bad.rule.parameters.expression = 'fetch()';
  assert.throws(() => validateSnapshot('prediction', bad, 'schema'));
});
test('adoption outbox and registration reruns are identical and never alter judgment bytes', async t => {
  const f = await fixture(t), original = f.input.judgmentBytes;
  const first = await registered(f); const before = await readRecords(f.ledgerRoot, 'prediction');
  await captureAdoption({ ...f, repositoryRoot: f.input.root, now: '2026-10-13T01:00:00+08:00' });
  await registered(f);
  assert.deepEqual(await readRecords(f.ledgerRoot, 'prediction'), before);
  assert.equal((await readRecords(f.ledgerRoot, 'adoption')).length, 1);
  assert.equal(f.input.judgmentBytes, original);
  // Another approved source with unchanged fields links to existing semantic claims.
  const adoption = (await readRecords(f.ledgerRoot, 'adoption'))[0].value;
  const next = { ...adoption, key: hashObject('new adoption'), adoptedAt: '2026-10-13T00:00:00+08:00' };
  await withLedgerWriter(f.ledgerRoot, () => registerDiagnostics({ ...f, adoption: next, snapshot: first.snapshot }));
  assert.deepEqual(await readRecords(f.ledgerRoot, 'prediction'), before);
});
for (const family of ['F', 'G']) test(`${family}: hit, miss, undetermined, waiting and unsupported rules`, async t => {
  const f = await fixture(t), { snapshot, predictions } = await registered(f);
  const p = predictions.find(p => p.family === family && (family === 'F' || p.rule.parameters.subjectPath === 'factors.轉'));
  const run = extra => reconcilePrediction({ ...f, prediction: p, snapshot, original: snapshot, ...extra });
  assert.equal((await run()).result, 'hit');
  const broken = structuredClone(snapshot), row = broken.assembled.directions.find(r => r.directionId === p.subject.directionId);
  if (family === 'F') row.valuation.valuationScore += 1; else row.expiry.expired.push('factors.轉');
  assert.equal((await run({ snapshot: broken })).result, 'miss');
  assert.equal((await run({ snapshot: null })).result, 'undetermined');
  assert.equal((await run({ snapshot: null, now: '2026-10-12T18:00:00+08:00' })).phase, 'pending');
  for (const mutate of [p => { p.rule.id = 'unknown/v1'; }, p => { p.rule.sha256 = 'a'.repeat(64); }, p => { p.rule.parameters.extra = true; }]) {
    const invalid = structuredClone(p); mutate(invalid);
    const result = await run({ prediction: invalid });
    assert.equal(result.result, 'undetermined'); assert.deepEqual(result.reasonCodes, ['unsupported_rule']);
  }
});
test('G validity includes the final day; new filings with unknown period remain undetermined', async t => {
  const f = await fixture(t), { snapshot, predictions } = await registered(f);
  const p = predictions.find(p => p.family === 'G' && p.rule.parameters.subjectPath === 'valuation.eps');
  const changed = structuredClone(snapshot); changed.input.filings.stocks.find(row => row.code === p.subject.code).periodEnd = null;
  const result = await reconcilePrediction({ ...f, prediction: p, original: snapshot, snapshot: changed });
  assert.equal(result.result, 'undetermined'); assert.ok(result.reasonCodes.includes('ambiguous_period'));
});
test('early, stale, preview, fixture and corrupt source snapshots cannot settle', async t => {
  const f = await fixture(t);
  for (const receipt of [{ ...f.receipt, scope: 'critical-early' }, { ...f.receipt, date: '2026-10-09' }, { ...f.receipt, status: 'PREVIEW_GATES_PASS_NOT_PUBLISHED' }]) await assert.rejects(readAcceptedSnapshot(f.root, receipt, f.asOfDate));
  f.input.market.source.provider = 'synthetic-test-only'; await f.save(); await assert.rejects(readAcceptedSnapshot(f.root, f.receipt, f.asOfDate));
  f.input.market.source.provider = 'FinMind'; await f.save();
  f.manifest.inputs.marketSha256 = 'a'.repeat(64);
  await writeFile(join(f.root, 'manifests', f.input.releaseId + '.json'), canonicalJson(f.manifest));
  await assert.rejects(readAcceptedSnapshot(f.root, f.receipt, f.asOfDate), /source_revision/);
});
test('same input rerun adds no results; correction appends amended and preserves first result', async t => {
  const f = await fixture(t); const first = await runLedgerDaily(f); const before = await readRecords(f.ledgerRoot, 'reconciliation');
  assert.equal(first.diagnostics.miss, 0); assert.ok(first.diagnostics.hit > 0);
  await runLedgerDaily({ ...f, now: '2026-10-13T00:10:00+08:00' });
  assert.deepEqual(await readRecords(f.ledgerRoot, 'reconciliation'), before);
  f.input.assembled.directions[0].valuation.thresholds[0].price.exact = '1/1'; await f.save();
  await runLedgerDaily({ ...f, now: '2026-10-13T00:20:00+08:00' });
  const after = await readRecords(f.ledgerRoot, 'reconciliation');
  assert.ok(after.some(row => row.value.phase === 'amended' && row.value.result === 'miss'));
  for (const row of before) assert.ok(after.some(newRow => newRow.hash === row.hash));
});
test('A defaults on but pre-activation approvals create no predictions and report 尚無樣本', async t => {
  const f = await fixture(t); assert.equal(defaultConfig().enableA, true);
  const report = await runLedgerDaily(f);
  assert.equal(report.accuracy.status, '尚無樣本'); assert.equal(report.accuracy.value, null);
  assert.equal((await readRecords(f.ledgerRoot, 'prediction')).filter(row => row.value.family === 'A').length, 0);
  assert.equal(report.conclusion, '尚無樣本');
  assert.equal(rankingAccuracy([], [], { enableA: true }).status, '尚無樣本');
});
test('A requires separate hash-bound owner measurement approval and does not renew on daily reruns', async t => {
  const aApprovalBytes = canonicalJson({ schema: 'imap.measurement-approval/v1', role: 'owner', status: 'adopted', decidedAt: '2026-10-12T08:00:00+08:00', ruleSha256: makeRule('A', rankingParameters).sha256, allowRepeat: true });
  const { sha256 } = await import('../lib/core-data.mjs');
  const config = { enableA: true, aApprovalBytes, aApprovalSha256: sha256(aApprovalBytes) };
  const f = await fixture(t, config);
  await runLedgerDaily({ ...f, config });
  const a = (await readRecords(f.ledgerRoot, 'prediction')).filter(row => row.value.family === 'A'); assert.equal(a.length, 20);
  assert.equal(a[0].value.window.baselineDate, '2026-10-13');
  await runLedgerDaily({ ...f, config, now: '2026-11-13T20:00:00+08:00' });
  assert.equal((await readRecords(f.ledgerRoot, 'prediction')).filter(row => row.value.family === 'A').length, 20);
});
test('stopped day and holiday still report expiry, missing contracts, undetermined ratio and interruption', async t => {
  const f = await fixture(t); await runLedgerDaily(f);
  const report = await runLedgerDaily({ ...f, asOfDate: '2026-11-15', now: '2026-11-15T23:59:59+08:00', receipt: { status: 'NOT_STARTED' } });
  assert.ok(report.issues.some(row => row.code === 'pipeline_stopped'));
  assert.ok(report.issues.some(row => row.code === 'expired_evidence'));
  assert.ok(report.coverage.missingMetric > 0); assert.equal(report.diagnostics.undeterminedRatio, 1);
});
test('single writer rejects concurrency; ledger failure is reported and never throws to caller', async t => {
  const f = await fixture(t); await mkdir(join(f.ledgerRoot, '.writer'));
  // JC-124: a busy writer lock means this caller writes nothing (it does not hold the lock).
  const result = await ledgerSidecar(f); assert.equal(result.reportStatus, 'ledger_busy'); assert.equal(result.written, false);
  assert.equal(result.accuracy.status, '量測中斷');
  await assert.rejects(withLedgerWriter(f.ledgerRoot, () => assert.fail('must not enter')));
  const { rmdir } = await import('node:fs/promises'); await rmdir(join(f.ledgerRoot, '.writer'));
  // Nothing was recorded by the busy attempt, so the next report carries no ledger_failed from it.
  const report = await runLedgerDaily(f); assert.ok(!report.issues.some(row => row.code === 'ledger_failed'));
});
test('no-network process runs complete reconciliation; attempted network is denied', async t => {
  const f = await fixture(t); const script = fileURLToPath(new URL('./offline-proof.mjs', import.meta.url));
  const output = execFileSync('python3', [fileURLToPath(new URL('./deny-network.py', import.meta.url)), process.execPath, script, f.root, f.ledgerRoot], { encoding: 'utf8' });
  assert.match(output, /network denied/); assert.match(output, /"finmind":0/); assert.match(output, /"reportStatus":"complete"/);
});
test('real mechanical runner completes its no-session path even when ledger throws', async t => {
  const f = await fixture(t); const { runLive } = await import('../pipeline/run-live.mjs');
  let called = 0;
  const result = await runLive({ root: f.root, ledgerRoot: f.ledgerRoot, runDate: '2026-10-18', evaluationDate: '2026-10-16', now: new Date('2026-10-18T12:00:00+08:00'), scheduled: true,
    ledgerDaily: async () => { called++; throw new Error('injected ledger failure'); }, fetchImpl: async () => assert.fail('no network') });
  assert.equal(called, 1); assert.equal(result.status, 'NO_EARLY_SESSION'); assert.equal(result.finmindCalls, 0);
  assert.equal((await readRecords(f.ledgerRoot, 'failure')).at(-1).value.code, 'ledger_failed');
  assert.equal(Object.hasOwn(result, 'ledger'), false);
  assert.equal(JSON.parse(await readFile(join(f.root, 'runs/latest.json'), 'utf8')).status, 'NO_EARLY_SESSION');
});
test('F negative rubric and exact equality agree with the frozen assembled fields', async t => {
  const f = await fixture(t); const { calculateDirections } = await import('../pipeline/assemble.mjs');
  f.input.rubric = JSON.parse(await readFile(new URL('../research/rubric/2026-10-09-negval.json', import.meta.url), 'utf8'));
  f.input.judgment.rubricVersion = f.input.rubric.version;
  for (const stock of f.input.market.stocks) stock.close = '1000';
  const compare = () => {
    const producer = calculateDirections(f.input), independent = recomputeF(f.input);
    for (const row of producer) assert.deepEqual(fComparable(independent.find(d => d.directionId === row.directionId)), fComparable(row));
    return producer;
  };
  assert.ok(compare().some(row => row.valuation.valuationScore < 0));
  const row = f.input.judgment.directions.find(row => row.valuation.method === 'pe');
  Object.assign(row.valuation, { quality: 'anchored', comparable: true }); row.valuation.eps.value = '10'; row.valuation.multiple.value = '11';
  f.input.market.stocks.find(stock => stock.code === row.representative.code).close = '100';
  assert.equal(compare().find(item => item.directionId === row.id).valuation.upsidePct.exact, '10/1');
});
test('G includes validUntil itself and expires strictly the following date', async () => {
  const { recomputeG } = await import('./recompute.mjs');
  const assembled = { expiry: { expired: [], epsWindowStale: false } };
  assert.deepEqual(recomputeG({}, assembled, {}, '2026-11-14', 'factors.轉', '2026-11-14'), { expected: 'false', actual: 'false' });
  assembled.expiry.expired = ['factors.轉'];
  assert.deepEqual(recomputeG({}, assembled, {}, '2026-11-15', 'factors.轉', '2026-11-14'), { expected: 'true', actual: 'true' });
});
test('a second correction can return to original source bytes without erasing the first correction', async t => {
  const f = await fixture(t), { snapshot, predictions } = await registered(f);
  const prediction = predictions.find(p => p.family === 'F'); const prior = [];
  const run = async (snapshot, now) => {
    const record = await reconcilePrediction({ ...f, prediction, snapshot, original: snapshot, now, prior });
    prior.push({ hash: hashObject(record), value: record }); return record;
  };
  const original = await run(snapshot, f.now);
  const changed = structuredClone(snapshot); changed.assembled.directions.find(row => row.directionId === prediction.subject.directionId).valuation.valuationScore += 1;
  const amended = await run(changed, '2026-10-13T00:01:00+08:00');
  const restored = await run(snapshot, '2026-10-13T00:02:00+08:00');
  assert.equal(original.result, 'hit'); assert.equal(amended.result, 'miss'); assert.equal(restored.result, 'hit');
  assert.equal(restored.phase, 'amended'); assert.equal(restored.supersedes, hashObject(amended));
  assert.equal((await run(snapshot, '2026-10-13T00:03:00+08:00')).id, restored.id);
});

test('reject old assembled dates inside a current full receipt', async t => {
  const f = await ledgerFixture(); t.after(f.clean);
  f.input.assembled.evaluationDate = '2026-10-09'; f.input.assembled.marketTradeDate = '2026-10-09'; await f.save();
  await assert.rejects(readAcceptedSnapshot(f.root, f.receipt, f.asOfDate));
});
test('reject missing raw CAS referenced by individual filing rows', async t => {
  const f = await ledgerFixture(); t.after(f.clean);
  f.input.filings.stocks[0].source.rawSha256 = 'b'.repeat(64); await f.save();
  await assert.rejects(readAcceptedSnapshot(f.root, f.receipt, f.asOfDate));
});
test('malformed pending adoption does not prevent good claims and the daily report', async t => {
  const f = await ledgerFixture(); t.after(f.clean);
  await mkdir(join(f.root, 'runs/ledger-adoptions'), { recursive: true });
  await writeFile(join(f.root, 'runs/ledger-adoptions', 'c'.repeat(64) + '.json'), '{bad json');
  const result = await ledgerSidecar(f);
  assert.equal(result.schema, 'imap.daily-blindspot/v1');
  assert.ok(result.diagnostics.hit > 0);
  assert.ok(result.issues.some(i => i.code === 'ledger_failed'));
  assert.equal((await readRecords(f.ledgerRoot, 'daily')).length, 1);
});
// JC-124 P1: the old contract ("writer failure still leaves a dated daily") wrote failure + daily records into a
// ledger whose .writer lock belonged to someone else. Now: busy lock => no ledger/runs files added or changed.
test('busy writer lock: sidecar writes nothing to the ledger or runs/ledger-failures and never removes the lock', async t => {
  const f = await ledgerFixture(); t.after(f.clean);
  await mkdir(join(f.ledgerRoot, '.writer'));
  const tree = async () => { const { readdir, stat } = await import('node:fs/promises'); const out = {};
    const walk = async d => { for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) { const p = join(d, e.name); if (e.isDirectory()) await walk(p); else out[p] = (await stat(p)).mtimeMs + ':' + (await stat(p)).size; } };
    await walk(f.ledgerRoot); await walk(join(f.root, 'runs')); return out; };
  const before = await tree();
  const result = await ledgerSidecar(f);
  assert.equal(result.reportStatus, 'ledger_busy'); assert.equal(result.schema, 'imap.ledger-busy/v1');
  assert.deepEqual(await tree(), before);
  assert.ok(!(await readRecords(f.ledgerRoot, 'daily')).some(row => row.value.asOfDate === f.asOfDate));
  const failing = async () => { throw new Error('synthetic daily failure'); };
  assert.equal((await ledgerSidecar(f, failing)).reportStatus, 'ledger_busy', 'fallback also refuses while another writer holds the lock');
  assert.deepEqual(await tree(), before);
  const { stat } = await import('node:fs/promises'); assert.ok((await stat(join(f.ledgerRoot, '.writer'))).isDirectory(), 'foreign lock left in place');
});
test('genuine daily failure: fallback acquires its own lock, writes failure + ledger_failed daily, then releases', async t => {
  const f = await ledgerFixture(); t.after(f.clean);
  const { stat } = await import('node:fs/promises');
  let heldDuringWrite = null;
  const failing = async () => { throw new Error('synthetic daily failure'); };
  const result = await ledgerSidecar(f, async options => {
    try { await failing(); } finally { /* lock is free when the fallback starts */ heldDuringWrite = await stat(join(f.ledgerRoot, '.writer')).then(() => true, () => false); }
  });
  assert.equal(heldDuringWrite, false);
  assert.equal(result.reportStatus, 'ledger_failed'); assert.notEqual(result.written, false);
  assert.ok((await readRecords(f.ledgerRoot, 'daily')).some(row => row.value.asOfDate === f.asOfDate && row.value.reportStatus === 'ledger_failed'));
  assert.ok((await readRecords(f.ledgerRoot, 'failure')).some(row => row.value.asOfDate === f.asOfDate));
  await assert.rejects(stat(join(f.ledgerRoot, '.writer')), { code: 'ENOENT' }, 'own lock released');
});
test('next-day diagnostic waits for the current day deadline', async t => {
  const f = await ledgerFixture(); t.after(f.clean);
  await ledgerSidecar(f);
  const result = await ledgerSidecar({ ...f, asOfDate: '2026-10-13', now: '2026-10-13T15:00:00+08:00', receipt: { status: 'EARLY_ALREADY_PUBLISHED', scope: 'critical-early', runDate: '2026-10-13' } });
  assert.equal(result.diagnostics.undetermined, 0); assert.equal(result.diagnostics.pending, result.diagnostics.registered);
});
test('completed outbox is not revalidated after approval context has changed', async t => {
  const f = await fixture(t);
  const completed = (await readRecords(f.ledgerRoot, 'outbox-completed'))[0].value;
  const input = structuredClone(f.input); input.runDate = '2026-10-08';
  await mkdir(join(f.root, 'runs/ledger-adoptions'), { recursive: true });
  await writeFile(join(f.root, 'runs/ledger-adoptions', completed.outboxKey + '.json'), canonicalJson({ input, repositoryRoot: input.root, now: f.now }));
  const report = await runLedgerDaily(f);
  assert.equal(report.reportStatus, 'complete'); assert.ok(report.diagnostics.hit > 0);
  assert.equal(report.issues.some(i => i.code === 'ledger_failed'), false);
});
test('A enabled adoption registers once and settles an exact forward 20-session window', async t => {
  const { sha256 } = await import('../lib/core-data.mjs');
  const { coreFixture } = await import('../test/core-fixtures.mjs');
  const { calculateDirections } = await import('../pipeline/assemble.mjs');
  const aApprovalBytes = canonicalJson({ schema: 'imap.measurement-approval/v1', role: 'owner', status: 'adopted', decidedAt: '2026-10-12T08:00:00+08:00', ruleSha256: makeRule('A', rankingParameters).sha256, allowRepeat: true });
  const config = { enableA: true, aApprovalBytes, aApprovalSha256: sha256(aApprovalBytes) };
  const f = await fixture(t, config);
  await runLedgerDaily({ ...f, config });
  const predictions = (await readRecords(f.ledgerRoot, 'prediction')).map(row => row.value).filter(p => p.family === 'A');
  assert.equal(predictions.length, 20);
  const advance = async date => {
    const source = f.input.market.source, sources = f.input.filings.sources;
    const generated = coreFixture(date); const releaseId = date.replaceAll('-', '') + '-1930-abcdef12';
    Object.assign(f.input, generated, { scope: 'full', releaseId }); f.input.market.source = source;
    f.input.filings.sources = sources;
    f.input.filings.stocks.forEach(row => { row.source.rawSha256 = sources[0].rawSha256; });
    const assembled = structuredClone((await readRecords(f.ledgerRoot, 'snapshot'))[0].value.assembled);
    Object.assign(assembled, { evaluationDate: date, marketTradeDate: date, directions: calculateDirections(f.input) }); f.input.assembled = assembled;
    Object.assign(f.manifest, { releaseId, marketTradeDate: date });
    Object.assign(f.receipt, { releaseId, date, runDate: date });
    f.asOfDate = date; f.now = date + 'T23:59:59+08:00';
    await mkdir(join(f.root, 'calculations', releaseId), { recursive: true }); await f.save();
  };
  await advance(predictions[0].window.baselineDate); await runLedgerDaily({ ...f, config });
  await advance(predictions[0].window.targetDate);
  for (const row of f.input.market.stocks) row.windows[20].totalReturnPct = row.code === predictions[0].subject.code ? 5 : 10;
  for (const market of ['TWSE', 'TPEx']) f.input.market.benchmarks[market][20].totalReturnPct = 5;
  await f.save();
  const report = await runLedgerDaily({ ...f, config });
  const ids = new Set(predictions.map(p => p.id));
  const results = (await readRecords(f.ledgerRoot, 'reconciliation')).filter(row => ids.has(row.value.predictionId) && row.value.asOfDate === f.asOfDate);
  assert.equal(results.filter(row => row.value.result === 'hit').length, 19);
  assert.equal(results.filter(row => row.value.result === 'miss').length, 1, 'equal returns are not positive excess');
  assert.equal(report.diagnostics.registered, 158, 'forecast rows do not enter diagnostic counts');
  assert.equal((await readRecords(f.ledgerRoot, 'prediction')).filter(row => row.value.family === 'A').length, 20);
  assert.ok((await readRecords(f.ledgerRoot, 'measurement')).length > 0);
  t.diagnostic(JSON.stringify({ fixture: 'A enabled forward-window settlement', registered: predictions.length, hit: 19, miss: 1, baselineDate: predictions[0].window.baselineDate, targetDate: predictions[0].window.targetDate }));
});
test('confirmed owner approval is valid and the shipping A switch is on', async () => {
  const { approvedRanking } = await import('./ranking.mjs'); const config = defaultConfig();
  assert.equal(config.enableA, true);
  assert.ok(approvedRanking({ ...config, enableA: true }, '2026-11-15T12:00:00+08:00'));
});

test('a later failed attempt cannot erase an already accepted full observation on the same date', async t => {
  const f = await fixture(t); const first = await runLedgerDaily(f);
  const second = await runLedgerDaily({ ...f, receipt: { status: 'STOP', reasonCode: 'FIXTURE_ONLY_FAILURE', runDate: f.asOfDate }, now: '2026-10-13T00:00:00+08:00' });
  assert.equal(second.diagnostics.hit, first.diagnostics.hit); assert.equal(second.diagnostics.undetermined, 0);
  assert.ok(second.issues.some(i => i.code === 'pipeline_stopped'));
});
test('daily timer closes the prior date after its fixed cutoff', async t => {
  const f = await fixture(t); await runLedgerDaily(f);
  const { reportDate } = await import('./daily.mjs');
  const asOfDate = reportDate('2026-10-14', true); assert.equal(asOfDate, '2026-10-13');
  const report = await runLedgerDaily({ ...f, asOfDate, now: '2026-10-14T00:05:00+08:00', receipt: { status: 'NOT_STARTED' } });
  assert.equal(report.diagnostics.pending, 0); assert.equal(report.diagnostics.undetermined, report.diagnostics.registered);
  assert.match(await readFile(new URL('./units/jcv-imap-ledger.timer', import.meta.url), 'utf8'), /00:05:00 Asia\/Taipei/);
  assert.match(await readFile(new URL('./units/jcv-imap-ledger.service', import.meta.url), 'utf8'), /--close-previous-day/);
});
test('corrected A endpoint wins over an older CAS entry independent of hash order', async t => {
  const f = await fixture(t), { snapshot, predictions } = await registered(f);
  const { latestSnapshotFor } = await import('./daily.mjs');
  const prediction = structuredClone(predictions.find(p => p.family === 'F'));
  prediction.family = 'A'; prediction.purpose = 'forecast'; prediction.evaluationRole = 'primary';
  prediction.rule = makeRule('A', rankingParameters); prediction.window.horizonSessions = 20;
  prediction.window.calendarSha256 = hashObject(snapshot.input.calendar);
  const stock = snapshot.input.market.stocks.find(row => row.code === prediction.subject.code);
  prediction.subject.factor = null; prediction.dataSelector = { snapshotSchema: 'imap.market/v1', metric: 'relativeTotalReturnPct', benchmark: stock.market, basis: rankingParameters.returnBasis };
  prediction.window.baselineDate = stock.windows[20].start; prediction.window.targetDate = stock.windows[20].end;
  const old = structuredClone(snapshot), corrected = structuredClone(snapshot);
  for (const value of [old, corrected]) value.input.market.benchmarks[stock.market][20].totalReturnPct = 5;
  old.input.market.stocks.find(row => row.code === stock.code).windows[20].totalReturnPct = 10;
  corrected.input.market.stocks.find(row => row.code === stock.code).windows[20].totalReturnPct = 0;
  old.observedAt = '2026-10-12T19:00:00+08:00'; corrected.observedAt = '2026-10-12T20:00:00+08:00';
  const rows = [{ hash: 'a'.repeat(64), value: old }, { hash: 'f'.repeat(64), value: corrected }];
  const selected = latestSnapshotFor(rows, f.asOfDate); assert.equal(selected, corrected);
  const baseline = structuredClone(snapshot);
  const first = await reconcilePrediction({ ...f, prediction, original: snapshot, snapshot: old, baseline });
  const amended = await reconcilePrediction({ ...f, prediction, original: snapshot, snapshot: selected, baseline, prior: [{ hash: hashObject(first), value: first }] });
  assert.equal(first.result, 'hit'); assert.equal(amended.result, 'miss'); assert.equal(amended.phase, 'amended');
  assert.equal(amended.supersedes, hashObject(first));
  assert.equal(latestSnapshotFor(rows.reverse(), f.asOfDate), corrected);
  const missing = await reconcilePrediction({ ...f, prediction, original: snapshot, snapshot: null, baseline, asOfDate: '2026-10-13', now: '2026-10-13T23:59:59+08:00' });
  const late = await reconcilePrediction({ ...f, prediction, original: snapshot, snapshot: old, baseline, asOfDate: '2026-10-14', now: '2026-10-14T23:59:59+08:00', prior: [{ hash: hashObject(missing), value: missing }] });
  assert.equal(missing.result, 'undetermined'); assert.equal(late.result, 'hit');
  assert.equal(late.phase, 'amended'); assert.equal(late.supersedes, hashObject(missing));
});

test('A primary statistics select the last pre-baseline revision across all roles first', () => {
  const base = { family: 'A', backfill: 'none', subject: { directionId: 1 }, window: { baselineDate: '2026-10-13', targetDate: '2026-11-12' }, clusterKey: 'same-window' };
  const old = { ...base, id: 'old', evaluationRole: 'primary', registeredAt: '2026-10-12T23:00:00+08:00' };
  const revision = { ...base, id: 'new', evaluationRole: 'comparison', registeredAt: '2026-10-12T15:30:00Z' };
  const results = [{ predictionId: 'old', result: 'hit' }, { predictionId: 'new', result: 'miss' }];
  assert.equal(rankingAccuracy([old, revision], results, { enableA: true }).n, 0);
  assert.equal(rankingAccuracy([{ ...old, evaluationRole: 'comparison' }, { ...revision, evaluationRole: 'primary' }], results, { enableA: true }).n, 1);
});
test('A opened by previous-day closing starts after its actual registration date', async t => {
  const { sha256 } = await import('../lib/core-data.mjs');
  const aApprovalBytes = canonicalJson({ schema: 'imap.measurement-approval/v1', role: 'owner', status: 'adopted', decidedAt: '2026-10-12T08:00:00+08:00', ruleSha256: makeRule('A', rankingParameters).sha256, allowRepeat: true });
  const config = { enableA: true, aApprovalBytes, aApprovalSha256: sha256(aApprovalBytes) };
  const f = await fixture(t, config);
  await runLedgerDaily({ ...f, now: '2026-10-13T00:05:00+08:00', config });
  const predictions = (await readRecords(f.ledgerRoot, 'prediction')).filter(row => row.value.family === 'A');
  assert.equal(predictions.length, 20);
  for (const row of predictions) assert.equal(row.value.window.baselineDate, '2026-10-14');
});
