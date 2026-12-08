import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, rename, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { coreFixture } from '../../lecture/新手投資講座/industry-map/test/core-fixtures.mjs';
import { assemble } from '../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { sha256, weekdayLabel } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { productionMonitor, createLocalReader, readLocalSnapshot, readAttemptLifecycle, validateRun, productionConditions, nextSchedule, safeText, safeResponse, requestUnix, createSender, SOCKET_FILE, DAILY_LIMIT, CURRENT_FULL_ESTIMATE, ATTEMPT_MAX_MS, MAX_ATTEMPT_FILES } from './production-monitor.mjs';

// All market rows, timestamps and receipts are synthetic. Never live evidence.
const at = (date = '2026-10-22', time = '19:40') => new Date(`${date}T${time}:00+08:00`);
const pack = value => Buffer.from(JSON.stringify(value));
const ATTEMPT = '11111111-2222-4333-8444-555555555555';
const OTHER = '22222222-2222-4333-8444-555555555555';
const THIRD = '33333333-2222-4333-8444-555555555555';
const stats = () => ({ actualCalls: 0, cacheHits: 0, quota: null });
const packetCache = new Map();
function release(date, scope = 'full', time = '1830') {
  if (!packetCache.has(date)) packetCache.set(date, assemble(coreFixture(date)).packet.packet);
  const packet = structuredClone(packetCache.get(date));
  const id = `${date.replaceAll('-', '')}-${time}-${scope === 'full' ? 'abcdef01' : 'abcdef02'}`;
  packet.releaseId = id; const bytes = pack(packet); const info = { sha256: sha256(bytes), bytes: bytes.length };
  const publicManifest = { schema: 'imap.public-release/v1', releaseId: id, marketTradeDate: date, scope, files: { 'packet.json': info } };
  const publicBytes = pack(publicManifest);
  const manifest = { ...publicManifest, schema: 'imap.internal-release/v1', files: { 'packet.json': info, 'release.json': { sha256: sha256(publicBytes), bytes: publicBytes.length } } };
  return { id, date, scope, bytes, publicBytes, manifest, packet };
}
function fixture(releases = [release('2026-10-22')], now = at(), root = '/fixture') {
  const current = releases.at(-1); const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  // This history explicitly models a real preceding activation, not inventory.
  const status = { schema: 'imap.status/v1', scope: current.scope, activeReleaseId: current.id, previousReleaseId: releases.at(-2)?.id ?? null, earlyConfirmed: false, earlyMismatch: false, notificationPending: false, status: 'normal', reasonCode: 'OK', consecutiveFailures: 0, lastFailure: null, lastSuccessAt: `${date}T18:30:00+08:00`, lastAttemptAt: `${date}T18:30:00+08:00`, nextExpectedAt: `${date}T23:59:00+08:00` };
  const latest = { releaseId: current.id, statusReleaseId: current.id, packetSha256: sha256(current.bytes), packetBytes: current.bytes.length, marketTradeDate: current.date, internalManifestSha256: sha256(pack(current.manifest)), publicManifestSha256: sha256(current.publicBytes) };
  const run = { status: 'LOCAL_PUBLISHED', attemptId: ATTEMPT, releaseId: current.id, scope: current.scope, runDate: date, runDateLabel: weekdayLabel(date), date: current.date, dateLabel: weekdayLabel(current.date), historicalReplay: false, cacheComplete: true, finmindCalls: 0, finmind: stats() };
  const data = new Map([['latest', latest], ['status', status], ['release-ids', { ids: releases.map(r => r.id) }], ['attempt-files', { names: [] }], ['calls', { date, calls: 0, limit: DAILY_LIMIT }], ['quota', { used: 100, limit: 6000, remaining: 5900, reserve: 100, checkedAt: `${date}T00:00:00+08:00` }], ['run', run]]);
  for (const r of releases) { data.set('packet ' + r.id, r.bytes); data.set('release ' + r.id, r.publicBytes); data.set('manifest ' + r.id, r.manifest); data.set('release-path ' + r.id, { path: join(root, 'site/releases', r.id) }); }
  const reader = async cmd => { assert.ok(data.has(cmd), 'only approved fake commands'); const v = data.get(cmd); return Buffer.isBuffer(v) ? v : pack(v); };
  return { reader, data, status, latest, fixtureRoot: root };
}
function startReceipt({ id = OTHER, startedAt = '2026-10-22T20:00:00.123+08:00', scheduled = true, historicalReplay = false, runDate = '2026-10-22', evaluationDate = null } = {}) {
  // Exact runLive.save('start') shape. There is NO preview flag in producer.
  return { schema: 'imap.attempt/v1', attemptId: id, startedAt, state: 'started', runDate, evaluationDate, scheduled, historicalReplay };
}
function finishReceipt(start, report, finishedAt = '2026-10-22T20:20:00.456+08:00') {
  return { schema: 'imap.attempt/v1', attemptId: start.attemptId, startedAt: start.startedAt, state: 'finished', finishedAt, report: { ...report, attemptId: start.attemptId } };
}
function publishedReport(f, r) {
  return { status: 'LOCAL_PUBLISHED', attemptId: OTHER, releaseId: r.id, scope: r.scope, runDate: '2026-10-22', runDateLabel: '2026-10-22(Thu)', date: r.date, dateLabel: weekdayLabel(r.date), historicalReplay: false, cacheComplete: true, finmindCalls: 0, finmind: stats(), path: join(f.fixtureRoot, 'site/releases', r.id), staging: join(f.fixtureRoot, 'staging', r.id + '-' + THIRD), gates: ['G-PUB-01'] };
}
function putReceipt(f, phase, receipt) {
  const name = receipt.attemptId + '-' + phase + '.json';
  const names = f.data.get('attempt-files').names; if (!names.includes(name)) names.push(name); names.sort(); f.data.set('attempt ' + name, receipt);
  return name;
}
async function diskReceipt(f, phase, receipt) { const name = putReceipt(f, phase, receipt); await writeFile(join(f.root, 'runs/attempts', name), pack(receipt)); }
async function temp(t) { const root = await mkdtemp(join(tmpdir(), 'imap-s3-')); t.after(() => rm(root, { recursive: true, force: true })); return root; }
async function filesystem(t, releases = [release('2026-10-22')], now = at()) {
  const root = await temp(t); const f = fixture(releases, now, root);
  const paths = { status: 'site/status.json', calls: 'state/finmind-calls.json', quota: 'state/finmind-quota.json', run: 'runs/latest.json' };
  for (const r of releases) Object.assign(paths, { ['manifest ' + r.id]: `manifests/${r.id}.json`, ['release ' + r.id]: `site/releases/${r.id}/release.json`, ['packet ' + r.id]: `site/releases/${r.id}/packet.json` });
  for (const [cmd, path] of Object.entries(paths)) { await mkdir(join(root, path, '..'), { recursive: true }); await writeFile(join(root, path), await f.reader(cmd)); }
  await mkdir(join(root, 'runs/attempts'), { recursive: true });
  await symlink('releases/' + f.latest.releaseId, join(root, 'site/current'));
  return { ...f, root, paths, reader: createLocalReader({ root }) };
}
async function replaceCurrent(root, target) { await rm(join(root, 'site/current'), { force: true }); await symlink(target, join(root, 'site/current')); }
const accepted = async event => ({ status: 'sent', event_key: sha256(event.id), semantics: 'transport_accepted_not_read' });
const monitorFake = options => productionMonitor({ mode: 'mock', sender: accepted, ...options });
const journal = async root => JSON.parse(await readFile(join(root, 'outbox.json'), 'utf8'));
function fail(f, n = 1) { Object.assign(f.status, { status: 'stopped', reasonCode: 'G-DATA-03', scope: 'critical-early', consecutiveFailures: n, lastFailure: { reasonCode: 'G-DATA-03', attemptedAt: f.status.lastAttemptAt } }); return f; }

