import { readLedgerRows } from './ledger-files.mjs';
import { checkLedgerChains, canonicalSha256, validateLedgerEvent } from './ledger-contracts.mjs';
import { buildProjection } from '../../industry-map/ledger/projection.mjs';
import { rankingAccuracy } from '../../industry-map/ledger/ranking.mjs';
import { hashObject as legacyHash } from '../../industry-map/ledger/accepted-snapshot.mjs';
import { stat } from 'node:fs/promises';
import { validateEvent } from '../../industry-map/ledger/intake-contracts.mjs';

/** Private projection: whitelist association fields, never expose frozen inputs or raw. */
export function buildRotationProjection({ rows, asOfDate, generatedAt }) {
  try {
    for (const row of rows) {
      if (row.path.startsWith('legacy/')) validateEvent(row.kind, row.value);
      else validateLedgerEvent(row.kind, row.value);
      if (row.sha256 !== (row.path.startsWith('legacy/') ? legacyHash(row.value) : canonicalSha256(row.value))) throw Error('input_changed');
    }
    checkLedgerChains(rows);
    const predictions = rows.filter(r => r.kind === 'prediction').map(r => r.value);
    const reconciliations = rows.filter(r => r.kind === 'reconciliation').map(r => r.value);
    const base = buildProjection({ predictions, reconciliations, asOfDate, generatedAt });
    if (!base.ok) return base;
    const cutoff = Date.parse(asOfDate + 'T23:59:59.999+08:00');
    const links = rows.filter(r => r.kind === 'rotation-link' && base.projection.predictions.some(p => p.predictionId === r.value.predictionId)
      && Date.parse(rows.find(s => s.sha256 === r.value.snapshotSha256)?.value.snapshot.observedAt) <= cutoff).map(({ value: v }) => ({
      predictionId: v.predictionId, commitId: v.commitId, policySha256: v.policySha256,
      poolSha256: v.poolSha256, selectionSha256: v.selectionSha256, adoptionSha256: v.adoptionSha256, mode: v.mode }));
    const visible = reconciliations.filter(r => r.asOfDate <= asOfDate && Date.parse(r.createdAt) <= cutoff);
    const superseded = new Set(visible.map(r => r.supersedes).filter(Boolean));
    const results = visible.filter(r => !superseded.has(legacyHash(r)))
      .sort((a, b) => Number(b.phase !== 'pending') - Number(a.phase !== 'pending') || b.createdAt.localeCompare(a.createdAt));
    const groups = [...new Set(links.map(l => l.policySha256 + ':' + l.mode))].sort().map(key => {
      const [policySha256, mode] = key.split(':');
      const ids = new Set(links.filter(l => l.policySha256 === policySha256 && l.mode === mode).map(l => l.predictionId));
      return { policySha256, mode, ...rankingAccuracy(predictions.filter(p => ids.has(p.id)), results, { enableA: true }) };
    });
    return { ok: true, projection: { schema: 'imap.rotation-ledger-projection/v1', channel: 'private-test',
      asOfDate, generatedAt, legacy: base.projection, associations: links, groups,
      accuracy: rankingAccuracy(predictions.filter(p => Date.parse(p.registeredAt) <= cutoff), results, { enableA: true }) } };
  } catch { return { ok: false, blindspots: [{ code: 'projection_blocked' }] }; }
}
export async function projectRotationLedger({ ledgerRoot, ...options }) {
  try {
    const stamp = async () => { const s = await stat(ledgerRoot, { bigint: true }); return [s.dev, s.ino, s.mtimeNs, s.ctimeNs].join(':'); };
    const before = await stamp();
    const rows = await readLedgerRows(ledgerRoot), after = await readLedgerRows(ledgerRoot);
    if (before !== await stamp() || rows.map(r => r.sha256).join() !== after.map(r => r.sha256).join()) throw Error('input_changed');
    return buildRotationProjection({ rows, ...options });
  } catch { return { ok: false, blindspots: [{ code: 'projection_blocked' }] }; }
}
