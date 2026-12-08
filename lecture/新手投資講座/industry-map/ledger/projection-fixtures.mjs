// Entirely synthetic. These strings are deliberate fake secrets, never credentials.
import { offsetDate } from '../lib/core-data.mjs';
import { projectionHash } from './projection.mjs';

export const projectionCanaries = Object.freeze([
  'CANARY_SECRET_DO_NOT_EXPORT_47', 'CANARY_OWNER_TRADE_47', 'CANARY_EXAM_ANSWER_47',
  '/home/synthetic-owner/private/CANARY_LOCAL_PATH_47.json', 'CANARY_GRADER_PRIVATE_47',
]);
const hash = value => projectionHash(value);
export function projectionFixture({ rows = 12, groups = 0, asOfDate = '2026-11-14' } = {}) {
  const source = { bundleSha256: hash('bundle'), rubricSha256: hash('rubric') };
  const predictions = [], reconciliations = [];
  const add = (index, family, window, clusterKey, role = 'diagnostic') => {
    const registeredAt = '2024-12-01T10:00:00+08:00';
    const p = { schema: 'imap.prediction/v1', id: hash([index, family, clusterKey]), createdAt: registeredAt, registeredAt,
      source: { ...source, bundleId: 'synthetic-only', approvalSha256: hash('approval'), approvalDecidedAt: '2024-11-30T10:00:00+08:00',
        adoptionReceiptSha256: hash('adoption'), lineageSha256: [], measurementContextSha256: hash('snapshot'),
        reason: { private: projectionCanaries[0] }, internalRef: projectionCanaries[3] },
      measurementApprovalSha256: hash('measurement'), purpose: family === 'A' ? 'forecast' : 'calculation-check', family,
      subject: { directionId: index + 1, code: String(2000 + index), factor: family === 'G' ? '轉' : null }, window,
      rule: { id: { A: 'relative-return-20d/v1', F: 'threshold-identity/v1', G: 'expiry-inclusive/v1' }[family], version: 'v1', sha256: hash(['rule', family]),
        parameters: family === 'G' ? { subjectPath: 'factors.轉', validUntil: asOfDate } : {}, expression: 'execute(CANARY_SECRET_DO_NOT_EXPORT_47)' },
      dataSelector: { metric: family === 'A' ? 'relativeTotalReturnPct' : family === 'F' ? 'thresholdIdentity' : 'expiryInclusive' },
      confidence: family === 'A' ? 0.7 : null, backfill: 'none', evaluationRole: role, clusterKey,
      judgment: { private: projectionCanaries[0] }, approval: { private: projectionCanaries[0] }, archive: projectionCanaries[3],
      reason: projectionCanaries[2], raw: projectionCanaries[0], ownerTrade: projectionCanaries[1], holdings: projectionCanaries[1],
      hiddenAnswers: projectionCanaries[2], grader: projectionCanaries[4], authorDialog: projectionCanaries[1], unknownFutureField: projectionCanaries[0] };
    predictions.push(p);
    const r = { schema: 'imap.reconciliation/v1', id: hash(['result', p.id]), predictionId: p.id, predictionSha256: hash(p), ruleSha256: p.rule.sha256,
      asOfDate, createdAt: asOfDate + 'T20:00:00+08:00', phase: 'final', result: 'hit', supersedes: null, reasonCodes: [],
      observations: [{ snapshotSha256: hash(['evidence', p.id]), rawSha256: [hash('raw')], dataDate: asOfDate, availableAt: asOfDate + 'T19:30:00+08:00',
        metric: p.dataSelector.metric, value: projectionCanaries[2], basis: projectionCanaries[0],
        publicUrl: 'https://www.twse.com.tw/exchangeReport/STOCK_DAY?stockNo=2330&date=20261113&token=CANARY_SECRET_DO_NOT_EXPORT_47&redirect=/home/private#CANARY_EXAM_ANSWER_47',
        internalRef: projectionCanaries[3], source: { private: projectionCanaries[0] }, raw: projectionCanaries[0] }] };
    reconciliations.push(r);
  };
  const window = { baselineDate: asOfDate, targetDate: asOfDate, dueAt: asOfDate + 'T00:00:00+08:00', settleBy: asOfDate + 'T23:59:59+08:00', periodStart: null, periodEnd: null, horizonSessions: null, calendarSha256: null };
  for (let i = 0; i < rows; i++) add(i, i % 2 ? 'G' : 'F', window, hash(['diagnostic', i]));
  for (let i = 0; i < groups; i++) {
    const baselineDate = offsetDate('2025-01-01', i * 40), targetDate = offsetDate(baselineDate, 28);
    const groupWindow = { ...window, baselineDate, targetDate, dueAt: targetDate + 'T14:00:00+08:00', settleBy: offsetDate(targetDate, 1) + 'T19:30:00+08:00', horizonSessions: 20, calendarSha256: hash('calendar') };
    add(rows + i, 'A', groupWindow, hash(['cluster', i]), 'primary');
  }
  const daily = [{ schema: 'imap.daily-blindspot/v1', asOfDate, generatedAt: asOfDate + 'T23:00:00+08:00', reportStatus: 'complete', lastSuccessfulFullRunAt: asOfDate,
    coverage: { claims: rows, registered: rows, missingContract: 0, missingMetric: 0, internalRef: projectionCanaries[3] },
    diagnostics: { registered: rows, pending: 0, hit: rows, miss: 0, undetermined: 0, firstResults: { pending: 0, hit: rows, miss: 0, undetermined: 0 }, undeterminedRatio: 0 },
    accuracy: { aEnabled: true, n: 999, value: 1 }, calibration: { value: 1 },
    issues: [{ code: 'pipeline_stopped', reason: projectionCanaries[0], raw: projectionCanaries[1] }, { code: 'private_unknown', reason: projectionCanaries[2] }],
    raw: projectionCanaries[0], internalRef: projectionCanaries[3] }];
  return { predictions, reconciliations, daily, asOfDate, generatedAt: asOfDate + 'T23:59:59+08:00', canaries: projectionCanaries };
}
