// JC-124: macOS producer entry, launchd templates and P4→Ops handoff. All roots are synthetic under TMPDIR;
// no real network (fixture-market.mjs), no real launchctl, no production paths, no real credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { liveSlot, ledgerCloseSlot, hostTimeZoneOk, liveCalendarIntervals, watchdogCalendarIntervals, ledgerCloseCalendarIntervals } from '../slots.mjs';
import { loadProducerConfig } from '../producer-config.mjs';
import { jobs, plist, render, LABELS } from '../launchd.mjs';
import { handoff, previousCalendarDate } from '../handoff.mjs';
import { verifyCloseWrite, otherReportsForDate } from '../production-macos.mjs';
import { swap, rollback, swapClock, queryLabel, plistOk, LABEL } from '../close-swap.mjs';
import { readback, CLOSE_SOURCES } from '../close-readback.mjs';
import { makeEnv, writeConfig, launch, setClock, snapshotTree, holdRunLock, plutil, lint, REPO, FAKE_COMMIT } from './harness.mjs';

const at = s => new Date(s);
const birthSupported = env => { const p = path.join(env.logsDir, '.birth-probe-' + process.pid); fs.writeFileSync(p, ''); const b = fs.statSync(p).birthtimeMs; fs.unlinkSync(p); return b > 0; };

test('slots mirror jcv-imap.timer exactly and refuse wake catch-up and Sunday 00:00-07:00', () => {
  const timer = fs.readFileSync(path.join(REPO, 'scripts/imap/units/jcv-imap.timer'), 'utf8');
  const weekday = [...timer.matchAll(/OnCalendar=Mon\.\.Fri \*-\*-\* (\d\d:\d\d):00 Asia\/Taipei/g)].map(m => m[1]);
  const saturday = [...timer.matchAll(/OnCalendar=Sat \*-\*-\* (\d\d:\d\d):00 Asia\/Taipei/g)].map(m => m[1]);
  assert.match(timer, /Persistent=false/);
  const rows = liveCalendarIntervals();
  assert.deepEqual([...new Set(rows.filter(r => r.Weekday <= 5).map(r => `${String(r.Hour).padStart(2, '0')}:${String(r.Minute).padStart(2, '0')}`))], weekday);
  assert.deepEqual(rows.filter(r => r.Weekday === 6).map(r => `${String(r.Hour).padStart(2, '0')}:${String(r.Minute).padStart(2, '0')}`), saturday);
  assert.equal(rows.length, weekday.length * 5 + saturday.length);
  assert.ok(!rows.some(r => r.Weekday === 0 || r.Weekday === 7));
  for (const [iso, expected] of [
    ['2026-12-05T10:00:00+08:00', '10:00'], ['2026-12-05T10:00:59+08:00', '10:00'], ['2026-12-07T15:10:30+08:00', '15:10'], ['2026-12-07T22:40:00+08:00', '22:40'],
  ]) assert.equal(liveSlot(at(iso)).slot, expected, iso);
  for (const [iso, code] of [
    ['2026-12-05T10:01:00+08:00', 'IMAP_MACOS_OUTSIDE_SLOT'], // late by one minute (possible wake catch-up)
    ['2026-12-05T10:05:00+08:00', 'IMAP_MACOS_OUTSIDE_SLOT'],
    ['2026-12-05T15:10:00+08:00', 'IMAP_MACOS_OUTSIDE_SLOT'], // Saturday has no 15:10
    ['2026-12-07T15:16:00+08:00', 'IMAP_MACOS_OUTSIDE_SLOT'],
    ['2026-12-06T03:00:00+08:00', 'IMAP_MACOS_SUNDAY_QUIET'], ['2026-12-06T10:00:00+08:00', 'IMAP_MACOS_OUTSIDE_SLOT'],
  ]) assert.equal(liveSlot(at(iso)).reasonCode, code, iso);
  assert.equal(liveSlot(at('2026-12-05T02:00:00Z')).slot, '10:00', 'slot is computed in Asia/Taipei, independent of host TZ');
  assert.deepEqual(watchdogCalendarIntervals(), [{ Minute: 5 }, { Minute: 35 }]);
  assert.deepEqual(ledgerCloseCalendarIntervals(), [{ Hour: 0, Minute: 5 }]);
  assert.equal(ledgerCloseSlot(at('2026-12-05T00:05:30+08:00')).asOfDate, '2026-12-04');
  assert.equal(ledgerCloseSlot(at('2026-12-05T00:06:00+08:00')).reasonCode, 'IMAP_MACOS_OUTSIDE_SLOT');
  assert.equal(ledgerCloseSlot(at('2026-12-05T09:00:00+08:00')).ok, false, 'no back-filled report after a late wake');
  assert.equal(hostTimeZoneOk({ TZ: 'UTC' }), false);
});

test('Ops daily_ready comparison: export at T needs asOfDate = Taipei(T) - 1 civil day', () => {
  assert.equal(previousCalendarDate(at('2026-12-05T00:15:00+08:00')), '2026-12-04');
  assert.equal(previousCalendarDate(at('2026-12-05T12:00:00+08:00')), '2026-12-04');
  assert.equal(previousCalendarDate(at('2026-12-06T00:15:00+08:00')), '2026-12-05');
  assert.equal(previousCalendarDate(at('2026-12-04T16:30:00Z')), '2026-12-04', '00:30 Taipei on 12/5');
});

test('config fails closed: dev checkout, evidence volumes, symlinked site, credential mode, release marker', async t => {
  const env = makeEnv(t);
  assert.equal(loadProducerConfig(env.configFile).codeCommit, FAKE_COMMIT);
  const cases = [
    [{ codeRoot: REPO.replace(/\/$/, '') }, 'IMAP_MACOS_DEV_CHECKOUT'],
    [{ dataRoot: '/Volumes/jcv-prod-snapshot/var-lib-etc-20261130/var/lib/jcv-imap' }, 'IMAP_MACOS_FORBIDDEN_ROOT'],
    [{ ledgerRoot: '/Volumes/jcv-imap-recovery/x' }, 'IMAP_MACOS_FORBIDDEN_ROOT'],
    [{ codeCommit: 'f'.repeat(40) }, 'IMAP_MACOS_RELEASE'],
    [{ judgmentBundleId: '2026-10-09-zz' }, 'IMAP_MACOS_RELEASE'],
    [{ dataRoot: env.dataRoot + '/' }, 'IMAP_MACOS_CONFIG'],
    [{ ledgerRoot: path.join(env.codeRoot, 'ledger') }, 'IMAP_MACOS_PATH_MISSING'],
  ];
  for (const [patch, code] of cases) assert.throws(() => loadProducerConfig(writeConfig(env, patch)), e => e.code === code, JSON.stringify(patch));
  fs.chmodSync(env.finmindEnvFile, 0o644);
  assert.throws(() => loadProducerConfig(env.configFile), e => e.code === 'IMAP_MACOS_CREDENTIAL');
  fs.chmodSync(env.finmindEnvFile, 0o600);
  fs.symlinkSync('/srv/jcv-imap/site', path.join(env.dataRoot, 'site'));
  assert.throws(() => loadProducerConfig(env.configFile), e => e.code === 'IMAP_MACOS_PATH_TYPE');
  fs.unlinkSync(path.join(env.dataRoot, 'site'));
  const extra = writeConfig(env, { mapRoot: '/tmp' });
  assert.throws(() => loadProducerConfig(extra), e => e.code === 'IMAP_MACOS_CONFIG');
  // The refused launch itself is visible with exit 4 and touches nothing.
  const before = snapshotTree(env.dataRoot);
  const r = launch(env, 'live', { configFile: writeConfig(env, { codeCommit: 'f'.repeat(40) }) });
  assert.equal(r.code, 4); assert.equal(r.launch.reasonCode, 'IMAP_MACOS_RELEASE');
  assert.deepEqual(snapshotTree(env.dataRoot), before);
});

