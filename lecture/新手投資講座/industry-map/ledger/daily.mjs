import { isMainModule } from '../lib/is-main-module.mjs';
import { readFile, mkdir, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson, sha256, dateValue, offsetDate } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { appendRecord, appendRecordResult, verifyRecord, readRecords, withLedgerWriter, defaultLedgerRoot } from './store.mjs';
import { readAcceptedSnapshot, hashObject } from './accepted-snapshot.mjs';
import { registerDiagnostics, captureAdoption } from './registration.mjs';
import { adoptionRetryError } from './adoption-retry-errors.mjs';
import { measureRanking, rankingAccuracy } from './ranking.mjs';
import { ruleSupported, expirySubjects, getSubject, defaultConfig, diagnosticWindow } from './rules.mjs';
import { recomputeF, fComparable, recomputeG, valuationInput } from './recompute.mjs';
import { recomputeRenewalF } from './recompute-2027.mjs';
import { RENEWAL_VERSION } from '../lib/rubric-contract.mjs';
import { calendarReadiness, defaultCalendar, snapshotCalendar, isTradeDate } from '../pipeline/calendar.mjs';

const knownReasons = new Set(['missing_snapshot', 'missing_metric', 'stale_snapshot', 'ambiguous_period', 'identity_change', 'unsupported_rule', 'source_revision', 'incomplete_window', 'missing_baseline', 'calendar_unavailable']);
function reasonOf(error) { return knownReasons.has(error.message) ? error.message : 'missing_snapshot'; }
function latestResults(records) {
  const superseded = new Set(records.map(row => row.value.supersedes).filter(Boolean));
  return records.filter(row => !superseded.has(row.hash));
}
export function latestSnapshotFor(records, date) {
  return records.filter(row => row.value.input.evaluationDate === date).sort((a, b) => (Date.parse(a.value.observedAt ?? '') || -Infinity) - (Date.parse(b.value.observedAt ?? '') || -Infinity) || a.value.input.releaseId.localeCompare(b.value.input.releaseId) || a.hash.localeCompare(b.hash)).at(-1)?.value;
}
export function reportDate(date, closePreviousDay = false) { dateValue(date); return closePreviousDay ? offsetDate(date, -1) : date; }
/** JC-124 close: the approved trading calendar's view of asOfDate (diagnostic only; never fabricates a session).
 * isTradeDate/lastTradeDateOnOrBefore are null when the calendar does not cover the date (e.g. 2027 not yet adopted). */
export function marketDay(asOfDate, calendar) {
  let selected;
  try { selected = calendar ?? defaultCalendar(); } catch { return { asOfDate, calendar: 'unavailable', isTradeDate: null, lastTradeDateOnOrBefore: null }; }
  let isTrade = null, last = null, status = 'ok';
  try { isTrade = isTradeDate(asOfDate, selected); } catch { return { asOfDate, calendar: 'unavailable', isTradeDate: null, lastTradeDateOnOrBefore: null }; }
  try { for (let i = 0, d = asOfDate; i < 32; i++, d = offsetDate(d, -1)) if (isTradeDate(d, selected)) { last = d; break; } }
  catch { status = 'partial'; }
  return { asOfDate, calendar: status, isTradeDate: isTrade, lastTradeDateOnOrBefore: last };
}
const errorCode = error => (typeof error?.code === 'string' && /^[A-Z0-9_]{1,32}$/.test(error.code) ? error.code : 'ERROR');
/** JC-124 close: map one daily append to the caller-facing write state. Only codes are kept (no paths/bytes).
 * - append returned: created+verified => true; identical bytes already there+verified => false/already_present;
 *   final file not re-verifiable => null/unverified. A temp-file cleanup failure is kept as tempCleanupError and
 *   does not change the final-file outcome.
 * - append threw: if the expected final file nevertheless exists and verifies, whether THIS call created it is
 *   unknown => null/unverified; otherwise nothing was written => false/write_failed. */
