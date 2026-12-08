import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, writeFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalJson } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { buildProjection, projectLedger, projectionHash, assertProjection } from './projection.mjs';
import { publicReference, assertNoLeaks } from './projection-security.mjs';
import { saveProjection, readLocalProjection } from './projection-files.mjs';
import { queryProjection, researchHead } from './query.mjs';
import { projectionCli } from './projection-cli.mjs';
import { projectionFixture, projectionCanaries } from './projection-fixtures.mjs';
import { ledgerFixture } from './fixtures.mjs';
import { runLedgerDaily } from './daily.mjs';
import { appendRecord, readRecords, withLedgerWriter } from './store.mjs';

function built(input = projectionFixture()) {
  const result = buildProjection(input);
  assert.equal(result.ok, true);
  return result.projection;
}
async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'jc47-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
function rebind(input) {
  for (const r of input.reconciliations) r.predictionSha256 = projectionHash(input.predictions.find(p => p.id === r.predictionId));
  return input;
}

test('allowlist removes every prohibited object and fake secret, trade, answer and path', () => {
  const input = projectionFixture(), projection = built(input), bytes = canonicalJson(projection);
  validateSnapshot('projection', projection, 'schema');
  for (const marker of projectionCanaries) assert.ok(!bytes.includes(marker));
  for (const p of projection.predictions) {
    for (const key of ['judgment', 'approval', 'archive', 'reason', 'raw', 'internalRef', 'ownerTrade', 'holdings', 'hiddenAnswers', 'grader', 'authorDialog', 'unknownFutureField']) assert.ok(!Object.hasOwn(p, key), key);
    assert.deepEqual(Object.keys(p.source).sort(), ['bundleSha256', 'measurementApprovalSha256', 'rubricSha256']);
    assert.deepEqual(Object.keys(p.rule).sort(), ['id', 'sha256', 'version']);
  }
  for (const r of projection.reconciliations) for (const o of r.evidence) {
    assert.ok(!Object.hasOwn(o, 'value')); assert.ok(!Object.hasOwn(o, 'raw')); assert.ok(!Object.hasOwn(o, 'source'));
    assert.equal(o.publicUrl, 'https://www.twse.com.tw/exchangeReport/STOCK_DAY?date=20261113&stockNo=2330');
  }
  assert.ok(projection.daily.issues.some(issue => issue.code === 'unmapped_issue'));
  assertNoLeaks(queryProjection(projection));
});

test('secret or malformed data in each outward string boundary blocks the entire document', () => {
  const mutations = [
    f => { f.predictions[0].subject.code = projectionCanaries[0]; },
    f => { f.predictions[0].rule.version = projectionCanaries[1]; },
    f => { f.predictions[0].rule.parameters.subjectPath = projectionCanaries[3]; f.predictions[0].family = 'G'; },
    f => { f.reconciliations[0].observations[0].metric = projectionCanaries[2]; },
    f => { f.daily[0].issues[0].predictionId = projectionCanaries[4]; },
    f => { f.reconciliations[0].reasonCodes = ['買點']; },
    f => { f.predictions[0].source.bundleSha256 = '/tmp/private'; },
    f => { f.predictions[0].registeredAt = '2026-11-01T10:00:00Z/CANARY_SECRET_DO_NOT_EXPORT_47'; },
  ];
  for (const mutate of mutations) {
    const input = projectionFixture(); mutate(input); rebind(input);
    const result = buildProjection(input);
    assert.deepEqual(result, { ok: false, blindspots: [{ code: 'projection_blocked' }] });
    assert.ok(!Object.hasOwn(result, 'projection'));
  }
  assert.throws(() => assertNoLeaks({ text: 'opaque-marker' }, ['opaque-marker']));
  assert.throws(() => assertNoLeaks({ text: '%43%41%4e%41%52%59_SECRET' }));
});

test('public references strip unapproved queries and refuse credentials, private hosts and paths', () => {
  assert.equal(publicReference('https://mops.twse.com.tw/mops/web/t05st03?co_id=2330&token=fake&year=115&season=3#private'), 'https://mops.twse.com.tw/mops/web/t05st03?co_id=2330&year=115&season=3');
  for (const url of ['http://www.twse.com.tw/', 'https://user:pass@www.twse.com.tw/', 'https://localhost/', 'https://127.0.0.1/', 'https://www.twse.com.tw.evil.test/', 'https://www.twse.com.tw/private/CANARY_SECRET', 'https://www.twse.com.tw/%43ANARY', 'file:///home/private']) assert.equal(publicReference(url), null);
  const f = projectionFixture(); f.reconciliations[0].observations[0].publicUrl = 'https://private.test/CANARY_SECRET';
  const p = built(f); assert.equal(p.reconciliations.find(r => r.predictionId === f.predictions[0].id).evidence[0].publicUrl, undefined);
  assert.ok(p.blindspots.some(issue => issue.code === 'public_reference_withheld'));
  const modified = structuredClone(p); modified.reconciliations[0].evidence[0].publicUrl = 'https://www.twse.com.tw/?token=hidden';
  assert.throws(() => queryProjection(modified), /reference/);
});

