import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';

export const hashObject = value => sha256(canonicalJson(value));
export async function readAcceptedSnapshot(root, receipt, asOfDate) {
  if (receipt.status !== 'LOCAL_PUBLISHED' || receipt.scope !== 'full' || receipt.historicalReplay) throw new Error(receipt.scope === 'critical-early' ? 'early_only' : 'missing_snapshot');
  if (receipt.date !== asOfDate || receipt.runDate !== asOfDate) throw new Error('stale_snapshot');
  if (!/^\d{8}-\d{4}-[a-f0-9]{8}$/.test(receipt.releaseId ?? '')) throw new Error('missing_snapshot');
  const manifestBytes = await readFile(join(root, 'manifests', receipt.releaseId + '.json'), 'utf8');
  const manifest = JSON.parse(manifestBytes);
  const inputBytes = await readFile(join(root, 'calculations', receipt.releaseId, 'inputs.json'), 'utf8');
  const assembledBytes = await readFile(join(root, 'calculations', receipt.releaseId, 'assembled.json'), 'utf8');
  const input = JSON.parse(inputBytes), assembled = JSON.parse(assembledBytes);
  if (manifest.schema !== 'imap.internal-release/v1' || manifest.scope !== 'full' || input.scope !== 'full'
      || manifest.releaseId !== receipt.releaseId || input.releaseId !== receipt.releaseId
      || manifest.marketTradeDate !== asOfDate || input.evaluationDate !== asOfDate || input.market.tradeDate !== asOfDate
      || input.runDate !== asOfDate || assembled.marketTradeDate !== asOfDate || assembled.evaluationDate !== asOfDate || input.filings.observedOn !== asOfDate
      || !['G-DATA-01', 'G-DATA-02', 'G-DATA-03', 'G-DATA-04', 'G-DATA-05', 'G-ENG-02', 'G-DET-01'].every(gate => manifest.gates?.includes(gate))) throw new Error('missing_snapshot');
  const expected = { judgmentSha256: sha256(input.judgmentBytes), rubricSha256: sha256(input.rubricBytes), marketSha256: hashObject(input.market), filingsSha256: hashObject(input.filings), calendarSha256: hashObject(input.calendar) };
  if (Object.entries(expected).some(([key, hash]) => manifest.inputs[key] !== hash)
      || canonicalJson(JSON.parse(input.judgmentBytes)) !== canonicalJson(input.judgment)
      || canonicalJson(JSON.parse(input.rubricBytes)) !== canonicalJson(input.rubric)
      || canonicalJson(assembled) !== canonicalJson(input.assembled)
      || assembled.judgment.sha256 !== expected.judgmentSha256 || assembled.rubric.sha256 !== expected.rubricSha256) throw new Error('source_revision');
  validateSnapshot('market', input.market, 'missing_snapshot');
  validateSnapshot('filings', input.filings, 'missing_snapshot');
  // A carried quarter is neither a new observation nor a new prediction basis.
  // Keep the whole mixed snapshot out of registration/reconciliation inputs.
  if (input.filings.stocks.some(row => row.carryForward)) throw new Error('missing_snapshot');
  validateSnapshot('assembled', assembled, 'missing_snapshot');
  if (input.market.source.status !== 'complete' || input.filings.status !== 'complete'
      || !['finmind', 'FinMind'].includes(input.market.source.provider)) throw new Error('missing_snapshot');
  const filingSources = input.filings.sources ?? [];
  const rawHashes = new Set(filingSources.map(row => row.rawSha256));
  for (const row of input.filings.stocks) {
    if (!filingSources.some(source => source.url === row.source.url && source.rawSha256 === row.source.rawSha256)) throw new Error('source_revision');
    rawHashes.add(row.source.rawSha256);
  }
  const walk = value => {
    if (typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)) rawHashes.add(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(input.market.source.rawSha256);
  if (!rawHashes.size) throw new Error('missing_snapshot');
  for (const hash of rawHashes) {
    const bytes = gunzipSync(await readFile(join(root, 'raw', hash + '.json.gz')));
    if (sha256(bytes) !== hash) throw new Error('source_revision');
  }
  return { input, receipt, inputSha256: sha256(inputBytes), assembled, assembledSha256: sha256(assembledBytes), manifestSha256: sha256(manifestBytes), rawHashes: [...rawHashes].sort(), receiptSha256: hashObject(receipt) };
}