export function dailyWriteOutcome({ created, verified, cleanupError, error, finalVerified }) {
  if (error) return finalVerified ? { written: null, writeOutcome: 'unverified', writeError: errorCode(error) } : { written: false, writeOutcome: 'write_failed', writeError: errorCode(error) };
  const cleanup = cleanupError ? { tempCleanupError: errorCode(cleanupError) } : {};
  if (!verified) return { written: null, writeOutcome: 'unverified', ...cleanup };
  return created ? { written: true, writeOutcome: 'created', ...cleanup } : { written: false, writeOutcome: 'already_present', ...cleanup };
}
/** JC-124 close: four separate facts, returned to the caller only (the persisted daily report bytes are unchanged).
 * publishedMarket = what runs/latest.json says was last published; marketDay = calendar view of asOfDate;
 * settlementEvidence = whether a full snapshot was accepted FOR asOfDate under the unchanged same-day rule. */
export function closeContext({ asOfDate, receipt, snapshot, snapshotReason, snapshotSource, calendar }) {
  return {
    schema: 'imap.ledger-close-context/v1',
    publishedMarket: { status: receipt?.status ?? null, scope: receipt?.scope ?? null, releaseId: receipt?.releaseId ?? null,
      marketTradeDate: receipt?.date ?? null, runDate: receipt?.runDate ?? null, historicalReplay: receipt?.historicalReplay === true, receiptSha256: hashObject(receipt ?? null) },
    marketDay: marketDay(asOfDate, calendar),
    settlementEvidence: snapshot
      ? { accepted: true, source: snapshotSource, evaluationDate: snapshot.input.evaluationDate, marketTradeDate: snapshot.input.market?.tradeDate ?? null,
        releaseId: snapshot.input.releaseId ?? null, inputSha256: snapshot.inputSha256, manifestSha256: snapshot.manifestSha256 }
      : { accepted: false, reason: snapshotReason ?? 'missing_snapshot' }
  };
}
export async function reconcilePrediction({ prediction, snapshot, original, asOfDate, now, receipt, prior = [], baseline = null }) {
  const p = prediction;
  const window = p.purpose === 'calculation-check' ? diagnosticWindow(asOfDate) : p.window;
  let result = null, reasons = [], observations = [];
  if (!ruleSupported(p)) { result = 'undetermined'; reasons = ['unsupported_rule']; }
  else if (Date.parse(now) < Date.parse(window.dueAt)) reasons = ['awaiting_data'];
  else {
    try {
      if (!original || sha256(original.input.judgmentBytes) !== p.source.bundleSha256 || sha256(original.input.rubricBytes) !== p.source.rubricSha256) throw new Error('source_revision');
      if (!snapshot) throw new Error('missing_snapshot');
      if (p.family === 'A') {
        if (!baseline) throw new Error('missing_baseline');
        try {
          snapshotCalendar({ tradeDate: p.window.baselineDate, calendarSha256: p.window.calendarSha256 }, baseline.input.calendar);
          snapshotCalendar({ tradeDate: p.window.targetDate, calendarSha256: p.window.calendarSha256 }, snapshot.input.calendar);
        } catch { throw new Error('calendar_unavailable'); }
        const measured = measureRanking(p, snapshot); result = measured.result;
        observations = [{ snapshotSchema: 'imap.market/v1', snapshotSha256: hashObject(snapshot.input.market), rawSha256: snapshot.rawHashes, dataDate: p.window.targetDate, availableAt: now, metric: p.dataSelector.metric, value: measured.value, basis: p.dataSelector.basis },
          { snapshotSchema: 'imap.market/v1', snapshotSha256: hashObject(baseline.input.market), rawSha256: baseline.rawHashes, dataDate: p.window.baselineDate, availableAt: now, metric: 'baseline', value: null, basis: p.dataSelector.basis }];
      } else {
        const row = snapshot.input.judgment.directions.find(row => row.id === p.subject.directionId && row.representative.code === p.subject.code);
        const frozen = snapshot.assembled.directions.find(row => row.directionId === p.subject.directionId && row.representative.code === p.subject.code);
        if (!row || !frozen) throw new Error('identity_change');
        let expected, actual;
        if (p.family === 'F') {
          if (hashObject(valuationInput(row, snapshot.input.rubric)) !== p.rule.parameters.valuationInputSha256 || snapshot.input.rubric.version !== p.rule.parameters.rubricVersion) throw new Error('unsupported_rule');
          const oracle = snapshot.input.rubric.version === RENEWAL_VERSION ? recomputeRenewalF : recomputeF;
          const recomputed = oracle(snapshot.input).find(item => item.directionId === row.id);
          expected = canonicalJson(fComparable(recomputed)); actual = canonicalJson(fComparable(frozen));
        } else {
          const path = p.rule.parameters.subjectPath;
          const selected = getSubject(row, path);
          const originalRow = original.input.judgment.directions.find(item => item.id === row.id);
          if (!selected || (path !== 'valuation.eps' && selected.validUntil !== p.rule.parameters.validUntil)
              || (path === 'valuation.eps' && selected.periodEnd !== originalRow.valuation.eps.periodEnd)) throw new Error('identity_change');
          ({ expected, actual } = recomputeG(row, frozen, snapshot.input.filings, snapshot.input.evaluationDate, path, p.rule.parameters.validUntil));
        }
        observations = [{ snapshotSchema: 'imap.assembled/v1', snapshotSha256: snapshot.assembledSha256, rawSha256: snapshot.rawHashes,
          dataDate: snapshot.input.evaluationDate, availableAt: now, metric: p.dataSelector.metric, value: actual, basis: p.dataSelector.basis },
          { snapshotSchema: p.family === 'F' ? 'imap.market/v1' : 'imap.filings/v1', snapshotSha256: hashObject(p.family === 'F' ? snapshot.input.market : snapshot.input.filings), rawSha256: snapshot.rawHashes,
            dataDate: snapshot.input.evaluationDate, availableAt: now, metric: 'independentRecomputation', value: expected, basis: p.dataSelector.basis }];
        result = expected === actual ? 'hit' : 'miss';
      }
    } catch (error) {
      reasons = [reasonOf(error)];
      if (Date.parse(now) >= Date.parse(window.settleBy) || reasons[0] === 'unsupported_rule') result = 'undetermined';
      else reasons.push('awaiting_data');
    }
  }
  // availableAt is observation receipt time, fixed to the first read of these source bytes.
  const previous = latestResults(prior.filter(row => row.value.predictionId === p.id && (p.family === 'A' || row.value.asOfDate === asOfDate))).sort((a, b) => Number(b.value.phase !== 'pending') - Number(a.value.phase !== 'pending') || b.value.createdAt.localeCompare(a.value.createdAt))[0];
  if (previous?.value.phase !== 'pending' && previous && result === null) { result = 'undetermined'; reasons = reasons.filter(reason => reason !== 'awaiting_data'); }
  if (previous) for (const observation of observations) {
    const old = previous.value.observations.find(item => item.snapshotSha256 === observation.snapshotSha256 && item.metric === observation.metric);
    if (old) observation.availableAt = old.availableAt;
  }
  const identity = { predictionSha256: hashObject(p), asOfDate, observations, ruleSha256: p.rule.sha256, result, reasonCodes: reasons, runReceiptSha256: hashObject(receipt) };
  const comparable = value => ({ predictionSha256: value.predictionSha256, asOfDate: p.family === 'A' ? p.window.targetDate : value.asOfDate, observations: value.observations, ruleSha256: value.ruleSha256, result: value.result, reasonCodes: value.reasonCodes.filter(reason => reason !== 'source_revision'), runReceiptSha256: value.runReceiptSha256 });
  if (previous && canonicalJson(comparable(previous.value)) === canonicalJson(comparable(identity))) return previous.value;
  const amended = previous && previous.value.phase !== 'pending' && result !== null;
  const id = hashObject({ ...identity, supersedes: amended ? previous.hash : null });
  const record = { schema: 'imap.reconciliation/v1', id, predictionId: p.id, createdAt: now, ...identity,
    phase: result === null ? 'pending' : amended ? 'amended' : 'final', supersedes: amended ? previous.hash : null };
  if (amended) record.reasonCodes = [...new Set([...record.reasonCodes, 'source_revision'])];
  validateSnapshot('reconciliation', record, 'unsupported_rule');
  return record;
}
export async function runLedgerDaily({ root, ledgerRoot = defaultLedgerRoot(root), asOfDate, now = new Date().toISOString(), receipt, config = defaultConfig(), calendar }) {
  dateValue(asOfDate);
  if (!Number.isFinite(Date.parse(now))) throw new TypeError('invalid ledger instant');
  receipt ??= await readFile(join(root, 'runs/latest.json'), 'utf8').then(JSON.parse).catch(() => ({ status: 'NOT_STARTED' }));
  const pendingNames = await readdir(join(root, 'runs/ledger-adoptions')).catch(() => []);
  const completed = new Set((await readRecords(ledgerRoot, 'outbox-completed')).map(row => row.value.outboxKey));
  const pendingFailures = [];
  const intents = await readRecords(ledgerRoot, 'adoption-intent');
  for (const { value: intent } of intents.sort((a, b) => Date.parse(a.value.requestedAt) - Date.parse(b.value.requestedAt) || Number(Boolean(a.value.aMeasurementApprovalSha256)) - Number(Boolean(b.value.aMeasurementApprovalSha256)) || a.hash.localeCompare(b.hash))) {
    if (completed.has(intent.outboxKey)) continue;
    try {
      await captureAdoption({ root, ledgerRoot, input: intent.input, repositoryRoot: intent.repositoryRoot, now: intent.requestedAt, config, retry: true });
      completed.add(intent.outboxKey);
    } catch (error) { pendingFailures.push({ code: 'ledger_failed', stage: 'adoption-retry', outboxKey: intent.outboxKey, ...adoptionRetryError(error) }); }
  }
  for (const name of pendingNames.filter(name => /^[a-f0-9]{64}\.json$/.test(name))) {
    if (completed.has(name.slice(0, -5))) continue;
    try {
      const pending = JSON.parse(await readFile(join(root, 'runs/ledger-adoptions', name), 'utf8'));
      // A new pending has an admission intent; legacy switch state remains explicitly unknown.
      await captureAdoption({ root, ledgerRoot, input: pending.input, repositoryRoot: pending.repositoryRoot, now: pending.now, config, retry: true });
      completed.add(name.slice(0, -5));
    } catch (error) { pendingFailures.push({ code: 'ledger_failed', stage: 'adoption-retry', outboxKey: name.slice(0, -5), ...adoptionRetryError(error) }); }
  }
  return withLedgerWriter(ledgerRoot, async () => {
    const snapshots = await readRecords(ledgerRoot, 'snapshot');
    let snapshot = null, snapshotReason = null, snapshotSource = null;
    try { snapshot = await readAcceptedSnapshot(root, receipt, asOfDate); snapshotSource = 'receipt'; }
    catch (error) { snapshotReason = reasonOf(error); }
    if (!snapshot && snapshotReason !== 'source_revision') {
      const priorFull = latestSnapshotFor(snapshots.filter(row => row.value.receipt), asOfDate);
      if (priorFull) {
        try {
          const reopened = await readAcceptedSnapshot(root, priorFull.receipt, asOfDate);
          if (reopened.inputSha256 === priorFull.inputSha256 && reopened.assembledSha256 === priorFull.assembledSha256 && reopened.manifestSha256 === priorFull.manifestSha256) { snapshot = reopened; snapshotSource = 'reopened_prior_full'; }
        } catch { /* Keep the failure visible; never reuse unverified stored bytes. */ }
      }
    }
    const adoptions = await readRecords(ledgerRoot, 'adoption');
    if (snapshot) {
      const existing = snapshots.find(row => row.value.inputSha256 === snapshot.inputSha256 && row.value.manifestSha256 === snapshot.manifestSha256 && row.value.assembledSha256 === snapshot.assembledSha256);
      snapshot = existing?.value ?? { ...snapshot, observedAt: now };
      const hash = await appendRecord(ledgerRoot, 'snapshot', snapshot);
      if (!snapshots.some(row => row.hash === hash)) snapshots.push({ hash, value: snapshot });
      for (const { value: adoption } of adoptions) await registerDiagnostics({ ledgerRoot, adoption, snapshot, now, asOfDate, config });
    }
    const predictions = await readRecords(ledgerRoot, 'prediction');
    const prior = await readRecords(ledgerRoot, 'reconciliation');
    for (const { value: prediction } of predictions) {
      const original = snapshots.find(row => row.value.inputSha256 === prediction.source.measurementContextSha256)?.value;
      const targetSnapshot = prediction.family === 'A' ? latestSnapshotFor(snapshots, prediction.window.targetDate) : snapshot;
      const baseline = latestSnapshotFor(snapshots, prediction.window.baselineDate);
      const record = await reconcilePrediction({ prediction, snapshot: targetSnapshot, baseline, original, asOfDate, now, receipt: targetSnapshot?.receipt ?? receipt, prior });
      const hash = await appendRecord(ledgerRoot, 'reconciliation', record);
      if (!prior.some(row => row.hash === hash)) prior.push({ hash, value: record });
    }
    const first = predictions.flatMap(({ value: p }) => prior.filter(row => row.value.predictionId === p.id && row.value.asOfDate === asOfDate && row.value.phase !== 'amended').sort((a, b) => Number(b.value.phase !== 'pending') - Number(a.value.phase !== 'pending') || a.value.createdAt.localeCompare(b.value.createdAt)).slice(0, 1));
    const daily = latestResults(prior.filter(row => row.value.asOfDate === asOfDate));
    // Pending transitions may have no supersedes by schema; retain final over pending.
    const latest = predictions.flatMap(({ value: p }) => {
      const rows = daily.filter(row => row.value.predictionId === p.id);
      return rows.filter(row => row.value.phase !== 'pending').slice(-1).concat(rows.some(row => row.value.phase !== 'pending') ? [] : rows.slice(-1));
    });
    const counts = rows => ({ pending: rows.filter(row => row.value.phase === 'pending').length, hit: rows.filter(row => row.value.result === 'hit').length,
      miss: rows.filter(row => row.value.result === 'miss').length, undetermined: rows.filter(row => row.value.result === 'undetermined').length });
    const diagnosticIds = new Set(predictions.filter(row => row.value.purpose === 'calculation-check').map(row => row.value.id));
    const diagnosticResults = latest.filter(row => diagnosticIds.has(row.value.predictionId));
    const currentCounts = counts(diagnosticResults), closed = currentCounts.hit + currentCounts.miss + currentCounts.undetermined;
    const issues = [...pendingFailures];
    try { issues.push(...calendarReadiness(asOfDate, calendar ?? defaultCalendar())); }
    catch { issues.push({ code: 'calendar_unavailable', reason: 'calendar_invalid', message: '交易日曆無法驗證；無法確認跨年準備。' }); }
    for (const row of latest) {
      if (row.value.result === 'undetermined') issues.push({ code: 'undetermined', predictionId: row.value.predictionId, reasons: row.value.reasonCodes });
    }
    if (snapshotReason) issues.push({ code: snapshotReason });
    if (receipt.scope === 'critical-early') issues.push({ code: 'early_only' });
    if (receipt.status !== 'LOCAL_PUBLISHED' || receipt.runDate !== asOfDate) issues.push({ code: 'pipeline_stopped', reason: receipt.reasonCode ?? receipt.status });
    const failures = await readRecords(ledgerRoot, 'failure');
    const fallback = await readdir(join(root, 'runs/ledger-failures')).catch(() => []);
    for (const name of fallback.filter(name => /^[a-f0-9]{64}\.json$/.test(name))) {
      const bytes = await readFile(join(root, 'runs/ledger-failures', name), 'utf8');
      if (sha256(bytes) + '.json' !== name) throw new Error('failure receipt hash mismatch');
      const value = JSON.parse(bytes); if (value.asOfDate === asOfDate) failures.push({ hash: sha256(bytes), value });
    }
    issues.push(...failures.filter(row => row.value.asOfDate === asOfDate).map(row => ({ code: 'ledger_failed', failureSha256: row.hash })));
    const moduleFailure = await readFile(join(root, 'runs/ledger-module-failure.json'), 'utf8').then(JSON.parse).catch(() => null);
    if (moduleFailure?.asOfDate === asOfDate) issues.push({ code: 'ledger_failed', stage: 'module' });
    if (pendingFailures.length) issues.push({ code: 'unregistered_claims', pendingReceipts: pendingFailures.length });
    const coverage = latestResults(await readRecords(ledgerRoot, 'coverage')).flatMap(row => row.value.coverage);
    if (coverage.some(row => row.reason === 'calendar_unavailable')) issues.push({ code: 'calendar_unavailable', reason: 'ranking_window', message: '預測帳本的交易日窗口缺少已驗證日曆，未建立到期日。' });
    const registeredAdoptions = new Set((await readRecords(ledgerRoot, 'coverage')).map(row => row.value.adoptionSha256));
    for (const adoption of adoptions) if (!registeredAdoptions.has(adoption.hash)) issues.push({ code: 'unregistered_claims', adoptionSha256: adoption.hash });
    for (const adoption of adoptions) if ((adoption.value.aEligibilityUnknown || !Object.hasOwn(adoption.value, 'aMeasurementApprovalSha256'))
        && Date.parse(adoption.value.source.approvalDecidedAt) >= Date.parse(config.aEffectiveFrom ?? '2026-11-14T00:00:00+08:00')) {
      issues.push({ code: 'a_registration_unknown', adoptionSha256: adoption.hash, reason: 'adoption_switch_not_recorded' });
    }
    const last = snapshots.map(row => row.value).sort((a, b) => a.input.evaluationDate.localeCompare(b.input.evaluationDate)).at(-1);
    const latestAdoption = [...adoptions].sort((a, b) => a.value.adoptedAt.localeCompare(b.value.adoptedAt)).at(-1)?.value;
    const judgment = snapshot?.input.judgment ?? (latestAdoption ? JSON.parse(latestAdoption.judgmentBytes) : last?.input.judgment);
    for (const row of judgment?.directions ?? []) for (const item of expirySubjects(row)) {
      if (asOfDate > item.validUntil) issues.push({ code: 'expired_evidence', subject: { directionId: row.id, code: row.representative.code }, ...item, daysExpired: Math.floor((Date.parse(asOfDate) - Date.parse(item.validUntil)) / 86400000) });
    }
    for (const row of snapshot?.assembled.directions ?? []) if (row.expiry.epsWindowStale) issues.push({ code: 'eps_window_stale', directionId: row.directionId, latestPeriod: snapshot.input.filings.stocks.find(s => s.code === row.representative.code)?.periodEnd });
    const financialPeriod = snapshot?.input.rubric.financialFactor?.periods?.to;
    if (financialPeriod && /^\d{4}Q[1-4]$/.test(financialPeriod)) {
      const end = financialPeriod.slice(0, 4) + '-' + ['03-31', '06-30', '09-30', '12-31'][Number(financialPeriod.at(-1)) - 1];
      for (const row of snapshot.input.filings.stocks) if (row.periodEnd > end) issues.push({ code: 'financial_period_stale', codeOfSubject: row.code, financialPeriod, latestPeriod: row.periodEnd });
    }
    const accuracy = rankingAccuracy(predictions.map(row => row.value), latestResults(prior).map(row => row.value).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), config);
    const report = { schema: 'imap.daily-blindspot/v1', asOfDate, generatedAt: now, lastSuccessfulFullRunAt: last?.input.runDate ?? null,
      reportStatus: issues.some(row => row.code === 'ledger_failed') ? 'ledger_failed' : snapshot && !issues.some(row => row.code === 'a_registration_unknown') ? 'complete' : 'interrupted',
      inputHashes: snapshot ? { input: snapshot.inputSha256, manifest: snapshot.manifestSha256, runReceipt: snapshot.receiptSha256 } : { runReceipt: hashObject(receipt) },
      coverage: { claims: coverage.length, registered: coverage.filter(row => row.status === 'registered').length, missingContract: coverage.filter(row => row.status === 'missing_contract').length, missingMetric: coverage.filter(row => row.reason === 'missing_metric').length },
      issues, diagnostics: { registered: diagnosticIds.size, ...currentCounts, firstResults: counts(first.filter(row => diagnosticIds.has(row.value.predictionId))), undeterminedRatio: closed ? currentCounts.undetermined / closed : null },
      accuracy,
      conclusion: accuracy.n === 0 ? '尚無樣本' : accuracy.n < 10 ? '樣本不足，不下結論' : '僅供描述性對照', independentSamples: accuracy.n,
      historicalShadow: { status: '影子，不計入準確度', rows: predictions.filter(row => row.value.backfill === 'historical-shadow').length },
      externalCalls: { finmind: 0, other: 0, ai: 0 } };
    // JC-124 close: `written` is true only when THIS call created the hash-named file under the writer lock it
    // holds and the re-read bytes still hash to that name; identical bytes already present are not a new write.
    const appended = await appendRecordResult(ledgerRoot, 'daily', report);
    const verified = await verifyRecord(ledgerRoot, 'daily', appended.hash);
    return { ...report, sha256: appended.hash, ...dailyWriteOutcome({ ...appended, verified }),
      close: closeContext({ asOfDate, receipt, snapshot, snapshotReason, snapshotSource, calendar }) };
  });
}
/** Never reject the mechanical caller, even if the ledger directory is unavailable.
 * JC-124: every fallback write (failure record, runs/ledger-failures receipt, ledger_failed daily) happens only
 * inside a writer lock this call actually holds. If another writer holds `.writer`, nothing is written at all
 * (no lock removal, no substitute daily report) and the caller gets reportStatus 'ledger_busy'. */
