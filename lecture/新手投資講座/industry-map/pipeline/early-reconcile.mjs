import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson, sha256, weekdayLabel, requireGate } from '../lib/core-data.mjs';
import { equalDecimal } from './market-ingest.mjs';
import { verifyRelease } from './publish.mjs';
export async function findEarlyRelease(root, tradeDate) {
  let names;
  try { names = await readdir(join(root, 'site/releases')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  for (const id of names.sort()) {
    if (!id.startsWith(tradeDate.replaceAll('-', '') + '-')) continue;
    const release = JSON.parse(await readFile(join(root, 'site/releases', id, 'release.json'), 'utf8'));
    if (release.scope !== 'critical-early') continue;
    await verifyRelease(root, id);
    const input = JSON.parse(await readFile(join(root, 'calculations', id, 'inputs.json'), 'utf8'));
    const manifest = JSON.parse(await readFile(join(root, 'manifests', id + '.json'), 'utf8'));
    requireGate(sha256(canonicalJson(input.market)) === manifest.inputs.marketSha256 && input.scope === 'critical-early', 'G-PROV-01', 'early inputs hash mismatch');
    const packet = JSON.parse(await readFile(join(root, 'site/releases', id, 'packet.json'), 'utf8'));
    return { releaseId: id, market: input.market, packet };
  }
  return null;
}
export function reconcileEarly(early, market, packet) {
  if (!early) return null;
  requireGate(early.packet.marketTradeDate === packet.marketTradeDate, 'G-DATA-01', 'early reconciliation date mismatch');
  const closes = early.market.stocks.map(row => {
    const full = market.stocks.find(r => r.code === row.code);
    return { dateLabel: weekdayLabel(packet.marketTradeDate), code: row.code, early: row.close, full: full?.close ?? null, match: !!full && equalDecimal(row.close, full.close) };
  });
  const scores = early.packet.directions.map(row => {
    const full = packet.directions.find(r => r.directionId === row.directionId);
    return { dateLabel: weekdayLabel(packet.marketTradeDate), directionId: row.directionId, code: row.representative.code, early: row.scores, full: full?.scores ?? null,
      match: !!full && row.representative.code === full.representative.code && canonicalJson(row.scores) === canonicalJson(full.scores) };
  });
  const match = closes.every(r => r.match) && scores.every(r => r.match) && scores.length === packet.directions.length;
  return { state: match ? 'earlyConfirmed' : 'earlyMismatch', earlyReleaseId: early.releaseId, fullReleaseId: packet.releaseId, closes, scores };
}