test('accuracy recomputes v0a independent windows and masks small samples and calibration', () => {
  for (const n of [0, 1, 9, 10, 11]) {
    const p = built(projectionFixture({ groups: n }));
    assert.equal(p.accuracy.n, n);
    assert.equal(p.accuracy.status, n === 0 ? '尚無樣本' : n < 10 ? '樣本不足，不下結論' : '描述性對照');
    assert.equal(p.accuracy.value, n < 10 ? null : 1);
    assert.equal(p.calibration.n, n); assert.equal(p.calibration.value, null);
    assert.equal(p.calibration.status, n === 0 ? '尚無樣本' : n < 10 ? '樣本不足，不下結論' : '尚未提供校準');
    assert.doesNotMatch(canonicalJson(p), /勝率|買點|賣點/);
  }
  const f = projectionFixture({ groups: 3 });
  const a = f.predictions.filter(p => p.family === 'A');
  a[1].window = structuredClone(a[0].window); a[1].clusterKey = a[0].clusterKey;
  a[2].backfill = 'historical-shadow'; a[2].evaluationRole = 'historical-shadow'; a[2].confidence = null;
  assert.equal(built(rebind(f)).accuracy.n, 1);
  f.daily[0].accuracy.aEnabled = false; assert.equal(built(f).accuracy.n, 0);
});

test('as-of snapshot excludes future events, preserves missing/stale reports and refuses broken linkage', () => {
  const f = projectionFixture();
  f.predictions.push({ ...structuredClone(f.predictions[0]), id: projectionHash('future'), createdAt: '2026-11-15T10:00:00+08:00' });
  const future = { ...structuredClone(f.reconciliations[0]), id: projectionHash('future-result'), createdAt: '2026-11-15T01:00:00+08:00', asOfDate: '2026-11-15' };
  f.reconciliations.push(future);
  assert.equal(built(f).predictions.length, 12); assert.equal(built(f).reconciliations.length, 12);
  f.daily[0].asOfDate = '2026-11-13';
  assert.equal(built(f).reportStale, true); assert.ok(built(f).blindspots.some(i => i.code === 'report_stale'));
  f.daily = []; const p = built(f); assert.equal(p.accuracy.n, null); assert.ok(p.blindspots.some(i => i.code === 'missing_daily')); assert.equal(p.coverageStatus, 'incomplete');
  f.reconciliations[0].predictionSha256 = '0'.repeat(64); assert.equal(buildProjection(f).ok, false);
});

test('exact IDs, code plus field, bundle and date pinning, bounded index and cursor work', () => {
  const p = built(), row = p.predictions[0];
  for (const options of [{ predictionId: row.predictionId }, { code: row.code, field: row.field }, { directionId: row.directionId, bundleSha256: row.source.bundleSha256, asOfDate: p.asOfDate }]) {
    const reply = queryProjection(p, options);
    assert.equal(reply.mode, 'answer'); assert.equal(reply.items.length, 1); assert.equal(reply.items[0].predictionId, row.predictionId);
    assert.equal(reply.latestResult, undefined); assert.ok(reply.items[0].latestResult);
    assert.match(reply.read_receipt_id, /^[a-f0-9]{64}$/);
  }
  const ids = [], cursors = []; let cursor;
  do {
    const reply = queryProjection(p, cursor ? { cursor } : {});
    assert.equal(reply.mode, 'index'); assert.ok(reply.items.length <= 5);
    for (const item of reply.items) { assert.deepEqual(Object.keys(item).sort(), ['code', 'directionId', 'field', 'predictionId']); ids.push(item.predictionId); }
    cursor = reply.cursor; if (cursor) cursors.push(cursor);
  } while (cursor);
  assert.equal(ids.length, 12); assert.equal(new Set(ids).size, 12);
  assert.throws(() => queryProjection(p, { cursor: cursors[0], limit: 2 }), /cursor_invalid/);
  const next = structuredClone(p); next.generatedAt = '2026-11-15T00:00:00+08:00';
  assert.throws(() => queryProjection(next, { cursor: cursors[0] }), /cursor_invalid/);
  assert.throws(() => queryProjection(p, { asOfDate: '2026-11-13' }), /as_of_unavailable/);
  assert.equal(queryProjection(p, { bundleSha256: '0'.repeat(64) }).items.length, 0);
  for (const options of [{ limit: 6 }, { limit: 0 }, { path: '/etc/passwd' }, { sql: 'SELECT *' }, { write: true }, { field: 'rule.expression' }, { predictionId: '../x' }, { directionId: '1' }, { cursor: 'bogus' }]) assert.throws(() => queryProjection(p, options));
  assert.equal(queryProjection(p, { code: row.code }).mode, 'index');
  assert.equal(researchHead(p).release_id, projectionHash(p));
  const pinnedIndex = queryProjection(p, { releaseId: projectionHash(p) });
  assert.equal(queryProjection(p, { cursor: pinnedIndex.cursor }).items.length, 5);
  const before = canonicalJson(p), isolated = queryProjection(p, { predictionId: row.predictionId });
  isolated.items[0].rule.version = 'changed';
  isolated.items[0].latestResult.reasonCodes.push('missing_snapshot');
  assert.equal(canonicalJson(p), before);
});