function busyResult(options) {
  return { schema: 'imap.ledger-busy/v1', asOfDate: options.asOfDate, generatedAt: options.now, reportStatus: 'ledger_busy', written: false, writeOutcome: 'ledger_busy',
    accuracy: { status: '量測中斷', n: null, value: null }, issues: [{ code: 'ledger_busy' }] };
}
export async function ledgerSidecar(options, daily = runLedgerDaily) {
  try { return await daily(options); }
  catch (error) {
    if (error?.ledgerBusy) return busyResult(options);
    const ledgerRoot = options.ledgerRoot ?? defaultLedgerRoot(options.root);
    const failure = { schema: 'imap.ledger-failure/v1', asOfDate: options.asOfDate, generatedAt: options.now, code: 'ledger_failed' };
    let aEnabled = null;
    try { aEnabled = (options.config ?? defaultConfig()).enableA === true; } catch { /* Configuration is unavailable too. */ }
    const report = { schema: 'imap.daily-blindspot/v1', asOfDate: options.asOfDate, generatedAt: options.now,
      lastSuccessfulFullRunAt: null, reportStatus: 'ledger_failed', coverage: null, diagnostics: null,
      accuracy: { status: aEnabled === false ? '尚無樣本' : '量測中斷', n: aEnabled === false ? 0 : null, value: null, aEnabled }, conclusion: '量測中斷，無法下結論',
      issues: [{ code: 'ledger_failed' }], externalCalls: { finmind: 0, other: 0, ai: 0 } };
    let dailyWrite = null;
    try {
      await withLedgerWriter(ledgerRoot, async () => {
        await appendRecord(ledgerRoot, 'failure', failure).catch(() => {});
        const dir = join(options.root, 'runs/ledger-failures');
        await mkdir(dir, { recursive: true }).then(() => writeFile(join(dir, hashObject(failure) + '.json'), canonicalJson(failure), { flag: 'wx', mode: 0o600 })).catch(() => {});
        const expected = hashObject(report);
        try { dailyWrite = await appendRecordResult(ledgerRoot, 'daily', report); dailyWrite.verified = await verifyRecord(ledgerRoot, 'daily', dailyWrite.hash); }
        catch (error) { dailyWrite = { hash: expected, error, finalVerified: await verifyRecord(ledgerRoot, 'daily', expected) }; }
        await writeFile(join(dir, hashObject(report) + '.json'), canonicalJson(report), { flag: 'wx', mode: 0o600 }).catch(() => {});
      });
    } catch (lockError) {
      if (lockError?.ledgerBusy) return busyResult(options);
      return { ...report, written: false, writeOutcome: 'ledger_unavailable' }; // ledger directory unavailable: nothing could be written under a lock
    }
    if (!dailyWrite) return { ...report, written: false, writeOutcome: 'write_failed' };
    return { ...report, sha256: dailyWrite.hash, ...dailyWriteOutcome(dailyWrite) };
  }
}
if (isMainModule(import.meta.url)) {
  const value = flag => process.argv[process.argv.indexOf(flag) + 1];
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
  if (!process.argv.includes('--root')) throw new TypeError('--root required');
  const result = await ledgerSidecar({ root: value('--root'), ledgerRoot: process.argv.includes('--ledger-root') ? value('--ledger-root') : defaultLedgerRoot(value('--root')), asOfDate: process.argv.includes('--as-of-date') ? value('--as-of-date') : reportDate(date, process.argv.includes('--close-previous-day')), now: new Date().toISOString() });
  console.log(canonicalJson(result)); if (result.reportStatus === 'ledger_failed' || result.reportStatus === 'ledger_busy') process.exitCode = 1;
}
