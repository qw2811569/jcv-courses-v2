#!/usr/bin/env node
import { isMainModule } from '../lib/is-main-module.mjs';
import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJson, sha256, weekdayLabel, offsetDate, dateValue, requireGate } from '../lib/core-data.mjs';
import { defaultCalendar, expectedTradeDate, isTradeDate, snapshotCalendar } from './calendar.mjs';
import { loadFinmindCredential, safeFailure } from './finmind-credential.mjs';
import { createBudgetFetch, atomicJson, taipeiDate } from './finmind-budget.mjs';
import { checkApproval } from './approval-gate.mjs';
import { ingestEarlyMarket, earlyFetch } from './early-market.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { validateJudgment, validateRubric } from '../lib/judgment-validation.mjs';
import { RENEWAL_VERSION } from '../lib/rubric-contract.mjs';
import { selectRenewalBaseline } from './renewal-baseline.mjs';
import { runScope, timedReleaseId } from './run-mode.mjs';
import { findEarlyRelease, reconcileEarly } from './early-reconcile.mjs';
import { validateMarket, admitOfficialMarket } from './market-ingest.mjs';
import { admissionLineage } from './market-lineage.mjs';
import { ingestMarket, marketRequestPlan, marketMetrics } from './market-ingest.mjs';
import { ingestFilings, FILINGS_SOURCES } from './filings.mjs';
import { validateFilings } from './assemble.mjs';
import { admitBaseline } from './baseline-admission.mjs';
import { withRunLock, RUN_LOCK_MAX_WAIT_SECONDS } from './run-lock.mjs';
import { defaultDataRoot, prepareCacheReplay } from './raw-store.mjs';
import { publish, dataRoot, writeRunStatus, readStatus, siteLock, activeRelease } from './publish.mjs';
import { officialActionUrls } from './official-actions.mjs';
import { TPEX_DELISTING_URL, TWSE_PROFILE_URL, TPEX_PROFILE_URL } from './market-migrations.mjs';
import { officialUniverseDependencies } from './official-universe.mjs';
import { stopDetail } from './stop-detail.mjs';
const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const base = new URL('../', import.meta.url);
async function boundedReplay({ root, token, urls, baseline, tradeDate, historicalReplay = false }) {
  let replay = await prepareCacheReplay({ root, token, urls });
  if (!replay.complete || !baseline) return replay;
  const profiles = [];
  for (const [url, market] of [[TWSE_PROFILE_URL, 'TWSE'], [TPEX_PROFILE_URL, 'TPEx']]) {
    const rows = await (await replay.fetch(url)).json();
    requireGate(Array.isArray(rows), 'G-DATA-03', 'cached official profile schema invalid');
    for (const row of rows) { const code = String(row['公司代號'] ?? row.SecuritiesCompanyCode ?? ''); if (/^\d{4}$/.test(code)) profiles.push({ code, market }); }
  }
  const dependencies = officialUniverseDependencies({ baseline, profiles, tradeDate });
  if (!dependencies.actionSources) return replay;
  const initial = officialActionUrls(tradeDate, { baselineDate: baseline.tradeDate });
  replay = await prepareCacheReplay({ root, token, urls: [...urls, ...initial] });
  if (!replay.complete) {
    requireGate(!historicalReplay, 'G-DATA-03', 'historical replay action closure missing');
    return replay;
  }
  const pages = [];
  for (const url of initial.filter(value => value.startsWith(TPEX_DELISTING_URL + '?'))) {
    const doc = await (await replay.fetch(url)).json(); const table = doc.tables?.[0]; const year = new URL(url).searchParams.get('date');
    requireGate(doc.date === year && table && Array.isArray(table.data) && Number.isInteger(Number(table.totalCount)) && Number(table.totalCount) >= table.data.length, 'G-DATA-03', 'cached action root invalid');
    for (let offset = table.data.length; offset < Number(table.totalCount); offset += 10) {
      const page = new URL(TPEX_DELISTING_URL);
      for (const [key, value] of Object.entries({ date: year, response: 'json', 'paging-offset': String(offset), 'paging-size': '10', 'paging-table': '0', 'paging-order': '0', 'paging-dir': 'asc' })) page.searchParams.set(key, value);
      pages.push(String(page));
    }
  }
  replay = await prepareCacheReplay({ root, token, urls: [...urls, ...initial, ...pages] });
  requireGate(!historicalReplay || replay.complete, 'G-DATA-03', 'historical replay action closure missing');
  return replay;
}
export function nextDeadline(now, calendar) {
  let date = taipeiDate(now);
  for (let i = 0; i < 32; i++, date = offsetDate(date, 1)) {
    const deadline = date + 'T19:30:00+08:00';
    if (isTradeDate(date, calendar) && Date.parse(deadline) > now.getTime()) return deadline;
  }
  throw new Error('calendar deadline unavailable');
}
/** Full-market deadline after publishing trade date D: the next session after D, 19:30 Taipei. */
export function deadlineAfterTradeDate(tradeDate, calendar) {
  dateValue(tradeDate); let date = offsetDate(tradeDate, 1);
  for (let i = 0; i < 32; i++, date = offsetDate(date, 1)) if (isTradeDate(date, calendar)) return date + 'T19:30:00+08:00';
  throw new Error('calendar deadline unavailable');
}
const validDeadline = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
export const DEFAULT_SCHEDULED_LOCK_WAIT_SECONDS = 300;
/** Scheduled publisher waits for run.lock; manual runs and preview stay nonblock. */
export function runLockWaitSeconds({ scheduled = false, preview = false, env = process.env } = {}) {
  if (!scheduled || preview) return 0;
  const raw = env.IMAP_RUN_LOCK_WAIT_SECONDS;
  if (raw === undefined || raw === '') return DEFAULT_SCHEDULED_LOCK_WAIT_SECONDS;
  requireGate(/^[0-9]{1,4}$/.test(raw) && Number(raw) <= RUN_LOCK_MAX_WAIT_SECONDS, 'IMAP_LOCK_UNAVAILABLE', 'invalid IMAP_RUN_LOCK_WAIT_SECONDS');
  return Number(raw);
}
export function trialEnd(start, calendar) {
  let date = start; let sessions = 0;
  for (let i = 0; i < 32; i++, date = offsetDate(date, 1)) if (isTradeDate(date, calendar) && ++sessions === 5) return date;
  throw new Error('trial calendar unavailable');
}
export async function runLive(options = {}) {
  const diagnostics = { step: 'S1' };
  const root = dataRoot(options.root ?? defaultDataRoot());
  const attemptId = randomUUID(); const startedAt = new Date().toISOString();
  const attempts = join(root, 'runs/attempts'); await mkdir(attempts, { recursive: true, mode: 0o700 });
  const save = (phase, value) => writeFile(join(attempts, attemptId + '-' + phase + '.json'), canonicalJson({ schema: 'imap.attempt/v1', attemptId, startedAt, ...value }), { flag: 'wx', mode: 0o600 });
  try {
    const waitSeconds = options.runLockWaitSeconds ?? runLockWaitSeconds({ scheduled: options.scheduled, preview: options.preview });
    return await withRunLock(root, async () => {
      await save('start', { state: 'started', runDate: options.runDate ?? null, evaluationDate: options.evaluationDate ?? null, scheduled: !!options.scheduled, historicalReplay: !!options.historicalReplay });
      let report;
      const ledgerRoot = options.ledgerRoot ?? join(root, 'prediction-ledger');
      try { report = await runLiveLocked({ ...options, root, attemptId, ledgerRoot, diagnostics }); }
      catch (error) {
        report = { ...safeFailure(error), stopDetail: stopDetail(error, diagnostics), attemptId, finmind: { actualCalls: 0, cacheHits: 0, quota: null }, finmindCalls: 0 };
        const previous = await readStatus(root);
        const nextExpectedAt = Number.isFinite(Date.parse(previous?.nextExpectedAt)) ? previous.nextExpectedAt : new Date().toISOString();
        await siteLock(root, () => writeRunStatus(root, { status: 'stopped', reasonCode: report.reasonCode, failureMessage: error?.message, nextExpectedAt }));
        await atomicJson(join(root, 'runs/latest.json'), report);
      }
      await save('finish', { state: 'finished', finishedAt: new Date().toISOString(), report });
      if (!options.preview && !options.historicalReplay) {
        let ledger;
        try {
          const { ledgerSidecar } = await import('../ledger/daily.mjs');
          ledger = await ledgerSidecar({ root, ledgerRoot, asOfDate: taipeiDate(options.now ?? new Date()), now: (options.now ?? new Date()).toISOString(), receipt: report }, options.ledgerDaily);
        } catch {
          ledger = { reportStatus: 'ledger_failed', issues: [{ code: 'ledger_failed' }] };
          await atomicJson(join(root, 'runs/ledger-module-failure.json'), { ...ledger, asOfDate: taipeiDate(options.now ?? new Date()) }).catch(() => {});
        }
        return { ...report, attemptId };
      }
      return { ...report, attemptId };
    }, { waitSeconds });
  } catch (error) {
    if (error.code !== 'IMAP_RUN_BUSY') throw error;
    const report = { ...safeFailure(error), attemptId, state: 'lock-busy-not-started' };
    await save('busy', report); return report;
  }
}

