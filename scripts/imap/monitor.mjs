#!/usr/bin/env node
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { canonicalJson, sha256, weekdayLabel } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { validatePacket } from '../../lecture/新手投資講座/industry-map/lib/packet-validation.mjs';
import { taipeiDate, atomicJson } from '../../lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs';
import { withRunLock } from '../../lecture/新手投資講座/industry-map/pipeline/run-lock.mjs';
import { isTradeDate, defaultCalendar } from '../../lecture/新手投資講座/industry-map/pipeline/calendar.mjs';
import { readProduction } from './read-production.mjs';
const exec = promisify(execFile);
const repo = fileURLToPath(new URL('../../', import.meta.url));
const mockSender = fileURLToPath(new URL('./mock-alert-sender.mjs', import.meta.url));
async function optional(path) { try { return JSON.parse(await readFile(path)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
export async function readSnapshot(reader = readProduction) {
  const latest = JSON.parse(await reader('latest')); const status = JSON.parse(await reader('status'));
  if (!/^202\d{5}-\d{4}-[a-f0-9]{8}$/.test(latest.releaseId ?? '') || !/^[a-f0-9]{64}$/.test(latest.packetSha256 ?? '')) throw Error('READER_IDENTITY_INVALID');
  const manifest = JSON.parse(await reader('release ' + latest.releaseId));
  const bytes = Buffer.from(await reader('packet ' + latest.releaseId)); const packet = JSON.parse(bytes);
  const hash = sha256(bytes);
  if (hash !== latest.packetSha256 || hash !== manifest.files?.['packet.json']?.sha256 || bytes.length !== manifest.files?.['packet.json']?.bytes || packet.releaseId !== latest.releaseId || manifest.releaseId !== latest.releaseId || packet.marketTradeDate !== latest.marketTradeDate || manifest.marketTradeDate !== latest.marketTradeDate || status.activeReleaseId !== latest.releaseId || latest.statusReleaseId !== latest.releaseId || status.schema !== 'imap.status/v1') throw Error('READER_BYTES_OR_STATUS_MISMATCH');
  validatePacket(packet);
  if (manifest.schema !== 'imap.public-release/v1' || !['full', 'critical-early'].includes(manifest.scope) || !['full', 'critical-early'].includes(status.scope) || packet.coverage.directions !== 20 || packet.coverage.repriced !== 20 || packet.coverage.notRepriced.length) throw Error('READER_SCOPE_OR_COVERAGE_INVALID');
  weekdayLabel(packet.marketTradeDate);
  return { latest, status, packet, manifest, bytes, packetSha256: hash };
}
export function conditions(snapshot, now, { summary = false } = {}) {
  const date = taipeiDate(now); const minute = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const { packet, status, manifest } = snapshot; const sameDate = packet.marketTradeDate === date;
  const early = sameDate && (manifest.scope === 'critical-early' || !!manifest.earlyComparison?.earlyReleaseId?.startsWith(date.replaceAll('-', '') + '-'));
  const full = sameDate && manifest.scope === 'full';
  const result = [];
  if (isTradeDate(date, defaultCalendar())) {
    if (minute >= '16:45' && !early) result.push('missing-early');
    if (minute >= '19:30' && !full) result.push('missing-full');
    if (summary && minute >= '23:00') result.push('summary');
  }
  if (status.earlyMismatch) result.push('earlyMismatch');
  if (status.consecutiveFailures >= 2) result.push('consecutive-failures');
  return result;
}
export async function callSender(sender, event, { timeoutMs = 20000 } = {}) {
  try {
    const result = await exec(process.execPath, [sender, '--event-id', event.id, '--text-file', event.textFile], { timeout: timeoutMs, maxBuffer: 65536 });
    const response = JSON.parse(result.stdout);
    if (!['sent', 'deduped', 'rate_limited', 'disabled', 'error'].includes(response.status)) return { status: 'error', reason: 'invalid-response' };
    return { status: response.status, mock: sender === mockSender };
  } catch (e) { return { status: 'error', reason: e.killed ? 'timeout' : 'sender-failure' }; }
}
export async function monitor({ root = join(homedir(), '.local/share/jcv-imap-monitor-v33'), now = new Date(), reader = readProduction, sender = mockSender, timeoutMs, summary = false, captureDocument = false, captureDate = '2026-10-13', captureDirectory = join(repo, 'docs/specs/imap/reviews') } = {}) {
  // This candidate authorizes only the mock sender.
  if (resolve(sender) !== mockSender) throw Error('MOCK_ONLY_UNTIL_P3_REVIEW');
  return withRunLock(root, async () => {
    const outbox = join(root, 'outbox'); await mkdir(outbox, { recursive: true, mode: 0o700 });
    const old = await optional(join(root, 'state/monitor.json')) ?? { active: [], sequence: 0 };
    let snapshot; let active; let failure = null;
    try { snapshot = await readSnapshot(reader); active = conditions(snapshot, now, { summary }); }
    catch { active = ['reader-unavailable']; failure = 'READER_UNAVAILABLE_OR_INVALID'; }
    const date = taipeiDate(now); const previous = old.date === date ? old.active : [];
    const events = active.filter(type => !previous.includes(type));
    const recoverable = old.active.filter(type => type !== 'summary' && (!type.startsWith('missing-') || old.date === date));
    if (recoverable.length && !active.filter(type => type !== 'summary').length && snapshot?.status.status === 'normal' && snapshot.status.reasonCode === 'OK' && snapshot.status.consecutiveFailures === 0) events.push('recovered');
    let sequence = old.sequence;
    for (const type of events) {
      const id = `imap-${date}-${type}-${++sequence}`; const textFile = join(outbox, id + '.txt');
      try { await writeFile(textFile, `IMAP ${weekdayLabel(date)} ${type}\nrelease=${snapshot?.latest.releaseId ?? 'unavailable'}\npacketSHA=${snapshot?.packetSha256 ?? 'unavailable'}\n`, { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
      if (!await optional(join(outbox, id + '.json'))) await atomicJson(join(outbox, id + '.json'), { id, type, date, dateLabel: weekdayLabel(date), createdAt: now.toISOString(), textFile, state: 'pending', attempts: 0 });
    }
    // Persist the incident state before delivery; restart uses the same event ID.
    await atomicJson(join(root, 'state/monitor.json'), { date, active, sequence, checkedAt: now.toISOString(), failure, releaseId: snapshot?.latest.releaseId ?? null });
    const delivery = [];
    for (const name of (await readdir(outbox)).sort().filter(n => n.endsWith('.json'))) {
      const path = join(outbox, name); const event = await optional(path);
      if (['sent', 'deduped', 'expired'].includes(event.state)) continue;
      if (event.date < date) {
        await atomicJson(path, { ...event, state: 'expired', expiredAt: now.toISOString() });
        delivery.push({ eventId: event.id, status: 'expired', mock: true });
        continue;
      }
      const result = await callSender(sender, event, { timeoutMs });
      await atomicJson(path, { ...event, state: result.status, attempts: event.attempts + 1, result, attemptedAt: now.toISOString(), history: [...(event.history ?? []), { ...result, attemptedAt: now.toISOString() }] });
      delivery.push({ eventId: event.id, ...result });
    }
    if (captureDocument && snapshot && date === captureDate && snapshot.packet.marketTradeDate === date && snapshot.manifest.scope === 'critical-early' && snapshot.status.status === 'normal' && snapshot.status.reasonCode === 'OK' && snapshot.status.consecutiveFailures === 0) {
      const receiptDir = join(root, 'early', snapshot.latest.releaseId); await mkdir(receiptDir, { recursive: true, mode: 0o700 });
      for (const [name, bytes] of [['packet.json', snapshot.bytes], ['release.json', canonicalJson(snapshot.manifest)], ['latest.json', canonicalJson(snapshot.latest)], ['status.json', canonicalJson(snapshot.status)]]) {
        try { await writeFile(join(receiptDir, name), bytes, { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST' || !Buffer.from(await readFile(join(receiptDir, name))).equals(Buffer.from(bytes))) throw e; }
      }
      const path = join(captureDirectory, date + '-early-release.md');
      const doc = `# ${weekdayLabel(date)} 正式早版 reader 原件\n\n- releaseId: ${snapshot.latest.releaseId}\n- packet SHA256: ${snapshot.packetSha256}\n- scope: critical-early\n- status: normal / OK / consecutiveFailures=0\n- checkedAt: ${now.toISOString()}\n- reader: pinned jcv-imap-reader; release/packet 固定 releaseId，manifest 所列 packet SHA/bytes 與 latest/status 均已驗。\n- 原件: ${receiptDir}\n- 只證發布原件與身份；不宣稱行情雙證，不用合成或歷史包代替。\n`;
      try { await writeFile(path, doc, { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
    return { status: failure ? 'reader-unavailable' : 'checked', dateLabel: weekdayLabel(date), events, active, delivery, sender: 'mock', releaseId: snapshot?.latest.releaseId ?? null };
  });
}
if (isMainModule(import.meta.url)) {
  try { console.log(canonicalJson(await monitor({ summary: process.argv.includes('--summary'), captureDocument: process.argv.includes('--capture-early'), ...(process.env.IMAP_EARLY_REVIEW_DIR ? { captureDirectory: process.env.IMAP_EARLY_REVIEW_DIR } : {}) }))); }
  catch { console.error('MONITOR_STOP'); process.exitCode = 2; }
}
