import { stat, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson, sha256, dateValue } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { readRecords } from './store.mjs';
import { rankingAccuracy } from './ranking.mjs';
import { assertNoLeaks, blindspotCodes, publicFieldPattern, publicReference } from './projection-security.mjs';

export const projectionHash = value => sha256(canonicalJson(value));
const fieldPattern = new RegExp(publicFieldPattern);
const copy = (object, keys) => Object.fromEntries(keys.map(key => [key, structuredClone(object?.[key])]));
const instant = value => {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new Error('projection_invalid_input');
  return Date.parse(value);
};
const ruleNames = { A: 'relative-return-20d/v1', F: 'threshold-identity/v1', G: 'expiry-inclusive/v1' };
const targets = { A: '代表股二十交易日還原報酬減所屬市場含息報酬大於零', F: '同一核准輸入的估值、門檻與排序算式一致', G: '證據有效期與新季報窗口標記一致' };

function projectPrediction(p) {
  const field = p.family === 'A' ? 'scores.rank' : p.family === 'F' ? 'valuation' : p.rule?.parameters?.subjectPath;
  if (!fieldPattern.test(field) || p.rule?.id !== ruleNames[p.family] || p.rule.version !== 'v1') throw new Error('projection_invalid_input');
  return {
    predictionId: p.id, purpose: p.purpose, family: p.family, ...copy(p.subject, ['directionId', 'code', 'factor']), field,
    target: targets[p.family], registeredAt: p.registeredAt, confidence: p.confidence,
    window: copy(p.window, ['baselineDate', 'targetDate', 'dueAt', 'settleBy', 'periodStart', 'periodEnd', 'horizonSessions', 'calendarSha256']),
    rule: copy(p.rule, ['id', 'version', 'sha256']),
    source: { ...copy(p.source, ['bundleSha256', 'rubricSha256']), measurementApprovalSha256: p.measurementApprovalSha256 },
    backfill: p.backfill, evaluationRole: p.evaluationRole,
  };
}

function projectIssue(issue) {
  const code = blindspotCodes.includes(issue.code) ? issue.code : 'unmapped_issue';
  const projected = { code };
  const directionId = issue.directionId ?? issue.subject?.directionId;
  const stock = issue.codeOfSubject ?? issue.subject?.code;
  if (directionId !== undefined) projected.directionId = directionId;
  if (stock !== undefined) projected.stockCode = stock;
  if (issue.predictionId !== undefined) projected.predictionId = issue.predictionId;
  if (issue.reasons !== undefined) projected.reasons = [...issue.reasons];
  // Internal reason, path, stage, free text and original objects never cross this boundary.
  return projected;
}

function projectReconciliation(r, blindspots) {
  return {
    reconciliationId: r.id, recordSha256: projectionHash(r), ...copy(r, ['predictionId', 'createdAt', 'asOfDate', 'phase', 'result', 'reasonCodes', 'supersedes', 'ruleSha256']),
    evidence: r.observations.map(o => {
      const result = copy(o, ['snapshotSha256', 'rawSha256', 'dataDate', 'availableAt', 'metric']);
      if (o.publicUrl !== undefined) {
        const url = publicReference(o.publicUrl);
        if (url) result.publicUrl = url; else blindspots.push({ code: 'public_reference_withheld', predictionId: r.predictionId });
      }
      // value/basis can contain whole serialized internal objects: fingerprints suffice here.
      return result;
    }),
  };
}

function projectDaily(report) {
  if (!report) return null;
  const counts = value => value === null ? null : copy(value, ['pending', 'hit', 'miss', 'undetermined']);
  return {
    ...copy(report, ['asOfDate', 'generatedAt', 'reportStatus', 'lastSuccessfulFullRunAt']),
    coverage: report.coverage === null ? null : copy(report.coverage, ['claims', 'registered', 'missingContract', 'missingMetric']),
    diagnostics: report.diagnostics === null ? null : {
      registered: report.diagnostics.registered, ...counts(report.diagnostics),
      firstResults: counts(report.diagnostics.firstResults), undeterminedRatio: report.diagnostics.undeterminedRatio,
    },
    issues: report.issues.map(projectIssue),
  };
}

export function assertProjection(projection, canaries = []) {
  assertNoLeaks(projection, canaries);
  validateSnapshot('projection', projection, 'projection_invalid_schema');
  for (const row of projection.reconciliations) for (const evidence of row.evidence) {
    if (evidence.publicUrl && publicReference(evidence.publicUrl) !== evidence.publicUrl) throw new Error('projection_invalid_reference');
  }
  return projection;
}

