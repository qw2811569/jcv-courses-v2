#!/usr/bin/env node
// Development-only historical replay; never touches the managed publisher root.
import { readFile, mkdir, readdir, writeFile, copyFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostname } from 'node:os';
import { canonicalJson, sha256, weekdayLabel, requireGate } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { assemble } from '../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { publish, publicFiles, dataRoot } from '../../lecture/新手投資講座/industry-map/pipeline/publish.mjs';
import { runLive } from '../../lecture/新手投資講座/industry-map/pipeline/run-live.mjs';
import { criticalCodes } from '../../lecture/新手投資講座/industry-map/pipeline/critical-codes.mjs';
import { equalDecimal } from '../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs';
const repo = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2); const value = name => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
requireGate(hostname().split('.')[0] === 'jcv-code-dev', 'IMAP_WRONG_HOST', 'development dry run only');
for (const flag of ['--root', '--out', '--baseline-input', '--expected', '--run-date', '--now']) requireGate(value(flag), 'G-PROV-01', 'explicit dry run arguments required');
const root = dataRoot(value('--root')); requireGate(root.includes('/jcv-imap-early-dry-'), 'G-PROV-01', 'isolated dry root required');
await mkdir(root, { recursive: true }); requireGate((await readdir(root)).length === 0, 'G-PROV-01', 'dry root must be empty');
const out = resolve(value('--out')); await mkdir(out, { recursive: true });
const tradeDate = value('--expected'); const runDate = value('--run-date'); const now = new Date(value('--now'));
const bundleId = value('--judgment-bundle-id') ?? '2026-10-09-c';
requireGate(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]{1,32}$/.test(bundleId), 'G-ENG-02', 'invalid dry bundle id');
const nativePath = resolve(value('--native-readback') ?? join(repo, 'migration/industry-map/rubric-v2-native-readback-final.json'));
const nativeBytes = await readFile(nativePath); const native = JSON.parse(nativeBytes);
requireGate(sha256(canonicalJson(native.packet)) === native.packetSha256 && native.packet.marketTradeDate === tradeDate, 'G-PROV-01', 'native packet evidence hash/date mismatch');
const baselinePath = resolve(value('--baseline-input')); const baselineBytes = await readFile(baselinePath); const prior = JSON.parse(baselineBytes);
const judgmentBytes = await readFile(join(repo, 'lecture/新手投資講座/industry-map/research/judgment', bundleId + '.json'), 'utf8');
const judgment = JSON.parse(judgmentBytes); const rubricBytes = await readFile(join(repo, 'lecture/新手投資講座/industry-map/research/rubric', judgment.rubricVersion + '.json'), 'utf8');
const input = { ...prior, baseline: null, root: repo, judgmentBytes, judgment, rubricBytes, rubric: JSON.parse(rubricBytes), runDate, evaluationDate: tradeDate, scope: 'full' };
requireGate(prior.market.tradeDate === tradeDate, 'G-DATA-01', 'historical full replay date mismatch');
const bootstrap = assemble(input);
const stockSha256 = sha256(publicFiles(bootstrap, prior.market)['data/stocks.json']);
requireGate(stockSha256 === native.releaseManifest.files['data/stocks.json'].sha256, 'G-PROV-01', 'baseline stocks differ from native served bytes');
input.releaseId = `${tradeDate.replaceAll('-', '')}-0000-${bootstrap.sha256.slice(0, 8)}`;
const baseline = assemble(input);
await mkdir(join(root, 'calculations', input.releaseId), { recursive: true });
await writeFile(join(root, 'calculations', input.releaseId, 'inputs.json'), canonicalJson({ ...input, assembled: baseline.assembled }));
await publish({ root, input, nextExpectedAt: runDate + 'T23:59:00+08:00' });
const requests = []; let finmindCalls = 0;
const fetchImpl = async (url, options) => {
  requests.push(String(url)); if (new URL(url).hostname.includes('finmind')) { finmindCalls++; throw new Error('FORBIDDEN'); }
  return fetch(url, options);
};
const result = await runLive({ historicalReplay: true, root, runDate, evaluationDate: tradeDate, now, judgmentBundleId: bundleId, fetchImpl });
requireGate(result.status === 'LOCAL_PUBLISHED' && result.scope === 'critical-early', 'G-PUB-01', 'historical early run failed');
requireGate(result.finmindCalls === 0 && finmindCalls === 0, 'IMAP_EARLY_NETWORK_FORBIDDEN', 'unexpected FinMind call');
const packetBytes = await readFile(join(root, 'site/current/packet.json')); const packet = JSON.parse(packetBytes);
const rows = packet.directions.map(row => {
  const before = native.packet.directions.find(r => r.directionId === row.directionId);
  const diff = key => canonicalJson(row[key]) === canonicalJson(before[key]) ? 0 : 1;
  return { dateLabel: weekdayLabel(tradeDate), directionId: row.directionId, direction: row.direction, code: row.representative.code,
    close: diff('close'), scores: diff('scores'), seat: diff('seat'), seatExclusions: diff('seatExclusions'),
    thresholds: canonicalJson(row.valuation.thresholds) === canonicalJson(before.valuation.thresholds) ? 0 : 1 };
});
const market = JSON.parse(await readFile(join(root, 'runs/market.json')));
const peers = market.stocks.filter(row => !packet.directions.some(d => d.representative.code === row.code)).map(row => {
  const anchor = prior.market.anchors.checked.find(a => a.code === row.code);
  return { dateLabel: weekdayLabel(tradeDate), code: row.code, source: 'Native stocks bytes SHA and archived official anchor', difference: anchor?.match && equalDecimal(row.close, anchor.close) && equalDecimal(row.close, anchor.officialClose) ? 0 : 1 };
});
const totals = Object.fromEntries(['close', 'scores', 'seat', 'seatExclusions', 'thresholds'].map(key => [key, rows.reduce((sum, row) => sum + row[key], 0)]));
const receipt = { schema: 'imap.early-dry-receipt/v1', evidence: 'DEVELOPMENT_HISTORICAL_DRY_RUN_NOT_DEPLOYED', fetchedAt: new Date().toISOString(),
  tradeDateLabel: weekdayLabel(tradeDate), runDateLabel: weekdayLabel(runDate), simulationNow: value('--now'), root,
  specSha256: sha256(await readFile(join(repo, 'docs/specs/2026-10-08-industry-map-autoupdate.md'))),
  baseline: { path: baselinePath, sha256: sha256(baselineBytes), localReplayReleaseId: input.releaseId, nativeStockSha256: stockSha256, note: 'Local full-market replay; not a copied native payload.' },
  native: { path: nativePath, sha256: sha256(nativeBytes), releaseId: native.packet.releaseId, packetSha256: native.packetSha256 },
  early: { releaseId: result.releaseId, packetSha256: sha256(packetBytes), scope: result.scope, coverage: packet.coverage, criticalCodes: criticalCodes(judgment), gates: result.gates },
  official: result.endpoints, requests, finmindCalls, totals, rows, peers, result };
await writeFile(join(out, 'dry-run-receipt.json'), canonicalJson(receipt));
await copyFile(join(root, 'site/current/packet.json'), join(out, 'early-packet.json'));
await copyFile(join(root, 'site/current/release.json'), join(out, 'early-release.json'));
requireGate(Object.values(totals).every(n => n === 0) && peers.every(p => p.difference === 0), 'G-DIFF-01', 'historical early/native differences');
for (const endpoint of result.endpoints) requireGate(requests.filter(url => url === endpoint.url).length === 1, 'G-DATA-04', 'official close request count mismatch');
console.log(canonicalJson({ tradeDateLabel: receipt.tradeDateLabel, nativeReleaseId: receipt.native.releaseId, earlyReleaseId: result.releaseId, totals, peers, finmindCalls, official: result.endpoints }));
