import { dateValue } from '../lib/core-data.mjs';
import { assertProjection, projectionHash } from './projection.mjs';
import { assertNoLeaks, publicFieldPattern } from './projection-security.mjs';

const allowedOptions = new Set(['predictionId', 'directionId', 'code', 'field', 'bundleSha256', 'asOfDate', 'releaseId', 'limit', 'cursor']);
const publicFields = new RegExp(publicFieldPattern);
const isSha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export function researchHead(projection) {
  assertProjection(projection);
  return { release_id: projectionHash(projection), channel: 'candidate', domain: 'P4', source_refs: [projectionHash(projection)],
    schema_versions: ['imap.projection/v1'], as_of: projection.asOfDate, generated_at: projection.generatedAt,
    revoked: false, coverage_summary: { status: projection.coverageStatus, predictions: projection.predictions.length, report_stale: projection.reportStale, report_status: projection.daily?.reportStatus ?? 'missing_daily' }, cursor: null };
}

function normalizeOptions(projection, options) {
  if (!options || typeof options !== 'object' || Array.isArray(options) || Object.keys(options).some(key => !allowedOptions.has(key))) throw new Error('invalid_query');
  const filter = { limit: options.limit ?? 5, asOfDate: options.asOfDate ?? projection.asOfDate, releaseId: projectionHash(projection) };
  if (!Number.isInteger(filter.limit) || filter.limit < 1 || filter.limit > 5) throw new Error('invalid_query');
  dateValue(filter.asOfDate);
  if (filter.asOfDate !== projection.asOfDate) throw new Error('as_of_unavailable');
  for (const key of ['predictionId', 'bundleSha256', 'releaseId']) if (options[key] !== undefined) {
    if (!isSha(options[key])) throw new Error('invalid_query');
    filter[key] = options[key];
  }
  if (filter.releaseId && filter.releaseId !== projectionHash(projection)) throw new Error('release_unavailable');
  if (options.directionId !== undefined) {
    if (!Number.isSafeInteger(options.directionId) || options.directionId < 1) throw new Error('invalid_query');
    filter.directionId = options.directionId;
  }
  if (options.code !== undefined) {
    if (typeof options.code !== 'string' || !/^[0-9]{4,6}$/.test(options.code)) throw new Error('invalid_query');
    filter.code = options.code;
  }
  if (options.field !== undefined) {
    if (typeof options.field !== 'string' || !publicFields.test(options.field)) throw new Error('invalid_query');
    filter.field = options.field;
  }
  return filter;
}

/** A bounded read function over an already admitted projection; no filesystem, SQL or mutation. */
export function queryProjection(projection, options = {}) {
  assertProjection(projection);
  const filter = normalizeOptions(projection, options), releaseId = projectionHash(projection), filterHash = projectionHash(filter);
  let offset = 0;
  if (options.cursor !== undefined) {
    try {
      if (typeof options.cursor !== 'string' || options.cursor.length > 512 || !/^[A-Za-z0-9_-]+$/.test(options.cursor)) throw new Error();
      const decoded = JSON.parse(Buffer.from(options.cursor, 'base64url').toString('utf8'));
      if (decoded.releaseId !== releaseId || decoded.filterHash !== filterHash || !Number.isSafeInteger(decoded.offset) || decoded.offset < 0) throw new Error();
      offset = decoded.offset;
    } catch { throw new Error('cursor_invalid'); }
  }
  const selected = projection.predictions.filter(p =>
    (!filter.predictionId || p.predictionId === filter.predictionId) && (!filter.directionId || p.directionId === filter.directionId)
    && (!filter.code || p.code === filter.code) && (!filter.field || p.field === filter.field)
    && (!filter.bundleSha256 || p.source.bundleSha256 === filter.bundleSha256));
  if (offset > selected.length) throw new Error('cursor_invalid');
  const page = selected.slice(offset, offset + filter.limit);
  const mode = filter.predictionId || filter.directionId || (filter.code && filter.field) ? 'answer' : 'index';
  const items = page.map(p => {
    if (mode === 'index') return { predictionId: p.predictionId, directionId: p.directionId, code: p.code, field: p.field };
    const results = projection.reconciliations.filter(r => r.predictionId === p.predictionId && (p.family === 'A' || r.asOfDate === projection.asOfDate))
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.reconciliationId.localeCompare(b.reconciliationId));
    const superseded = new Set(results.map(r => r.supersedes).filter(Boolean));
    const closed = results.filter(r => r.phase !== 'pending' && !superseded.has(r.recordSha256));
    const latest = closed.at(-1) ?? results.at(-1) ?? null;
    const observation = p.family === 'A' ? results : results.filter(r => r.asOfDate === latest?.asOfDate);
    const first = observation.find(r => r.phase === 'final') ?? observation[0] ?? null;
    const firstResult = first ? { reconciliationId: first.reconciliationId, asOfDate: first.asOfDate, result: first.result, phase: first.phase } : null;
    return { ...p, resultStatus: latest ? latest.phase === 'pending' ? 'pending' : 'available' : 'missing_observation', firstResult, latestResult: latest };
  });
  const issues = [...projection.blindspots, ...(projection.daily?.issues ?? [])];
  const related = issues.filter(issue => !issue.predictionId && !issue.directionId && !issue.stockCode
    || page.some(p => issue.predictionId === p.predictionId || issue.directionId === p.directionId || issue.stockCode === p.code));
  const counts = Object.fromEntries([...new Set(related.map(issue => issue.code))].sort().map(code => [code, related.filter(issue => issue.code === code).length]));
  const cursor = offset + page.length < selected.length ? Buffer.from(JSON.stringify({ releaseId, filterHash, offset: offset + page.length })).toString('base64url') : null;
  const answer = { schema: 'imap.projection-answer/v1', release_id: releaseId, channel: 'candidate', as_of: projection.asOfDate, coverage_status: projection.coverageStatus,
    mode, items, cursor, remaining: Math.max(0, selected.length - offset - page.length),
    blindspots: { counts, items: related.slice(0, 5), omitted: Math.max(0, related.length - 5), report_stale: projection.reportStale },
    accuracy: projection.accuracy, calibration: projection.calibration };
  answer.read_receipt_id = projectionHash(answer);
  assertNoLeaks(answer);
  return structuredClone(answer);
}