/** Pure rebuild. An error returns only safe blindspot codes, never a partial projection. */
export function buildProjection({ predictions = [], reconciliations = [], daily = [], asOfDate, generatedAt = new Date().toISOString(), canaries = [] }) {
  try {
    dateValue(asOfDate); instant(generatedAt);
    const cutoff = instant(asOfDate + 'T23:59:59.999+08:00');
    const selected = predictions.filter(p => instant(p.createdAt) <= cutoff && instant(p.registeredAt) <= cutoff);
    if (new Set(selected.map(p => p.id)).size !== selected.length) throw new Error('projection_invalid_input');
    const byId = new Map(selected.map(p => [p.id, p]));
    const results = reconciliations.filter(r => instant(r.createdAt) <= cutoff && r.asOfDate <= asOfDate);
    for (const r of results) {
      const p = byId.get(r.predictionId);
      if (!p || r.predictionSha256 !== projectionHash(p) || r.ruleSha256 !== p.rule.sha256) throw new Error('projection_invalid_input');
      if (r.supersedes && !results.some(prior => projectionHash(prior) === r.supersedes && prior.predictionId === r.predictionId && instant(prior.createdAt) <= instant(r.createdAt))) throw new Error('projection_invalid_input');
    }
    const reports = daily.filter(r => instant(r.generatedAt) <= cutoff && r.asOfDate <= asOfDate)
      .sort((a, b) => a.asOfDate.localeCompare(b.asOfDate) || instant(a.generatedAt) - instant(b.generatedAt) || projectionHash(a).localeCompare(projectionHash(b)));
    const report = reports.at(-1) ?? null;
    const blindspots = report ? [] : [{ code: 'missing_daily' }];
    if (report && report.asOfDate !== asOfDate) blindspots.push({ code: 'report_stale' });
    const rows = selected.map(projectPrediction).sort((a, b) => a.predictionId.localeCompare(b.predictionId));
    const settlements = results.map(r => projectReconciliation(r, blindspots)).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.reconciliationId.localeCompare(b.reconciliationId));
    // v0a counts non-overlapping common windows, excluding diagnostics and historical shadows.
    const superseded = new Set(results.map(r => r.supersedes).filter(Boolean));
    const latest = results.filter(r => !superseded.has(projectionHash(r))).sort((a, b) => Number(b.phase !== 'pending') - Number(a.phase !== 'pending') || instant(b.createdAt) - instant(a.createdAt) || b.id.localeCompare(a.id));
    for (const p of selected) if (!/^[a-f0-9]{64}$/.test(p.clusterKey)) throw new Error('projection_invalid_input');
    const enabled = report?.accuracy?.aEnabled;
    const accuracy = typeof enabled === 'boolean' && report.asOfDate === asOfDate && report.reportStatus !== 'ledger_failed'
      ? copy(rankingAccuracy(selected, latest, { enableA: enabled }), ['status', 'n', 'value'])
      : { status: '量測中斷', n: null, value: null };
    const calibration = { status: accuracy.n === null ? '量測中斷' : accuracy.n === 0 ? '尚無樣本' : accuracy.n < 10 ? '樣本不足，不下結論' : '尚未提供校準', n: accuracy.n, value: null };
    const projection = {
      schema: 'imap.projection/v1', asOfDate, generatedAt, channel: 'candidate', reportStale: !report || report.asOfDate !== asOfDate,
      coverageStatus: report?.asOfDate === asOfDate && report.reportStatus === 'complete' ? 'complete' : 'incomplete',
      sourceRefs: [...new Set([...selected, ...results, ...(report ? [report] : [])].map(projectionHash))].sort(),
      predictions: rows, reconciliations: settlements, daily: projectDaily(report), blindspots, accuracy, calibration,
    };
    assertProjection(projection, canaries);
    return { ok: true, projection };
  } catch {
    return { ok: false, blindspots: [{ code: 'projection_blocked' }] };
  }
}

/** Read only these three event kinds; never open snapshots, approvals, research or archive. */
export async function projectLedger({ ledgerRoot, read = readRecords, ...options }) {
  try {
    const stamp = value => [value.dev, value.ino, value.mtimeNs, value.ctimeNs].join(':');
    const noWriter = async () => {
      try { await lstat(join(ledgerRoot, '.writer')); }
      catch (error) { if (error.code === 'ENOENT') return; throw error; }
      throw new Error('projection_input_busy');
    };
    // Enclose both absence checks: even a writer that starts and finishes between
    // reads changes the parent directory when its .writer entry is added/removed.
    const before = stamp(await stat(ledgerRoot, { bigint: true }));
    await noWriter();
    const kinds = ['prediction', 'reconciliation', 'daily'], records = {};
    for (const kind of kinds) records[kind] = await read(ledgerRoot, kind);
    // Recheck immutable event identities as well; do not acquire a writer lock or
    // delay/fail the existing daily writer merely to build a reading projection.
    for (const kind of kinds) {
      const verified = await read(ledgerRoot, kind);
      if (canonicalJson(records[kind].map(row => row.hash)) !== canonicalJson(verified.map(row => row.hash))) throw new Error('projection_input_changed');
    }
    await noWriter();
    if (before !== stamp(await stat(ledgerRoot, { bigint: true }))) throw new Error('projection_input_changed');
    return buildProjection({ ...options, predictions: records.prediction.map(row => row.value),
      reconciliations: records.reconciliation.map(row => row.value), daily: records.daily.map(row => row.value) });
  } catch { return { ok: false, blindspots: [{ code: 'projection_blocked' }] }; }
}
