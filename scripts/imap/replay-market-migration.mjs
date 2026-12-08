// Offline only: input directory contains indices.json, baseline.json and raw/*.json.gz.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ingestMarket, universeHash } from '../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs';
import { defaultCalendar } from '../../lecture/新手投資講座/industry-map/pipeline/calendar.mjs';
import { criticalCodes } from '../../lecture/新手投資講座/industry-map/pipeline/critical-codes.mjs';
import { sha256, weekdayLabel } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';

const [directory, tradeDate] = process.argv.slice(2);
if (!directory || !tradeDate) throw Error('usage: node scripts/imap/replay-market-migration.mjs OFFLINE_DIRECTORY YYYY-MM-DD');
const root = mkdtempSync(join(tmpdir(), 'imap-migration-replay-'));
const offline = resolve(directory); let replayedResponses = 0;
const indices = JSON.parse(readFileSync(join(offline, 'indices.json')));
const baselineBytes = readFileSync(join(offline, 'baseline.json'));
const baseline = JSON.parse(baselineBytes);
const judgment = JSON.parse(readFileSync(new URL('../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json', import.meta.url)));
globalThis.fetch = () => { throw Error('NETWORK_FORBIDDEN'); };
try {
  const fetchImpl = async url => {
    const index = indices[String(url)]; if (!index) throw Error('OFFLINE_RESPONSE_MISSING');
    const bytes = gunzipSync(readFileSync(join(offline, 'raw', index.sha256 + '.json.gz')));
    if (sha256(bytes) !== index.sha256 || bytes.length !== index.bytes) throw Error('OFFLINE_RAW_HASH_MISMATCH');
    replayedResponses++; return new Response(bytes, { status: 200 });
  };
  const result = await ingestMarket({ tradeDate, calendar: defaultCalendar(), baseline, root, fetchImpl,
    representativeCodes: judgment.directions.map(row => row.representative.code), criticalCodes: criticalCodes(judgment), token: 'OFFLINE_FIXTURE_NO_CREDENTIAL' });
  if (!baselineBytes.equals(readFileSync(join(offline, 'baseline.json')))) throw Error('BASELINE_CHANGED');
  const transfers = result.snapshot.events.filter(row => row.kind === 'market-transfer').map(({ sourceBytes, ...event }) => ({ ...event, sourceBytesLength: Buffer.byteLength(sourceBytes) }));
  console.log(JSON.stringify({ status: 'PASS_OFFLINE_MARKET_INGEST_ONLY', tradeDate: weekdayLabel(tradeDate),
    baselineTradeDate: weekdayLabel(baseline.tradeDate), baselineSha256: sha256(baselineBytes), baselineUnchanged: true,
    networkCalls: 0, replayedResponses, universeSha256: universeHash(result.snapshot.stocks), stocks: result.snapshot.stocks.length,
    transfers, snapshotSha256: result.sha256, boundary: 'No full runLive, render, publish, production mutation or FinMind request.' }, null, 2));
} finally { rmSync(root, { recursive: true, force: true }); }