const OUTBOX_CAPACITY = 16 * 1024 * 1024;
const journalBytes = state => Buffer.from(JSON.stringify(state) + '\n');
async function capacityJournal(root, f) {
  await monitorFake({ root, reader: f.reader, now: at() });
  const state = await journal(root);
  state.outbox = Array.from({ length: 4200 }, (_, i) => ({
    id: `imap-s3:${state.namespace}:${i + 1}`, type: 'single-failure', text: '', state: 'sent', attempts: 1,
    createdAt: at().toISOString(), nextAttemptAt: at().toISOString()
  }));
  state.sequence = state.outbox.length;
  return state;
}
function fillJournal(state, target, wide = false) {
  let remaining = target - journalBytes(state).length;
  assert.ok(remaining >= 0);
  for (const event of state.outbox) {
    const count = Math.min(3893, wide ? Math.floor(remaining / 3) : remaining);
    event.text = (wide ? '字' : 'x').repeat(count);
    remaining -= Buffer.byteLength(event.text);
    const ascii = Math.min(3893 - event.text.length, remaining);
    event.text += 'x'.repeat(ascii); remaining -= ascii;
  }
  assert.equal(remaining, 0, 'fixture 必須在每筆既有文字上限內精確填滿');
  assert.equal(journalBytes(state).length, target);
  return state;
}
test('outbox16MiB：恰好上限的合法 journal 可完整寫入並讀回', async t => {
  const root = await temp(t); const f = fixture();
  const state = fillJournal(await capacityJournal(root, f), OUTBOX_CAPACITY);
  const before = journalBytes(state); await writeFile(join(root, 'outbox.json'), before);
  assert.equal((await monitorFake({ root, reader: f.reader, now: at() })).status, 'checked');
  assert.deepEqual(await readFile(join(root, 'outbox.json')), before);
  assert.deepEqual((await readdir(root)).filter(name => name.endsWith('.tmp')), []);
});
test('outbox16MiB：多byte事故使首次持久化超限1byte時保全原件且sender0', async t => {
  const root = await temp(t); const healthy = fixture(); const failed = fail(fixture());
  const state = await capacityJournal(root, healthy);
  const projected = structuredClone(state);
  projected.active = ['single-failure']; projected.incidentSince = at().toISOString(); projected.sequence++;
  projected.outbox.push({ id: `imap-s3:${state.namespace}:${projected.sequence}`, type: 'single-failure',
    text: safeText('single-failure', at(), nextSchedule(at()), 'G-DATA-03', { since: failed.status.lastFailure.attemptedAt, reasonCode: 'G-DATA-03', marketTradeDate: failed.latest.marketTradeDate }), state: 'pending', attempts: 0,
    createdAt: at().toISOString(), nextAttemptAt: at().toISOString() });
  const growth = journalBytes(projected).length - journalBytes(state).length;
  const before = journalBytes(fillJournal(state, OUTBOX_CAPACITY + 1 - growth, true));
  assert.ok(before.toString().length < before.length, '負控必須包含繁體 multi-byte 文字');
  await writeFile(join(root, 'outbox.json'), before); let calls = 0;
  const error = await monitorFake({ root, reader: failed.reader, now: at(), sender: async event => { calls++; return accepted(event); } }).then(() => null, e => e);
  const after = await readFile(join(root, 'outbox.json'));
  const next = await monitorFake({ root, reader: healthy.reader, now: at() }).then(value => ({ status: value.status }), e => ({ error: e.message }));
  t.diagnostic(JSON.stringify({ beforeBytes: before.length, afterBytes: after.length, calls, nextPoll: next, originalSha256: sha256(before), persistedSha256: sha256(after) }));
  assert.equal(error?.message, 'MONITOR_STATE_INVALID'); assert.equal(calls, 0);
  assert.deepEqual(after, before, '拒絕必須保全原 ID、文字與全部 bytes');
  assert.equal(next.status, 'checked', '原合法 journal 在下一輪仍須可讀');
  assert.deepEqual((await readdir(root)).filter(name => name.endsWith('.tmp')), []);
});
test('outbox16MiB：sender回覆後超限保留dispatching，真重啟轉unconfirmed且不重送', async t => {
  const root = await temp(t); const f = fixture(); const state = await capacityJournal(root, f);
  state.outbox[0].state = 'pending'; state.outbox[0].attempts = 0;
  const dispatched = structuredClone(state); dispatched.outbox[0].state = 'dispatching'; dispatched.outbox[0].attempts++;
  const growth = journalBytes(dispatched).length - journalBytes(state).length;
  await writeFile(join(root, 'outbox.json'), journalBytes(fillJournal(state, OUTBOX_CAPACITY - growth)));
  let calls = 0; const id = state.outbox[0].id;
  const error = await monitorFake({ root, reader: f.reader, now: at(), sender: async event => { calls++; return accepted(event); } }).then(() => null, e => e);
  const bytes = await readFile(join(root, 'outbox.json')); const saved = JSON.parse(bytes);
  t.diagnostic(JSON.stringify({ calls, persistedBytes: bytes.length, persistedState: saved.outbox[0].state, eventId: id }));
  assert.equal(error?.message, 'MONITOR_STATE_INVALID'); assert.equal(calls, 1);
  assert.equal(bytes.length, OUTBOX_CAPACITY); assert.equal(saved.outbox[0].id, id);
  assert.equal(saved.outbox[0].state, 'dispatching'); assert.equal(saved.outbox[0].attempts, 1);
  assert.equal(saved.outbox[0].result, undefined); assert.equal(saved.outbox[0].attemptedAt, undefined);
  const inputs = Object.fromEntries(await Promise.all([...f.data.keys()].map(async command => [command, (await f.reader(command)).toString('base64')])));
  await writeFile(join(root, 'capacity-fixture.json'), JSON.stringify(inputs));
  const entry = new URL('./production-monitor.mjs', import.meta.url).href;
  const code = `import {productionMonitor} from ${JSON.stringify(entry)}; import {readFileSync} from 'node:fs'; import {createHash} from 'node:crypto'; const root=process.argv[1]; const data=JSON.parse(readFileSync(root+'/capacity-fixture.json')); let calls=0; const report=await productionMonitor({root,mode:'mock',now:new Date('2026-10-22T19:50:00+08:00'),reader:async cmd=>Buffer.from(data[cmd],'base64'),sender:async e=>{calls++;return {status:'sent',event_key:createHash('sha256').update(e.id).digest('hex')}}}); const state=JSON.parse(readFileSync(root+'/outbox.json')); console.log(JSON.stringify({pid:process.pid,calls,report,id:state.outbox[0].id,state:state.outbox[0].state,bytes:readFileSync(root+'/outbox.json').length}));`;
  const restarted = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code, root], { encoding: 'utf8' }));
  assert.notEqual(restarted.pid, process.pid); assert.equal(restarted.calls, 0);
  assert.equal(restarted.id, id); assert.equal(restarted.state, 'unconfirmed');
  assert.equal(restarted.report.unconfirmed, 1); assert.deepEqual(restarted.report.delivery, []);
  assert.ok(restarted.bytes <= OUTBOX_CAPACITY);
  assert.deepEqual((await readdir(root)).filter(name => name.endsWith('.tmp')), []);
});