test('query preserves first and corrected results without an unbounded history response', () => {
  const f = projectionFixture(), first = f.reconciliations[0];
  const amended = { ...structuredClone(first), id: projectionHash('amended'), phase: 'amended', result: 'miss', reasonCodes: ['source_revision'], supersedes: projectionHash(first), createdAt: '2026-11-14T21:00:00+08:00' };
  f.reconciliations.push(amended);
  const p = built(f), answer = queryProjection(p, { predictionId: first.predictionId }).items[0];
  assert.equal(answer.firstResult.result, 'hit'); assert.equal(answer.latestResult.result, 'miss');
  assert.equal(answer.latestResult.supersedes, projectionHash(first));
});

test('release pin accepts the chosen projection and refuses same-day replacement with the same bundle', async () => {
  const f = projectionFixture(), before = built(f), first = f.reconciliations[0];
  f.reconciliations.push({ ...structuredClone(first), id: projectionHash('pin-amended'), phase: 'amended', result: 'miss', reasonCodes: ['source_revision'], supersedes: projectionHash(first), createdAt: '2026-11-14T21:00:00+08:00' });
  const after = built(f), releaseId = researchHead(before).release_id;
  const options = { releaseId, predictionId: first.predictionId, bundleSha256: before.predictions[0].source.bundleSha256, asOfDate: before.asOfDate };
  assert.equal(queryProjection(before, options).release_id, releaseId);
  assert.throws(() => queryProjection(after, options), /release_unavailable/);
  assert.equal(queryProjection(after, { ...options, releaseId: projectionHash(after) }).items[0].latestResult.result, 'miss');
  const args = ['query', '--prediction-id', first.predictionId, '--release-id', releaseId];
  assert.equal((await projectionCli(args, { read: async () => before })).release_id, releaseId);
  await assert.rejects(projectionCli(args, { read: async () => after }), /release_unavailable/);
});

test('concurrent daily commit is rejected instead of mixing old reconciliation and new report', async t => {
  const ledgerRoot = await temporary(t), f = projectionFixture({ rows: 1 });
  await appendRecord(ledgerRoot, 'prediction', f.predictions[0]);
  await appendRecord(ledgerRoot, 'reconciliation', f.reconciliations[0]);
  await appendRecord(ledgerRoot, 'daily', f.daily[0]);
  const original = f.reconciliations[0];
  const amended = { ...structuredClone(original), id: projectionHash('concurrent-amended'), phase: 'amended', result: 'miss', reasonCodes: ['source_revision'], supersedes: projectionHash(original), createdAt: '2026-11-14T21:00:00+08:00' };
  const report = structuredClone(f.daily[0]); report.generatedAt = '2026-11-14T23:10:00+08:00'; report.diagnostics.hit = 0; report.diagnostics.miss = 1;
  let interleaved = false;
  const read = async (root, kind) => {
    if (kind === 'daily' && !interleaved) {
      interleaved = true;
      // Real immutable events and the real writer; only the read scheduling is controlled.
      await withLedgerWriter(root, async () => {
        await appendRecord(root, 'reconciliation', amended);
        await appendRecord(root, 'daily', report);
      });
    }
    return readRecords(root, kind);
  };
  const mixed = await projectLedger({ ...f, ledgerRoot, read });
  assert.equal(interleaved, true);
  assert.deepEqual(mixed, { ok: false, blindspots: [{ code: 'projection_blocked' }] });
  const stable = await projectLedger({ ...f, ledgerRoot });
  assert.equal(stable.ok, true); assert.equal(stable.projection.daily.diagnostics.miss, 1);
  assert.equal(queryProjection(stable.projection, { predictionId: original.predictionId }).items[0].latestResult.result, 'miss');
  await withLedgerWriter(ledgerRoot, async () => {
    assert.equal((await projectLedger({ ...f, ledgerRoot })).ok, false);
  });
  let touched = false;
  const transientWriter = async (root, kind) => {
    if (kind === 'daily' && !touched) {
      touched = true;
      await withLedgerWriter(root, async () => {});
    }
    return readRecords(root, kind);
  };
  assert.equal((await projectLedger({ ...f, ledgerRoot, read: transientWriter })).ok, false);
});