test('launchd templates: never auto-load, exact slots, pinned argv; plutil -lint on macOS', async t => {
  const env = makeEnv(t); const c = loadProducerConfig(env.configFile);
  const j = jobs(c, env.configFile);
  assert.deepEqual(Object.keys(j).sort(), ['ledger-close', 'live', 'watchdog']);
  for (const [mode, job] of Object.entries(j)) {
    assert.equal(job.Label, LABELS[mode]); assert.equal(job.RunAtLoad, false);
    for (const k of ['KeepAlive', 'WatchPaths', 'QueueDirectories', 'StartInterval', 'StartOnMount']) assert.ok(!(k in job), k);
    assert.deepEqual(job.ProgramArguments, [c.node, path.join(c.codeRoot, 'scripts/imap/macos/production-macos.mjs'), mode, '--config', env.configFile]);
  }
  assert.equal(j.live.StartCalendarInterval.length, 36);
  const out = path.join(env.base, 'plists'); const files = render(env.configFile, out);
  assert.throws(() => render(env.configFile, out), /EEXIST/, 'never overwrites an existing plist');
  for (const file of Object.values(files)) {
    assert.match(fs.readFileSync(file, 'utf8'), /<key>RunAtLoad<\/key>\n  <false\/>/);
    if (plutil()) { const r = lint(file); assert.equal(r.status, 0, r.stdout + r.stderr); }
    else t.diagnostic('plutil not available on this platform: lint skipped (Linux CI); macOS run is the authority');
  }
  assert.ok(plist({ a: '<&>' }).includes('&lt;&amp;&gt;'));
});