// R1's original six failing test bodies/assertions are retained, not weakened.
test('verified full discovery survives latest early, including same-day full and later failed status', async () => {
  const now = at(); const f = fail(fixture([release('2026-10-21'), release('2026-10-22'), release('2026-10-22', 'critical-early', '2000')], now));
  const snapshot = await readLocalSnapshot(f.reader, { now });
  assert.equal(snapshot.full.packet.marketTradeDate, '2026-10-22');
  assert.deepEqual(productionConditions(snapshot, now), ['single-failure']);
  assert.equal(snapshot.status.scope, 'critical-early');
  f.status.consecutiveFailures = 2;
  assert.deepEqual(productionConditions(await readLocalSnapshot(f.reader, { now }), now), ['single-failure', 'consecutive-failures']);
});
test('stale-full counts sessions, not weekend/holiday calendar days', async t => {
  for (const [fullDate, date, time, stale] of [
    ['2026-10-16', '2026-10-17', '20:00', false], ['2026-10-16', '2026-10-19', '19:40', false], ['2026-10-16', '2026-10-20', '19:40', true],
    // Frozen closure/weekend interval: no completed session after 2026-10-22(Thu).
    ['2026-10-22', '2026-10-23', '19:40', false], ['2026-10-22', '2026-10-24', '20:00', false],
    ['2026-10-22', '2026-10-25', '19:40', false], ['2026-10-22', '2026-10-26', '19:40', false],
    ['2026-10-22', '2026-10-27', '19:40', false], ['2026-10-22', '2026-10-28', '19:40', true]
  ]) {
    const now = at(date, time); const f = fixture([release(fullDate)], now);
    const snapshot = await readLocalSnapshot(f.reader, { now }); assert.equal(snapshot.full.packet.marketTradeDate, fullDate);
    const active = productionConditions(snapshot, now);
    assert.equal(active.includes('stale-full'), stale, `${weekdayLabel(fullDate)} -> ${weekdayLabel(date)}`);
    if (['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26'].includes(date)) {
      // Healthy controls must really be healthy, not reader-unavailable alerts.
      assert.deepEqual(active, []);
      const healthy = await monitorFake({ root: await temp(t), reader: f.reader, now });
      assert.deepEqual(healthy.active, []); assert.deepEqual(healthy.events, []); assert.deepEqual(healthy.delivery, []); assert.equal(healthy.notificationPending, false);
      // A nontrading day never masks an actual failure in otherwise healthy data.
      const failed = fail(fixture([release(fullDate)], now));
      const failure = await monitorFake({ root: await temp(t), reader: failed.reader, now });
      assert.deepEqual(failure.active, ['single-failure']); assert.deepEqual(failure.events, ['single-failure']); assert.equal(failure.delivery.length, 1); assert.equal(failure.delivery[0].status, 'mock-sent');
    }
    if (stale) {
      // Two actual completed sessions must still generate a stale-full incident.
      const root = await temp(t); const report = await monitorFake({ root, reader: f.reader, now });
      assert.deepEqual(report.active, active); assert.ok(report.events.includes('stale-full'));
      assert.ok((await journal(root)).outbox.some(e => e.type === 'stale-full' && e.state === 'mock-sent'));
    }
  }
});
test('one failure queues immediately (not waiting for two), second threshold adds an incident', async t => {
  const root = await temp(t); const f = fail(fixture());
  const first = await monitorFake({ root, reader: f.reader, now: at() });
  assert.deepEqual(first.events, ['single-failure']); assert.equal(first.delivery[0].status, 'mock-sent'); const id = first.delivery[0].eventId;
  const second = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '19:50') }); assert.deepEqual(second.events, []); assert.deepEqual(second.delivery, []);
  f.status.consecutiveFailures = 2;
  const third = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:00') });
  assert.deepEqual(third.events, ['consecutive-failures']); assert.notEqual(third.delivery[0].eventId, id); assert.equal((await journal(root)).outbox.length, 2);
});
test('shared pipeline limit aligns reader, run, threshold and message', async () => {
  assert.equal(DAILY_LIMIT, 40); assert.equal(CURRENT_FULL_ESTIMATE, 17); const f = fixture();
  for (const [calls, low] of [[23, false], [24, true], [39, true], [40, true]]) { f.data.get('calls').calls = calls; assert.equal(productionConditions(await readLocalSnapshot(f.reader, { now: at() }), at()).includes('daily-budget-low'), low); }
  f.data.get('calls').limit = 20; await assert.rejects(readLocalSnapshot(f.reader, { now: at() }), /INVALID/);
  f.data.get('calls').limit = DAILY_LIMIT; f.data.get('calls').date = '2026-10-21'; assert.equal(productionConditions(await readLocalSnapshot(f.reader, { now: at() }), at()).includes('daily-budget-low'), false);
  Object.assign(f.data.get('quota'), { used: 5890, remaining: 110 }); assert.ok(productionConditions(await readLocalSnapshot(f.reader, { now: at() }), at()).includes('account-quota-low'));
  f.data.get('quota').checkedAt = '2026-10-21T00:00:00+08:00'; assert.ok(productionConditions(await readLocalSnapshot(f.reader, { now: at() }), at()).includes('quota-unverified'));
});
test('next schedule follows timer incl Saturday recovery and holiday evening full, text is safe Chinese', async () => {
  assert.equal(nextSchedule(at('2026-10-23', '23:00')).at, '2026-10-24T10:00:00+08:00'); const afterSaturday = nextSchedule(at('2026-10-24', '10:00'));
  assert.equal(afterSaturday.at, '2026-10-26T18:30:00+08:00'); assert.equal(afterSaturday.scope, 'full'); assert.equal(afterSaturday.tradeDate, '2026-10-22');
  assert.equal(nextSchedule(at('2026-10-22', '15:10')).at, '2026-10-22T15:40:00+08:00');
  for (const [date, time, expectedAt, dateLabel, nextTime] of [
    ['2026-10-23', '15:10', '2026-10-23T18:30:00+08:00', '2026-10-23(Fri)', '18:30'],
    ['2026-10-23', '18:30', '2026-10-23T20:00:00+08:00', '2026-10-23(Fri)', '20:00'],
    ['2026-10-23', '20:00', '2026-10-23T22:40:00+08:00', '2026-10-23(Fri)', '22:40'],
    ['2026-10-23', '22:40', '2026-10-24T10:00:00+08:00', '2026-10-24(Sat)', '10:00'],
    ['2026-10-26', '15:10', '2026-10-26T18:30:00+08:00', '2026-10-26(Mon)', '18:30']
  ]) assert.deepEqual(nextSchedule(at(date, time)), { at: expectedAt, dateLabel, time: nextTime, scope: 'full', tradeDate: '2026-10-22' });
  const text = safeText('daily-budget-low', at('2026-10-24', '10:00'), afterSaturday);
  assert.match(text, /2026-10-24\(Sat\)/); assert.match(text, /2026-10-26\(Mon\) 18:30/); assert.match(text, /目前每日40次/); assert.match(text, /下一次排程/);
  assert.doesNotMatch(text, /\/var|token|Bearer|chat_id|G-DATA/); assert.throws(() => safeText('/etc/secret', at(), afterSaturday));
});
test('reader failure and malformed/missing input become queued safe alerts, not raw error output', async t => {
  const root = await temp(t); const report = await monitorFake({ root, now: at(), reader: () => { throw Error('/secret/token Bearer sensitive'); } });
  assert.deepEqual(report.active, ['reader-unavailable']); const saved = JSON.stringify(await journal(root)); assert.doesNotMatch(saved, /sensitive|Bearer|\/secret/);
  for (const command of ['run', 'quota', 'calls', 'status', 'latest']) { const f = fixture(); f.data.delete(command); await assert.rejects(readLocalSnapshot(f.reader, { now: at() })); }
});
test('packet SHA/body/date/bytes and both manifest identities validated; status schema rejects spoofing', async () => {
  for (const change of [
    f => { f.latest.packetSha256 = '0'.repeat(64); }, f => { f.latest.packetBytes++; }, f => { f.latest.internalManifestSha256 = '0'.repeat(64); }, f => { f.latest.marketTradeDate = '2026-10-21'; },
    f => { f.status.schema = 'not-status'; }, f => { f.status.status = 'normal'; f.status.consecutiveFailures = 1; }, f => { f.status.reasonCode = '/path/secret'; },
    f => { f.data.get('manifest ' + f.latest.releaseId).scope = 'critical-early'; }, f => { f.data.set('packet ' + f.latest.releaseId, Buffer.from('{}')); }
  ]) { const f = fixture(); change(f); await assert.rejects(readLocalSnapshot(f.reader, { now: at() })); }
});
test('changing mutable latest/status/run/counter/quota/inventory rejects the poll', async () => {
  for (const target of ['latest', 'status', 'run', 'calls', 'quota', 'release-ids']) {
    const f = fixture(); let reads = 0; const racing = async command => command === target ? pack({ ...JSON.parse(await f.reader(command)), race: ++reads }) : f.reader(command);
    await assert.rejects(readLocalSnapshot(racing, { now: at() }), /RACING/);
  }
});
test('run receipt validates supplied producer variants without inventing a schema marker', async () => {
  const f = fixture(); const published = f.data.get('run');
  const skip = { status: 'NO_EARLY_SESSION', attemptId: ATTEMPT, date: '2026-10-22', dateLabel: '2026-10-22(Thu)', finmindCalls: 0, finmind: stats() };
  const early = { ...skip, status: 'EARLY_ALREADY_PUBLISHED', scope: 'critical-early', releaseId: f.latest.releaseId };
  const stop = { status: 'STOP', reasonCode: 'G-DATA-03', attemptId: ATTEMPT, finmind: stats() };
  const innerStop = { ...published, status: 'STOP', reasonCode: 'FINMIND_DAILY_LIMIT' }; delete innerStop.releaseId;
  const cache = { ...published, finmind: { actualCalls: 1, cacheHits: 16, quota: f.data.get('quota') }, finmindCalls: 1 };
  for (const run of [published, { ...published, status: 'PREVIEW_GATES_PASS_NOT_PUBLISHED' }, skip, early, stop, innerStop, cache]) {
    assert.equal(validateRun(run, { now: at() }), run); f.data.set('run', run); assert.equal((await readLocalSnapshot(f.reader, { now: at() })).full.manifest.scope, 'full');
  }
  for (const change of [
    r => { r.status = 'something-new'; }, r => { delete r.attemptId; }, r => { r.attemptId = 'arbitrary-object'; }, r => { r.finmind = {}; }, r => { r.finmind.actualCalls = '0'; },
    r => { r.finmind.cacheHits = -1; }, r => { r.finmind.quota = {}; }, r => { r.finmind.quota = { ...f.data.get('quota'), remaining: 0 }; }, r => { r.finmindCalls = 1; },
    r => { r.scope = 'unknown'; }, r => { delete r.scope; }, r => { r.dateLabel = '2025-10-22(Wed)'; }, r => { r.historicalReplay = 'false'; }, r => { delete r.releaseId; }
  ]) { const bad = structuredClone(published); change(bad); assert.throws(() => validateRun(bad, { now: at() }), /INVALID/); }
  assert.throws(() => validateRun({ synthetic: true }), /INVALID/); assert.throws(() => validateRun({ ...stop, reasonCode: null }), /INVALID/);
  assert.throws(() => validateRun({ ...stop, state: 'lock-busy-not-started' }), /INVALID/); assert.throws(() => validateRun({ ...skip, scope: 'skip' }), /INVALID/);
});
test('persistent outbox survives new Node process; safe retry uses original ID, no midnight expiry', async t => {
  const root = await temp(t); const f = fail(fixture());
  const first = await monitorFake({ root, now: at(), reader: f.reader, sender: async () => ({ status: 'rate_limited', retry_after_seconds: 600 }) }); const id = first.delivery[0].eventId;
  const serialized = Object.fromEntries(await Promise.all([...f.data.keys()].map(async command => [command, (await f.reader(command)).toString('base64')])));
  await writeFile(join(root, 'fixture.json'), JSON.stringify(serialized)); const entry = new URL('./production-monitor.mjs', import.meta.url).href;
  const code = `import {productionMonitor} from ${JSON.stringify(entry)}; import {readFileSync} from 'node:fs'; import {createHash} from 'node:crypto'; const root=process.argv[1]; const data=JSON.parse(readFileSync(root+'/fixture.json')); const r=await productionMonitor({root,mode:'mock',now:new Date('2026-10-22T19:50:00+08:00'),reader:async cmd=>Buffer.from(data[cmd],'base64'),sender:async e=>({status:'sent',event_key:createHash('sha256').update(e.id).digest('hex')})}); console.log(JSON.stringify(r));`;
  const child = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code, root], { encoding: 'utf8' }));
  assert.deepEqual(child.events, []); assert.equal(child.delivery[0].eventId, id); assert.equal((await journal(root)).outbox[0].attempts, 2);
  const next = await monitorFake({ root, now: at('2026-10-23', '00:10'), reader: f.reader });
  assert.ok((await journal(root)).outbox.some(e => e.id === id && e.state === 'mock-sent')); assert.equal(next.delivery.some(e => e.eventId === id), false);
});
test('rate-limit respects retry_after and BUSY retries with backoff, no rapid poll send', async t => {
  const root = await temp(t); const f = fail(fixture()); let calls = 0;
  const sender = async () => { calls++; return calls === 1 ? { status: 'rate_limited', retry_after_seconds: 1200 } : { status: 'error', error: 'BUSY' }; };
  await monitorFake({ root, reader: f.reader, now: at(), sender }); await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '19:50'), sender }); assert.equal(calls, 1);
  const r = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:00'), sender }); assert.equal(calls, 2); assert.equal(r.delivery[0].status, 'retry');
  await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:10'), sender }); assert.equal(calls, 2);
});
test('timeout/error and deduped claimed/error remain unconfirmed; never new-ID blind retry', async t => {
  for (const kind of ['timeout', 'throw', 'error', 'claimed', 'prior-error']) {
    const root = await temp(t); const f = fail(fixture()); let calls = 0;
    const sender = async e => { calls++; if (kind === 'timeout') return new Promise(() => {}); if (kind === 'throw') throw Error('Bearer DO_NOT_LEAK'); if (kind === 'error') return { status: 'error', error: 'NETWORK_ERROR' }; return { status: 'deduped', event_key: sha256(e.id), prior_status: kind === 'claimed' ? 'claimed' : 'error', semantics: 'no_new_send' }; };
    const first = await monitorFake({ root, reader: f.reader, now: at(), sender, timeoutMs: 30 }); assert.equal(first.delivery[0].status, 'unconfirmed'); assert.equal(first.notificationPending, true);
    const second = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:00'), sender, timeoutMs: 30 });
    assert.equal(calls, 1); assert.deepEqual(second.events, []); assert.deepEqual(second.delivery, []); assert.equal(second.unconfirmed, 1); assert.doesNotMatch(JSON.stringify(await journal(root)), /DO_NOT_LEAK|Bearer/);
  }
});
test('deduped prior sent is acceptance; missing prior or wrong event hash is NOT acceptance', async t => {
  for (const prior of ['sent', undefined]) { const root = await temp(t); const f = fail(fixture()); const r = await monitorFake({ root, reader: f.reader, now: at(), sender: async e => ({ status: 'deduped', event_key: sha256(e.id), ...(prior ? { prior_status: prior } : {}) }) }); assert.equal(r.delivery[0].status, prior ? 'mock-sent' : 'unconfirmed'); }
  assert.equal(safeResponse({ status: 'sent', event_key: 'f'.repeat(64) }, 'event').status, 'error'); assert.equal(safeResponse({ status: 'error', error: '/secret/token' }, 'event').error, 'BROKER_RESPONSE_INVALID');
});
test('crash after persisted dispatching never replays an uncertain send', async t => {
  const root = await temp(t); const f = fail(fixture()); await monitorFake({ root, reader: f.reader, now: at(), sender: async () => ({ status: 'disabled' }) });
  const state = await journal(root); state.outbox[0].state = 'dispatching'; await writeFile(join(root, 'outbox.json'), JSON.stringify(state)); let calls = 0;
  const r = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:00'), sender: async e => { calls++; return accepted(e); } }); assert.equal(calls, 0); assert.equal(r.unconfirmed, 1); assert.equal(r.notificationPending, true);
});
test('real recovery requires healthy snapshot; remaining failure cannot announce recovered', async t => {
  const root = await temp(t); const f = fail(fixture(), 2); await monitorFake({ root, reader: f.reader, now: at() }); f.status.consecutiveFailures = 1;
  assert.equal((await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '19:50') })).events.includes('recovered'), false);
  Object.assign(f.status, { status: 'normal', reasonCode: 'OK', consecutiveFailures: 0, lastSuccessAt: '2026-10-22T20:00:00+08:00' });
  assert.ok((await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:00') })).events.includes('recovered'));
  assert.equal((await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:10') })).events.includes('recovered'), false);
});
async function fakeServer(t, reply) {
  const root = await temp(t); const socketFile = join(root, 'fake.sock'); const sockets = new Set(); const requests = [];
  const server = net.createServer(socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); let bytes = ''; socket.on('data', chunk => { bytes += chunk; if (!bytes.includes('\n')) return; const payload = JSON.parse(bytes); requests.push(payload); reply(socket, payload); }); });
  await new Promise((resolveReady, reject) => { server.once('error', reject); server.listen(socketFile, resolveReady); });
  t.after(async () => { for (const socket of sockets) socket.destroy(); await new Promise(resolveClosed => server.close(resolveClosed)); }); return { socketFile, requests };
}
test('AF_UNIX fake server enforces real P3 action/event_id/text contract, no real socket or TCP', async t => {
  const fake = await fakeServer(t, (socket, payload) => socket.end(JSON.stringify({ status: 'deduped', event_key: sha256(payload.event_id), prior_status: 'claimed', semantics: 'no_new_send' }) + '\n')); assert.notEqual(fake.socketFile, SOCKET_FILE);
  const payload = { action: 'send', event_id: 'test-event:1', text: '產業地圖測試，非正式通知' }; const result = await requestUnix({ socketFile: fake.socketFile, payload, timeoutMs: 1000 });
  assert.equal(result.status, 'deduped'); assert.equal(result.prior_status, 'claimed'); assert.deepEqual(fake.requests, [payload]);
});
test('fake socket timeout, malformed JSON, oversized and unsafe response fail closed', async t => {
  for (const reply of [() => {}, socket => socket.end('not JSON\n'), socket => socket.end('x'.repeat(4097)), socket => socket.end('{"status":"error","error":"/private/token"}\n')]) { const fake = await fakeServer(t, reply); const r = await requestUnix({ socketFile: fake.socketFile, payload: { action: 'send', event_id: 'test', text: '測試' }, timeoutMs: 30 }); assert.equal(r.status, 'error'); assert.doesNotMatch(JSON.stringify(r), /private|token/); }
});
test('default sender disabled; live requires explicit deployment flag and fixed socket; no flag read from env', async () => {
  assert.deepEqual(await createSender()({ id: 'test', text: '測試' }), { status: 'disabled' }); assert.throws(() => createSender({ mode: 'live' }));
  assert.throws(() => createSender({ mode: 'live', deploymentApproved: true, socketFile: '/tmp/not-approved.sock' })); assert.equal((await createSender({ mode: 'mock' })({ id: 'test', text: '測試' })).status, 'sent'); await assert.rejects(productionMonitor({ mode: 'live', sender: accepted }));
});
test('real filesystem reader reconstructs latest via current; no physical site/latest.json required', async t => {
  const f = await filesystem(t); await assert.rejects(readFile(join(f.root, 'site/latest.json')), { code: 'ENOENT' }); const latest = JSON.parse(await f.reader('latest')); assert.deepEqual(latest, f.latest);
  const snapshot = await readLocalSnapshot(f.reader, { now: at() }); assert.equal(snapshot.full.packet.marketTradeDate, '2026-10-22'); assert.equal(snapshot.bytes.length, latest.packetBytes); assert.equal(sha256(snapshot.bytes), latest.packetSha256);
  await writeFile(join(f.root, 'site/latest.json'), 'not JSON'); assert.equal((await readLocalSnapshot(f.reader, { now: at() })).latest.releaseId, f.latest.releaseId);
  await assert.rejects(f.reader('packet ../../etc/passwd')); await assert.rejects(f.reader('packet ' + f.latest.releaseId + '\n'));
});
test('filesystem full discovery is independent of latest early, skip/early/outer STOP run receipts', async t => {
  const f = await filesystem(t, [release('2026-10-21'), release('2026-10-22'), release('2026-10-22', 'critical-early', '2000')]);
  const skip = { status: 'NO_EARLY_SESSION', attemptId: ATTEMPT, date: '2026-10-22', dateLabel: '2026-10-22(Thu)', finmindCalls: 0, finmind: stats() };
  for (const run of [skip, { ...skip, status: 'EARLY_ALREADY_PUBLISHED', scope: 'critical-early', releaseId: f.latest.releaseId }, { status: 'STOP', reasonCode: 'IMAP_RUNTIME_ERROR', attemptId: ATTEMPT, finmind: stats() }]) {
    await writeFile(join(f.root, 'runs/latest.json'), pack(run)); const snapshot = await readLocalSnapshot(f.reader, { now: at() }); assert.equal(snapshot.manifest.scope, 'critical-early'); assert.equal(snapshot.full.manifest.scope, 'full'); assert.equal(snapshot.full.packet.marketTradeDate, '2026-10-22');
  }
  Object.assign(f.status, { status: 'stopped', reasonCode: 'G-DATA-03', scope: 'full', consecutiveFailures: 1, lastFailure: { reasonCode: 'G-DATA-03', attemptedAt: f.status.lastAttemptAt } }); await writeFile(join(f.root, 'site/status.json'), pack(f.status));
  assert.deepEqual(productionConditions(await readLocalSnapshot(f.reader, { now: at() }), at()), ['single-failure']);
});
test('filesystem current rejects malicious symlinks, wrong status ID, dangling and non-link pointers', async t => {
  const f = await filesystem(t); const id = f.latest.releaseId;
  for (const target of [join(f.root, 'site/releases', id), '../site/releases/' + id, 'releases/../releases/' + id, './releases/' + id, 'releases/' + id + '/', 'releases/' + id + '\n', 'releases//'+id, 'releases/20261022-1830-deadbeef']) { await replaceCurrent(f.root, target); await assert.rejects(readLocalSnapshot(f.reader, { now: at() })); }
  await replaceCurrent(f.root, 'releases/' + id); f.status.activeReleaseId = '20261022-1830-deadbeef'; await writeFile(join(f.root, 'site/status.json'), pack(f.status)); await assert.rejects(f.reader('latest'), /INVALID/);
  await rm(join(f.root, 'site/current')); await writeFile(join(f.root, 'site/current'), 'releases/' + id); await assert.rejects(f.reader('latest'), /INVALID/);
  await rm(join(f.root, 'site/current')); await assert.rejects(f.reader('latest'), { code: 'ENOENT' });
});
test('filesystem payloads and ancestors cannot use other symlinks, even to valid targets', async t => {
  for (const relative of ['state/finmind-quota.json', 'site/status.json', 'runs/latest.json', 'manifests', 'site/releases', 'site', `site/releases/${release('2026-10-22').id}`, `site/releases/${release('2026-10-22').id}/packet.json`]) { const f = await filesystem(t); const moved = join(f.root, 'moved'); const path = join(f.root, relative); await rename(path, moved); await symlink(moved, path); await assert.rejects(readLocalSnapshot(f.reader, { now: at() }), /INVALID/); }
});
test('filesystem rejects corrupt SHA/bytes/identity/run shape and missing producer files', async t => {
  for (const change of [
    async f => writeFile(join(f.root, `site/releases/${f.latest.releaseId}/packet.json`), '{}'),
    async f => { const m = f.data.get('manifest ' + f.latest.releaseId); m.files['packet.json'].bytes++; await writeFile(join(f.root, `manifests/${f.latest.releaseId}.json`), pack(m)); },
    async f => { const m = f.data.get('manifest ' + f.latest.releaseId); m.releaseId = '20261022-1830-deadbeef'; await writeFile(join(f.root, `manifests/${f.latest.releaseId}.json`), pack(m)); },
    async f => writeFile(join(f.root, 'runs/latest.json'), '{"synthetic":true}'), async f => rm(join(f.root, 'runs/latest.json')), async f => rm(join(f.root, `manifests/${f.latest.releaseId}.json`))
  ]) { const f = await filesystem(t); await change(f); await assert.rejects(readLocalSnapshot(f.reader, { now: at() })); }
});
test('filesystem snapshot rejects pointer ID, status, run and packet changes during a read', async t => {
  for (const target of ['pointer', 'status', 'run', 'packet']) {
    const old = release('2026-10-21'); const next = release('2026-10-22'); const f = await filesystem(t, [old, next]); let changed = false;
    const racing = async command => { const bytes = await f.reader(command); if (command === 'run' && !changed) { changed = true;
      if (target === 'pointer') await replaceCurrent(f.root, 'releases/' + old.id);
      if (target === 'status') await writeFile(join(f.root, 'site/status.json'), pack({ ...f.status, nextExpectedAt: '2026-10-23T19:30:00+08:00' }));
      if (target === 'run') await writeFile(join(f.root, 'runs/latest.json'), pack({ status: 'STOP', reasonCode: 'IMAP_RUNTIME_ERROR', attemptId: ATTEMPT, finmind: stats() }));
      if (target === 'packet') await writeFile(join(f.root, `site/releases/${next.id}/packet.json`), '{}');
    } return bytes; };
    await assert.rejects(readLocalSnapshot(racing, { now: at() })); assert.equal(changed, true);
  }
});
test('filesystem consistent release switch is refused mid-snapshot, accepted only in a fresh poll', async t => {
  const old = release('2026-10-21'); const next = release('2026-10-22'); const f = await filesystem(t, [old, next]); let switched = false;
  const racing = async command => { const bytes = await f.reader(command); if (command === 'run' && !switched) { switched = true; await replaceCurrent(f.root, 'releases/' + old.id); await writeFile(join(f.root, 'site/status.json'), pack({ ...f.status, activeReleaseId: old.id })); } return bytes; };
  await assert.rejects(readLocalSnapshot(racing, { now: at() }), /RACING/); assert.equal((await readLocalSnapshot(f.reader, { now: at() })).latest.releaseId, old.id);
});
test('filesystem invalid reader queues alert with fake transport; no producer state writes', async t => {
  const f = await filesystem(t); const root = await temp(t); const before = await readFile(join(f.root, 'site/status.json')); await replaceCurrent(f.root, '../untrusted');
  const r = await monitorFake({ root, reader: f.reader, now: at() }); assert.deepEqual(r.active, ['reader-unavailable']); assert.equal(r.delivery[0].status, 'mock-sent'); assert.ok(before.equals(await readFile(join(f.root, 'site/status.json'))));
});
test('import alone has no runtime writes, SSH, Telegram or socket connection', async t => {
  const root = await temp(t); const entry = new URL('./production-monitor.mjs', import.meta.url).href;
  const code = `import net from 'node:net'; net.createConnection=()=>{throw Error('NETWORK_FORBIDDEN')}; await import(${JSON.stringify(entry)}); console.log('import-only');`;
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8' }).trim(), 'import-only');
});

