#!/usr/bin/env node
// Staging-only acceptance of the installed exact candidate; archived CAS only.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, cp, readdir, readlink } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { hostname } from 'node:os';
import { pathToFileURL } from 'node:url';
const program = process.env.IMAP_STAGING_PROGRAM;
assert.equal(hostname().split('.')[0], 'jcv-staging');
assert.match(program ?? '', /^\/opt\/jcv-imap-staging\/releases\/[a-f0-9]{64}$/);
assert.equal(await readlink('/opt/jcv-imap-staging/current'), 'releases/' + program.split('/').pop());
globalThis.fetch = async () => { throw Error('NETWORK_FORBIDDEN'); };
const mod = name => import(pathToFileURL(program + '/lecture/新手投資講座/industry-map/pipeline/' + name + '.mjs'));
const { runLive, deadlineAfterTradeDate, runLockWaitSeconds } = await mod('run-live');
const { defaultCalendar } = await mod('calendar');
const { prepareCacheReplay } = await mod('raw-store');
const { marketRequestPlan } = await mod('market-ingest');
const { FILINGS_SOURCES } = await mod('filings');
const { readStatus, writeRunStatus, activeRelease } = await mod('publish');
const { watchdog } = await mod('watchdog');
const base = '/var/lib/jcv-imap-staging';
const before = { program: await readlink('/opt/jcv-imap-staging/current'), current: await activeRelease(base) };
await mkdir(base + '/v34-scheduling', { recursive: true, mode: 0o700 });
const root = await mkdtemp(base + '/v34-scheduling/acceptance-');
for (const directory of ['raw', 'indices']) await cp(base + '/' + directory, root + '/' + directory, { recursive: true, errorOnExist: true, force: false });
const urls = [...marketRequestPlan('2026-10-08', defaultCalendar()).urls, ...FILINGS_SOURCES.map(r => r.url)];
const cache = await prepareCacheReplay({ root, urls });
assert.equal(cache.complete, true);
process.env.IMAP_FINMIND_ENV_FILE = root + '/fake.env';
await writeFile(process.env.IMAP_FINMIND_ENV_FILE, 'FINMIND_TOKEN=STAGING_REPLAY_DUMMY_NOT_A_CREDENTIAL\n', { mode: 0o600 });
const rows = [];
const record = (name, evidence) => { rows.push({ name, status: 'PASS', ...evidence }); };
assert.equal(runLockWaitSeconds({ scheduled: true, env: {} }), 300);
assert.equal(runLockWaitSeconds({ scheduled: false, env: {} }), 0);
record('scheduled-default-and-manual', { scheduledWaitSeconds: 300, manualWaitSeconds: 0 });
async function hold(ms) {
  const url = pathToFileURL(program + '/lecture/新手投資講座/industry-map/pipeline/run-lock.mjs').href;
  const child = spawn(process.execPath, ['--input-type=module', '-e', `import { withRunLock } from ${JSON.stringify(url)}; await withRunLock(process.argv[1], async () => { console.log('HELD'); await new Promise(r => setTimeout(r, Number(process.argv[2]))); });`, root, String(ms)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const closed = new Promise(resolve => child.once('close', resolve));
  await new Promise((resolve, reject) => { child.once('error', reject); child.stdout.once('data', b => String(b).trim() === 'HELD' ? resolve() : reject(Error('LOCK_HANDSHAKE'))); child.once('close', () => reject(Error('HOLDER_EXITED'))); });
  return { child, closed };
}
const options = { root, scheduled: true, runDate: '2026-10-09', evaluationDate: '2026-10-08', now: new Date('2026-10-08T18:30:00+08:00'), judgmentBundleId: '2026-10-09-c', fetchImpl: cache.fetch };
const pending = '2026-10-08T19:30:00+08:00';
await writeRunStatus(root, { status: 'normal', reasonCode: 'OK', success: true, nextExpectedAt: pending });
let holder = await hold(2000);
let result;
try {
  const started = performance.now(); result = await runLive({ ...options, runLockWaitSeconds: 5 });
  const elapsedMs = performance.now() - started;
  assert.equal(result.status, 'LOCAL_PUBLISHED', JSON.stringify(result)); assert.equal(result.finmindCalls, 0); assert.ok(elapsedMs >= 1500);
  record('watchdog-holds-two-seconds-publisher-waits-and-publishes', { elapsedMs, releaseId: result.releaseId, finmindCalls: 0, marketDateLabel: '2026-10-08(Thu)' });
} finally { await holder.closed; }
const nextExpectedAt = '2026-10-12T19:30:00+08:00';
assert.equal((await readStatus(root)).nextExpectedAt, nextExpectedAt);
for (const at of ['2026-10-08T19:35:00+08:00', '2026-10-08T20:05:00+08:00', '2026-10-12T19:29:00+08:00']) assert.equal((await watchdog({ root, now: new Date(at) })).status, 'normal');
assert.equal((await watchdog({ root, now: new Date('2026-10-12T19:35:00+08:00') })).status, 'stale');
record('published-trade-date-deadline-and-watchdog', { nextExpectedAt, nextDateLabel: '2026-10-12(Mon)', holidayLabel: '2026-10-09(Fri)' });
for (const [date, expected] of [['2026-10-12', '2026-10-13'], ['2026-10-16', '2026-10-19']]) assert.equal(deadlineAfterTradeDate(date, defaultCalendar()), expected + 'T19:30:00+08:00');
record('next-session-and-weekend', {});
// Preserve exact status bytes while a longer watchdog excludes the publisher.
const statusBytes = await readFile(root + '/site/status.json');
holder = await hold(4000);
try {
  const started = performance.now(); const busy = await runLive({ ...options, runLockWaitSeconds: 1 });
  const elapsedMs = performance.now() - started;
  assert.equal(busy.reasonCode, 'IMAP_RUN_BUSY'); assert.equal(busy.state, 'lock-busy-not-started'); assert.ok(elapsedMs >= 900 && elapsedMs < 3500);
  assert.deepEqual(await readFile(root + '/site/status.json'), statusBytes);
  record('lock-timeout-preserves-status', { elapsedMs, reasonCode: busy.reasonCode });
} finally { await holder.closed; }
const failed = await runLive({ ...options, now: new Date('2026-10-12T20:00:00+08:00'), fetchImpl: async () => { throw Error('OFFLINE_FIXTURE_FAILURE'); } });
assert.equal(failed.status, 'STOP'); assert.equal((await readStatus(root)).nextExpectedAt, nextExpectedAt);
record('failed-full-preserves-pending-deadline', { status: 'PASS', reasonCode: failed.reasonCode, nextExpectedAt });
assert.deepEqual({ program: await readlink('/opt/jcv-imap-staging/current'), current: await activeRelease(base) }, before);
const attempts = await readdir(root + '/runs/attempts');
const receipt = { status: 'PASS', scope: 'STAGING_EXACT_CANDIDATE_SCHEDULING_OFFLINE', program, root, before, unchanged: true, networkFallback: false, finmindCalls: 0, checks: rows, attempts };
await writeFile(root + '/receipt.json', JSON.stringify(receipt, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify(receipt));