test('today pending diagnostics never reuse yesterday final, even if the old result was received later', () => {
  const f = projectionFixture(), today = f.reconciliations[0];
  const yesterday = { ...structuredClone(today), id: projectionHash('yesterday'), asOfDate: '2026-11-13', createdAt: '2026-11-14T22:00:00+08:00' };
  today.phase = 'pending'; today.result = null; today.reasonCodes = ['awaiting_data'];
  f.reconciliations.push(yesterday);
  const answer = queryProjection(built(f), { predictionId: today.predictionId }).items[0];
  assert.equal(answer.resultStatus, 'pending'); assert.equal(answer.latestResult.result, null); assert.equal(answer.latestResult.asOfDate, f.asOfDate);
  f.reconciliations = [yesterday];
  const missing = queryProjection(built(f), { predictionId: yesterday.predictionId }).items[0];
  assert.equal(missing.latestResult, null); assert.equal(missing.resultStatus, 'missing_observation');
});

test('atomic local files, hash readback and blocked rebuild never serve an older success', async t => {
  const outputRoot = await temporary(t), result = { ok: true, projection: built() };
  const saved = await saveProjection({ result, asOfDate: result.projection.asOfDate, outputRoot });
  assert.equal(saved.releaseId, projectionHash(result.projection));
  assert.deepEqual(await readLocalProjection(outputRoot), result.projection);
  await saveProjection({ result, asOfDate: result.projection.asOfDate, outputRoot });
  const before = await readdir(outputRoot);
  const bad = buildProjection({ ...projectionFixture(), canaries: ['scores.rank', 'valuation'] });
  assert.equal(bad.ok, false);
  await saveProjection({ result: bad, asOfDate: result.projection.asOfDate, outputRoot });
  assert.deepEqual(await readdir(outputRoot), before);
  await assert.rejects(readLocalProjection(outputRoot), /projection_unavailable/);
  assert.ok((await readFile(join(outputRoot, 'head.json'), 'utf8')).includes('projection_blocked'));
  await saveProjection({ result, asOfDate: result.projection.asOfDate, outputRoot });
  await writeFile(join(outputRoot, saved.releaseId, 'prediction-summary.json'), '{}');
  await assert.rejects(readLocalProjection(outputRoot), /projection_unavailable/);
});

test('actual v0a records project without touching snapshot originals or any writer', async t => {
  const f = await ledgerFixture(); t.after(f.clean);
  await runLedgerDaily(f);
  // A malformed snapshot directory must be irrelevant to this reader.
  await mkdir(join(f.ledgerRoot, 'snapshot', 'private-never-read'));
  const result = await projectLedger({ ledgerRoot: f.ledgerRoot, asOfDate: f.asOfDate, generatedAt: f.now });
  assert.equal(result.ok, true); assert.ok(result.projection.predictions.length > 0);
  assert.equal(result.projection.accuracy.n, 0);
  const answer = queryProjection(result.projection, { directionId: 1 });
  assert.ok(answer.items.length > 0); assert.ok(answer.items.length <= 5); assert.ok(answer.cursor);
});

test('CLI has only build/head/query; reader cannot set a path, adopt, publish or execute SQL', async () => {
  const p = built(), read = async () => p;
  assert.equal((await projectionCli(['query'], { read })).mode, 'index');
  const row = p.predictions[0];
  assert.equal((await projectionCli(['query', '--code', row.code, '--field', row.field], { read })).items.length, 1);
  for (const args of [['write'], ['adopt'], ['publish'], ['query', '--ledger-root', '/tmp/x'], ['query', '--path', '/etc/passwd'], ['query', '--sql', 'SELECT *'], ['query', '--limit', '6'], ['head', '--code', '2330'], ['query', '--code', '2330', '--code', '2330']]) await assert.rejects(projectionCli(args, { read }));
});
