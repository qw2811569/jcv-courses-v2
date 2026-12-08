#!/usr/bin/env node
import { isMainModule } from '../lib/is-main-module.mjs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson, sha256, weekdayLabel, GateError, requireGate } from '../lib/core-data.mjs';
import { defaultCalendar, expectedTradeDate } from './calendar.mjs';
import { legacyMarketFixture } from './fixture-adapter.mjs';
import { calculateDirections, assemble } from './assemble.mjs';
import { ingestMarket } from './market-ingest.mjs';
import { ingestFilings } from './filings.mjs';
import { defaultDataRoot, storeRaw } from './raw-store.mjs';

const read = async path => readFile(new URL('../' + path, import.meta.url), 'utf8');
/** Local developer command only. No renderer, current pointer, publisher or schedule. */
export async function runCore({ mode, root = defaultDataRoot(), nowTaipei = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), releaseId, runDate }) {
  const judgmentBytes = await read('research/judgment/2026-10-09-a.json'); const judgment = JSON.parse(judgmentBytes);
  const rubricBytes = await read('research/rubric/2026-09-27-legacy929.json'); const rubric = JSON.parse(rubricBytes);
  const representativeCodes = judgment.directions.map(row => row.representative.code); const calendar = defaultCalendar();
  if (mode === 'historical-replay') {
    const tradeDate = '2026-09-18'; const { snapshot: market } = legacyMarketFixture({ tradeDate, representativeCodes, calendar });
    const quarterly = JSON.parse((await import('node:zlib')).gunzipSync(await readFile(new URL('../archive/legacy-929/raw/income-all-q2-probe.json.gz', import.meta.url))).toString());
    const filings = { stocks: representativeCodes.map(code => {
      const rows = quarterly.data.filter(row => row.stock_id === code);
      requireGate(rows.length > 0 && rows.every(row => row.date === '2026-06-30'), 'G-DATA-03', 'historical quarter missing');
      return { code, periodEnd: '2026-06-30' };
    }) };
    const directions = calculateDirections({ judgment, rubric, market, filings, evaluationDate: tradeDate });
    const golden = JSON.parse(await read('test/fixtures/legacy-929-scored.json'));
    requireGate(directions.every(row => {
      const previous = golden.find(item => item.representative.code === row.representative.code);
      return canonicalJson(row.scores) === canonicalJson({ total: previous.total, rank: previous.rank, breakdown: previous.breakdown })
        && canonicalJson(row.majorGaps) === canonicalJson(previous.majorGaps) && canonicalJson(row.factorGaps) === canonicalJson(previous.factorGaps);
    }), 'G-ENG-01', 'historical oracle differs');
    const result = { schema: 'imap.historical-replay/v1', status: 'REPLAY_PASS_NOT_ASSEMBLED', evaluationDate: tradeDate, evaluationDateLabel: weekdayLabel(tradeDate),
      productionBlockers: ['G-ENG-03: evaluation predates effectiveFrom', 'G-ENG-02: evaluation predates approval validFrom', 'G-CAL-01: archived daily market inputs incomplete', 'G-DATA-03: canonical EPS periodEnd missing'],
      judgmentSha256: sha256(judgmentBytes), rubricSha256: sha256(rubricBytes), market: { sha256: sha256(canonicalJson(market)), source: market.source }, directions };
    await storeRaw(canonicalJson(result), { root, url: 'imap:historical-replay', fetchedAt: new Date().toISOString() });
    return result;
  }
  requireGate(mode === 'live', 'G-ENG-01', 'use --historical-replay or --live');
  const { runLive } = await import('./run-live.mjs');
  return runLive({ root, now: new Date(nowTaipei), preview: true, runDate });
}
if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2); const value = flag => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
  try {
    const mode = args.includes('--historical-replay') ? 'historical-replay' : args.includes('--live') ? 'live' : null;
    const result = await runCore({ mode, root: value('--root'), nowTaipei: value('--now'), releaseId: value('--release-id'), runDate: value('--run-date') });
    console.log(canonicalJson(result)); if (result.status === 'STOP') process.exitCode = 2;
  } catch (error) {
    console.log(canonicalJson({ status: 'STOP', reasonCode: error instanceof GateError ? error.code : 'G-ENG-01' })); process.exitCode = 2;
  }
}
