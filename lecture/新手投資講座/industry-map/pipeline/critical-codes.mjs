import { requireGate } from '../lib/core-data.mjs';
// Representatives and adopted valuation peers are the only price dependencies.
export function criticalCodes(judgment) {
  const codes = new Set();
  for (const row of judgment.directions) {
    codes.add(row.representative.code);
    if (row.valuation.method === 'pb' && row.valuation.pb.mode !== 'fixed') codes.add(row.valuation.pb.peer.code);
  }
  requireGate(codes.size > 0 && [...codes].every(code => /^\d{4}$/.test(code)), 'G-DATA-03', 'invalid critical set');
  return [...codes].sort();
}
