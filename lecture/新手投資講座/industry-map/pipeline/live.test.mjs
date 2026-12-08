import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadFinmindCredential, safeFailure } from './finmind-credential.mjs';
import { createBudgetFetch, USER_INFO_URL } from './finmind-budget.mjs';
import { checkApproval } from './approval-gate.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { assemble } from './assemble.mjs';
import { publicFiles, publish, readStatus, activeRelease } from './publish.mjs';
import { scanPageV2Bytes, PAGE_V2_RELEASE_FILES } from '../render/output-gates-v2.mjs';
const scanPublicBytes = (files, options) => scanPageV2Bytes(files, { ...options, allowedFiles: PAGE_V2_RELEASE_FILES });
import { rollback } from './rollback.mjs';
import { watchdog } from './watchdog.mjs';
import { trialEnd, nextDeadline } from './run-live.mjs';
import { defaultCalendar } from './calendar.mjs';
const CANARY = 'SECRET_CANARY_IMAP_80e94a';
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const endpoint = n => 'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&start_date=2026-10-08&end_date=2026-10-08&data_id=' + n;
async function temp(t) { const root = await mkdtemp(join(tmpdir(), 'imap-live-')); t.after(() => rm(root, { force: true, recursive: true })); return root; }
async function bytesUnder(root) {
  const results = [];
  for (const item of await readdir(root, { withFileTypes: true })) { const path = join(root, item.name); if (item.isDirectory()) results.push(await bytesUnder(path)); else if (item.isFile()) results.push((await readFile(path)).toString()); }
  return results.join('\n');
}
const deadline = '2026-10-13T19:30:00+08:00';
test('credential fails closed without opening any file when env path is unset or empty', t => {
  const oldEnv = process.env.IMAP_FINMIND_ENV_FILE;
  const open = t.mock.method(fs, 'openSync', () => { throw new Error('unexpected credential file read'); });
  syncBuiltinESMExports();
  t.after(() => {
    open.mock.restore(); syncBuiltinESMExports();
    if (oldEnv === undefined) delete process.env.IMAP_FINMIND_ENV_FILE; else process.env.IMAP_FINMIND_ENV_FILE = oldEnv;
  });
  for (const value of [undefined, '']) {
    if (value === undefined) delete process.env.IMAP_FINMIND_ENV_FILE; else process.env.IMAP_FINMIND_ENV_FILE = value;
    assert.throws(() => loadFinmindCredential(), { code: 'FINMIND_CREDENTIAL_UNAVAILABLE' });
    assert.equal(open.mock.callCount(), 0);
  }
});
test('credential reads a fake token from the explicitly configured env file', async t => {
  const root = await temp(t); const path = join(root, 'configured.env');
  await writeFile(path, 'FINMIND_TOKEN=' + CANARY + '\n', { mode: 0o600 });
  const oldEnv = process.env.IMAP_FINMIND_ENV_FILE;
  t.after(() => { if (oldEnv === undefined) delete process.env.IMAP_FINMIND_ENV_FILE; else process.env.IMAP_FINMIND_ENV_FILE = oldEnv; });
  process.env.IMAP_FINMIND_ENV_FILE = path;
  assert.equal(loadFinmindCredential(), CANARY);
});
test('credential selects only exact token key; missing file and errors never disclose secrets', async t => {
  const root = await temp(t); const path = join(root, 'fake.env');
  await writeFile(path, 'OTHER_SECRET=do-not-parse\nexport FINMIND_TOKEN=wrong\nFINMIND_TOKEN="' + CANARY + '"\nBROKEN=???\n');
  assert.equal(loadFinmindCredential({ envFile: path }), CANARY);
  await writeFile(path, 'NOT_FINMIND_TOKEN=' + CANARY + '\n');
  assert.throws(() => loadFinmindCredential({ envFile: path }), e => !e.message.includes(CANARY) && !e.message.includes(path));
  assert.equal(JSON.stringify(safeFailure(new Error(CANARY))).includes(CANARY), false);
});
test('shared budget survives fresh clients, caches exact dataset/date hash, never persists credentials', async t => {
  const root = await temp(t); let wire = 0;
  const fetchImpl = async (url, opts) => { wire++; assert.equal(opts.headers.Authorization, 'Bearer ' + CANARY); return Response.json(url === USER_INFO_URL ? { user_count: 0, api_request_limit: 6000 } : { status: 200, data: [{ date: '2026-10-08', close: 100 }] }); };
  const a = await createBudgetFetch({ token: CANARY, root, fetchImpl }); await a.checkQuota(); await a.fetch(endpoint(1));
  const b = await createBudgetFetch({ token: CANARY, root, fetchImpl }); await b.checkQuota(); await b.fetch(endpoint(1));
  assert.equal(wire, 3); assert.equal(b.stats().cacheHits, 1);
  assert.equal(JSON.parse(await readFile(join(root, 'state/finmind-calls.json'))).calls, 3);
  assert.equal((await bytesUnder(root)).includes(CANARY), false);
  const cache = (await readdir(join(root, 'state'))).find(n => n.startsWith('finmind-cache-')); const row = JSON.parse(await readFile(join(root, 'state', cache))); await writeFile(join(root, 'raw', row.sha256 + '.json.gz'), 'corruption');
  await assert.rejects(b.fetch(endpoint(1)), /FINMIND_CACHE_INVALID/); assert.equal(wire, 3);
});
test('raising the daily limit preserves same-day calls from the old 20 cap', async t => {
  const root = await temp(t); const now = () => new Date('2026-10-23T11:00:00+08:00'); let wires = 0;
  await import('node:fs/promises').then(({ mkdir }) => mkdir(join(root, 'state'), { recursive: true }));
  await writeFile(join(root, 'state/finmind-calls.json'), JSON.stringify({ date: '2026-10-23', dateLabel: '2026-10-23(Fri)', calls: 20, limit: 20 }));
  const client = await createBudgetFetch({ token: CANARY, root, now, fetchImpl: async () => { wires++; return Response.json({ user_count: 0, api_request_limit: 6000 }); } });
  await client.checkQuota();
  assert.deepEqual(JSON.parse(await readFile(join(root, 'state/finmind-calls.json'))), { date: '2026-10-23', dateLabel: '2026-10-23(Fri)', calls: 21, limit: 40 });
  assert.equal(wires, 1);
});
test('hard 40 limit includes quota queries and HTTP failures across clients', async t => {
  const root = await temp(t); let wires = 0;
  const fetchImpl = async url => { wires++; return url === USER_INFO_URL ? Response.json({ user_count: 0, api_request_limit: 6000 }) : Response.json({ status: 502 }, { status: 502 }); };
  const a = await createBudgetFetch({ token: CANARY, root, fetchImpl }); await a.checkQuota();
  for (let i = 0; i < 39; i++) await assert.rejects(a.fetch(endpoint(i)), /FINMIND_HTTP_ERROR/);
  const b = await createBudgetFetch({ token: CANARY, root, fetchImpl }); await assert.rejects(b.checkQuota(), /FINMIND_DAILY_LIMIT/);
  assert.equal(wires, 40); assert.equal(JSON.parse(await readFile(join(root, 'state/finmind-calls.json'))).calls, 40);
});
for (const [name, data, reason] of [['low', { user_count: 5900, api_request_limit: 6000 }, 'FINMIND_QUOTA_LOW'], ['unknown', {}, 'FINMIND_QUOTA_UNKNOWN'], ['reflection', { token: CANARY }, 'SECRET_IN_RESPONSE']]) test('quota fails closed: ' + name, async t => {
  const root = await temp(t); const b = await createBudgetFetch({ token: CANARY, root, fetchImpl: async () => Response.json(data) });
  await assert.rejects(b.checkQuota(), new RegExp(reason)); assert.equal((await bytesUnder(root)).includes(CANARY), false);
});
test('concurrent client is rejected without extra wire call or counter mutation', async t => {
  const root = await temp(t); let finish; const waiting = new Promise(r => { finish = r; }); let entered; const started = new Promise(r => { entered = r; });
  const a = await createBudgetFetch({ token: CANARY, root, fetchImpl: async () => { entered(); await waiting; return Response.json({ user_count: 0, api_request_limit: 6000 }); } });
  const b = await createBudgetFetch({ token: CANARY, root }); const first = a.checkQuota(); await started;
  await assert.rejects(b.checkQuota(), /FINMIND_BUDGET_BUSY/); finish(); await first;
  assert.equal(JSON.parse(await readFile(join(root, 'state/finmind-calls.json'))).calls, 1);
});
test('adopted b replacement allows prior market day only after decision date', async () => {
  const p = new URL('../research/', import.meta.url); const bundleBytes = await readFile(new URL('judgment/2026-10-09-b.json', p), 'utf8'); const rubricBytes = await readFile(new URL('rubric/2026-09-27-legacy929.json', p), 'utf8');
  const input = { bundle: JSON.parse(bundleBytes), bundleBytes, rubricBytes, root: repo, runDate: '2026-10-09' };
  assert.equal(checkApproval({ ...input, evaluationDate: '2026-10-09' }).status, 'PASS');
  assert.equal(checkApproval({ ...input, evaluationDate: '2026-10-08' }).status, 'PASS');
  assert.throws(() => checkApproval({ ...input, evaluationDate: '2026-10-08', runDate: '2026-10-08' }), /approval decision after run date/);
});
test('actual served bytes reject private filenames, encoded paths, canaries, unsafe URLs and oversize', () => {
  const input = coreFixture(); const files = publicFiles(assemble(input), input.market); scanPublicBytes(files);
  for (const value of ['課堂主稿.json', '/home/person/private', '\\u002fhome/person/private', CANARY]) {
    const bad = { ...files, 'index.html': files['index.html'] + value };
    assert.throws(() => scanPublicBytes(bad, { canaries: [CANARY] }), /G-REND-02/);
  }
  for (const value of ['http://example.com', 'https://u:p@example.com', 'https://example.com/?token=x', '//cdn.example.com/a']) assert.throws(() => scanPublicBytes({ ...files, 'index.html': files['index.html'].replace('</main>', `<a href="${value}">bad</a></main>`) }), /G-REND-03/);
  assert.throws(() => scanPublicBytes({ ...files, 'index.html': files['index.html'] + 'a'.repeat(400001) }), /G-REND-04/);
});
test('synthetic local publish, mobile browser gates, failed update, watchdog and rollback under one minute', async t => {
  const root = await temp(t); const input = coreFixture();
  const one = await publish({ root, input, nextExpectedAt: deadline }); const original = await readFile(join(one.path, 'index.html'));
  const newer = coreFixture('2026-10-13'); const two = await publish({ root, input: newer, nextExpectedAt: deadline });
  const broken = coreFixture('2026-10-14'); broken.market.stocks[0].close = '0';
  await assert.rejects(publish({ root, input: broken, nextExpectedAt: deadline }), /G-DATA-02/);
  assert.equal(await activeRelease(root), two.releaseId); assert.equal((await readStatus(root)).status, 'stopped');
  const privateOutput = coreFixture('2026-10-14'); privateOutput.market.stocks[0].name = CANARY;
  await assert.rejects(publish({ root, input: privateOutput, nextExpectedAt: deadline, canaries: [CANARY] }), /G-REND-02/);
  assert.equal(await activeRelease(root), two.releaseId); assert.equal((await readStatus(root)).previousReleaseId, one.releaseId);
  assert.equal((await readStatus(root)).notificationPending, true);
  const rolled = await rollback({ root }); assert.ok(rolled.elapsedMs < 60000); assert.equal(await activeRelease(root), one.releaseId);
  assert.deepEqual(await readFile(join(root, 'site/current/index.html')), original);
  await writeFile(join(two.path, 'packet.json'), 'tampered');
  await assert.rejects(rollback({ root }), /G-PUB-01/); assert.equal(await activeRelease(root), one.releaseId);
  const stale = await watchdog({ root, now: new Date('2026-10-14T12:00:00+08:00') }); assert.equal(stale.status, 'stale');
  const previewRoot = await temp(t); await publish({ root: previewRoot, input, nextExpectedAt: deadline, preview: true }); assert.equal(await activeRelease(previewRoot), null); assert.equal(await readStatus(previewRoot), null);
});
test('approved calendar bounds first five trial sessions and holiday deadline', () => {
  assert.equal(trialEnd('2026-10-08', defaultCalendar()), '2026-10-15');
  assert.equal(nextDeadline(new Date('2026-10-09T10:00:00+08:00'), defaultCalendar()), '2026-10-12T19:30:00+08:00');
});
test('fresh child process cannot bypass persisted daily quota', async t => {
  const root = await temp(t); const client = await createBudgetFetch({ token: CANARY, root, fetchImpl: async () => Response.json({ user_count: 0, api_request_limit: 6000 }) }); await client.checkQuota();
  await writeFile(join(root, 'state/finmind-calls.json'), JSON.stringify({ date: JSON.parse(await readFile(join(root, 'state/finmind-calls.json'))).date, calls: 40 }));
  const { spawnSync } = await import('node:child_process');
  const moduleUrl = new URL('./finmind-budget.mjs', import.meta.url).href;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `import { createBudgetFetch } from ${JSON.stringify(moduleUrl)}; const b=await createBudgetFetch({token:'fake-only',root:process.argv[1],fetchImpl:async()=>{throw new Error('WIRE_MUST_NOT_RUN')}});try{await b.checkQuota();process.exitCode=1}catch(e){console.log(e.code)}`, root], { encoding: 'utf8' });
  assert.equal(child.status, 0); assert.equal(child.stdout.trim(), 'FINMIND_DAILY_LIMIT'); assert.equal(child.stderr, '');
});
test('transport adapter preserves budget stop codes and hides arbitrary thrown secrets', async t => {
  const root = await temp(t); const { fetchJson } = await import('./raw-store.mjs'); const { GateError } = await import('../lib/core-data.mjs');
  await assert.rejects(fetchJson(endpoint(1), { token: CANARY, root, fetchImpl: async () => { throw new GateError('FINMIND_DAILY_LIMIT', 'budget'); } }), /FINMIND_DAILY_LIMIT/);
  await assert.rejects(fetchJson(endpoint(1), { token: CANARY, root, fetchImpl: async () => { throw new Error(CANARY); } }), e => e.code === 'G-CAL-01' && !e.message.includes(CANARY));
});
test('kernel S0 flock blocks overlapping runners and releases after failure', async t => {
  const root = await temp(t); const { withRunLock } = await import('./run-lock.mjs');
  await withRunLock(root, async () => { await assert.rejects(withRunLock(root, () => { throw new Error('MUST_NOT_RUN'); }), /IMAP_RUN_BUSY/); });
  await assert.rejects(withRunLock(root, async () => { throw new Error('trial'); }), /trial/);
  assert.equal(await withRunLock(root, () => 'released'), 'released');
});
test('S8 writes STOP even when calendar preflight rejects the requested date before HTTP', async t => {
  const root = await temp(t); const { runLive } = await import('./run-live.mjs');
  const result = await runLive({ root, evaluationDate: '2026-10-09', runDate: '2026-10-09' });
  assert.equal(result.reasonCode, 'G-CAL-01'); assert.equal(result.finmind.actualCalls, 0);
  assert.equal((await readStatus(root)).status, 'stopped'); assert.equal(await activeRelease(root), null);
});
test('safe error projection keeps fixed quota reason codes with underscores', async () => {
  const { GateError } = await import('../lib/core-data.mjs');
  for (const code of ['FINMIND_DAILY_LIMIT', 'FINMIND_QUOTA_LOW', 'SECRET_IN_RESPONSE']) assert.equal(safeFailure(new GateError(code, CANARY)).reasonCode, code);
  assert.equal(JSON.stringify(safeFailure(new GateError('FINMIND_QUOTA_LOW', CANARY))).includes(CANARY), false);
});
test('replacement records preserve originals and reject duplicate, altered or missing decisions', async t => {
  const { cp, mkdir } = await import('node:fs/promises');
  const { sha256 } = await import('../lib/core-data.mjs');
  const root = await temp(t); const base = 'lecture/新手投資講座/industry-map/research';
  await mkdir(join(root, base), { recursive: true });
  await cp(join(repo, base), join(root, base), { recursive: true });
  await mkdir(join(root, 'docs/specs/imap'), { recursive: true });
  await cp(join(repo, 'docs/specs/imap/reviews'), join(root, 'docs/specs/imap/reviews'), { recursive: true });
  const bundleBytes = await readFile(join(root, base, 'judgment/2026-10-09-b.json'), 'utf8');
  const input = { bundle: JSON.parse(bundleBytes), bundleBytes, root, evaluationDate: '2026-10-08', runDate: '2026-10-09' };
  const path = join(root, base, 'approvals/2026-10-09-b-dates-v2.json'); const bytes = await readFile(path); const approval = JSON.parse(bytes);
  assert.equal(sha256(await readFile(join(root, approval.supersedes.path))), approval.supersedes.sha256);
  assert.equal(checkApproval(input).status, 'PASS');
  for (const mutate of [a => { delete a.decidedAt; }, a => { a.decidedAt = '2026-10-10'; }, a => { a.validFrom = '2026-10-09'; }, a => { a.validUntil = '2026-10-07'; }, a => { a.supersedes.sha256 = '0'.repeat(64); }, a => { a.scope = []; }]) {
    const a = structuredClone(approval); mutate(a); await writeFile(path, JSON.stringify(a));
    assert.throws(() => checkApproval(input), /G-ENG-02/);
  }
  await writeFile(path, bytes);
  await writeFile(join(root, base, 'approvals/duplicate.json'), bytes);
  assert.throws(() => checkApproval(input), /ambiguous approval supersession/);
});
test('manual CLI requires runDate and writes STOP without touching FinMind budget', async t => {
  const root = await temp(t); const { spawnSync } = await import('node:child_process');
  const entry = fileURLToPath(new URL('./run-live.mjs', import.meta.url));
  const child = spawnSync(process.execPath, [entry, '--root', root, '--evaluation-date', '2026-10-08'], { encoding: 'utf8' });
  assert.equal(child.status, 2); assert.equal(JSON.parse(child.stdout).reasonCode, 'G-ENG-02');
  assert.equal((await readStatus(root)).status, 'stopped');
  await assert.rejects(readFile(join(root, 'state/finmind-calls.json')), { code: 'ENOENT' });
});
