// U1 dependency projection only. No request planning, fetch, writer or adoption.
import { ContractError, canonicalJson, parseJson, readRef, readPool } from './contracts.mjs';

export const requireMarket = (ok, code, detail) => { if (!ok) throw new ContractError(code, detail); };
const identity = row => /^\d{4}$/.test(row.code ?? '') && ['TWSE', 'TPEx'].includes(row.market);
export const priceKey = ({ code, market }) => `${market}:${code}`;
export function readMarketJson(ref, options) { return parseJson(readRef(ref, options)); }

/** Explicit TEST-only preparation API; runtime admission belongs to U4/U8.
 * Obligations are an exact-ref projection supplied by the future U7 adapter,
 * not a new prediction or a settlement. Dates are inclusive: due today stays.
 */
export function priceDependencies({ root, poolRef, obligationsRef, evaluationDate, purpose }) {
  requireMarket(purpose === 'synthetic-test', 'ROTATION_U1_SYNTHETIC_ONLY', 'U1 is not wired to runtime');
  requireMarket(typeof evaluationDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(evaluationDate)
    && Number.isFinite(Date.parse(evaluationDate)) && new Date(evaluationDate).toISOString().slice(0, 10) === evaluationDate, 'ROTATION_DEPENDENCIES', 'valid evaluation date required');
  const pool = readPool(poolRef, { root }).value;
  const obligations = readMarketJson(obligationsRef, { root });
  requireMarket(pool.provenance === 'TEST/SYNTHETIC' && obligations.provenance === 'TEST/SYNTHETIC', 'ROTATION_U1_SYNTHETIC_ONLY', 'TEST/SYNTHETIC inputs required');
  requireMarket(obligations.schema === 'imap.rotation-price-obligations/v1' && obligations.evaluationDate === evaluationDate && Array.isArray(obligations.predictions), 'ROTATION_DEPENDENCIES', 'dated obligation projection required');
  const entries = new Map();
  const add = (row, role) => {
    requireMarket(identity(row), 'ROTATION_DEPENDENCIES', 'code and original market required');
    const key = priceKey(row), item = entries.get(key) ?? { code: row.code, market: row.market, roles: [] };
    if (!item.roles.some(r => canonicalJson(r) === canonicalJson(role))) item.roles.push(role);
    entries.set(key, item);
  };
  const candidates = [];
  for (const d of pool.directions) for (const c of d.candidates) {
    add(c, { kind: 'candidate', directionId: d.directionId, candidateCode: c.code, sourceRef: c.researchSliceRef });
    const peerKeys = [];
    for (const peer of c.peerDependencies.peers) {
      add(peer, { kind: 'pb-peer', directionId: d.directionId, candidateCode: c.code, sourceRef: c.peerDependencies.contractRef });
      peerKeys.push(priceKey(peer));
    }
    candidates.push({ directionId: d.directionId, code: c.code, market: c.market, peerKeys: [...new Set(peerKeys)].sort(), peerStatus: c.peerDependencies.status });
  }
  const ids = new Set();
  for (const p of obligations.predictions) {
    requireMarket(typeof p.predictionId === 'string' && p.predictionId.length > 0 && !ids.has(p.predictionId)
      && ['pending', 'settled'].includes(p.status) && /^\d{4}-\d{2}-\d{2}$/.test(p.targetDate ?? '')
      && Number.isFinite(Date.parse(p.targetDate)) && new Date(p.targetDate).toISOString().slice(0, 10) === p.targetDate, 'ROTATION_DEPENDENCIES', 'invalid/duplicate obligation');
    ids.add(p.predictionId);
    // Reopen even filtered references: an unverifiable obligations set is global.
    const original = readMarketJson(p.predictionRef, { root });
    requireMarket(original.schema === 'imap.prediction/v1' && original.id === p.predictionId
      && original.subject?.code === p.code && original.dataSelector?.benchmark === p.market
      && original.window?.targetDate === p.targetDate, 'ROTATION_DEPENDENCIES', 'obligation differs from original prediction');
    requireMarket(identity(p), 'ROTATION_DEPENDENCIES', 'original prediction identity required');
    if (p.status === 'pending' && p.targetDate >= evaluationDate) add(p, { kind: 'prediction', directionId: null, candidateCode: null, sourceRef: p.predictionRef });
  }
  return { poolRef, obligationsRef, instruments: [...entries.values()].sort((a, b) => priceKey(a).localeCompare(priceKey(b))), candidates };
}