// B1: both pure conditions and the real adapter must be healthy, not merely
// succeed by accidentally delivering reader-unavailable through the outbox.
test('healthy snapshot with nonzero milliseconds has active=[] and no delivery', async t => {
  const now = new Date('2026-10-22T19:40:00.987+08:00'); const f = await filesystem(t, [release('2026-10-22')], now);
  assert.deepEqual(productionConditions(await readLocalSnapshot(f.reader, { now }), now), []);
  const report = await monitorFake({ root: await temp(t), reader: f.reader, now }); assert.deepEqual(report.active, []); assert.deepEqual(report.events, []); assert.deepEqual(report.delivery, []);
});
// B2: real isolated child deaths leave producer-shaped start receipts. We do NOT
// import/run the actual publisher, consume FinMind, or use systemd in this test.
test('SIGKILL and simulated service timeout with healthy old full/status detect within 1h; restart keeps ID', { timeout: 30000 }, async t => {
  assert.equal(ATTEMPT_MAX_MS, 30 * 60 * 1000);
  for (const signal of ['SIGKILL', 'SIGTERM']) {
    const f = await filesystem(t); const root = await temp(t); const start = startReceipt();
    const paths = ['site/status.json', 'runs/latest.json', `site/releases/${f.latest.releaseId}/packet.json`];
    const before = await Promise.all(paths.map(p => readFile(join(f.root, p))));
    const code = `import {writeFile} from 'node:fs/promises'; const [path,receipt]=process.argv.slice(1); await writeFile(path,receipt,{flag:'wx',mode:0o600}); process.send('started'); setInterval(()=>{},1000);`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', code, join(f.root, 'runs/attempts', OTHER + '-start.json'), JSON.stringify(start)], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
    await once(child, 'message'); const exited = once(child, 'exit');
    if (signal === 'SIGTERM') { const timer = setTimeout(() => child.kill(signal), 20); await exited; clearTimeout(timer); } else { child.kill(signal); await exited; }
    assert.equal(child.signalCode, signal);
    const early = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:20') }); assert.deepEqual(early.active, []); assert.deepEqual(early.events, []);
    const detected = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:40'), sender: async () => ({ status: 'rate_limited', retry_after_seconds: 600 }) });
    assert.deepEqual(detected.active, ['attempt-unfinished']); assert.deepEqual(detected.events, ['attempt-unfinished']);
    const incident = (await journal(root)).outbox[0]; assert.equal(incident.attemptId, OTHER); assert.ok(Date.parse(incident.createdAt) - Date.parse(start.startedAt) < 60 * 60 * 1000);
    const entry = new URL('./production-monitor.mjs', import.meta.url).href;
    const restartCode = `import {productionMonitor,createLocalReader} from ${JSON.stringify(entry)}; const [root,source]=process.argv.slice(1); console.log(JSON.stringify(await productionMonitor({root,reader:createLocalReader({root:source}),mode:'mock',now:new Date('2026-10-22T20:50:00+08:00')})));`;
    const restarted = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', restartCode, root, f.root], { encoding: 'utf8' }));
    assert.deepEqual(restarted.events, []); assert.equal(restarted.delivery[0].eventId, incident.id); assert.equal(restarted.delivery[0].status, 'mock-sent');
    for (let i = 0; i < paths.length; i++) assert.ok(before[i].equals(await readFile(join(f.root, paths[i]))));
  }
});
test('normal long run is not overdue before 30min; completion/skip/preview/STOP and busy are terminal not orphan', async t => {
  const now = at('2026-10-22', '20:40'); const f = fixture(); const root = await temp(t); const start = startReceipt({ startedAt: '2026-10-22T20:10:00.001+08:00' }); putReceipt(f, 'start', start);
  assert.deepEqual((await monitorFake({ root, reader: f.reader, now })).active, []); // 29m59.999s
  const forms = [
    { status: 'STOP', reasonCode: 'G-DATA-03', attemptId: OTHER, finmind: stats() },
    { status: 'NO_EARLY_SESSION', attemptId: OTHER, date: '2026-10-22', dateLabel: '2026-10-22(Thu)', finmindCalls: 0, finmind: stats() },
    { ...f.data.get('run'), status: 'EARLY_ALREADY_PUBLISHED', scope: 'critical-early' },
    { ...f.data.get('run'), status: 'PREVIEW_GATES_PASS_NOT_PUBLISHED' }, publishedReport(f, release('2026-10-22'))
  ];
  for (const report of forms) {
    const x = fixture(); const s = startReceipt(); putReceipt(x, 'start', s); putReceipt(x, 'finish', finishReceipt(s, report));
    const result = await monitorFake({ root: await temp(t), reader: x.reader, now }); assert.deepEqual(result.active, []);
    // Terminal STOP is not an orphan, but it MUST notify a single failure.
    if (report.status === 'STOP') { assert.deepEqual(result.events, ['single-failure']); assert.equal(result.delivery.length, 1); assert.equal(result.delivery[0].status, 'mock-sent'); }
    else { assert.deepEqual(result.events, []); assert.deepEqual(result.delivery, []); }
  }
  const busy = fixture(); putReceipt(busy, 'busy', { schema: 'imap.attempt/v1', attemptId: OTHER, startedAt: '2026-10-22T20:00:00.000+08:00', status: 'STOP', reasonCode: 'IMAP_RUN_BUSY', state: 'lock-busy-not-started' });
  assert.deepEqual((await monitorFake({ root: await temp(t), reader: busy.reader, now })).active, []);
  for (const options of [{ scheduled: false }, { scheduled: false, historicalReplay: true }]) {
    const manual = fixture(); putReceipt(manual, 'start', startReceipt(options)); assert.deepEqual((await monitorFake({ root: await temp(t), reader: manual.reader, now })).active, []);
  }
});
test('orphan persists across later publisher success, new monitor process, and midnight; no recovered or duplicate incident', async t => {
  const f = await filesystem(t); const root = await temp(t); await diskReceipt(f, 'start', startReceipt());
  const first = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:40') }); assert.deepEqual(first.events, ['attempt-unfinished']); const id = first.delivery[0].eventId;
  // Subsequent success has a DIFFERENT attempt ID; latest cannot finish OTHER.
  const later = startReceipt({ id: THIRD, startedAt: '2026-10-22T20:45:00.000+08:00' });
  await diskReceipt(f, 'start', later); const report = publishedReport(f, release('2026-10-22'));
  await diskReceipt(f, 'finish', finishReceipt(later, report, '2026-10-22T20:50:00.000+08:00'));
  Object.assign(f.status, { lastSuccessAt: '2026-10-22T20:50:00+08:00', nextExpectedAt: '2026-10-23T19:30:00+08:00' });
  await writeFile(join(f.root, 'site/status.json'), pack(f.status)); await writeFile(join(f.root, 'runs/latest.json'), pack({ ...report, attemptId: THIRD }));
  const next = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '21:00') }); assert.deepEqual(next.active, ['attempt-unfinished']); assert.deepEqual(next.events, []); assert.deepEqual(next.delivery, []);
  const midnight = await monitorFake({ root, reader: f.reader, now: at('2026-10-23', '00:10') }); assert.equal(midnight.events.includes('recovered'), false);
  const saved = await journal(root); assert.equal(saved.outbox.filter(e => e.type === 'attempt-unfinished').length, 1); assert.equal(saved.outbox.find(e => e.type === 'attempt-unfinished').id, id);
});
test('late matching finish may clear active but never erase original accident or change event ID', async t => {
  const f = fixture(); const root = await temp(t); const s = startReceipt(); putReceipt(f, 'start', s);
  await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:40') }); const id = (await journal(root)).outbox[0].id;
  putReceipt(f, 'finish', finishReceipt(s, publishedReport(f, release('2026-10-22')), '2026-10-22T20:50:00.000+08:00')); f.status.lastSuccessAt = '2026-10-22T20:50:00+08:00';
  const report = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '21:00') }); assert.deepEqual(report.active, []); assert.ok(report.events.includes('recovered'));
  assert.equal((await journal(root)).outbox.find(e => e.type === 'attempt-unfinished').id, id);
});
test('two abandoned attempts have two persistent identities; invalid release snapshot cannot hide valid orphan', async t => {
  const f = fixture(); const root = await temp(t); putReceipt(f, 'start', startReceipt()); putReceipt(f, 'start', startReceipt({ id: THIRD })); f.data.delete('run');
  const result = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:40') }); assert.deepEqual(result.active, ['reader-unavailable', 'attempt-unfinished']);
  const saved = await journal(root); const events = saved.outbox.filter(e => e.type === 'attempt-unfinished'); assert.equal(events.length, 2); assert.notEqual(events[0].id, events[1].id);
  assert.deepEqual(events.map(e => e.attemptId).sort(), [OTHER, THIRD].sort()); assert.ok(events.every(e => e.state === 'mock-sent'));
});
test('attempt shape/date/identity/path mismatches and unpaired finish fail closed', async () => {
  for (const change of [
    s => { s.schema = 'invented'; }, s => { s.attemptId = THIRD; }, s => { s.runDate = '2026-02-30'; }, s => { s.evaluationDate = '../secret'; }, s => { s.startedAt = '2026-02-30T20:00:00Z'; },
    s => { s.startedAt = '2027-10-22T20:00:00Z'; }, s => { s.scheduled = 'true'; }, s => { delete s.historicalReplay; }, s => { s.preview = false; }
  ]) { const f = fixture(); const s = startReceipt(); const name = putReceipt(f, 'start', s); change(s); f.data.set('attempt ' + name, s); await assert.rejects(readAttemptLifecycle(f.reader, { now: at('2026-10-22', '20:40') })); }
  for (const change of [
    (s, e) => { e.startedAt = '2026-10-22T19:59:00.000+08:00'; }, (s, e) => { e.finishedAt = '2026-10-22T19:59:00.000+08:00'; },
    (s, e) => { e.report.attemptId = THIRD; }, (s, e) => { e.report.runDate = '2026-10-21'; e.report.runDateLabel = '2026-10-21(Wed)'; },
    (s, e) => { e.report.path += '/../' + e.report.releaseId; }, (s, e) => { e.report.path = '/other/site/releases/' + e.report.releaseId; },
    (s, e) => { e.report.staging += '/extra'; }, (s, e) => { e.report.gates = []; }
  ]) { const f = fixture(); const s = startReceipt(); const e = finishReceipt(s, publishedReport(f, release('2026-10-22'))); change(s, e); putReceipt(f, 'start', s); putReceipt(f, 'finish', e); await assert.rejects(readAttemptLifecycle(f.reader, { now: at('2026-10-22', '20:40') })); }
  const f = fixture(); putReceipt(f, 'finish', finishReceipt(startReceipt(), publishedReport(f, release('2026-10-22')))); await assert.rejects(readAttemptLifecycle(f.reader, { now: at('2026-10-22', '20:40') }));
});
test('attempt enumeration is bounded, rejects symlinks/traversal/oversize and detects racing receipts', async t => {
  const f = await filesystem(t); await diskReceipt(f, 'start', startReceipt());
  for (const command of ['attempt ../secret', 'attempt ' + OTHER + '-start.json\n', 'attempt ' + OTHER + '-start.json/extra']) await assert.rejects(f.reader(command));
  const path = join(f.root, 'runs/attempts', OTHER + '-start.json'); const moved = join(f.root, 'moved-start'); await rename(path, moved); await symlink(moved, path);
  await assert.rejects(readAttemptLifecycle(f.reader, { now: at('2026-10-22', '20:40') })); await rm(path); await rename(moved, path);
  await writeFile(path, ' '.repeat(4097)); await assert.rejects(readAttemptLifecycle(f.reader, { now: at('2026-10-22', '20:40') }));
  const x = fixture(); x.data.get('attempt-files').names = Array(MAX_ATTEMPT_FILES + 1).fill(OTHER + '-start.json'); await assert.rejects(readAttemptLifecycle(x.reader));
  const y = fixture(); putReceipt(y, 'start', startReceipt()); let reads = 0;
  const racing = async cmd => { const bytes = await y.reader(cmd); if (cmd.startsWith('attempt ')) { const s = JSON.parse(bytes); s.startedAt = ++reads === 1 ? '2026-10-22T20:00:00.123+08:00' : '2026-10-22T20:00:00.124+08:00'; return pack(s); } return bytes; };
  await assert.rejects(readAttemptLifecycle(racing, { now: at('2026-10-22', '20:40') }), /RACING/);
});
// B3 pair: complete, SHA-valid candidate is not evidence of activation.
test('complete full candidate killed before switchCurrent cannot satisfy missing-full; previous real full survives', async t => {
  const candidate = release('2026-10-22'); const previous = release('2026-10-21'); const early = release('2026-10-22', 'critical-early', '1510');
  const f = await filesystem(t, [candidate, previous, early]); const root = await temp(t); await diskReceipt(f, 'start', startReceipt({ startedAt: '2026-10-22T18:30:00.000+08:00' }));
  const snapshot = await readLocalSnapshot(f.reader, { now: at() }); assert.equal(snapshot.full.manifest.releaseId, previous.id); assert.ok(productionConditions(snapshot, at()).includes('missing-full'));
  assert.equal(productionConditions(snapshot, at()).includes('stale-full'), false);
  const report = await monitorFake({ root, reader: f.reader, now: at() }); assert.ok(report.active.includes('missing-full')); assert.ok(report.active.includes('attempt-unfinished')); assert.equal(report.active.includes('reader-unavailable'), false);
  // Same bytes, now actually switched and status bound to new current.
  await replaceCurrent(f.root, 'releases/' + candidate.id); Object.assign(f.status, { activeReleaseId: candidate.id, previousReleaseId: early.id }); await writeFile(join(f.root, 'site/status.json'), pack(f.status));
  assert.equal(productionConditions(await readLocalSnapshot(f.reader, { now: at() }), at()).includes('missing-full'), false);
});
test('unactivated sole full candidate cannot suppress stale-full either; latest LOCAL_PUBLISHED alone is insufficient', async () => {
  const candidate = release('2026-10-22'); const early = release('2026-10-22', 'critical-early', '1510'); const f = fixture([candidate, early]); f.status.previousReleaseId = null;
  f.data.set('run', publishedReport(f, candidate)); const snapshot = await readLocalSnapshot(f.reader, { now: at() }); assert.equal(snapshot.full, null);
  assert.deepEqual(productionConditions(snapshot, at()), ['missing-full', 'stale-full']);
});
test('historical full activation receipt survives multiple early switches, skip and weekend; preview is not activation', async t => {
  const full = release('2026-10-22'); const early1 = release('2026-10-22', 'critical-early', '2000'); const early2 = release('2026-10-22', 'critical-early', '2240'); const now = at('2026-10-24', '20:00');
  const f = await filesystem(t, [full, early1, early2], now); const s = startReceipt({ runDate: '2026-10-22', startedAt: '2026-10-22T18:30:00.000+08:00' }); const r = publishedReport(f, full);
  await diskReceipt(f, 'start', s); await diskReceipt(f, 'finish', finishReceipt(s, r, '2026-10-22T18:50:00.000+08:00'));
  const skip = { status: 'NO_EARLY_SESSION', attemptId: THIRD, date: '2026-10-23', dateLabel: '2026-10-23(Fri)', finmindCalls: 0, finmind: stats() }; await writeFile(join(f.root, 'runs/latest.json'), pack(skip));
  const snapshot = await readLocalSnapshot(f.reader, { now }); assert.equal(snapshot.full.manifest.releaseId, full.id); assert.equal(productionConditions(snapshot, now).includes('stale-full'), false);
  assert.equal(snapshot.latest.releaseId, early2.id); assert.equal(snapshot.status.previousReleaseId, early1.id); assert.deepEqual(productionConditions(snapshot, now), []);
  const e = finishReceipt(s, { ...r, status: 'PREVIEW_GATES_PASS_NOT_PUBLISHED' }, '2026-10-22T18:50:00.000+08:00'); await diskReceipt(f, 'finish', e);
  const preview = await readLocalSnapshot(f.reader, { now }); assert.equal(preview.full, null); assert.ok(productionConditions(preview, now).includes('stale-full'));
});
test('delayed safe text explicitly labels event-time schedule, never promises future relative to delivery', () => {
  const now = at('2026-10-24', '10:00'); const text = safeText('attempt-unfinished', now, nextSchedule(now)); assert.match(text, /事件建立時的下一次排程/); assert.match(text, /2026-10-26\(Mon\)/);
});