const launchRecords = env => { const d = path.join(env.logsDir, 'launches'); return fs.existsSync(d) ? fs.readdirSync(d).sort().map(f => path.join(d, f)) : []; };
const treeOf = dirs => Object.assign({}, ...dirs.map(d => Object.fromEntries(Object.entries(snapshotTree(d)).map(([k, v]) => [path.join(d, k), v]))));
const fileHashes = dir => Object.fromEntries(Object.keys(snapshotTree(dir)).map(k => { const p = path.join(dir, k); return [k, fs.lstatSync(p).isSymbolicLink() ? 'link:' + fs.readlinkSync(p) : crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')]; }));

test('real engine through the installed entry: Saturday 10:00 full release, bound handoff, failures never switch it', { timeout: 600000 }, async t => {
  const env = makeEnv(t);
  // Original failure kept: the Linux wrapper cannot run here (host guard + Linux paths) — documented, not executed.
  const wrapper = fs.readFileSync(path.join(REPO, 'scripts/imap/run-production.sh'), 'utf8');
  assert.match(wrapper, /hostname -s\)" == jcv-dev/); assert.match(wrapper, /\/opt\/jcv-imap\/current/);
  assert.doesNotMatch(wrapper, /--ledger-root/, 'repo Linux wrapper lacks --ledger-root (production snapshot has it); macOS entry pins it');

  // P2: late (wake) trigger, Sunday quiet, and a non-Taipei host zone are refused before anything is written.
  for (const [clock, code, tz] of [['2026-10-10T10:01:00+08:00', 'IMAP_MACOS_OUTSIDE_SLOT'], ['2026-10-10T10:07:00+08:00', 'IMAP_MACOS_OUTSIDE_SLOT'],
    ['2026-10-11T03:00:00+08:00', 'IMAP_MACOS_SUNDAY_QUIET'], ['2026-10-10T10:00:05+08:00', 'IMAP_MACOS_HOST_TZ', 'UTC']]) {
    setClock(env, clock); const r = launch(env, 'live', tz ? { tz } : {});
    assert.equal(r.code, 3, clock); assert.equal(r.launch.reasonCode, code, clock);
  }
  assert.deepEqual(snapshotTree(env.dataRoot), {});
  const refusedRecord = launchRecords(env).at(-1);

  // Saturday 10:00 slot (2026-10-10; Fri 10-09 is a holiday): full scope, market date = most recent session 10-08.
  setClock(env, '2026-10-10T10:00:20+08:00');
  let r = launch(env, 'live');
  assert.equal(r.code, 0, JSON.stringify(r.launch) + r.stderr.slice(-800));
  assert.equal(r.launch.status, 'LOCAL_PUBLISHED'); assert.equal(r.launch.scope, 'full'); assert.equal(r.launch.runDate, '2026-10-10');
  assert.equal(r.launch.marketTradeDate, '2026-10-08'); assert.match(r.launch.releaseId, /^20261010-1000-[0-9a-f]{8}$/);
  const argv = fs.readFileSync(env.argvLog, 'utf8').trim().split('\n').map(JSON.parse).find(x => x.argv[0].endsWith('run-live.mjs')).argv;
  assert.deepEqual(argv.slice(1), ['--scheduled', '--run-date', '2026-10-10', '--root', env.dataRoot, '--ledger-root', env.ledgerRoot, '--judgment-bundle-id', '2026-10-09-c']);
  const satRecord = r.launch.launchRecord; const published = r.launch.releaseId;
  const c = loadProducerConfig(env.configFile);
  const first = handoff(c, satRecord, at('2026-10-10T12:00:00+08:00'));
  assert.equal(first.market.state, 'published_this_launch', JSON.stringify(first.market.reasons)); assert.equal(first.market.fullMarketTradeDate, '2026-10-08');
  assert.equal(first.launch.attemptId, r.launch.attemptId); assert.equal(first.launch.codeCommit, FAKE_COMMIT);
  assert.deepEqual(first.market.manifest.map(m => m.file).sort(), ['assets/fonts/InterVariable.woff2', 'assets/fonts/OFL.txt', 'data/stocks.json', 'index.html', 'packet.json']);
  assert.ok(first.market.manifest.every(m => m.match));
  // Daily report: separate state, bound to this launch window; Saturday report cannot serve Saturday's export.
  assert.equal(first.dailyReport.state, 'written_by_this_launch'); assert.equal(first.dailyReport.forThisLaunch[0].asOfDate, '2026-10-10');
  assert.ok(first.dailyReport.forThisLaunch[0].nameMatchesHash);
  assert.equal(first.opsExport.requiredAsOfDate, '2026-10-09'); assert.equal(first.opsExport.p4Comparison, 'no_matching_daily_report');
  assert.equal(first.opsExport.batchId, null); assert.equal(first.opsExport.manifestSha256, null); assert.equal(first.opsExport.exportedBatchCount, null);
  // Intent events are listed separately from the daily report and from export batches.
  assert.equal(first.adoptionIntents.thisLaunch.length, 1); assert.ok(first.adoptionIntents.thisLaunch[0].nameMatchesHash);
  assert.equal(handoff(c, satRecord, at('2026-10-11T00:15:00+08:00')).opsExport.p4Comparison, 'input_present');
  // P4: select by expected slot, never "newest file".
  const bySlot = handoff(c, undefined, at('2026-10-10T12:00:00+08:00'), { expectSlot: '2026-10-10T10:00' });
  assert.equal(bySlot.market.state, 'published_this_launch'); assert.equal(bySlot.launch.record, satRecord);
  assert.ok(handoff(c, undefined, at('2026-10-10T12:00:00+08:00'), { expectSlot: '2026-10-10T15:10' }).market.reasons.includes('no_launch_record_for_slot'));
  assert.ok(handoff(c, refusedRecord, at('2026-10-10T12:00:00+08:00'), { expectSlot: '2026-10-10T10:00' }).market.reasons.includes('launch_record_not_the_expected_slot'));
  // P4: a refused launch never inherits the old success even though runs/latest.json still shows it.
  const refusedHandoff = handoff(c, refusedRecord, at('2026-10-10T12:00:00+08:00'));
  assert.equal(refusedHandoff.market.state, 'unconfirmed'); assert.ok(refusedHandoff.market.reasons.includes('launch_not_published'));
  assert.equal(refusedHandoff.dailyReport.state, 'not_found_for_this_launch');
  // JC-124 12/6: Sunday 00:05 close of Saturday 10-10 and Monday 00:05 close of Sunday 10-11. The Saturday full
  // (market 10-08; 10-09 is a holiday) is reported as the published market but is not settlement evidence for
  // either day; the calendar, not "minus one day" or "Friday", gives the last session. Each launch writes and
  // re-verifies its own hash-named report.
  for (const [clock, asOfDate] of [['2026-10-11T00:05:10+08:00', '2026-10-10'], ['2026-10-12T00:05:10+08:00', '2026-10-11']]) {
    setClock(env, clock);
    const w = launch(env, 'ledger-close');
    assert.equal(w.code, 0, JSON.stringify(w.launch)); assert.equal(w.launch.asOfDate, asOfDate);
    if (birthSupported(env)) { assert.equal(w.launch.written, true, JSON.stringify(w.launch)); assert.equal(w.launch.writeOutcome, 'created'); assert.equal(w.launch.writeChecks.bornInLaunch, true); }
    else { assert.equal(w.launch.written, null); assert.ok(w.launch.writeReasons.includes('birth_time_unknown')); }
    assert.equal(w.launch.launchRecordWritten, true);
    assert.equal(w.launch.writeChecks.fileSha256Matches, true); assert.equal(w.launch.writeChecks.generatedInLaunch, true);
    assert.equal(w.launch.reportStatus, 'interrupted');
    assert.deepEqual(w.launch.settlementEvidence, { accepted: false, reason: 'stale_snapshot' });
    assert.equal(w.launch.publishedMarket.marketTradeDate, '2026-10-08'); assert.equal(w.launch.publishedMarket.runDate, '2026-10-10');
    assert.deepEqual(w.launch.marketDay, { asOfDate, calendar: 'ok', isTradeDate: false, lastTradeDateOnOrBefore: '2026-10-08' });
    for (const [rel, hash] of Object.entries(w.launch.loadedSources)) assert.equal(hash, crypto.createHash('sha256').update(fs.readFileSync(path.join(env.codeRoot, rel))).digest('hex'), rel);
    assert.equal(w.launch.codeRoot, env.codeRoot); assert.equal(w.launch.codeCommit, FAKE_COMMIT);
    const file = path.join(env.ledgerRoot, 'daily', w.launch.sha256 + '.json');
    assert.equal(JSON.parse(fs.readFileSync(file)).asOfDate, asOfDate); assert.ok(!('written' in JSON.parse(fs.readFileSync(file))));
    // The Saturday producer sidecar already wrote a 10-10 report; it is listed as history, never as this launch's write.
    assert.equal(w.launch.otherReportsSameAsOfDate.length, asOfDate === '2026-10-10' ? 1 : 0);
    assert.ok(w.launch.otherReportsSameAsOfDate.every(o => o.sha256 !== w.launch.sha256));
  }
  const pinnedOld = path.join(env.base, 'pinned-old-root'); fs.cpSync(env.dataRoot, pinnedOld, { recursive: true, verbatimSymlinks: true });
  const pinnedHashes = fileHashes(pinnedOld);

  // P4/P1: while run.lock is held, watchdog refuses and the handoff says retry_later (not published).
  const holder = await holdRunLock(env, 4000);
  const statusBytes = fs.readFileSync(path.join(env.dataRoot, 'site/status.json'));
  r = launch(env, 'watchdog'); assert.equal(r.code, 2); assert.equal(r.launch.reasonCode, 'IMAP_RUN_BUSY');
  assert.equal(handoff(c, satRecord, at('2026-10-10T12:00:00+08:00')).market.state, 'retry_later');
  assert.deepEqual(fs.readFileSync(path.join(env.dataRoot, 'site/status.json')), statusBytes);
  assert.equal(await holder.exited, 0);

  // Failures keep the previous release current; handoff for those launches is not 'published'.
  setClock(env, '2026-10-12T15:10:10+08:00', { tradeDate: '2026-10-12', source: 'unavailable' });
  r = launch(env, 'live'); assert.equal(r.code, 2, JSON.stringify(r.launch)); assert.equal(r.launch.status, 'STOP');
  assert.equal(fs.readlinkSync(path.join(env.dataRoot, 'site/current')), 'releases/' + published);
  setClock(env, '2026-10-12T18:30:10+08:00', { tradeDate: '2026-10-12', source: 'wrong-date' });
  r = launch(env, 'live'); assert.equal(r.code, 2, JSON.stringify(r.launch)); assert.equal(r.launch.status, 'STOP');
  assert.equal(fs.readlinkSync(path.join(env.dataRoot, 'site/current')), 'releases/' + published);
  assert.equal(handoff(c, r.launch.launchRecord, at('2026-10-12T19:00:00+08:00')).market.state, 'unconfirmed');
  assert.equal(handoff(c, satRecord, at('2026-10-12T19:00:00+08:00')).market.state, 'unconfirmed', 'old launch is no longer latest');

  // P2: ledger-close only 00:05:00–00:05:59, explicit previous civil day, no credential; late wake refused.
  setClock(env, '2026-10-13T00:06:10+08:00', { tradeDate: '2026-10-12', source: 'unavailable' });
  r = launch(env, 'ledger-close'); assert.equal(r.code, 3); assert.equal(r.launch.reasonCode, 'IMAP_MACOS_OUTSIDE_SLOT');
  setClock(env, '2026-10-13T00:05:10+08:00', { tradeDate: '2026-10-12', source: 'unavailable' });
  r = launch(env, 'watchdog'); assert.equal(r.code, 0, JSON.stringify(r.lines));
  r = launch(env, 'ledger-close'); assert.equal(r.launch.asOfDate, '2026-10-12'); assert.equal(r.launch.expectedAsOfDate, '2026-10-12'); const closed = r.launch;
  assert.equal(closed.written, birthSupported(env) ? true : null, JSON.stringify(closed)); assert.equal(closed.marketDay.isTradeDate, true);
  assert.equal(closed.settlementEvidence.accepted, false, 'both 10-12 producer runs stopped: no same-day full');
  const closeArgv = fs.readFileSync(env.argvLog, 'utf8').trim().split('\n').map(JSON.parse).filter(x => x.argv[0].endsWith('ledger/daily.mjs')).at(-1);
  assert.deepEqual(closeArgv.argv.slice(1), ['--as-of-date', '2026-10-12', '--root', env.dataRoot, '--ledger-root', env.ledgerRoot]);

  // P5: synthetic interrupted publish (half release + current switched, status/latest/launch record not updated).
  const half = '20261013-1830-deadbeef'; const halfDir = path.join(env.dataRoot, 'site/releases', half);
  fs.mkdirSync(path.join(halfDir, 'data'), { recursive: true });
  const rel = JSON.parse(fs.readFileSync(path.join(env.dataRoot, 'site/releases', published, 'release.json'))); rel.releaseId = half;
  fs.writeFileSync(path.join(halfDir, 'release.json'), JSON.stringify(rel)); fs.copyFileSync(path.join(env.dataRoot, 'site/releases', published, 'index.html'), path.join(halfDir, 'index.html'));
  fs.symlinkSync('releases/' + half, path.join(env.dataRoot, 'site/.current-tmp')); fs.renameSync(path.join(env.dataRoot, 'site/.current-tmp'), path.join(env.dataRoot, 'site/current'));
  const fake = path.join(env.base, 'claimed-launch.json');
  fs.writeFileSync(fake, JSON.stringify({ ...JSON.parse(fs.readFileSync(satRecord)), releaseId: half, attemptId: 'not-a-real-attempt' }));
  for (const rec of [satRecord, fake]) {
    const h = handoff(c, rec, at('2026-10-13T19:00:00+08:00'));
    assert.notEqual(h.market.state, 'published_this_launch', rec);
  }
  const hFake = handoff(c, fake, at('2026-10-13T19:00:00+08:00'));
  for (const reason of ['attempt_receipt_mismatch', 'status_differs', 'manifest_mismatch']) assert.ok(hFake.market.reasons.includes(reason), reason);
  assert.deepEqual(fileHashes(pinnedOld), pinnedHashes, 'pinned old root untouched by the new root');
  const oldStatus = JSON.parse(fs.readFileSync(path.join(pinnedOld, 'site/status.json')));
  assert.equal(fs.readlinkSync(path.join(pinnedOld, 'site/current')), 'releases/' + oldStatus.activeReleaseId);

  // Past the approved horizon (calendar/rubric/approval end 2026-12-31) existing gates refuse; nothing is extended.
  fs.unlinkSync(path.join(env.dataRoot, 'site/current')); fs.symlinkSync('releases/' + published, path.join(env.dataRoot, 'site/current'));
  fs.rmSync(halfDir, { recursive: true });
  setClock(env, '2027-01-04T15:10:10+08:00', { tradeDate: '2026-10-12', source: 'ok' });
  r = launch(env, 'live'); assert.equal(r.code, 2, JSON.stringify(r.launch)); assert.equal(r.launch.status, 'STOP');
  assert.match(r.launch.reasonCode, /^G-(ENG-0[23]|CAL-01)$/, r.launch.reasonCode);
  t.diagnostic(JSON.stringify({ expiredFirstError: r.launch.reasonCode, published, saturdayExport: first.opsExport, ledgerClose: closed }));
});

test('P1 + mac isolation: a foreign ledger .writer — live refuses before any write, ledger-close writes nothing; run.lock serialises ledger-close', { timeout: 600000 }, async t => {
  const env = makeEnv(t);
  const lock = path.join(env.ledgerRoot, '.writer'); fs.mkdirSync(lock);
  const watched = () => treeOf([env.ledgerRoot, env.dataRoot]);
  const before = watched();
  setClock(env, '2026-10-10T10:00:20+08:00');
  let r = launch(env, 'live');
  assert.equal(r.code, 3, JSON.stringify(r.launch)); assert.equal(r.launch.reasonCode, 'IMAP_MACOS_LEDGER_WRITER_PRESENT');
  assert.deepEqual(watched(), before, 'nothing written anywhere in dataRoot/ledgerRoot (no JC-45 intent either: the engine never started)');
  assert.ok(fs.statSync(lock).isDirectory(), 'foreign lock never removed');
  assert.ok(!fs.readFileSync(env.argvLog, 'utf8').includes('run-live.mjs'), 'engine not started');
  const c = loadProducerConfig(env.configFile);
  const h = handoff(c, undefined, at('2026-10-11T00:15:00+08:00'), { expectSlot: '2026-10-10T10:00' });
  assert.equal(h.market.state, 'retry_later'); assert.ok(h.market.reasons.includes('ledger_writer_present') && h.market.reasons.includes('launch_not_published'));
  setClock(env, '2026-10-11T00:05:10+08:00');
  r = launch(env, 'ledger-close');
  assert.equal(r.code, 1); assert.equal(r.launch.status, 'ledger_busy'); assert.equal(r.launch.written, false); assert.equal(r.launch.writeOutcome, 'ledger_busy');
  const afterClose = watched();
  for (const k of Object.keys(afterClose)) assert.ok(k in before || k.includes(`${path.sep}state${path.sep}run.lock`), 'only the engine lock file may appear: ' + k);
  // ledger-close holds the producer's run.lock (nonblock): with run.lock taken it refuses and writes nothing.
  fs.rmdirSync(lock); // test-owned synthetic lock, removed only inside this isolated fixture
  const holder = await holdRunLock(env, 4000);
  const beforeBusy = watched();
  r = launch(env, 'ledger-close'); assert.equal(r.code, 2); assert.equal(r.launch.reasonCode, 'IMAP_RUN_BUSY'); assert.equal(r.launch.written, false); assert.equal(r.launch.writeOutcome, 'run_lock_busy');
  assert.deepEqual(watched(), beforeBusy);
  assert.equal(await holder.exited, 0);
  t.diagnostic(JSON.stringify({ liveWithForeignWriter: 'REFUSED before engine; zero files', ledgerCloseForeignWriter: 'ledger_busy, zero ledger files', ledgerCloseRunLockHeld: 'IMAP_RUN_BUSY, zero files' }));
});

test('JC-124 12/6 verifyCloseWrite: true only for a created, re-verified, in-launch report; old/latest/wrong files never count', t => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'jc124-close-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const ledgerRoot = path.join(base, 'ledger'); fs.mkdirSync(path.join(ledgerRoot, 'daily'), { recursive: true });
  const startedAt = new Date(Date.now() - 2000).toISOString(), finishedAt = new Date(Date.now() + 2000).toISOString();
  const put = value => { const b = JSON.stringify(value); const h = crypto.createHash('sha256').update(b).digest('hex'); fs.writeFileSync(path.join(ledgerRoot, 'daily', h + '.json'), b); return h; };
  const daily = (patch = {}) => ({ schema: 'imap.daily-blindspot/v1', asOfDate: '2026-12-06', generatedAt: new Date().toISOString(), reportStatus: 'interrupted', ...patch });
  const fsNow = () => { const p = path.join(base, 'clk-' + Math.random()); fs.writeFileSync(p, ''); const b = fs.statSync(p).birthtimeMs; fs.unlinkSync(p); return b; };
  const birthOk = fsNow() > 0; // APFS (production) yes; a filesystem without birth time can never yield written=true (P1)
  const win = birthOk ? { fsStart: fsNow() - 60000, fsEnd: fsNow() + 60000 } : {};
  const v = (report, code = 0, expectedAsOfDate = '2026-12-06') => verifyCloseWrite({ report, code, ledgerRoot, expectedAsOfDate, startedAt, finishedAt, ...win });
  const good = daily(); const h = put(good);
  const claim = (sha, extra = {}) => ({ ...good, sha256: sha, written: true, writeOutcome: 'created', ...extra });
  const isNull = (res, reason) => { assert.equal(res.written, null, JSON.stringify(res)); assert.equal(res.writeOutcome, 'unverified'); assert.ok(res.writeReasons.includes(reason), reason + ' in ' + res.writeReasons); };
  const isTrue = res => (birthOk ? assert.equal(res.written, true, JSON.stringify(res)) : isNull(res, 'birth_time_unknown'));
  let r = v(claim(h)); isTrue(r);
  // Child says nothing new was written: false, with its reason kept.
  for (const outcome of ['already_present', 'ledger_busy', 'ledger_unavailable', 'write_failed']) {
    r = v({ ...good, sha256: h, written: false, writeOutcome: outcome }, outcome === 'already_present' ? 0 : 1); assert.equal(r.written, false); assert.equal(r.writeOutcome, outcome);
  }
  // Unconfirmable: null, never true.
  isNull(v(null), 'no_parseable_report');
  isNull(v({ ...good, sha256: h }), 'child_did_not_confirm_creation'); // old child: no written key (the 12/6 shape)
  isNull(v(claim(h), 2), 'child_exit_abnormal');
  isNull(v(claim(h), 0, '2026-12-05'), 'as_of_date_mismatch'); // wrong date (e.g. a 12/5 report offered for the 12/7 close)
  isNull(v(claim('0'.repeat(64))), 'file_missing_or_not_regular');
  const old = put(daily({ asOfDate: '2026-12-06', generatedAt: '2026-12-05T02:00:52.962Z' })); // an older same-date report / latest
  isNull(v(claim(old)), 'generated_outside_launch');
  const wrongDate = put(daily({ asOfDate: '2026-12-05' }));
  isNull(v(claim(wrongDate)), 'file_as_of_date_mismatch');
  // Birth time is compared on the filesystem clock: a file born before this launch's fs window is not this launch's write.
  if (birthOk) {
    isNull(verifyCloseWrite({ report: claim(h), code: 0, ledgerRoot, expectedAsOfDate: '2026-12-06', startedAt, finishedAt, fsStart: fsNow() + 60000, fsEnd: fsNow() + 120000 }), 'file_born_outside_launch');
    assert.equal(verifyCloseWrite({ report: claim(h), code: 0, ledgerRoot, expectedAsOfDate: '2026-12-06', startedAt, finishedAt, fsStart: fsNow() - 60000, fsEnd: fsNow() }).written, true);
  }
  const tampered = '1'.repeat(64); fs.writeFileSync(path.join(ledgerRoot, 'daily', tampered + '.json'), JSON.stringify(good));
  isNull(v(claim(tampered)), 'file_hash_mismatch');
  const linked = '2'.repeat(64); fs.symlinkSync(path.join(ledgerRoot, 'daily', h + '.json'), path.join(ledgerRoot, 'daily', linked + '.json'));
  isNull(v(claim(linked)), 'file_missing_or_not_regular');
  const other = put({ schema: 'imap.ledger-busy/v1', asOfDate: '2026-12-06', generatedAt: new Date().toISOString() });
  isNull(v(claim(other)), 'schema_mismatch');
  // Same-date history (old 12/6 report, rerun) is listed apart and excludes this launch's own file.
  const others = otherReportsForDate(ledgerRoot, '2026-12-06', h).map(o => o.sha256);
  assert.ok(others.includes(old) && !others.includes(h) && !others.includes(wrongDate));
  // A ledger_failed fallback report is a real write (exit 1 by design), not a success status.
  const failed = put(daily({ reportStatus: 'ledger_failed' }));
  r = v({ ...claim(failed), reportStatus: 'ledger_failed' }, 1); isTrue(r);
  // r2 P1 (review production-macos.mjs:119): birth time or fs clock unprovable => null, never true.
  isNull(verifyCloseWrite({ report: claim(h), code: 0, ledgerRoot, expectedAsOfDate: '2026-12-06', startedAt, finishedAt }), birthOk ? 'fs_clock_unavailable' : 'birth_time_unknown');
  const noBirth = { ...fs, lstatSync: p => Object.assign(fs.lstatSync(p), { birthtimeMs: 0 }) };
  isNull(verifyCloseWrite({ report: claim(h), code: 0, ledgerRoot, expectedAsOfDate: '2026-12-06', startedAt, finishedAt, fsStart: 1, fsEnd: Date.now() + 1e9, io: noBirth }), 'birth_time_unknown');
  // r2 P2 (review production-macos.mjs:109): read/lstat failures are an identifiable null, never an escape.
  const eio = { ...fs, readFileSync: () => { throw Object.assign(new Error('/secret/path'), { code: 'EIO' }); } };
  r = verifyCloseWrite({ report: claim(h), code: 0, ledgerRoot, expectedAsOfDate: '2026-12-06', startedAt, finishedAt, ...win, io: eio });
  isNull(r, 'verify_io_error'); assert.equal(r.writeError, 'EIO'); assert.ok(!JSON.stringify(r).includes('/secret/path'));
  const eacces = { ...fs, lstatSync: () => { throw Object.assign(new Error('x'), { code: 'EACCES' }); } };
  r = verifyCloseWrite({ report: claim(h), code: 0, ledgerRoot, expectedAsOfDate: '2026-12-06', startedAt, finishedAt, ...win, io: eacces });
  isNull(r, 'verify_io_error'); assert.equal(r.writeChecks.lstatError, 'EACCES'); assert.ok(!r.writeReasons.includes('file_missing_or_not_regular'));
  const weird = { ...fs, lstatSync: () => { throw 'not an error object'; } };
  assert.equal(verifyCloseWrite({ report: claim(h), code: 0, ledgerRoot, expectedAsOfDate: '2026-12-06', startedAt, finishedAt, io: weird }).written, null);
  isNull(v({ ...claim(failed), reportStatus: 'interrupted' }, 1), 'child_exit_abnormal');
});

// ---- JC-124 r2 C1/C2: isolated fake service manager (never the host launchctl) ----
function fakeLaunchd(t, { oldRoot = '/R/releases/old', newRoot = '/R/releases/new' } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'jc124-swap-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const render = (root, cfg) => plist(jobs({ node: '/N/node', codeRoot: root, logsDir: '/R/logs' }, cfg)['ledger-close']);
  const oldCfg = '/R/etc/producer.json', newCfg = '/R/etc/ledger-close.json';
  const oldBytes = render(oldRoot, oldCfg), newBytes = render(newRoot, newCfg);
  const agentsPlist = path.join(base, LABEL + '.plist'), backup = path.join(base, 'backup.plist'), newPlist = path.join(base, 'new.plist');
  fs.writeFileSync(agentsPlist, oldBytes); fs.writeFileSync(backup, oldBytes); fs.writeFileSync(newPlist, newBytes);
  const sm = { loaded: null, error: false, failBootstrap: false, failBootout: false, calls: [] };
  const argsOf = bytes => { const x = String(bytes); const a = /<key>ProgramArguments<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(x)[1]; return [...a.matchAll(/<string>(.*?)<\/string>/g)].map(m => m[1]); };
  sm.loaded = { args: argsOf(oldBytes), running: false, runs: 1 };
  const launchctl = args => {
    sm.calls.push(args[0]);
    if (sm.error) return { status: 5, stdout: '' };
    if (args[0] === 'print') return sm.loaded ? { status: 0, stdout: `${LABEL} = {\n\tstate = ${sm.loaded.running ? 'running' : 'not running'}\n\truns = ${sm.loaded.runs}\n\targuments = {\n${sm.loaded.args.map(a => '\t\t' + a).join('\n')}\n\t}\n}\n` } : { status: 113, stdout: '' };
    if (args[0] === 'bootout') { if (!sm.loaded || sm.failBootout) return { status: sm.loaded ? 5 : 113 }; sm.loaded = null; return { status: 0 }; }
    if (args[0] === 'bootstrap') { if (sm.failBootstrap) return { status: 5 }; if (sm.loaded) return { status: 37 }; sm.loaded = { args: argsOf(fs.readFileSync(args[2])), running: false, runs: 0 }; return { status: 0 }; }
    return { status: 1 };
  };
  const clock = { times: ['2026-12-06T21:10:00+08:00'] , i: 0 };
  const deps = { domain: 'gui/501', agentsPlist, fs, log: [], launchctl, inflight: () => sm.busy ? { ok: false, reason: 'run_lock_held' } : { ok: true },
    now: () => new Date(clock.times[Math.min(clock.i++, clock.times.length - 1)]) };
  const oldSha = crypto.createHash('sha256').update(oldBytes).digest('hex');
  const opts = { oldRoot, newRoot, newConfig: newCfg, oldPlistSha: oldSha, backup, newPlist };
  const isOld = () => sm.loaded && sm.loaded.args[1] === path.join(oldRoot, 'scripts/imap/macos/production-macos.mjs') && fs.readFileSync(agentsPlist).equals(Buffer.from(oldBytes));
  return { sm, deps, opts, clock, isOld, newBytes, agentsPlist, argsOf };
}

test('JC-124 r2 C2 swapClock: 21:00–23:50 only, never a watchdog minute, never across 00:05', () => {
  const ok = s => swapClock(new Date(s)).ok;
  assert.equal(ok('2026-12-06T21:00:00+08:00'), true);
  // r2 ②: count real seconds to 00:05:00 — 23:50:00 leaves exactly 900 s (last allowed); 23:50:01 / 23:50:59 refused.
  assert.equal(ok('2026-12-06T23:50:00+08:00'), true); assert.equal(swapClock(new Date('2026-12-06T23:50:00+08:00')).untilCloseSeconds, 900);
  assert.equal(ok('2026-12-06T23:50:01+08:00'), false); assert.equal(ok('2026-12-06T23:50:59+08:00'), false);
  assert.equal(swapClock(new Date('2026-12-06T23:49:59+08:00')).untilCloseSeconds, 901);
  assert.equal(swapClock(new Date('2026-12-06T23:51:00+08:00')).reason, 'outside_swap_window');
  assert.equal(swapClock(new Date('2026-12-07T00:04:00+08:00')).reason, 'outside_swap_window');
  assert.equal(swapClock(new Date('2026-12-06T20:59:59+08:00')).reason, 'outside_swap_window');
  for (const m of ['03', '05', '07', '33', '35', '37']) assert.equal(swapClock(new Date(`2026-12-06T22:${m}:00+08:00`)).reason, 'watchdog_minute');
  assert.equal(swapClock(new Date('2026-12-06T23:49:00+08:00')).untilCloseSeconds, 960);
});

test('JC-124 r2 C1 rollback from every intermediate state restores the old label, or stops without guessing', t => {
  // 未切: old still loaded -> nothing to do, no bootout.
  let f = fakeLaunchd(t); let r = rollback(f.opts, f.deps);
  assert.equal(r.result, 'already_old'); assert.equal(r.code, 0); assert.ok(!f.sm.calls.includes('bootout'));
  // 僅卸舊: label absent (the review blocker): no bootout needed, backup installed and verified.
  f = fakeLaunchd(t); f.sm.loaded = null; r = rollback(f.opts, f.deps);
  assert.equal(r.result, 'restored_old', JSON.stringify(r)); assert.ok(f.isOld()); assert.ok(!f.sm.calls.includes('bootout'));
  // 半載新: new plist copied, bootstrap failed (label absent) -> old restored.
  f = fakeLaunchd(t); f.sm.loaded = null; fs.writeFileSync(f.agentsPlist, f.newBytes); r = rollback(f.opts, f.deps);
  assert.equal(r.result, 'restored_old'); assert.ok(f.isOld());
  // 已載新: new loaded -> bootout, then old restored.
  f = fakeLaunchd(t); fs.writeFileSync(f.agentsPlist, f.newBytes); f.sm.loaded = { args: f.argsOf(f.newBytes), running: false, runs: 0 }; r = rollback(f.opts, f.deps);
  assert.equal(r.result, 'restored_old'); assert.ok(f.isOld()); assert.equal(f.sm.loaded.runs, 0);
  assert.equal(plistOk(fs.readFileSync(f.agentsPlist), f.opts.oldRoot).length, 0, 'RunAtLoad=false, 00:05 only, old entry');
  // Query error and running job: stop, state untouched, never reported as success.
  f = fakeLaunchd(t); f.sm.error = true; r = rollback(f.opts, f.deps); assert.equal(r.code, 3); assert.equal(r.result, 'stop_query_error');
  f = fakeLaunchd(t); fs.writeFileSync(f.agentsPlist, f.newBytes); f.sm.loaded = { args: f.argsOf(f.newBytes), running: true, runs: 1 };
  r = rollback(f.opts, f.deps); assert.equal(r.result, 'stop_job_running'); assert.ok(!f.sm.calls.includes('bootout'));
  // New loaded but bootout refuses -> stop_cannot_unload (no blind install over a loaded job).
  f = fakeLaunchd(t); fs.writeFileSync(f.agentsPlist, f.newBytes); f.sm.loaded = { args: f.argsOf(f.newBytes), running: false, runs: 0 }; f.sm.failBootout = true;
  r = rollback(f.opts, f.deps); assert.equal(r.result, 'stop_cannot_unload'); assert.equal(r.code, 3);
  // Restore bootstrap fails -> stop_restore_unverified, not success.
  f = fakeLaunchd(t); f.sm.loaded = null; f.sm.failBootstrap = true; r = rollback(f.opts, f.deps); assert.equal(r.result, 'stop_restore_unverified'); assert.equal(r.code, 3);
});

test('JC-124 r2 C1+C2 swap: re-checks clock/in-flight right before each irreversible step; any failure lands back on old', t => {
  let f = fakeLaunchd(t); let r = swap(f.opts, f.deps);
  assert.equal(r.result, 'swapped', JSON.stringify(r)); assert.equal(f.sm.loaded.args.at(-1), '/R/etc/ledger-close.json'); assert.equal(f.sm.loaded.runs, 0);
  assert.ok(f.deps.log.some(x => x.step === 'swap:gate-before-bootout' && x.ok) && f.deps.log.some(x => x.step === 'swap:gate-before-install' && x.ok));
  // Out of window / watchdog minute / cross-midnight / busy: nothing touched.
  for (const time of ['2026-12-06T23:55:00+08:00', '2026-12-06T22:35:00+08:00', '2026-12-07T00:04:30+08:00']) {
    f = fakeLaunchd(t); f.clock.times = [time]; r = swap(f.opts, f.deps);
    assert.equal(r.result, 'kept_current', time); assert.equal(r.oldVerified, true); assert.equal(r.code, 2); assert.ok(!f.sm.calls.includes('bootout'), time); assert.ok(f.isOld());
  }
  f = fakeLaunchd(t); f.sm.busy = true; r = swap(f.opts, f.deps); assert.equal(r.reason, 'run_lock_held'); assert.ok(!f.sm.calls.includes('bootout'));
  // Pre-checks passed at 23:49:50, but by the install step it is 23:50:10: old already unloaded -> restore old, keep current.
  f = fakeLaunchd(t); f.clock.times = ['2026-12-06T23:49:50+08:00', '2026-12-06T23:50:10+08:00']; r = swap(f.opts, f.deps);
  assert.equal(r.result, 'kept_current_after_restore', JSON.stringify(r)); assert.equal(r.rollback.result, 'restored_old'); assert.equal(r.oldVerified, true); assert.equal(r.code, 2); assert.ok(f.isOld());
  // New bootstrap fails after old was unloaded -> rolled back to old.
  f = fakeLaunchd(t); f.sm.failBootstrap = true; const fb = f.sm; const orig = f.deps.launchctl;
  f.deps.launchctl = args => { if (args[0] === 'bootstrap' && String(args[2]) && fs.readFileSync(f.agentsPlist).equals(Buffer.from(f.newBytes))) return { status: 5 }; fb.failBootstrap = false; return orig(args); };
  r = swap(f.opts, f.deps); assert.equal(r.result, 'rolled_back_new_not_verified', JSON.stringify(r)); assert.equal(r.rollback.result, 'restored_old'); assert.equal(r.oldVerified, true); assert.ok(f.isOld());
  // Preconditions: wrong backup or label not on old -> kept current.
  f = fakeLaunchd(t); fs.writeFileSync(f.opts.backup, 'x'); assert.equal(swap(f.opts, f.deps).reason, 'backup_sha_mismatch');
  // r2 ①: "nothing changed" is never reported as "old in place" unless positively verified.
  f = fakeLaunchd(t); f.sm.error = true; r = swap(f.opts, f.deps);
  assert.equal(r.code, 3); assert.equal(r.result, 'stop_old_not_verified'); assert.equal(r.oldVerified, false); assert.equal(r.labelState.state, 'error'); assert.ok(!f.sm.calls.includes('bootout'));
  // Label already absent before the swap (113): restored from the SHA-verified backup and read back as old.
  f = fakeLaunchd(t); f.sm.loaded = null; r = swap(f.opts, f.deps);
  assert.equal(r.result, 'restored_old_from_absent', JSON.stringify(r)); assert.equal(r.code, 2); assert.equal(r.oldVerified, true); assert.ok(f.isOld());
  // Absent and the backup does not verify: stop, never claim old.
  f = fakeLaunchd(t); f.sm.loaded = null; fs.writeFileSync(f.opts.backup, 'tampered'); r = swap(f.opts, f.deps);
  assert.equal(r.code, 3); assert.equal(r.result, 'stop_old_not_verified'); assert.equal(f.sm.loaded, null);
  // Absent, backup ok, but restore bootstrap fails: stop.
  f = fakeLaunchd(t); f.sm.loaded = null; f.sm.failBootstrap = true; r = swap(f.opts, f.deps);
  assert.equal(r.code, 3); assert.equal(r.result, 'stop_restore_from_absent_failed'); assert.equal(r.oldVerified, false);
  // Old args loaded but installed plist differs from the old SHA: not verified old -> stop.
  f = fakeLaunchd(t); fs.writeFileSync(f.agentsPlist, f.newBytes); r = swap(f.opts, f.deps); assert.equal(r.code, 3); assert.equal(r.result, 'stop_old_not_verified');
  assert.equal(queryLabel({ ...f.deps, launchctl: () => ({ status: 113 }) }).state, 'absent');
});

// ---- JC-124 r2 C3/C4/P1: next-day readback ----
function readbackFixture(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'jc124-rb-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const logsDir = path.join(base, 'logs'), ledgerRoot = path.join(base, 'ledger'), codeRoot = path.join(base, 'code');
  fs.mkdirSync(path.join(logsDir, 'launches'), { recursive: true }); fs.mkdirSync(path.join(ledgerRoot, 'daily'), { recursive: true });
  const approved = {};
  for (const rel of CLOSE_SOURCES) { fs.mkdirSync(path.dirname(path.join(codeRoot, rel)), { recursive: true }); fs.writeFileSync(path.join(codeRoot, rel), 'approved ' + rel); approved[rel] = crypto.createHash('sha256').update('approved ' + rel).digest('hex'); }
  const daily = JSON.stringify({ schema: 'imap.daily-blindspot/v1', asOfDate: '2026-12-06', generatedAt: '2026-12-06T16:05:04.700Z', reportStatus: 'interrupted' });
  const dsha = crypto.createHash('sha256').update(daily).digest('hex'); fs.writeFileSync(path.join(ledgerRoot, 'daily', dsha + '.json'), daily);
  const commit = 'a'.repeat(40);
  const rec = (patch = {}) => ({ schema: 'imap.macos-launch/v1', mode: 'ledger-close', status: 'interrupted', asOfDate: '2026-12-06', expectedAsOfDate: '2026-12-06', sha256: dsha,
    written: true, writeOutcome: 'created', writeReasons: [], writeChecks: { bornInLaunch: true }, codeCommit: commit, codeRoot, loadedSources: { ...approved },
    startedAt: '2026-12-06T16:05:04.053Z', finishedAt: '2026-12-06T16:05:11.807Z', exitCode: 0, ...patch });
  const name = '2026-12-06T16-05-04-053Z-ledger-close-111.json';
  const put = (n, v) => fs.writeFileSync(path.join(logsDir, 'launches', n), typeof v === 'string' ? v : JSON.stringify(v));
  const run = () => readback({ logsDir, ledgerRoot, codeRoot, commit, closeDate: '2026-12-07', approved });
  return { put, name, rec, run, codeRoot, approved, logsDir };
}
test('JC-124 r2 C3/C4/P1 readback: approved SHA = loaded = disk; only this slot is parsed; unknown != not written', t => {
  let f = readbackFixture(t); f.put(f.name, f.rec());
  // Damaged unrelated records (watchdog same minute, another date's close) are never parsed.
  f.put('2026-12-06T16-05-00-001Z-watchdog-222.json', '{"trunc'); f.put('2026-12-05T16-05-04-053Z-ledger-close-333.json', '{"trunc');
  let r = f.run(); assert.equal(r.ok, true, JSON.stringify(r.reasons)); assert.equal(r.state, 'verified_write_by_approved_code');
  // This slot damaged / duplicated / missing: stop.
  f = readbackFixture(t); f.put(f.name, '{"trunc'); r = f.run(); assert.equal(r.ok, false); assert.equal(r.state, 'unknown');
  f = readbackFixture(t); f.put(f.name, f.rec()); f.put('2026-12-06T16-05-30-000Z-ledger-close-444.json', f.rec()); assert.equal(f.run().state, 'ambiguous');
  f = readbackFixture(t); assert.equal(f.run().state, 'no_record');
  // C3: disk and receipt agree with each other but not with the approved SHA (the review's synthetic swap).
  f = readbackFixture(t); const rel = CLOSE_SOURCES[1]; fs.writeFileSync(path.join(f.codeRoot, rel), 'swapped');
  const swapped = crypto.createHash('sha256').update('swapped').digest('hex'); f.put(f.name, f.rec({ loadedSources: { ...f.approved, [rel]: swapped } }));
  r = f.run(); assert.equal(r.ok, false); assert.ok(r.reasons.includes('source_not_approved:' + rel));
  f = readbackFixture(t); const partial = { ...f.approved }; delete partial[rel]; f.put(f.name, f.rec({ loadedSources: partial })); assert.equal(f.run().ok, false);
  f = readbackFixture(t); f.put(f.name, f.rec({ codeCommit: 'b'.repeat(40) })); assert.ok(f.run().reasons.includes('code_commit_mismatch'));
  f = readbackFixture(t); f.put(f.name, f.rec({ codeRoot: '/elsewhere' })); assert.ok(f.run().reasons.includes('code_root_mismatch'));
  // P1: birth unknown => unknown (not success); written=false => confirmed_not_written.
  f = readbackFixture(t); f.put(f.name, f.rec({ writeChecks: { bornInLaunch: null } })); r = f.run(); assert.equal(r.ok, false); assert.equal(r.writeState, 'unknown');
  f = readbackFixture(t); f.put(f.name, f.rec({ written: null, writeOutcome: 'unverified', writeReasons: ['birth_time_unknown'] })); assert.equal(f.run().writeState, 'unknown');
  f = readbackFixture(t); f.put(f.name, f.rec({ written: false, writeOutcome: 'already_present' })); r = f.run(); assert.equal(r.writeState, 'confirmed_not_written'); assert.equal(r.ok, false);
  // A 12/5 report offered for the 12/7 close fails.
  f = readbackFixture(t); f.put(f.name, f.rec({ asOfDate: '2026-12-05', expectedAsOfDate: '2026-12-05' })); assert.ok(f.run().reasons.includes('as_of_date_mismatch'));
  f = readbackFixture(t); f.put(f.name, f.rec({ exitCode: 1 })); assert.equal(f.run().ok, false);
});

test('check-config prints paths only and never the credential value', async t => {
  const env = makeEnv(t);
  const r = launch(env, 'check-config'); assert.equal(r.code, 0); assert.equal(r.launch.status, 'OK');
  assert.ok(!JSON.stringify(r.lines).includes('synthetic-only-jc124'));
  const res = spawnSync(process.execPath, [path.join(REPO, 'scripts/imap/macos/production-macos.mjs'), 'check-config', '--config', env.configFile], { encoding: 'utf8' });
  assert.equal(res.status, 4, 'running the entry from the dev checkout is refused'); assert.match(res.stdout, /IMAP_MACOS_DEV_CHECKOUT/);
});
