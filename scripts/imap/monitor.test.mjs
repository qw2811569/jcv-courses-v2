import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coreFixture } from '../../lecture/新手投資講座/industry-map/test/core-fixtures.mjs';
import { assemble } from '../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { publicFiles } from '../../lecture/新手投資講座/industry-map/pipeline/publish.mjs';
import { sha256 } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { monitor, readSnapshot, conditions } from './monitor.mjs';
function fixture(date = '2026-10-13', scope = 'critical-early') {
  const input = coreFixture(date); const result = assemble(input); const files = publicFiles(result, input.market, { scope });
  const packet = result.packet.packet; const manifest = JSON.parse(files['release.json']);
  const status = { schema: 'imap.status/v1', scope, activeReleaseId: packet.releaseId, status: 'normal', reasonCode: 'OK', consecutiveFailures: 0 };
  const latest = { releaseId: packet.releaseId, packetSha256: sha256(files['packet.json']), marketTradeDate: date, status: 'normal', statusReleaseId: packet.releaseId };
  const data = new Map([['latest', latest], ['status', status], ['release ' + packet.releaseId, manifest], ['packet ' + packet.releaseId, files['packet.json']]]);
  return { status, latest, manifest, reader: command => { const v = data.get(command); assert.ok(v); return typeof v === 'string' ? v : JSON.stringify(v); } };
}
async function rootFor(t) { const root = await mkdtemp(join(tmpdir(), 'imap-monitor-')); t.after(() => rm(root, { recursive: true, force: true })); return root; }
const at = time => new Date('2026-10-13T' + time + ':00+08:00');
test('16:45 early / 19:30 full deadlines, mismatch, failures, summary off and holiday', async () => {
  const prior = await readSnapshot(fixture('2026-10-12', 'full').reader);
  assert.deepEqual(conditions(prior, at('16:44')), []);
  assert.deepEqual(conditions(prior, at('16:45')), ['missing-early']);
  assert.deepEqual(conditions(prior, at('19:30')), ['missing-early', 'missing-full']);
  const early = fixture(); assert.deepEqual(conditions(await readSnapshot(early.reader), at('16:45')), []);
  early.status.earlyMismatch = true; early.status.consecutiveFailures = 2;
  assert.ok(conditions(await readSnapshot(early.reader), at('16:45')).includes('earlyMismatch'));
  const full = await readSnapshot(fixture('2026-10-13', 'full').reader);
  assert.deepEqual(conditions(full, at('23:00')), ['missing-early']);
  assert.deepEqual(conditions(full, at('23:00'), { summary: true }), ['missing-early', 'summary']);
  assert.deepEqual(conditions(full, new Date('2026-10-17T19:30:00+08:00')), []);
});
test('mock sent, duplicate, restart with pending outbox, failure/timeout/rate/disabled and recovery', async t => {
  const root = await rootFor(t); const bad = fixture('2026-10-12', 'full'); const good = fixture();
  t.after(() => { delete process.env.IMAP_MOCK_SENDER_MODE; });
  process.env.IMAP_MOCK_SENDER_MODE = 'failure';
  let r = await monitor({ root, now: at('16:45'), reader: bad.reader });
  assert.equal(r.delivery[0].status, 'error'); const id = r.delivery[0].eventId;
  for (const [mode, expected] of [['timeout','error'], ['rate_limited','rate_limited'], ['disabled','disabled'], ['sent','sent']]) {
    process.env.IMAP_MOCK_SENDER_MODE = mode;
    r = await monitor({ root, now: at('16:46'), reader: bad.reader, timeoutMs: mode === 'timeout' ? 80 : 2000 });
    assert.equal(r.events.length, 0); assert.equal(r.delivery[0].eventId, id); assert.equal(r.delivery[0].status, expected);
  }
  r = await monitor({ root, now: at('16:47'), reader: bad.reader }); assert.equal(r.delivery.length, 0);
  // Fresh Node process proves persistent dedup, without carrying module memory.
  const { execFileSync } = await import('node:child_process');
  const entry = new URL('./monitor.mjs', import.meta.url).href;
  const code = `import {monitor} from ${JSON.stringify(entry)}; const r=await monitor({root:process.argv[1],now:new Date('2026-10-13T16:48:00+08:00'),reader:()=>{throw Error('offline')}}); console.log(JSON.stringify(r));`;
  const child = JSON.parse(execFileSync(process.execPath, ['--input-type=module','-e',code,root], { encoding:'utf8' }));
  assert.equal(child.delivery.some(e => e.eventId === id), false);
  r = await monitor({ root, now: at('16:49'), reader: good.reader }); assert.deepEqual(r.events, ['recovered']);
  const event = JSON.parse(await readFile(join(root, 'outbox', id + '.json'))); assert.equal(event.attempts, 5); assert.equal(event.state, 'sent');
});
test('pinned bytes and status mismatch fail closed; real sender cannot be attached', async t => {
  const root = await rootFor(t); const f = fixture(); f.latest.packetSha256 = '0'.repeat(64);
  await assert.rejects(readSnapshot(f.reader), /MISMATCH/);
  const r = await monitor({ root, now: at('15:00'), reader: f.reader }); assert.deepEqual(r.active, ['reader-unavailable']);
  await assert.rejects(monitor({ root, sender:'/tmp/real-sender.mjs' }), /MOCK_ONLY/);
});
test('a fresh process retries pending outbox with the original event ID', async t => {
  const root = await rootFor(t); const f = fixture('2026-10-12', 'full');
  process.env.IMAP_MOCK_SENDER_MODE = 'failure';
  t.after(() => { delete process.env.IMAP_MOCK_SENDER_MODE; });
  const failed = await monitor({ root, now: at('16:45'), reader: f.reader }); const id = failed.delivery[0].eventId;
  const commands = ['latest', 'status', 'release ' + f.latest.releaseId, 'packet ' + f.latest.releaseId];
  const responses = Object.fromEntries(commands.map(cmd => [cmd, f.reader(cmd)]));
  await writeFile(join(root, 'reader-fixture.json'), JSON.stringify(responses));
  const { execFileSync } = await import('node:child_process'); const entry = new URL('./monitor.mjs', import.meta.url).href;
  const code = `import {monitor} from ${JSON.stringify(entry)}; import {readFileSync} from 'node:fs'; const root=process.argv[1], data=JSON.parse(readFileSync(root+'/reader-fixture.json')); console.log(JSON.stringify(await monitor({root,now:new Date('2026-10-13T16:46:00+08:00'),reader:cmd=>data[cmd]})));`;
  const child = JSON.parse(execFileSync(process.execPath, ['--input-type=module','-e',code,root], { encoding:'utf8', env:{...process.env,IMAP_MOCK_SENDER_MODE:'sent'} }));
  assert.equal(child.events.length, 0); assert.equal(child.delivery[0].eventId, id); assert.equal(child.delivery[0].status, 'sent');
  assert.equal(JSON.parse(await readFile(join(root, 'outbox', id + '.json'))).attempts, 2);
});
test('overnight deadline reset and one remaining failure do not announce recovery', async t => {
 const root=await rootFor(t); const prior=fixture('2026-10-12','full');
 await monitor({root,now:at('19:35'),reader:prior.reader});
 const nextDay=new Date('2026-10-14T01:00:00+08:00');
 assert.equal((await monitor({root,now:nextDay,reader:prior.reader})).events.includes('recovered'),false);
 prior.status.consecutiveFailures=2;prior.status.status='stopped';prior.status.reasonCode='G-DATA-02';
 await monitor({root,now:nextDay,reader:prior.reader});
 prior.status.consecutiveFailures=1;
 assert.equal((await monitor({root,now:new Date('2026-10-14T01:10:00+08:00'),reader:prior.reader})).events.includes('recovered'),false);
});
test('failed early attempt with previous full still emits missing-early and consecutive-failures', async t => {
 const root=await rootFor(t);const f=fixture('2026-10-12','full');
 f.status.scope='critical-early';f.status.status='stopped';f.status.reasonCode='G-CAL-01';f.status.consecutiveFailures=2;
 const r=await monitor({root,now:at('16:45'),reader:f.reader});
 assert.equal(r.status,'checked');assert.deepEqual(r.active,['missing-early','consecutive-failures']);
});
test('published early/full remain available after a subsequent failed attempt (F4)', async t => {
 const root=await rootFor(t);const early=fixture();
 early.status.status='stopped';early.status.reasonCode='G-CAL-01';early.status.consecutiveFailures=1;
 assert.deepEqual((await monitor({root,now:at('18:40'),reader:early.reader})).active,[]);
 const full=fixture('2026-10-13','full');full.manifest.earlyComparison={earlyReleaseId:'20261013-1510-12345678'};
 full.status.status='stopped';full.status.reasonCode='G-CAL-01';full.status.consecutiveFailures=1;
 assert.deepEqual(conditions(await readSnapshot(full.reader),at('20:10')),[]);
 full.status.consecutiveFailures=2;assert.deepEqual(conditions(await readSnapshot(full.reader),at('20:10')),['consecutive-failures']);
});
test('previous-day pending events expire without delivery and retain history (F5)', async t => {
 const root=await rootFor(t);const old=fixture('2026-10-12','full');
 process.env.IMAP_MOCK_SENDER_MODE='disabled';t.after(()=>{delete process.env.IMAP_MOCK_SENDER_MODE;});
 const first=await monitor({root,now:at('16:45'),reader:old.reader});const id=first.delivery[0].eventId;
 process.env.IMAP_MOCK_SENDER_MODE='sent';
 const later=await monitor({root,now:new Date('2026-10-14T01:00:00+08:00'),reader:old.reader});
 assert.deepEqual(later.delivery,[{eventId:id,status:'expired',mock:true}]);
 const event=JSON.parse(await readFile(join(root,'outbox',id+'.json')));assert.equal(event.state,'expired');assert.equal(event.attempts,1);assert.equal(event.history.length,1);
 assert.equal((await monitor({root,now:new Date('2026-10-14T01:10:00+08:00'),reader:old.reader})).delivery.length,0);
});