async function runLiveLocked({ root, attemptId, ledgerRoot, diagnostics, evaluationDate, runDate, now = new Date(), preview = false, scheduled = false, historicalReplay = false, judgmentBundleId = '2026-10-09-b', fetchImpl = fetch }) {
  requireGate(/^[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9-]{1,32}$/.test(judgmentBundleId), 'G-ENG-02', 'invalid judgment bundle id');
  try { dateValue(runDate); } catch { requireGate(false, 'G-ENG-02', 'explicit runDate required'); }
  root = dataRoot(root); const calendar = defaultCalendar(); let date;
  try {
    date = evaluationDate ?? expectedTradeDate(now.toISOString().replace(/\.\d{3}Z$/, 'Z'), calendar);
    requireGate(date !== 'unknown' && isTradeDate(date, calendar), 'G-CAL-01', 'evaluation date unavailable');
  } catch (error) {
    if (error?.code === 'G-CAL-01') throw error;
    requireGate(false, 'G-CAL-01', 'evaluation date unavailable');
  }
  await mkdir(join(root, 'runs'), { recursive: true });
  await atomicJson(join(root, 'runs/input-manifest.json'), { schema: 'imap.run-input/v1', runDate, runDateLabel: weekdayLabel(runDate), evaluationDate: date, evaluationDateLabel: weekdayLabel(date), marketTradeDate: date, judgmentBundleId });
  // A failed or early-only attempt keeps the pending full-market deadline;
  // only a full release for trade date D moves it to the session after D.
  const pendingDeadline = validDeadline((await readStatus(root).catch(() => null))?.nextExpectedAt) ?? nextDeadline(now, calendar);
  let nextExpectedAt = pendingDeadline; let budget; let cacheComplete = false; let metrics; let publishAttempted = false; let report; let scope = 'full'; let endpoints = null;
  try {
    diagnostics.step = 'S2';
    requireGate(!(scheduled && historicalReplay), 'IMAP_HISTORICAL_REPLAY_FORBIDDEN', 'scheduled attempt cannot replay historical filings');
    const judgmentBytes = await readFile(new URL('research/judgment/' + judgmentBundleId + '.json', base), 'utf8'); const judgment = JSON.parse(judgmentBytes);
    requireGate(judgment.bundleId === judgmentBundleId, 'G-ENG-02', 'bundle filename/id mismatch');
    requireGate(['2026-09-27-legacy929', '2026-10-09-negval', RENEWAL_VERSION].includes(judgment.rubricVersion), 'G-ENG-01', 'unknown rubric version');
    const rubricBytes = await readFile(new URL('research/rubric/' + judgment.rubricVersion + '.json', base), 'utf8'); const rubric = JSON.parse(rubricBytes);
    diagnostics.step = 'S1';
    scope = runScope({ now, tradeDate: date, calendar, scheduled });
    diagnostics.step = 'S2';
    if (scope === 'skip') {
      const report = { status: 'NO_EARLY_SESSION', attemptId, date, dateLabel: weekdayLabel(date), finmindCalls: 0, finmind: { actualCalls: 0, cacheHits: 0, quota: null } };
      await atomicJson(join(root, 'runs/latest.json'), report); return report;
    }
    const early = await findEarlyRelease(root, date);
    if (scope === 'critical-early' && early) {
      const report = { status: 'EARLY_ALREADY_PUBLISHED', attemptId, releaseId: early.releaseId, scope, date, dateLabel: weekdayLabel(date), finmindCalls: 0, finmind: { actualCalls: 0, cacheHits: 0, quota: null } };
      await atomicJson(join(root, 'runs/latest.json'), report); return report;
    }
    // Reject an inadmissible approval before consuming the shared data quota.
    requireGate(rubric.effectiveFrom <= date && date <= rubric.effectiveTo, 'G-ENG-03', 'rules outside effective window');
    requireGate(canonicalJson(JSON.parse(rubricBytes)) === canonicalJson(rubric), 'G-ENG-03', 'rubric bytes/object mismatch');
    const approval = checkApproval({ bundle: judgment, bundleBytes: judgmentBytes, rubricBytes, root: repositoryRoot, evaluationDate: date, runDate });
    try { validateJudgment(judgment); validateRubric(rubric); }
    catch { requireGate(false, 'G-ENG-01', 'judgment/rubric validation failed'); }
    if (!preview && !historicalReplay) {
      try { const { captureAdoption } = await import('../ledger/registration.mjs'); await captureAdoption({ root, ledgerRoot, input: { judgment, judgmentBytes, rubric, rubricBytes, evaluationDate: date, runDate }, repositoryRoot, now: now.toISOString() }); }
      catch {
        const pending = join(root, 'runs/ledger-adoptions');
        await mkdir(pending, { recursive: true }).then(() => writeFile(join(pending, sha256(judgmentBytes + canonicalJson(approval.approval)) + '.json'), canonicalJson({ schema: 'imap.ledger-adoption-pending/v1', asOfDate: taipeiDate(now), now: now.toISOString(), input: { judgment, judgmentBytes, rubric, rubricBytes, evaluationDate: date, runDate }, repositoryRoot }), { flag: 'wx', mode: 0o600 })).catch(() => {});
      }
    }
    const previousId = await activeRelease(root); let baseline = null;
    if (previousId) {
      const path = join(root, 'calculations', previousId, 'inputs.json');
      try { baseline = JSON.parse(await readFile(path, 'utf8')); }
      catch { requireGate(false, 'G-DIFF-01', 'active release baseline inputs unavailable'); }
    }
    baseline = selectRenewalBaseline({ baseline, judgmentBytes, rubric, approval, root: repositoryRoot, evidenceRoot: root });
    const fullMarketBaseline = baseline?.scope === 'critical-early' ? baseline.fullMarket : baseline?.market;
    const fullMarketLineage = baseline?.scope === 'critical-early'
      ? baseline.fullMarketLineage
      : baseline ? { marketBaseline: baseline.marketBaseline ?? null, evidenceRoot: baseline.evidenceRoot ?? null } : null;
    let token = '';
    let officialInputs = null; let admittedFilings = null;
    let fullAdmissionLineage = fullMarketLineage;
    if (scope === 'full') {
      admitBaseline({ baseline, judgment, judgmentBytes, rubric, rubricBytes, approval, evaluationDate: date, root: repositoryRoot, evidenceRoot: root });
      token = loadFinmindCredential();
      const urls = [...marketRequestPlan(date, calendar).urls, ...FILINGS_SOURCES.map(row => row.url)];
      const replay = await boundedReplay({ root, token, urls, baseline: fullMarketBaseline ?? null, tradeDate: date, historicalReplay }); cacheComplete = replay.complete;
      const marketFetch = cacheComplete ? replay.fetch : earlyFetch(fetchImpl);
      const filingsFetch = historicalReplay && cacheComplete ? replay.fetch : earlyFetch(fetchImpl);
      diagnostics.step = 'S3';
      fullAdmissionLineage = admissionLineage({ baseline: fullMarketBaseline, lineage: fullMarketLineage, tradeDate: date, root, calendar });
      officialInputs = await admitOfficialMarket({ tradeDate: date, calendar, representativeCodes: judgment.directions.map(row => row.representative.code), criticalCodes: criticalCodes(judgment), baseline: fullMarketBaseline ?? null, baselineLineage: fullAdmissionLineage, root, fetchImpl: marketFetch });
      admittedFilings = await ingestFilings({ judgment, observedOn: runDate, root, fetchImpl: filingsFetch });
      validateFilings(admittedFilings.snapshot, judgment, date, root);
      if (cacheComplete) budget = replay;
      else { budget = await createBudgetFetch({ token, root, fetchImpl, now: () => now }); await budget.checkQuota(); }
    } else budget = { fetch: earlyFetch(fetchImpl), stats: () => ({ actualCalls: 0, cacheHits: 0, quota: null }) };
    let market;
    diagnostics.step = 'S4';
    if (scope === 'critical-early') {
      requireGate(fullMarketBaseline?.schema === 'imap.market/v1' && fullMarketBaseline.tradeDate <= date, 'G-PROV-01', 'prior full market unavailable');
      validateMarket(fullMarketBaseline, { expectedTradeDate: fullMarketBaseline.tradeDate, calendar: snapshotCalendar(fullMarketBaseline, calendar), representativeCodes: judgment.directions.map(r => r.representative.code), criticalCodes: criticalCodes(judgment), baseline: fullMarketLineage?.marketBaseline ?? null, evidenceRoot: fullMarketLineage?.evidenceRoot ?? null });
      const earlyResult = await ingestEarlyMarket({ tradeDate: date, calendar, judgment, root, fetchImpl: budget.fetch });
      market = earlyResult.snapshot; endpoints = earlyResult.endpoints;
    } else {
      ({ snapshot: market } = await ingestMarket({ tradeDate: date, calendar, representativeCodes: judgment.directions.map(r => r.representative.code), criticalCodes: criticalCodes(judgment), baseline: fullMarketBaseline ?? null, baselineLineage: fullAdmissionLineage, root, token, fetchImpl: budget.fetch, officialInputs }));
      metrics = marketMetrics(market);
    }
    await atomicJson(join(root, 'runs/market.json'), market);
    const { snapshot: filings, fetchReceipts: filingsFetches } = admittedFilings ?? await ingestFilings({ judgment, observedOn: runDate, root, fetchImpl: historicalReplay ? budget.fetch : earlyFetch(fetchImpl) });
    const input = { judgment, judgmentBytes, rubric, rubricBytes, market, filings, evaluationDate: date, runDate, calendar, root: repositoryRoot, evidenceRoot: root, baseline, scope, fullMarket: scope === 'full' ? market : fullMarketBaseline, marketBaseline: fullMarketBaseline ?? null,
      fullMarketLineage: scope === 'full' ? { marketBaseline: fullMarketBaseline ?? null, evidenceRoot: root } : fullMarketLineage };
    // Save full immutable inputs outside the site, for next release's G-DIFF-01.
    diagnostics.step = 'S5';
    const { assemble } = await import('./assemble.mjs'); const provisional = assemble(input);
    input.releaseId = timedReleaseId(date, now, provisional.bytes);
    const assembled = assemble(input);
    if (scope === 'full') input.earlyComparison = reconcileEarly(early, market, assembled.packet.packet);
    if (early && scope === 'full') requireGate(input.releaseId.slice(0, 13) > early.releaseId.slice(0, 13), 'G-PUB-01', 'full release must be newer than early');
    const dir = join(root, 'calculations', assembled.packet.packet.releaseId); await mkdir(dir, { recursive: true, mode: 0o700 });
    const saved = { ...input, baseline: null, assembled: assembled.assembled, releaseId: assembled.packet.packet.releaseId };
    for (const [name, bytes] of [['inputs.json', canonicalJson(saved)], ['assembled.json', assembled.bytes]]) {
      const path = join(dir, name);
      try { await writeFile(path, bytes, { flag: 'wx', mode: 0o600 }); }
      catch (error) { if (error.code !== 'EEXIST') throw error; requireGate(sha256(await readFile(path)) === sha256(bytes), 'G-PROV-01', 'calculation collision'); }
    }
    await budget.recordValidation?.('verified', 'OK', now);
    if (scope === 'full') nextExpectedAt = deadlineAfterTradeDate(assembled.assembled.marketTradeDate, calendar);
    publishAttempted = true;
    diagnostics.step = 'S6';
    const result = await publish({ input, root, nextExpectedAt, failedNextExpectedAt: pendingDeadline, preview, canaries: [token] });
    report = { ...result, attemptId, historicalReplay, filingsFetches, scope, endpoints, earlyComparison: input.earlyComparison ?? null, runDate, runDateLabel: weekdayLabel(runDate), date, dateLabel: weekdayLabel(date), finmind: budget.stats(), finmindCalls: budget.stats().actualCalls, cacheComplete, marketMetrics: metrics ?? null, directions: assembled.assembled.directions.map(row => ({ dateLabel: weekdayLabel(date), direction: row.direction, code: row.representative.code, scores: row.scores, seat: row.seat, seatExclusions: row.seatExclusions, upsidePct: row.valuation.upsidePct, thresholds: row.valuation.thresholds, reasons: row.diff.reasons })) };
  } catch (error) {
    if (error.code?.startsWith('G-DATA-')) await budget?.recordValidation?.('unverified', error.code, now);
    report = { ...safeFailure(error), stopDetail: stopDetail(error, diagnostics), attemptId, historicalReplay, scope, endpoints, runDate, runDateLabel: weekdayLabel(runDate), date, dateLabel: weekdayLabel(date), finmind: budget?.stats() ?? { actualCalls: 0, cacheHits: 0, quota: null }, finmindCalls: budget?.stats().actualCalls ?? 0, cacheComplete, ...(metrics ? { marketMetrics: metrics } : {}) };
    if (!preview && !publishAttempted) await siteLock(root, () => writeRunStatus(root, { status: 'stopped', reasonCode: report.reasonCode, failureMessage: error?.message, nextExpectedAt: pendingDeadline, scope }));
  }
  await mkdir(join(root, 'runs'), { recursive: true }); await atomicJson(join(root, 'runs', 'latest.json'), report);
  return report;
}
if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2); const value = flag => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
  try {
    const report = await runLive({ root: value('--root'), evaluationDate: value('--evaluation-date'), runDate: value('--run-date'), preview: args.includes('--preview'), scheduled: args.includes('--scheduled'), historicalReplay: args.includes('--historical-replay'), judgmentBundleId: value('--judgment-bundle-id'), ledgerRoot: value('--ledger-root'), ...(value('--now') ? { now: new Date(value('--now')) } : {}) });
    console.log(canonicalJson(report)); if (report.status === 'STOP') process.exitCode = 2;
  } catch (error) { console.log(canonicalJson(safeFailure(error))); process.exitCode = 2; }
}
