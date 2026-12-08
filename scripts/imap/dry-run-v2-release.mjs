#!/usr/bin/env node
// Offline development replay. Only archived raw and native receipts are inputs.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostname } from 'node:os';
import { canonicalJson, sha256, requireGate, weekdayLabel } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { assemble } from '../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { publish, publicFiles, readStatus } from '../../lecture/新手投資講座/industry-map/pipeline/publish.mjs';
import { ingestEarlyMarket, officialCloseUrls } from '../../lecture/新手投資講座/industry-map/pipeline/early-market.mjs';
import { prepareCacheReplay } from '../../lecture/新手投資講座/industry-map/pipeline/raw-store.mjs';
import { ingestFilings, FILINGS_SOURCES } from '../../lecture/新手投資講座/industry-map/pipeline/filings.mjs';
import { reconcileEarly, findEarlyRelease } from '../../lecture/新手投資講座/industry-map/pipeline/early-reconcile.mjs';
import { timedReleaseId } from '../../lecture/新手投資講座/industry-map/pipeline/run-mode.mjs';
const repo = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2); const value = flag => args[args.indexOf(flag) + 1];
for (const flag of ['--root', '--out', '--baseline-input', '--early-cache']) requireGate(args.includes(flag), 'G-PROV-01', 'explicit offline paths required');
requireGate(hostname().split('.')[0] === 'jcv-code-dev', 'IMAP_WRONG_HOST', 'development only');
globalThis.fetch = async () => { throw new Error('OFFLINE_NETWORK_FORBIDDEN'); };
const root = resolve(value('--root')); const out = resolve(value('--out'));
requireGate(root.includes('/jcv-imap-v2-release-'), 'G-PROV-01', 'isolated root required');
await mkdir(root, { recursive: true }); requireGate((await readdir(root)).length === 0, 'G-PROV-01', 'fresh root required');
await mkdir(out, { recursive: true });
const nativePath = join(repo, 'migration/industry-map/rubric-v2-native-readback-final.json');
const nativeBytes = await readFile(nativePath); const native = JSON.parse(nativeBytes);
requireGate(sha256(canonicalJson(native.packet)) === native.packetSha256, 'G-PROV-01', 'native packet hash');
const priorBytes = await readFile(value('--baseline-input')); const prior = JSON.parse(priorBytes);
const tradeDate = native.packet.marketTradeDate;
requireGate(tradeDate === '2026-10-08' && prior.market.tradeDate === tradeDate && prior.market.stocks.every(r => r.date === tradeDate), 'G-DATA-01', 'receipt year/session mismatch');
const judgmentBytes = await readFile(join(repo, 'lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json'), 'utf8');
const judgment = JSON.parse(judgmentBytes); const rubricBytes = await readFile(join(repo, 'lecture/新手投資講座/industry-map/research/rubric', judgment.rubricVersion + '.json'), 'utf8');
// Reproduce the verified v1 scores. The native baseline ID is metadata from its receipt.
const baseline = { ...prior, root: repo, baseline: null, releaseId: native.packet.baselineRef.releaseId };
baseline.assembled = assemble(baseline).assembled;
requireGate(baseline.assembled.judgment.sha256 === native.packet.baselineRef.judgmentSha256, 'G-PROV-01', 'native baseline identity');
const common = { ...prior, root: repo, judgment, judgmentBytes, rubric: JSON.parse(rubricBytes), rubricBytes, baseline, scope: 'full', runDate: '2026-10-09' };
const comparable = assemble(common); common.releaseId = timedReleaseId(tradeDate, new Date('2026-10-08T18:30:00+08:00'), comparable.bytes);
const fullNative = assemble(common); const packetDiff = (a, b, path = '') => {
  if (canonicalJson(a) === canonicalJson(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object') return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => packetDiff(a[k] ?? null, b[k] ?? null, path ? path + '.' + k : k));
  return [path];
};
const differences = packetDiff(fullNative.packet.packet, native.packet);
requireGate(differences.every(path => path === 'releaseId'), 'G-DIFF-01', 'non-metadata native packet difference');
requireGate(sha256(publicFiles(fullNative, common.market, common)['data/stocks.json']) === native.releaseManifest.files['data/stocks.json'].sha256, 'G-PROV-01', 'native stock payload hash');
// First publish an isolated full comparison release, then replay early -> full in another root.
const full = await publish({ root: join(root, 'native-full'), input: common, nextExpectedAt: '2026-10-12T19:30:00+08:00' });
const historicalReceipt = JSON.parse(await readFile(join(repo, 'migration/industry-map/early-run/dry-run-receipt.json')));
const cache = await prepareCacheReplay({ root: value('--early-cache'), urls: [...Object.values(officialCloseUrls(tradeDate)), ...FILINGS_SOURCES.map(r => r.url)] });
requireGate(cache.complete, 'G-PROV-01', 'archived raw replay incomplete');
for (const row of historicalReceipt.official) requireGate(cache.hashes[row.url] === row.rawSha256, 'G-PROV-01', 'reviewed raw hash mismatch');
const sequenceRoot = join(root, 'sequence');
const initial = { ...common, baseline: null, releaseId: '20261008-0000-' + assemble({ ...common, baseline: null }).sha256.slice(0, 8) };
initial.assembled = assemble(initial).assembled;
async function save(input, target) {
  const result = assemble(input); const dir = join(target, 'calculations', result.packet.packet.releaseId);
  await mkdir(dir, { recursive: true }); await writeFile(join(dir, 'inputs.json'), canonicalJson({ ...input, baseline: null, assembled: result.assembled }));
}
await save(initial, sequenceRoot); await publish({ root: sequenceRoot, input: initial, nextExpectedAt: '2026-10-12T19:30:00+08:00' });
const { snapshot: market, endpoints } = await ingestEarlyMarket({ tradeDate, calendar: common.calendar, judgment, root: sequenceRoot, fetchImpl: cache.fetch });
const { snapshot: filings } = await ingestFilings({ judgment, observedOn: common.runDate, root: sequenceRoot, fetchImpl: cache.fetch });
const earlyInput = { ...common, market, filings, baseline: initial, scope: 'critical-early', fullMarket: initial.market, marketBaseline: initial.market, releaseId: undefined };
earlyInput.releaseId = timedReleaseId(tradeDate, new Date('2026-10-08T15:10:00+08:00'), assemble(earlyInput).bytes);
await save(earlyInput, sequenceRoot); const early = await publish({ root: sequenceRoot, input: earlyInput, nextExpectedAt: '2026-10-12T19:30:00+08:00' });
const earlyStatus = await readStatus(sequenceRoot);
const earlySaved = { ...earlyInput, assembled: assemble(earlyInput).assembled };
const fullInput = { ...common, baseline: earlySaved, fullMarket: common.market, releaseId: undefined };
fullInput.releaseId = timedReleaseId(tradeDate, new Date('2026-10-08T18:30:00+08:00'), assemble(fullInput).bytes);
fullInput.earlyComparison = reconcileEarly(await findEarlyRelease(sequenceRoot, tradeDate), fullInput.market, assemble(fullInput).packet.packet);
requireGate(fullInput.earlyComparison.state === 'earlyConfirmed', 'G-DIFF-01', 'early/full reconciliation mismatch');
await save(fullInput, sequenceRoot); const confirmedFull = await publish({ root: sequenceRoot, input: fullInput, nextExpectedAt: '2026-10-12T19:30:00+08:00' });
const reviews = {};
for (const name of ['2026-10-09-page-v2-r3-claude-review.md', '2026-10-09-early-run-claude-review.md']) reviews[name] = sha256(await readFile(join(repo, 'docs/specs/imap/reviews', name)));
const receipt = { status: 'PASS_OFFLINE_LOCAL_RELEASE_NOT_DEPLOYED', root, dateLabel: weekdayLabel(tradeDate), baselineInputSha256: sha256(priorBytes), nativeReceiptSha256: sha256(nativeBytes), nativePacketSha256: native.packetSha256, nativePacketDifferences: differences, directionRowsCompared: 20, nativeStocksIdentical: true, full: { ...full, scope: 'full' }, early: { ...early, scope: 'critical-early', fullMarketTradeDate: initial.market.tradeDate, status: earlyStatus }, confirmedFull: { ...confirmedFull, scope: 'full', earlyComparison: fullInput.earlyComparison, status: await readStatus(sequenceRoot) }, archivedRawSha256: cache.hashes, endpoints, externalNetworkCalls: 0, replay: cache.stats(), reviews, limitation: 'Archived early replay baseline is same-session 2026-10-08(Thu); no native previous-session full snapshot was supplied. Previous-session labels/query are verified separately with synthetic failure-injection tests.' };
await writeFile(join(out, 'dry-run-receipt.json'), canonicalJson(receipt));
console.log(canonicalJson({ status: receipt.status, full: full.releaseId, early: early.releaseId, confirmedFull: confirmedFull.releaseId, nativePacketDifferences: differences, externalNetworkCalls: 0, fullMarketDate: weekdayLabel(initial.market.tradeDate) }));
