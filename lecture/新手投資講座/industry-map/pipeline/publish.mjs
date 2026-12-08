import { mkdir, readFile, writeFile, readdir, readlink, symlink, rename, rm, lstat } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import { realpathSync, existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { canonicalJson, sha256, requireGate, GateError } from '../lib/core-data.mjs';
import { validateMarket } from './market-ingest.mjs';
import { snapshotCalendar } from './calendar.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { assemble } from './assemble.mjs';
import { atomicJson } from './finmind-budget.mjs';
import { withFileLock } from './run-lock.mjs';
import { renderPageV3 } from '../render/page-v3.mjs';
import { marketSummary } from '../render/market-summary.mjs';
import { scanPageV2Bytes, PAGE_V2_RELEASE_FILES } from '../render/output-gates-v2.mjs';
const fontFiles = Object.fromEntries(['InterVariable.woff2', 'OFL.txt'].map(name => ['assets/fonts/' + name, readFileSync(new URL('../render/assets/fonts/' + name, import.meta.url))]));
import { scanPublicBytes, browserGate } from '../render/output-gates.mjs';
const repo = realpathSync(fileURLToPath(new URL('../../../../', import.meta.url)));
export function dataRoot(root) {
  const path = resolve(root); let existing = path;
  while (!existsSync(existing)) existing = dirname(existing);
  const physical = resolve(realpathSync(existing), path.slice(existing.length).replace(/^\//, ''));
  requireGate(physical !== repo && !physical.startsWith(repo + '/') && !physical.includes('/site/'), 'G-PROV-01', 'state root must be external and outside site');
  return physical;
}
export async function readStatus(root) {
  try { return JSON.parse(await readFile(join(root, 'site/status.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw new GateError('IMAP_STATUS_INVALID', 'status unavailable'); }
}
const PUBLIC_FAILURE_MESSAGES = Object.freeze({
  'G-CAL-01': '交易日或來源狀態尚無法確認',
  'G-DATA-01': '來源日期與預期不符',
  'G-DATA-02': '來源尚未提供當日完整資料',
  'G-DATA-03': '資料完整性檢查未通過',
  'G-DATA-04': '抽樣覆蓋尚未達標',
  'G-DATA-05': '每日變動資料尚無法確認',
  'G-DET-01': '輸出一致性檢查未通過',
  'G-DIFF-01': '變更對照檢查未通過',
  'G-ENG-01': '計算檢查未通過',
  'G-ENG-03': '規則有效性檢查未通過',
  'G-PROV-01': '來源完整性檢查未通過',
  'G-PUB-01': '發布檢查未通過',
  'G-REND-01': '頁面資料一致性檢查未通過',
  'G-REND-03': '頁面輸出安全檢查未通過',
});
export function publicFailureMessage(value, reasonCode = 'IMAP_RUNTIME_ERROR') {
  // `value` is deliberately never copied. Error text is an untrusted free-form channel and
  // secret shapes cannot be exhaustively recognized; only this closed, reviewed catalogue is public.
  void value;
  return Object.hasOwn(PUBLIC_FAILURE_MESSAGES, reasonCode) ? PUBLIC_FAILURE_MESSAGES[reasonCode] : '更新程序未完成';
}
/** Separate flock inode plus legacy mkdir gate; helper cleans up on parent death. */
export async function siteLock(root, callback) {
  return withFileLock(join(root, 'state/publish.flock'), callback, { busyCode: 'IMAP_PUBLISH_BUSY', busyMessage: 'publisher lock held', legacyDirectory: join(root, 'state/publish.lock') });
}
export async function activeRelease(root) {
  try {
    const target = await readlink(join(root, 'site/current'));
    requireGate(/^releases\/[0-9]{8}-[0-9]{4}-[a-f0-9]{8}$/.test(target), 'G-PUB-01', 'invalid current pointer');
    return target.slice('releases/'.length);
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
export async function switchCurrent(root, releaseId) {
  requireGate(/^[0-9]{8}-[0-9]{4}-[a-f0-9]{8}$/.test(releaseId), 'G-PUB-01', 'invalid release identity');
  const temp = join(root, 'site/.current-' + randomUUID());
  try { await symlink('releases/' + releaseId, temp); await rename(temp, join(root, 'site/current')); }
  finally { await rm(temp, { force: true }); }
}
export function publicFiles(result, market, { scope = 'full', fullMarket = market, earlyComparison = null, rubric, rubricBytes } = {}) {
  const releaseId = result.packet.packet.releaseId;
  const stocks = fullMarket.stocks.map(row => Object.fromEntries(['code', 'name', 'market', 'industryCode', 'industry', 'date', 'dateLabel', 'close', 'dailyChangePct', 'dailyChangeReasons', 'windows'].map(key => [key, key === 'dailyChangeReasons' ? row[key] ?? [] : row[key]])));
  const approvedRubricBytes = rubricBytes ?? readFileSync(new URL('../research/rubric/' + result.assembled.rubric.version + '.json', import.meta.url));
  const files = {
    'index.html': renderPageV3(result.packet.packet, { rubric: rubric ?? JSON.parse(String(approvedRubricBytes)), rubricBytes: approvedRubricBytes, marketSummary: marketSummary(fullMarket), scope, fullMarketTradeDate: fullMarket.tradeDate }),
    'data/stocks.json': canonicalJson({ tradeDate: fullMarket.tradeDate, stocks }),
    'packet.json': result.packet.bytes, ...fontFiles
  };
  // Keep incomplete notes visible in review renders, but reject a publishable file set.
  requireGate(!/class="factor-note fs-missing"|data-seat-note="unexplained"/.test(files['index.html']), 'G-REND-01', 'incomplete factor evidence or unexplained seat');
  files['release.json'] = canonicalJson({ schema: 'imap.public-release/v1', scope, fullMarketTradeDate: fullMarket.tradeDate, earlyComparison, releaseId, marketTradeDate: result.assembled.marketTradeDate, judgment: result.assembled.judgment, rubric: result.assembled.rubric, coverage: result.assembled.coverage, files: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, { sha256: sha256(bytes), bytes: Buffer.byteLength(bytes) }])) });
  return files;
}
export async function verifyRelease(root, releaseId, { canaries = [] } = {}) {
  const directory = join(root, 'site/releases', releaseId);
  requireGate((await lstat(directory)).isDirectory(), 'G-PUB-01', 'release directory invalid');
  const manifest = JSON.parse(await readFile(join(root, 'manifests', releaseId + '.json'), 'utf8'));
  requireGate(manifest.releaseId === releaseId, 'G-PUB-01', 'release manifest identity mismatch');
  // Older full releases remain valid rollback/reconciliation baselines.
  const v2 = Object.hasOwn(manifest.files, 'assets/fonts/InterVariable.woff2');
  const allowedFiles = v2 ? PAGE_V2_RELEASE_FILES : ['index.html', 'data/stocks.json', 'packet.json', 'release.json'];
  async function inventory(dir, prefix = '') {
    const names = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const name = prefix + entry.name;
      requireGate(!entry.isSymbolicLink(), 'G-PROV-01', 'release symlink invalid');
      if (entry.isDirectory()) {
        requireGate(allowedFiles.some(file => file.startsWith(name + '/')), 'G-PROV-01', 'unexpected release directory');
        names.push(...await inventory(join(dir, entry.name), name + '/'));
      } else names.push(name);
    }
    return names;
  }
  requireGate((await inventory(directory)).sort().join('|') === [...allowedFiles].sort().join('|') && Object.keys(manifest.files).sort().join('|') === [...allowedFiles].sort().join('|'), 'G-PROV-01', 'unexpected release files');
  const files = {};
  for (const [name, info] of Object.entries(manifest.files)) {
    requireGate(allowedFiles.includes(name), 'G-PUB-01', 'invalid file identity');
    const path = join(directory, name);
    requireGate((await lstat(path)).isFile() && !(await lstat(join(directory, 'data'))).isSymbolicLink(), 'G-PUB-01', 'release symlink invalid');
    const bytes = await readFile(path); requireGate(sha256(bytes) === info.sha256 && bytes.length === info.bytes, 'G-PUB-01', 'copied payload hash mismatch'); files[name] = bytes;
  }
  (v2 ? scanPageV2Bytes : scanPublicBytes)(files, { canaries, privateNames: manifest.privateNames ?? [], allowedFiles }); return files;
}

/** Retain all releases from the latest 60 distinct market trade dates. */
export async function retainRecentReleases(root, { candidate, limit = 60 } = {}) {
  const directory = join(root, 'site/releases'); const active = await activeRelease(root); const previous = (await readStatus(root))?.previousReleaseId;
  const rows = [];
  for (const name of await readdir(directory)) {
    requireGate(/^[0-9]{8}-[0-9]{4}-[a-f0-9]{8}$/.test(name), 'G-PUB-01', 'unknown release directory');
    const item = JSON.parse(await readFile(join(root, 'manifests', name + '.json'), 'utf8'));
    requireGate(item.releaseId === name && /^\d{4}-\d{2}-\d{2}$/.test(item.marketTradeDate), 'G-PUB-01', 'retention manifest invalid');
    rows.push({ name, date: item.marketTradeDate });
  }
  const keep = new Set([...new Set(rows.map(r => r.date))].sort().reverse().slice(0, limit));
  for (const row of rows) if (!keep.has(row.date) && ![candidate, active, previous].includes(row.name)) {
    requireGate((await lstat(join(directory, row.name))).isDirectory(), 'G-PUB-01', 'retention path invalid');
    await rm(join(directory, row.name), { recursive: true });
    // Internal receipts remain for audit; only served historical payloads are retired.
  }
}

export async function writeRunStatus(root, { status, reasonCode, failureMessage, nextExpectedAt, attemptedAt = new Date().toISOString(), success = false, previousReleaseId, scope, earlyComparison } = {}) {
  await mkdir(join(root, 'site'), { recursive: true }); const previous = await readStatus(root);
  const activeReleaseId = await activeRelease(root);
  const comparison = earlyComparison === undefined ? previous?.earlyComparison ?? null : earlyComparison;
  const failures = success ? 0 : (previous?.consecutiveFailures ?? 0) + 1;
  const state = { schema: 'imap.status/v1', scope: scope ?? previous?.scope ?? 'full', earlyComparison: comparison, earlyConfirmed: comparison?.state === 'earlyConfirmed', earlyMismatch: comparison?.state === 'earlyMismatch', status, reasonCode, waitingReason: reasonCode?.startsWith('IMAP_EARLY_NOT_AVAILABLE') ? reasonCode : null, activeReleaseId, previousReleaseId: previousReleaseId ?? previous?.previousReleaseId ?? null, lastFailure: success ? previous?.lastFailure ?? null : { reasonCode, attemptedAt, message: publicFailureMessage(failureMessage, reasonCode) }, lastAttemptAt: attemptedAt, lastSuccessAt: success ? attemptedAt : previous?.lastSuccessAt ?? null, nextExpectedAt, consecutiveFailures: failures, notificationPending: failures >= 2 || comparison?.state === 'earlyMismatch' };
  requireGate(Number.isFinite(Date.parse(nextExpectedAt)), 'IMAP_STATUS_INVALID', 'expected deadline unavailable');
  await atomicJson(join(root, 'site/status.json'), state);
  // Local notification queue only; external delivery belongs to O1.
  if (failures >= 2 || comparison?.state === 'earlyMismatch') { await mkdir(join(root, 'notifications'), { recursive: true }); await atomicJson(join(root, 'notifications/pending.json'), { reasonCode: comparison?.state === 'earlyMismatch' ? 'earlyMismatch' : reasonCode, failures, attemptedAt, earlyComparison: comparison }); }
  return state;
}
async function codeClosure() {
  const base = fileURLToPath(new URL('../', import.meta.url)); const entries = {};
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name === 'archive' || entry.name === 'test') continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if ((entry.name.endsWith('.mjs') && !entry.name.endsWith('.test.mjs')) || entry.name.endsWith('.json') || entry.name.endsWith('.jsonl') || /\.(css|js|cjs|txt|woff2)$/.test(entry.name)) entries[path.slice(repo.length + 1)] = sha256(await readFile(path));
    }
  }
  await walk(base);
  const engine = 'frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs'; entries[engine] = sha256(await readFile(join(repo, engine)));
  return entries;
}
/** Reassemble authorized inputs, stage the complete public file manifest, check, then rename. */
export async function publish({ input, root, nextExpectedAt, failedNextExpectedAt = nextExpectedAt, preview = false, canaries = [] }) {
  root = dataRoot(root);
  return siteLock(root, async () => {
    let success = false; let reasonCode = 'IMAP_RUNTIME_ERROR'; let failureMessage; let previousReleaseId; let staging;
    try {
      if (input.scope === 'critical-early') {
        requireGate(input.baseline?.assembled, 'G-DIFF-01', 'early release comparison baseline unavailable');
        requireGate(input.fullMarket?.schema === 'imap.market/v1' && input.fullMarket.tradeDate <= input.evaluationDate, 'G-PROV-01', 'prior full market unavailable');
        validateMarket(input.fullMarket, { expectedTradeDate: input.fullMarket.tradeDate, calendar: snapshotCalendar(input.fullMarket, input.calendar), representativeCodes: input.judgment.directions.map(r => r.representative.code), criticalCodes: criticalCodes(input.judgment), baseline: input.fullMarketLineage?.marketBaseline ?? null, evidenceRoot: input.fullMarketLineage?.evidenceRoot ?? null });
      }
      const result = assemble(input); const files = publicFiles(result, input.market, input); const second = publicFiles(assemble(input), input.market, input);
      requireGate(Object.keys(files).sort().join('|') === Object.keys(second).sort().join('|') && Object.entries(files).every(([name, bytes]) => Buffer.from(bytes).equals(Buffer.from(second[name]))), 'G-DET-01', 'candidate rendering nondeterministic');
      const releaseId = result.packet.packet.releaseId; previousReleaseId = await activeRelease(root);
      if (previousReleaseId === releaseId) previousReleaseId = (await readStatus(root))?.previousReleaseId ?? null;
      staging = join(root, 'staging', releaseId + '-' + randomUUID()); await mkdir(join(staging, 'data'), { recursive: true, mode: 0o700 });
      for (const [name, bytes] of Object.entries(files)) { await mkdir(dirname(join(staging, name)), { recursive: true, mode: 0o700 }); await writeFile(join(staging, name), bytes, { mode: 0o600, flag: 'wx' }); }
      // Read actual staged bytes, never a fresh render after S6.
      const staged = Object.fromEntries(await Promise.all(Object.keys(files).map(async name => [name, await readFile(join(staging, name))])));
      const privateNames = new Set(['課堂主稿.json', 'notes-private.json']);
      const collectPrivate = value => {
        if (!value || typeof value !== 'object') return;
        if (typeof value.internalRef === 'string') {
          const name = basename(value.internalRef);
          // These four names are the explicit public contract; the private path is still forbidden.
          if (!['index.html', 'stocks.json', 'packet.json', 'release.json'].includes(name)) privateNames.add(name);
        }
        for (const child of Object.values(value)) if (child && typeof child === 'object') collectPrivate(child);
      }; collectPrivate(input.judgment);
      const gates = [...result.gates, ...scanPageV2Bytes(staged, { canaries, privateNames: [...privateNames], allowedFiles: PAGE_V2_RELEASE_FILES }), ...await browserGate(staged)];
      const manifest = { schema: 'imap.internal-release/v1', scope: input.scope ?? 'full', earlyComparison: input.earlyComparison ?? null, releaseId, marketTradeDate: result.assembled.marketTradeDate, inputs: { runDate: input.runDate, judgmentSha256: sha256(input.judgmentBytes), rubricSha256: sha256(input.rubricBytes), marketSha256: sha256(canonicalJson(input.market)), fullMarketSha256: sha256(canonicalJson(input.fullMarket ?? input.market)), filingsSha256: sha256(canonicalJson(input.filings)), calendarSha256: sha256(canonicalJson(input.calendar)), rawSha256: input.market.source.rawSha256, officialAnchors: input.market.anchors.checked }, codeClosure: await codeClosure(), gates, privateNames: [...privateNames].sort(), files: Object.fromEntries(Object.entries(staged).map(([name, bytes]) => [name, { sha256: sha256(bytes), bytes: bytes.length }])) };
      await mkdir(join(root, 'manifests'), { recursive: true });
      if (preview) return { status: 'PREVIEW_GATES_PASS_NOT_PUBLISHED', releaseId, staging, gates };
      const target = join(root, 'site/releases', releaseId); await mkdir(join(target, 'data'), { recursive: true });
      for (const [name, bytes] of Object.entries(staged)) {
        await mkdir(dirname(join(target, name)), { recursive: true });
        try { await writeFile(join(target, name), bytes, { mode: 0o600, flag: 'wx' }); }
        catch (error) { if (error.code !== 'EEXIST') throw error; requireGate(sha256(await readFile(join(target, name))) === sha256(bytes), 'G-PUB-01', 'immutable release collision'); }
      }
      await atomicJson(join(root, 'manifests', releaseId + '.json'), manifest);
      await verifyRelease(root, releaseId, { canaries });
      await retainRecentReleases(root, { candidate: releaseId });
      await switchCurrent(root, releaseId); success = true; reasonCode = 'OK';
      return { status: 'LOCAL_PUBLISHED', releaseId, staging, path: target, gates: [...gates, 'G-PUB-01'] };
    } catch (error) { reasonCode = error instanceof GateError ? error.code : 'IMAP_RUNTIME_ERROR'; failureMessage = error?.message; throw new GateError(reasonCode, 'publication stopped', { cause: error }); }
    finally { if (!preview) await writeRunStatus(root, { status: success ? 'normal' : 'stopped', reasonCode, failureMessage, nextExpectedAt: success ? nextExpectedAt : failedNextExpectedAt, success, previousReleaseId: success ? previousReleaseId : undefined, scope: input.scope, earlyComparison: success ? input.earlyComparison : undefined }); }
  });
}
