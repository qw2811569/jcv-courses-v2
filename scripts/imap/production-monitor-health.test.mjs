import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, mkdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coreFixture } from '../../lecture/新手投資講座/industry-map/test/core-fixtures.mjs';
import { assemble } from '../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { sha256, weekdayLabel, GateError } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { stopDetail } from '../../lecture/新手投資講座/industry-map/pipeline/stop-detail.mjs';
import { productionMonitor, createLocalReader, DAILY_LIMIT } from './production-monitor.mjs';

// Synthetic receipt chronology, real producer shapes; never formal run evidence.
const now = new Date('2026-11-14T21:00:00+08:00');
const stats = { actualCalls: 0, cacheHits: 0, quota: null };
const id = n => `${String(n).padStart(8, '0')}-2222-4333-8444-555555555555`;
const pack = v => Buffer.from(JSON.stringify(v));
const accepted = async e => ({ status: 'sent', event_key: sha256(e.id), semantics: 'transport_accepted_not_read' });
const monitor = options => productionMonitor({ mode: 'mock', sender: accepted, now, ...options });
async function temp(t) { const root = await mkdtemp(join(tmpdir(), 'jc53-')); t.after(() => rm(root, { recursive: true, force: true })); return root; }
const journal = async root => JSON.parse(await readFile(join(root, 'outbox.json'), 'utf8'));
function fixture(date = '2026-10-30', checked = now) {
  const packet = structuredClone(assemble(coreFixture(date)).packet.packet);
  const releaseId = date.replaceAll('-', '') + '-2000-abcdef01'; packet.releaseId = releaseId;
  const bytes = pack(packet); const info = { bytes: bytes.length, sha256: sha256(bytes) };
  const pub = { schema: 'imap.public-release/v1', releaseId, scope: 'full', marketTradeDate: date, files: { 'packet.json': info } };
  const internal = { ...pub, schema: 'imap.internal-release/v1', files: { ...pub.files, 'release.json': { bytes: pack(pub).length, sha256: sha256(pack(pub)) } } };
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(checked);
  const status = { schema: 'imap.status/v1', scope: 'full', activeReleaseId: releaseId, previousReleaseId: null, earlyConfirmed: false, earlyMismatch: false, notificationPending: false, status: 'normal', reasonCode: 'OK', consecutiveFailures: 0, lastFailure: null, lastSuccessAt: checked.toISOString(), lastAttemptAt: checked.toISOString(), nextExpectedAt: new Date(+checked + 86400000).toISOString() };
  const data = new Map(Object.entries({ latest: { releaseId, statusReleaseId: releaseId, marketTradeDate: date, packetSha256: info.sha256, packetBytes: info.bytes, internalManifestSha256: sha256(pack(internal)), publicManifestSha256: sha256(pack(pub)) }, status, 'release-ids': { ids: [releaseId] }, 'attempt-files': { names: [] }, calls: { date: today, calls: 0, limit: DAILY_LIMIT }, quota: { used: 0, limit: 6000, remaining: 6000, reserve: 100, checkedAt: checked.toISOString() }, run: { status: 'STOP', attemptId: id(1), reasonCode: 'G-DATA-03', finmind: stats } }));
  data.set('packet ' + releaseId, bytes); data.set('release ' + releaseId, pub); data.set('manifest ' + releaseId, internal);
  const reader = async cmd => { assert.ok(data.has(cmd), 'only offline allowlisted fixture reads'); const v = data.get(cmd); return Buffer.isBuffer(v) ? v : pack(v); };
  return { data, reader, status };
}
function stop(f, n, reasonCode = 'G-DATA-03', extra = {},
  startedAt = new Date(Date.parse('2026-10-31T10:00:00+08:00') + (n - 1) * 4 * 3600000).toISOString()) {
  const start = { schema: 'imap.attempt/v1', attemptId: id(n), startedAt, state: 'started', runDate: null, evaluationDate: null, scheduled: true, historicalReplay: false };
  const finish = { schema: 'imap.attempt/v1', attemptId: id(n), startedAt, state: 'finished', finishedAt: new Date(Date.parse(startedAt) + 15000).toISOString(), report: { status: 'STOP', attemptId: id(n), reasonCode, finmind: stats, ...extra } };
  for (const [phase, value] of [['start', start], ['finish', finish]]) { const name = id(n) + '-' + phase + '.json'; f.data.get('attempt-files').names.push(name); f.data.set('attempt ' + name, value); }
  f.data.set('run', finish.report); return { start, finish };
}
function publication(f, date, completed, n = 100) {
  const healthy = fixture(date, new Date(completed));
  for (const [cmd, value] of healthy.data) if (cmd !== 'attempt-files') f.data.set(cmd, value);
  const releaseId = healthy.status.activeReleaseId, startedAt = new Date(Date.parse(completed) - 60000).toISOString();
  const start = { schema: 'imap.attempt/v1', attemptId: id(n), startedAt, state: 'started', runDate: null, evaluationDate: date, scheduled: true, historicalReplay: false };
  const report = { status: 'LOCAL_PUBLISHED', attemptId: id(n), releaseId, scope: 'full', runDate: date, runDateLabel: weekdayLabel(date), date, dateLabel: weekdayLabel(date), historicalReplay: false, cacheComplete: true, finmindCalls: 0, finmind: stats, path: '/fixture/site/releases/' + releaseId, staging: '/fixture/staging/' + releaseId + '-' + id(n), gates: ['G-PUB-01'] };
  for (const [phase, receipt] of [['start', start], ['finish', { schema: 'imap.attempt/v1', attemptId: id(n), startedAt, state: 'finished', finishedAt: completed, report }]]) {
    const name = id(n) + '-' + phase + '.json'; f.data.get('attempt-files').names.push(name); f.data.set('attempt ' + name, receipt);
  }
  f.data.set('release-path ' + releaseId, { path: report.path }); f.data.set('run', report); healthy.status.lastSuccessAt = completed;
  return healthy.status;
}
function manualFailureThenPreview(f, published) {
  stop(f, 2, 'G-DATA-03', {}, '2026-11-20T19:00:00+08:00').start.scheduled = false;
  const preview = stop(f, 3, 'G-DATA-03', {}, '2026-11-20T19:05:00+08:00');
  preview.start.scheduled = false;
  preview.finish.report = { ...published, status: 'PREVIEW_GATES_PASS_NOT_PUBLISHED', attemptId: id(3) };
  f.data.set('run', preview.finish.report);
}
test('JC-53: 73 STOP (54/14/5) produce one incident; repeated polls/restart do not flood', async t => {
  const root = await temp(t); const f = fixture();
  const reasons = [...Array(54).fill('G-DATA-03'), ...Array(14).fill('G-CAL-01'), ...Array(5).fill('IMAP_EARLY_NOT_AVAILABLE_EMPTY')];
  reasons.forEach((r, i) => stop(f, i + 1, r));
  const first = await monitor({ root, reader: f.reader });
  t.diagnostic(JSON.stringify({ synthetic: true, stops: 73, reasons: { 'G-DATA-03': 54, 'G-CAL-01': 14, IMAP_EARLY_NOT_AVAILABLE_EMPTY: 5 }, events: first.events.length, deliveries: first.delivery.length }));
  assert.deepEqual(first.events, ['consecutive-stops']); assert.equal(first.delivery.length, 1);
  const state = await journal(root); const text = state.outbox[0].text;
  assert.deepEqual(state.outbox[0].stopObservation.attemptIds, reasons.map((_, i) => id(i + 1)));
  t.diagnostic(text);
  assert.match(text, /2026-10-31/); assert.match(text, /IMAP_EARLY_NOT_AVAILABLE_EMPTY/); assert.match(text, /2026-10-30/); assert.match(text, /73/); assert.match(text, /未記錄/);
  for (const offset of [10, 20, 1440]) { const checked = new Date(+now + offset * 60000); f.data.get('quota').checkedAt = checked.toISOString(); const repeat = await monitor({ root, reader: f.reader, now: checked }); assert.deepEqual(repeat.events, []); assert.deepEqual(repeat.delivery, []); }
  assert.equal((await journal(root)).outbox[0].id, state.outbox[0].id);
});
test('JC-53: ongoing mixed reasons stay one incident; actual later publication recovers once', async t => {
  const root = await temp(t); const f = fixture(); for (let n = 1; n <= 3; n++) stop(f, n);
  await monitor({ root, reader: f.reader }); stop(f, 4, 'G-CAL-01');
  assert.deepEqual((await monitor({ root, reader: f.reader })).events, []);
  const healthy = fixture('2026-11-13');
  // Retain all original STOP receipts. A real successful terminal and a verified
  // current release, rather than deleting history, must break the streak.
  for (const [cmd, value] of healthy.data) if (cmd !== 'attempt-files') f.data.set(cmd, value);
  const releaseId = healthy.status.activeReleaseId;
  const startedAt = '2026-11-14T20:59:00+08:00', finishedAt = '2026-11-14T21:00:30+08:00';
  const start = { schema: 'imap.attempt/v1', attemptId: id(100), startedAt, state: 'started', runDate: '2026-11-14', evaluationDate: '2026-11-13', scheduled: true, historicalReplay: false };
  const report = { status: 'LOCAL_PUBLISHED', attemptId: id(100), releaseId, scope: 'full', runDate: '2026-11-14', runDateLabel: weekdayLabel('2026-11-14'), date: '2026-11-13', dateLabel: weekdayLabel('2026-11-13'), historicalReplay: false, cacheComplete: true, finmindCalls: 0, finmind: stats, path: '/fixture/site/releases/' + releaseId, staging: '/fixture/staging/' + releaseId + '-' + id(100), gates: ['G-PUB-01'] };
  for (const [phase, receipt] of [['start', start], ['finish', { schema: 'imap.attempt/v1', attemptId: id(100), startedAt, state: 'finished', finishedAt, report }]]) {
    const name = id(100) + '-' + phase + '.json'; f.data.get('attempt-files').names.push(name); f.data.set('attempt ' + name, receipt);
  }
  f.data.set('release-path ' + releaseId, { path: report.path }); f.data.set('run', report); healthy.status.lastSuccessAt = finishedAt;
  const recovery = await monitor({ root, reader: f.reader, now: new Date(+now + 60000) });
  assert.deepEqual(recovery.events, ['recovered']); assert.match((await journal(root)).outbox.at(-1).text, /2026-11-13/);
  assert.match((await journal(root)).outbox.at(-1).text, /停止 reasonCode：G-CAL-01/);
  assert.deepEqual((await monitor({ root, reader: f.reader, now: new Date(+now + 120000) })).events, []);
});
test('JC-106: Friday three STOPs plus Saturday one extend the original outbox event without sending again', async t => {
  const root = await temp(t);
  const f = fixture('2026-11-20', new Date('2026-11-20T18:00:00+08:00'));
  const sends = [];
  const poll = now => monitor({ root, reader: f.reader, now, sender: async event => {
    sends.push(event.id);
    return accepted(event);
  } });

  for (const [index, time] of ['18:30', '20:00', '22:40'].entries()) {
    stop(f, index + 1, index < 2 ? 'G-CAL-01' : 'G-DATA-05', {}, `2026-11-20T${time}:00+08:00`);
    await poll(new Date(Date.parse(`2026-11-20T${time}:00+08:00`) + 600000));
  }
  const old = await journal(root);
  const [first, second, incident] = old.outbox;
  assert.deepEqual(old.outbox.map(e => e.type), ['single-failure', 'single-failure', 'consecutive-stops']);
  assert.deepEqual([first.attemptId, second.attemptId], [id(1), id(2)]);
  assert.match(incident.text, /連續 STOP：3 次/);
  assert.deepEqual(sends, [first.id, second.id, incident.id]);

  // Simulate an upgrade from the deployed package, with a sent event and its original text.
  delete incident.stopObservation;
  incident.state = 'sent';
  incident.text = incident.text.replace('停止 reasonCode：G-DATA-05', '停止 reasonCode：未記錄');
  const path = join(root, 'outbox.json');
  await writeFile(path, pack(old));

  const startedAt = '2026-11-21T10:00:00+08:00';
  const detail = stopDetail(new GateError('G-DATA-05', 'price limit exception lacks authenticated admission opening'), { step: 'S4' });
  stop(f, 4, 'G-DATA-05', { stopDetail: detail }, startedAt);
  const saturday = new Date('2026-11-21T10:10:00+08:00');
  // Keep this replay about STOPs, independent of quota freshness warnings.
  f.data.get('quota').checkedAt = saturday.toISOString();
  const check = await poll(saturday);
  assert.deepEqual(check.events, []);
  assert.deepEqual(check.delivery, []);
  const after = await journal(root);
  const { stopObservation, ...original } = after.outbox[2];
  assert.deepEqual(original, incident);
  assert.deepEqual(after.outbox.slice(0, 2), [first, second]);
  t.diagnostic(JSON.stringify({ eventIdBefore: incident.id, eventIdAfter: original.id, extraDeliveries: check.delivery.length,
    singleAttempts: [first.attemptId, second.attemptId], stopObservation: stopObservation ?? null }));
  assert.deepEqual(stopObservation, { attemptIds: [id(1), id(2), id(3), id(4)], latestAttemptId: id(4),
    latestStartedAt: startedAt, latestReasonCode: 'G-DATA-05', latestDetailCode: 'D05_PRICE_EXCEPTION_UNAUTHENTICATED' });
  const bytes = await readFile(path);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await poll(saturday), check);
    assert.deepEqual(await readFile(path), bytes);
  }
  const inventory = f.data.get('attempt-files');
  inventory.names = inventory.names.filter(name => !name.startsWith(id(4)));
  await poll(saturday);
  assert.deepEqual((await journal(root)).outbox[2].stopObservation, stopObservation);
  assert.deepEqual(sends, [first.id, second.id, incident.id]);
});
test('JC-106: the verified watchdog reason goes on the deadline alert alone', async t => {
  for (const [priorStops, manualPreview] of [[0, false], [2, false], [2, true]]) {
    const root = await temp(t);
    const f = fixture('2026-11-20');
    const status = publication(f, '2026-11-20', '2026-11-20T18:40:00+08:00');
    Object.assign(status, { status: 'stale', reasonCode: 'IMAP_DEADLINE_MISSED', notificationPending: true,
      nextExpectedAt: '2026-11-20T20:00:00+08:00', watchdogAt: '2026-11-20T20:05:00+08:00' });
    if (priorStops) {
      // The watchdog retains the previous failure while latest may be a skipped session.
      status.consecutiveFailures = priorStops;
      status.lastFailure = { reasonCode: 'G-DATA-03', attemptedAt: '2026-11-20T19:00:00+08:00' };
      if (manualPreview) {
        const published = f.data.get('run');
        const detail = stopDetail(new GateError('G-CAL-01', 'endpoint unavailable; market status unknown'), { step: 'S1' });
        stop(f, 1, 'G-CAL-01', { stopDetail: detail }, '2026-11-20T18:50:00+08:00');
        manualFailureThenPreview(f, published);
      } else {
        f.data.set('run', { status: 'NO_EARLY_SESSION', attemptId: id(101), date: '2026-11-20',
          dateLabel: weekdayLabel('2026-11-20'), finmindCalls: 0, finmind: stats });
      }
    }
    f.data.get('calls').calls = DAILY_LIMIT - 1;
    f.data.get('quota').checkedAt = '2026-11-19T18:40:00+08:00';
    const sends = new Map();
    await monitor({ root, reader: f.reader, now: new Date('2026-11-20T20:10:00+08:00'), sender: async event => {
      sends.set(event.id, event.text);
      return accepted(event);
    } });
    const { outbox } = await journal(root);
    const textByType = new Map(outbox.filter(event => !event.attemptId).map(event => [event.type, sends.get(event.id)]));
    t.diagnostic(JSON.stringify({ consecutiveFailures: priorStops, manualPreview, codes: Object.fromEntries([...textByType].map(
      ([type, text]) => [type, text.split('\n').find(line => line.startsWith('停止 reasonCode'))])) }));
    assert.match(textByType.get('deadline-missed'), /停止 reasonCode：IMAP_DEADLINE_MISSED/);
    for (const type of ['daily-budget-low', 'quota-unverified']) {
      assert.doesNotMatch(textByType.get(type), /IMAP_DEADLINE_MISSED/);
    }
    if (priorStops) {
      for (const type of ['single-failure', 'consecutive-failures']) {
        assert.match(textByType.get(type), /停止 reasonCode：G-DATA-03/);
        assert.match(textByType.get(type), /安全原因：資料完整性或市場身分未通過驗證/);
        assert.match(textByType.get(type), /異常起點：2026-11-20T19:00:00\+08:00/);
        assert.doesNotMatch(textByType.get(type), /IMAP_DEADLINE_MISSED|G-CAL-01|SOURCE_ENDPOINT_UNAVAILABLE/);
      }
    }
    if (manualPreview) {
      const scheduled = outbox.find(event => event.attemptId === id(1));
      assert.match(sends.get(scheduled.id), /停止 reasonCode：G-CAL-01/);
      assert.match(sends.get(scheduled.id), /code：SOURCE_ENDPOINT_UNAVAILABLE/);
    }
  }
});
test('JC-106: a failure counter alert is correct when first queued before the watchdog deadline', async t => {
  const root = await temp(t);
  const f = fixture('2026-11-20');
  const status = publication(f, '2026-11-20', '2026-11-20T18:40:00+08:00');
  const published = f.data.get('run');
  const poll = time => monitor({ root, reader: f.reader, now: new Date(`2026-11-20T${time}:00+08:00`) });
  const detail = stopDetail(new GateError('G-CAL-01', 'endpoint unavailable; market status unknown'), { step: 'S1' });
  stop(f, 1, 'G-CAL-01', { stopDetail: detail }, '2026-11-20T18:50:00+08:00');
  Object.assign(status, { status: 'stopped', reasonCode: 'G-CAL-01', consecutiveFailures: 1,
    lastFailure: { reasonCode: 'G-CAL-01', attemptedAt: '2026-11-20T18:50:00+08:00' },
    lastAttemptAt: '2026-11-20T18:50:00+08:00', nextExpectedAt: '2026-11-20T20:00:00+08:00' });
  assert.deepEqual((await poll('18:55')).events, ['single-failure']);

  manualFailureThenPreview(f, published);
  Object.assign(status, { reasonCode: 'G-DATA-03', consecutiveFailures: 2,
    lastFailure: { reasonCode: 'G-DATA-03', attemptedAt: '2026-11-20T19:00:00+08:00' },
    lastAttemptAt: '2026-11-20T19:00:00+08:00' });
  assert.deepEqual((await poll('19:10')).events, ['consecutive-failures']);
  const { outbox } = await journal(root);
  const scheduled = outbox.find(event => event.attemptId === id(1));
  const counter = outbox.find(event => event.type === 'consecutive-failures');
  t.diagnostic(JSON.stringify({ stoppedBeforeWatchdog: true, counter: counter.text.split('\n').filter(
    line => /^(安|異|停|code：)/.test(line)) }));
  assert.match(counter.text, /停止 reasonCode：G-DATA-03/);
  assert.match(counter.text, /異常起點：2026-11-20T19:00:00\+08:00/);
  assert.doesNotMatch(counter.text, /G-CAL-01|SOURCE_ENDPOINT_UNAVAILABLE/);
  assert.match(scheduled.text, /停止 reasonCode：G-CAL-01/);
  assert.match(scheduled.text, /code：SOURCE_ENDPOINT_UNAVAILABLE/);

  Object.assign(status, { status: 'stale', reasonCode: 'IMAP_DEADLINE_MISSED', notificationPending: true,
    watchdogAt: '2026-11-20T20:05:00+08:00' });
  assert.deepEqual((await poll('20:10')).events, ['deadline-missed']);
  const after = (await journal(root)).outbox;
  assert.deepEqual(after.slice(0, 2), [scheduled, counter]);
  assert.match(after.at(-1).text, /停止 reasonCode：IMAP_DEADLINE_MISSED/);
});
test('JC-53: threshold is three scheduled STOP; manual/replay and successful terminal interrupt it', async t => {
  const root = await temp(t); const f = fixture('2026-11-13');
  stop(f, 1); stop(f, 2);
  assert.ok(!(await monitor({ root, reader: f.reader })).events.includes('consecutive-stops'));
  const third = stop(f, 3); third.start.scheduled = false;
  assert.ok(!(await monitor({ root, reader: f.reader })).events.includes('consecutive-stops'));
  third.start.scheduled = true; third.start.historicalReplay = true;
  assert.ok(!(await monitor({ root, reader: f.reader })).events.includes('consecutive-stops'));
  third.start.historicalReplay = false;
  assert.ok((await monitor({ root, reader: f.reader })).events.includes('consecutive-stops'));
  const fourth = stop(f, 4); fourth.finish.report = { status: 'NO_EARLY_SESSION', attemptId: id(4), date: '2026-10-30', dateLabel: weekdayLabel('2026-10-30'), finmindCalls: 0, finmind: stats };
  stop(f, 5); stop(f, 6);
  assert.ok(!(await monitor({ root, reader: f.reader })).active.includes('consecutive-stops'));
  stop(f, 7);
  assert.equal((await monitor({ root, reader: f.reader })).events.filter(e => e === 'consecutive-stops').length, 1);
});
test('JC-53: >2 trading days current lag alerts; holiday/weekend and before-close do not age it', async t => {
  for (const [date, at, expected] of [
    ['2026-10-22', '2026-10-25T21:00:00+08:00', false], // reviewed 10/23 closure
    ['2026-11-11', '2026-11-15T21:00:00+08:00', false], // exactly 2 sessions
    ['2026-11-10', '2026-11-15T21:00:00+08:00', true],
    ['2026-11-10', '2026-11-13T10:00:00+08:00', false]
  ]) {
    const root = await temp(t); const checked = new Date(at); const f = fixture(date, checked);
    const result = await monitor({ root, reader: f.reader, now: checked });
    assert.equal(result.events.includes('stale-release'), expected, at);
    if (expected) assert.deepEqual((await monitor({ root, reader: f.reader, now: checked })).delivery, []);
  }
});
test('JC-53: STOP detection survives corrupt mutable snapshot; unknown displayed map is explicit', async t => {
  const root = await temp(t); const f = fixture(); for (let n = 1; n <= 3; n++) stop(f, n);
  f.data.set('latest', {});
  assert.deepEqual((await monitor({ root, reader: f.reader })).events, ['consecutive-stops']);
  assert.match((await journal(root)).outbox[0].text, /學員目前看到的地圖資料日：未證明/);
});
test('JC-53: heartbeat observer works independently, dedupes, recovers; missing/corrupt/future heartbeats alert', async t => {
  const producer = await temp(t); const watcher = await temp(t); const healthy = fixture('2026-11-13');
  await monitor({ root: producer, reader: healthy.reader });
  const opts = { root: watcher, watchHeartbeat: producer, reader: async () => { throw Error('must not call producer reader'); } };
  assert.deepEqual((await monitor(opts)).events, []);
  assert.deepEqual((await monitor({ ...opts, now: new Date(+now + 31 * 60000) })).events, ['monitor-heartbeat-missed']);
  assert.deepEqual((await monitor({ ...opts, now: new Date(+now + 40 * 60000) })).delivery, []);
  await monitor({ root: producer, reader: fixture('2026-11-13', new Date(+now + 41 * 60000)).reader, now: new Date(+now + 41 * 60000) });
  assert.deepEqual((await monitor({ ...opts, now: new Date(+now + 42 * 60000) })).events, ['recovered']);
  for (const bytes of [null, '{}', JSON.stringify({ schema: 'imap.monitor-heartbeat/v1', checkedAt: new Date(+now + 86400000).toISOString() })]) {
    if (bytes === null) await rm(join(producer, 'heartbeat.json')); else await writeFile(join(producer, 'heartbeat.json'), bytes);
    const other = await temp(t); assert.deepEqual((await monitor({ ...opts, root: other })).events, ['monitor-heartbeat-missed']);
  }
});
test('JC-53: optional stopDetail is projected; arbitrary text, URLs, secrets and raw errors never leave', async t => {
  const root = await temp(t); const f = fixture();
  const secret = 'synthetic-secret-canary-DO-NOT-SEND';
  const detail = stopDetail(new GateError('G-DATA-03', 'official action trade date invalid', { affectedStockCodes: ['2330', '6488'] }), { step: 'S4' });
  for (let n = 1; n <= 3; n++) stop(f, n, 'G-DATA-03', { stopDetail: { ...detail, message: secret, step: secret, token: secret }, error: secret });
  await monitor({ root, reader: f.reader }); const text = (await journal(root)).outbox[0].text;
  assert.match(text, /G-DATA-03/); assert.match(text, /C03/); assert.match(text, /2330/); assert.ok(!text.includes(secret));
  stop(f, 4, 'G-DATA-06_SYNTHETIC_REASON_CANARY', { stopDetail: { code: 'C99_SYNTHETIC_DETAIL_CANARY', message: secret } });
  await monitor({ root, reader: f.reader });
  const updated = (await journal(root)).outbox[0];
  assert.equal(updated.stopObservation.latestAttemptId, id(4));
  assert.equal(updated.stopObservation.latestReasonCode, '未記錄');
  assert.equal(updated.stopObservation.latestDetailCode, '未記錄');
  assert.doesNotMatch(JSON.stringify(updated), /SYNTHETIC_(REASON|DETAIL)_CANARY|synthetic-secret-canary/);
});
test('JC-53 JC-52: actual producer detail exposes all six fields including wrapped checks', async t => {
  const source = new GateError('G-DATA-03', 'duplicate official code', { affectedStockCodes: ['2330', '6488'] });
  for (const [error, step] of [[source, 'S4'],
    [new GateError('IMAP_EARLY_NOT_AVAILABLE_DATE', 'wrapper', { cause: new GateError('G-CAL-01', 'trade date unknown/closed') }), 'S2'],
    [new GateError('G-DATA-03', 'publication stopped', { cause: new GateError('G-DATA-03', 'missing representative/peer', { affectedStockCodes: ['8999'] }) }), 'S6']]) {
    const root = await temp(t), f = fixture(); const detail = stopDetail(error, { step });
    for (let n = 1; n <= 3; n++) stop(f, n, detail.gate, { stopDetail: detail });
    await monitor({ root, reader: f.reader }); const text = (await journal(root)).outbox[0].text;
    for (const key of ['gate', 'code', 'subcase', 'message', 'step']) assert.ok(text.includes(`${key}：${detail[key] ?? '未記錄'}`), `${key} must match producer field`);
    assert.ok(text.includes(`affectedStockCodes：${detail.affectedStockCodes?.join('、') ?? '未記錄'}`));
    t.diagnostic(JSON.stringify({ synthetic: true, detail, text }));
  }
});
test('JC-53 R1: explicit physical site root supports production state/site symlink without following arbitrary links', async t => {
  const root = await temp(t), site = await temp(t), outbox = await temp(t); const f = fixture('2026-11-13');
  const releaseId = f.status.activeReleaseId;
  const paths = new Map([['status', join(site, 'status.json')], ['calls', join(root, 'state/finmind-calls.json')], ['quota', join(root, 'state/finmind-quota.json')], ['run', join(root, 'runs/latest.json')], ['packet ' + releaseId, join(site, 'releases', releaseId, 'packet.json')], ['release ' + releaseId, join(site, 'releases', releaseId, 'release.json')], ['manifest ' + releaseId, join(root, 'manifests', releaseId + '.json')]]);
  for (const [cmd, path] of paths) { await mkdir(join(path, '..'), { recursive: true }); await writeFile(path, await f.reader(cmd)); }
  await mkdir(join(root, 'runs/attempts')); await symlink(site, join(root, 'site')); await symlink('releases/' + releaseId, join(site, 'current'));
  const report = await monitor({ root: outbox, reader: createLocalReader({ root, siteRoot: site }) });
  assert.deepEqual(report.active, []); assert.deepEqual(report.events, []);
  assert.equal(JSON.parse(await readFile(join(outbox, 'heartbeat.json'))).marketTradeDate, '2026-11-13');
  const other = await temp(t); await symlink(site, join(other, 'site'));
  await assert.rejects(createLocalReader({ root, siteRoot: join(other, 'site') })('latest'), /MONITOR_INPUT_INVALID/);
});
test('JC-53 R1: upgrade does not re-alert already represented closed STOP episodes; uncertain IDs remain intact', async t => {
  for (const delivery of ['sent', 'mock-sent', 'unconfirmed']) {
    const root = await temp(t); const f = fixture(); const failures = [1, 2, 3].map(n => stop(f, n));
    const status = publication(f, '2026-11-13', '2026-11-13T20:00:00+08:00'); status.nextExpectedAt = '2026-11-16T19:30:00+08:00'; f.data.get('quota').checkedAt = now.toISOString();
    const old = { schema: 'imap.monitor/v1', sequence: 3, namespace: 'a'.repeat(32), active: [], checkedAt: '2026-11-13T12:00:00.000Z', incidentSince: null,
      outbox: failures.map((r, i) => ({ id: `imap-s3:${'a'.repeat(32)}:${i + 1}`, type: 'single-failure', attemptId: r.start.attemptId, startedAt: r.start.startedAt, finishedAt: r.finish.finishedAt, text: '既有安全通知（合成 fixture）', state: delivery, attempts: 1, createdAt: r.finish.finishedAt, nextAttemptAt: r.finish.finishedAt })) };
    await writeFile(join(root, 'outbox.json'), JSON.stringify(old));
    const report = await monitor({ root, reader: f.reader });
    assert.deepEqual(report.active, []); assert.deepEqual(report.events, []); assert.deepEqual(report.delivery, []);
    assert.deepEqual((await journal(root)).outbox.map(e => [e.id, e.text, e.state]), old.outbox.map(e => [e.id, e.text, e.state]));
  }
});
test('JC-53 R1: stale after recovery uses this release gap, not a closed STOP or retained lastFailure', async t => {
  const root = await temp(t); const checked = new Date('2026-11-06T21:00:00+08:00'); const f = fixture();
  const prior = stop(f, 1); prior.start.startedAt = prior.finish.startedAt = '2026-11-02T19:00:00+08:00'; prior.finish.finishedAt = '2026-11-02T19:00:15+08:00';
  const status = publication(f, '2026-11-03', '2026-11-03T20:00:00+08:00');
  status.lastFailure = { attemptedAt: prior.start.startedAt, reasonCode: 'G-DATA-03' }; f.data.get('quota').checkedAt = checked.toISOString();
  await monitor({ root, reader: f.reader, now: checked });
  const text = (await journal(root)).outbox.find(e => e.type === 'stale-release').text;
  assert.match(text, /異常起點：2026-11-04T19:30:00\+08:00/); assert.match(text, /停止 reasonCode：未記錄/); assert.match(text, /學員目前看到的地圖資料日：2026-11-03/);
  assert.doesNotMatch(text, /2026-11-02|G-DATA-03/);
});
test('JC-53 R2: verified manual publication closes prior STOP, recovers, and later stale has a new origin', async t => {
  for (const count of [3, 1]) {
    const root = await temp(t), brokenAt = new Date('2026-11-02T21:00:00+08:00'); const f = fixture('2026-10-30', brokenAt);
    for (let n = 1; n <= count; n++) stop(f, n);
    await monitor({ root, reader: f.reader, now: brokenAt }); const originalIds = (await journal(root)).outbox.map(e => e.id);
    const status = publication(f, '2026-11-03', '2026-11-03T20:00:00+08:00');
    f.data.get('attempt ' + id(100) + '-start.json').scheduled = false;
    status.lastFailure = { attemptedAt: '2026-11-02T19:00:00+08:00', reasonCode: 'G-DATA-03' };
    const recovery = await monitor({ root, reader: f.reader, now: new Date('2026-11-03T21:01:00+08:00') });
    assert.deepEqual(recovery.active, []); assert.deepEqual(recovery.events, ['recovered']);
    assert.deepEqual((await journal(root)).outbox.slice(0, originalIds.length).map(e => e.id), originalIds);
    const staleAt = new Date('2026-11-06T21:00:00+08:00'); f.data.get('quota').checkedAt = staleAt.toISOString();
    await monitor({ root, reader: f.reader, now: staleAt });
    const text = (await journal(root)).outbox.find(e => e.type === 'stale-release').text;
    assert.match(text, /異常起點：2026-11-04T19:30:00\+08:00/); assert.match(text, /停止 reasonCode：未記錄/);
    assert.doesNotMatch(text, /G-DATA-03|2026-10-31|2026-11-02/);
  }
});