// R2-B2: completed STOP is a durable failure, independent of mutable status.
// These fixtures intentionally have NO invented preview flag on start or STOP.
function stopReport(f, { inner = true, reasonCode = 'IMAP_PUBLISH_BUSY', id = OTHER } = {}) {
  const base = { status: 'STOP', reasonCode, attemptId: id, finmind: stats() };
  return inner ? { ...base, historicalReplay: false, scope: 'full', endpoints: null, runDate: '2026-10-22', runDateLabel: '2026-10-22(Thu)', date: '2026-10-22', dateLabel: '2026-10-22(Thu)', finmindCalls: 0, cacheComplete: true } : base;
}
test('inner STOP with healthy old status/current and matching latest notifies failure, never orphan', async t => {
  const f = await filesystem(t); const root = await temp(t); const s = startReceipt(); const stop = finishReceipt(s, stopReport(f));
  const before = await readFile(join(f.root, 'site/status.json'));
  await diskReceipt(f, 'start', s); await diskReceipt(f, 'finish', stop); await writeFile(join(f.root, 'runs/latest.json'), pack(stop.report));
  const now = at('2026-10-22', '20:40'); const lifecycle = await readAttemptLifecycle(f.reader, { now });
  assert.deepEqual(lifecycle.unfinished, []);
  assert.deepEqual(lifecycle.failed, [{ attemptId: OTHER, startedAt: s.startedAt, finishedAt: stop.finishedAt, reasonCode: 'IMAP_PUBLISH_BUSY' }]);
  assert.deepEqual(productionConditions(await readLocalSnapshot(f.reader, { now }), now), []);
  const result = await monitorFake({ root, reader: f.reader, now });
  assert.deepEqual(result.active, []); assert.deepEqual(result.events, ['single-failure']); assert.equal(result.delivery.length, 1); assert.equal(result.delivery[0].status, 'mock-sent');
  const event = (await journal(root)).outbox[0]; assert.equal(event.type, 'single-failure'); assert.equal(event.attemptId, OTHER); assert.equal(event.startedAt, s.startedAt); assert.equal(event.finishedAt, stop.finishedAt);
  assert.match(event.text, /安全原因：發布程序忙碌/); assert.match(event.text, /2026-10-22\(Thu\)/); assert.match(event.text, /事件建立時的下一次排程：2026-10-22\(Thu\) 22:40/);
  assert.match(event.text, /停止 reasonCode：IMAP_PUBLISH_BUSY/);
  assert.doesNotMatch(event.text, /\/var|\/tmp|token|Bearer|G-DATA|SIGKILL|未把失敗資料發布/);
  const next = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:50') }); assert.deepEqual(next.active, []); assert.deepEqual(next.events, []); assert.deepEqual(next.delivery, []);
  assert.equal((await journal(root)).outbox.length, 1); assert.ok(before.equals(await readFile(join(f.root, 'site/status.json'))));
});
test('STOP then another successful attempt before first poll cannot hide original failure receipt', async t => {
  const f = await filesystem(t); const root = await temp(t); const s = startReceipt();
  await diskReceipt(f, 'start', s); await diskReceipt(f, 'finish', finishReceipt(s, stopReport(f)));
  const later = startReceipt({ id: THIRD, startedAt: '2026-10-22T20:25:00.000+08:00' }); const success = finishReceipt(later, publishedReport(f, release('2026-10-22')), '2026-10-22T20:30:00.000+08:00');
  await diskReceipt(f, 'start', later); await diskReceipt(f, 'finish', success);
  Object.assign(f.status, { status: 'normal', reasonCode: 'OK', consecutiveFailures: 0, lastSuccessAt: success.finishedAt, lastAttemptAt: success.finishedAt, nextExpectedAt: '2026-10-23T19:30:00+08:00' });
  await writeFile(join(f.root, 'site/status.json'), pack(f.status)); await writeFile(join(f.root, 'runs/latest.json'), pack(success.report));
  const result = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:40') });
  assert.deepEqual(result.active, []); assert.deepEqual(result.events, ['single-failure']); assert.equal(result.delivery.length, 1);
  const event = (await journal(root)).outbox[0]; assert.equal(event.attemptId, OTHER); assert.notEqual(event.attemptId, success.report.attemptId);
  const next = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '21:00') }); assert.deepEqual(next.active, []); assert.deepEqual(next.events, []); assert.deepEqual(next.delivery, []); assert.equal((await journal(root)).outbox[0].id, event.id);
});
test('outer and inner STOP retain two original IDs despite corrupt release snapshots; reasons are whitelist only', async t => {
  for (const target of ['status', 'latest', 'run', 'packet']) {
    const f = fixture(); const root = await temp(t);
    for (const [id, inner, reasonCode] of [[OTHER, false, 'UNRECOGNIZED_PRIVATE_CANARY'], [THIRD, true, 'G-DATA-03']]) {
      const s = startReceipt({ id }); const report = { ...stopReport(f, { inner, reasonCode, id }), message: '/private/token Bearer DO_NOT_LEAK', path: '/private/token', error: 'DO_NOT_LEAK' };
      putReceipt(f, 'start', s); putReceipt(f, 'finish', finishReceipt(s, report));
    }
    if (target === 'packet') f.data.set('packet ' + f.latest.releaseId, Buffer.from('{}')); else f.data.set(target, Buffer.from('{broken'));
    const now = at('2026-10-22', '20:40'); const lifecycle = await readAttemptLifecycle(f.reader, { now }); assert.equal(lifecycle.failed.length, 2); assert.deepEqual(lifecycle.unfinished, []);
    const result = await monitorFake({ root, reader: f.reader, now }); assert.deepEqual(result.active, ['reader-unavailable']); assert.equal(result.events.filter(e => e === 'single-failure').length, 2); assert.equal(result.events.includes('attempt-unfinished'), false);
    const saved = await journal(root); const failures = saved.outbox.filter(e => e.attemptId); assert.equal(failures.length, 2); assert.notEqual(failures[0].id, failures[1].id); assert.deepEqual(failures.map(e => e.attemptId).sort(), [OTHER, THIRD]);
    assert.ok(failures.every(e => e.state === 'mock-sent')); assert.match(failures.find(e => e.attemptId === OTHER).text, /原始錯誤不外傳/); assert.match(failures.find(e => e.attemptId === THIRD).text, /資料完整性或市場身分/);
    assert.match(failures.find(e => e.attemptId === THIRD).text, /停止 reasonCode：G-DATA-03/);
    assert.doesNotMatch(JSON.stringify(saved), /UNRECOGNIZED_PRIVATE_CANARY|DO_NOT_LEAK|Bearer|\/private/);
    const next = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:50') }); assert.deepEqual(next.events, []); assert.deepEqual(next.delivery, []); assert.deepEqual((await journal(root)).outbox.filter(e => e.attemptId).map(e => e.id), failures.map(e => e.id));
  }
});
test('bound stopped status and terminal STOP produce one per-attempt failure ID, not a second aggregate ID', async t => {
  const f = fail(fixture()); const root = await temp(t); const s = startReceipt(); const finish = finishReceipt(s, stopReport(f)); putReceipt(f, 'start', s); putReceipt(f, 'finish', finish); f.data.set('run', finish.report);
  const first = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:40') }); assert.deepEqual(first.active, ['single-failure']); assert.deepEqual(first.events, ['single-failure']); assert.equal((await journal(root)).outbox.length, 1); assert.equal((await journal(root)).outbox[0].attemptId, OTHER);
  const next = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:50') }); assert.deepEqual(next.events, []); assert.deepEqual(next.delivery, []);
});
test('terminal STOP rate-limit survives later success, midnight and a new process using original ID/text/schedule', async t => {
  const f = await filesystem(t); const root = await temp(t); const s = startReceipt({ startedAt: '2026-10-22T23:00:00.000+08:00' });
  const finish = finishReceipt(s, stopReport(f), '2026-10-22T23:20:00.000+08:00'); await diskReceipt(f, 'start', s); await diskReceipt(f, 'finish', finish);
  Object.assign(f.status, { nextExpectedAt: '2026-10-23T19:30:00+08:00' }); await writeFile(join(f.root, 'site/status.json'), pack(f.status));
  const first = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '23:50'), sender: async () => ({ status: 'rate_limited', retry_after_seconds: 1200 }) }); assert.deepEqual(first.active, []); assert.deepEqual(first.events, ['single-failure']); assert.equal(first.notificationPending, true);
  assert.deepEqual(first.nextSchedule, { at: '2026-10-23T18:30:00+08:00', dateLabel: '2026-10-23(Fri)', time: '18:30', scope: 'full', tradeDate: '2026-10-22' });
  const original = (await journal(root)).outbox[0]; assert.equal(first.delivery[0].eventId, original.id); assert.equal(original.attemptId, OTHER); assert.match(original.text, /事件建立時的下一次排程：2026-10-23\(Fri\) 18:30（台北），完整版，資料日 2026-10-22\(Thu\)/);
  const later = startReceipt({ id: THIRD, startedAt: '2026-10-22T23:51:00.000+08:00' }); const success = finishReceipt(later, publishedReport(f, release('2026-10-22')), '2026-10-22T23:55:00.000+08:00'); await diskReceipt(f, 'start', later); await diskReceipt(f, 'finish', success);
  Object.assign(f.status, { lastSuccessAt: success.finishedAt, lastAttemptAt: success.finishedAt }); await writeFile(join(f.root, 'site/status.json'), pack(f.status)); await writeFile(join(f.root, 'runs/latest.json'), pack(success.report));
  const quota = { ...f.data.get('quota'), checkedAt: '2026-10-23T00:00:00+08:00' }; await writeFile(join(f.root, 'state/finmind-quota.json'), pack(quota));
  const early = await monitorFake({ root, reader: f.reader, now: at('2026-10-23', '00:00') }); assert.deepEqual(early.active, []); assert.deepEqual(early.events, []); assert.deepEqual(early.delivery, []); assert.equal(early.notificationPending, true);
  const entry = new URL('./production-monitor.mjs', import.meta.url).href;
  const code = `import {productionMonitor,createLocalReader} from ${JSON.stringify(entry)}; const [root,source]=process.argv.slice(1); console.log(JSON.stringify(await productionMonitor({root,reader:createLocalReader({root:source}),mode:'mock',now:new Date('2026-10-23T00:10:00+08:00')})));`;
  const child = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code, root, f.root], { encoding: 'utf8' }));
  assert.deepEqual(child.active, []); assert.deepEqual(child.events, []); assert.equal(child.delivery.length, 1); assert.equal(child.delivery[0].eventId, original.id); assert.equal(child.delivery[0].status, 'mock-sent');
  const saved = await journal(root); assert.equal(saved.outbox.length, 1); assert.equal(saved.outbox[0].id, original.id); assert.equal(saved.outbox[0].text, original.text); assert.equal(saved.outbox[0].createdAt, original.createdAt); assert.equal(saved.outbox[0].attempts, 2);
  const next = await monitorFake({ root, reader: f.reader, now: at('2026-10-23', '00:20') }); assert.deepEqual(next.active, []); assert.deepEqual(next.events, []); assert.deepEqual(next.delivery, []);
});
test('late STOP enriches legacy orphan only: sent/mock-sent/uncertain never resend; rate/BUSY reuse original ID', async t => {
  for (const kind of ['sent', 'mock-sent', 'unconfirmed', 'dispatching', 'rate_limited', 'retry', 'mock-to-disabled']) {
    const f = fixture(); const root = await temp(t); const s = startReceipt(); putReceipt(f, 'start', s);
    await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '20:40') });
    // Synthetic legacy v1 journal, with NO terminal fields. This is not a live
    // transport receipt. Also covers crash and mock -> non-mock boundaries.
    const legacy = await journal(root); const original = structuredClone(legacy.outbox[0]); legacy.outbox[0].state = ['mock-to-disabled', 'mock-sent'].includes(kind) ? 'mock-sent' : kind;
    await writeFile(join(root, 'outbox.json'), pack(legacy));
    const finish = finishReceipt(s, stopReport(f), '2026-10-22T20:45:00.000+08:00'); putReceipt(f, 'finish', finish); f.data.set('run', finish.report);
    let sends = 0; const options = { root, reader: f.reader, now: at('2026-10-22', '20:50') };
    const result = kind === 'mock-to-disabled' ? await productionMonitor(options) : await monitorFake({ ...options, sender: async event => { sends++; assert.equal(event.id, original.id); assert.equal(event.text, original.text); return accepted(event); } });
    assert.deepEqual(result.active, []); assert.deepEqual(result.events, []); const retryable = ['rate_limited', 'retry'].includes(kind); assert.equal(sends, retryable ? 1 : 0); assert.equal(result.delivery.length, retryable ? 1 : 0);
    const saved = await journal(root); assert.equal(saved.outbox.length, 1); const event = saved.outbox[0]; assert.equal(event.id, original.id); assert.equal(event.type, 'attempt-unfinished'); assert.equal(event.text, original.text); assert.equal(event.createdAt, original.createdAt); assert.equal(event.finishedAt, finish.finishedAt); assert.match(event.failureReason, /發布程序忙碌/);
    if (['unconfirmed', 'dispatching', 'mock-to-disabled'].includes(kind)) assert.equal(event.state, 'unconfirmed');
    const next = await monitorFake({ root, reader: f.reader, now: at('2026-10-22', '21:00') }); assert.deepEqual(next.active, []); assert.deepEqual(next.events, []); assert.deepEqual(next.delivery, []); assert.equal((await journal(root)).outbox.length, 1);
  }
});
test('manual/historical STOP excluded; failed scheduled-preview indistinguishable and conservatively included; unknown is not success', async t => {
  const now = at('2026-10-22', '20:40');
  for (const options of [{ scheduled: false }, { scheduled: false, historicalReplay: true }, { scheduled: true, historicalReplay: true }]) {
    for (const inner of [false, true]) {
      const f = fixture(); const root = await temp(t); const s = startReceipt(options); const report = stopReport(f, { inner }); if (inner) report.historicalReplay = s.historicalReplay;
      putReceipt(f, 'start', s); putReceipt(f, 'finish', finishReceipt(s, report));
      const lifecycle = await readAttemptLifecycle(f.reader, { now }); assert.deepEqual(lifecycle.failed, []); assert.deepEqual(lifecycle.unfinished, []);
      const result = await monitorFake({ root, reader: f.reader, now }); assert.deepEqual(result.active, []); assert.deepEqual(result.events, []); assert.deepEqual(result.delivery, []);
    }
  }
  // Identical producer bytes for scheduled live failure and scheduled preview
  // failure: no fake preview field. Both must conservatively notify STOP.
  const f = fixture(); const s = startReceipt(); const report = stopReport(f); assert.equal(Object.hasOwn(s, 'preview'), false); assert.equal(Object.hasOwn(report, 'preview'), false);
  putReceipt(f, 'start', s); putReceipt(f, 'finish', finishReceipt(s, report));
  assert.deepEqual((await monitorFake({ root: await temp(t), reader: f.reader, now })).events, ['single-failure']);
  for (const status of ['UNKNOWN', 'SUCCESS', '']) {
    const x = fixture(); putReceipt(x, 'start', s); putReceipt(x, 'finish', finishReceipt(s, { ...report, status })); await assert.rejects(readAttemptLifecycle(x.reader, { now }));
    const result = await monitorFake({ root: await temp(t), reader: x.reader, now }); assert.deepEqual(result.active, ['reader-unavailable']); assert.deepEqual(result.events, ['reader-unavailable']);
  }
});
test('retention may remove old served release while keeping legitimate success finish; current and full remain healthy', async t => {
  const retired = release('2026-10-21'); const full = release('2026-10-22'); const early = release('2026-10-22', 'critical-early', '2000');
  const f = await filesystem(t, [retired, full, early]); const root = await temp(t); const now = at('2026-10-22', '20:40');
  const s = startReceipt({ runDate: '2026-10-21', evaluationDate: '2026-10-21', startedAt: '2026-10-21T18:30:00.000+08:00' });
  const report = { ...publishedReport(f, retired), runDate: '2026-10-21', runDateLabel: '2026-10-21(Wed)' }; const finish = finishReceipt(s, report, '2026-10-21T18:50:00.000+08:00');
  await diskReceipt(f, 'start', s); await diskReceipt(f, 'finish', finish);
  // Model retainRecentReleases effect, without importing/running the writer.
  const receiptBefore = await readFile(join(f.root, 'runs/attempts', OTHER + '-finish.json')); const manifestBefore = await readFile(join(f.root, 'manifests', retired.id + '.json'));
  await rm(join(f.root, 'site/releases', retired.id), { recursive: true });
  await assert.rejects(readFile(join(f.root, 'site/releases', retired.id, 'packet.json')), { code: 'ENOENT' });
  const lifecycle = await readAttemptLifecycle(f.reader, { now }); assert.equal(lifecycle.published.some(r => r.releaseId === retired.id), true); assert.deepEqual(lifecycle.failed, []);
  const snapshot = await readLocalSnapshot(f.reader, { now }); assert.equal(snapshot.latest.releaseId, early.id); assert.equal(snapshot.full.manifest.releaseId, full.id); assert.deepEqual(productionConditions(snapshot, now), []);
  const result = await monitorFake({ root, reader: f.reader, now }); assert.deepEqual(result.active, []); assert.deepEqual(result.events, []); assert.deepEqual(result.delivery, []);
  assert.ok(receiptBefore.equals(await readFile(join(f.root, 'runs/attempts', OTHER + '-finish.json')))); assert.ok(manifestBefore.equals(await readFile(join(f.root, 'manifests', retired.id + '.json'))));
});

test('actualCalls uses publisher policy including lifecycle receipts; bad caps fail closed', async () => {
  const { DAILY_LIMIT: publisherLimit } = await import('../../lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs');
  assert.equal(DAILY_LIMIT, publisherLimit);
  for (const calls of [20, 21, 39, 40]) {
    const f = fixture(); f.data.get('run').finmind.actualCalls = calls; f.data.get('run').finmindCalls = calls;
    assert.equal((await readLocalSnapshot(f.reader, { now: at() })).run.finmind.actualCalls, calls);
  }
  for (const calls of [41, -1, 1.5, Infinity, NaN]) {
    const f = fixture(); f.data.get('run').finmind.actualCalls = calls; f.data.get('run').finmindCalls = calls;
    await assert.rejects(readLocalSnapshot(f.reader, { now: at() }), /INVALID/);
  }
  for (const limit of [20, 41, null]) { const f = fixture(); f.data.get('calls').limit = limit; await assert.rejects(readLocalSnapshot(f.reader, { now: at() }), /INVALID/); }
  const f = fixture(); f.data.get('calls').calls = 41; await assert.rejects(readLocalSnapshot(f.reader, { now: at() }), /INVALID/);
});
