// U4a: read-only calculations and proposed baselines. No publication or state writer.
import { calculateDirections } from '../../industry-map/pipeline/assemble.mjs';
import { validateJudgment, validateRubric } from '../../industry-map/lib/judgment-validation.mjs';
import { memoryReceipt, verifyReceipt, same, sameRef, need } from './state.mjs';

export const u4Header = kind => ({ schema: `imap.rotation-${kind}/TEST-v1`, provenance: 'TEST/SYNTHETIC' });

/** U1/U2 have their own admission gates; do not infer a filing from EPS. */
export function calculationInputs({ market, filings }) {
  const m = verifyReceipt(market), f = verifyReceipt(filings);
  return {
    market: memoryReceipt({ tradeDate: m.tradeDate, stocks: m.stocks.filter(s => s.dataAvailability === 'available')
      .map(s => ({ code: s.code, market: s.market, close: s.window20?.rawPrices?.end?.value ?? null })) }, 'calculation-market'),
    filings: memoryReceipt({ observedOn: f.observedOn, stocks: f.candidates.filter(c => c.status === 'available' && c.carry === null && c.evidence.length === 1)
      .map(c => ({ code: c.code, market: c.market, periodEnd: c.evidence[0].periodEnd })) }, 'calculation-filings'),
  };
}

/** Keep every direction. Missing old-stock data is a result, never an invented zero. */
export function evaluateDirections({ judgment, rubric, market, filings, date }) {
  const j = verifyReceipt(judgment), r = verifyReceipt(rubric), m = verifyReceipt(market), f = verifyReceipt(filings);
  validateJudgment(j); validateRubric(r);
  const missing = new Map();
  for (const row of j.directions) {
    const code = row.representative.code, price = m.stocks.find(s => s.code === code);
    const report = f.stocks.find(s => s.code === code);
    const reasons = [];
    if (!price?.close) reasons.push('ROTATION_PRICE_MISSING');
    if (!report?.periodEnd) reasons.push('ROTATION_FILING_MISSING');
    if (row.valuation.method === 'pb' && row.valuation.pb.mode !== 'fixed'
      && !m.stocks.find(s => s.code === row.valuation.pb.peer.code)?.close) reasons.push('ROTATION_PEER_MISSING');
    if (reasons.length) missing.set(row.id, reasons);
  }
  const active = j.directions.filter(row => !missing.has(row.id));
  const calculated = active.length ? calculateDirections({ judgment: { ...j, directions: active }, rubric: r, market: m, filings: f, evaluationDate: date }) : [];
  return [...j.directions].sort((a, b) => a.id - b.id).map(row => ({ directionId: row.id, code: row.representative.code,
    status: missing.has(row.id) ? 'uncomputable' : 'calculated', reasonCodes: missing.get(row.id) ?? [],
    calculation: calculated.find(c => c.directionId === row.id) ?? null }));
}

export function buildBaseline({ judgment, rubric, market, filings, state, date, originRef, priorBaselineRef = null }) {
  verifyReceipt(state, 'state');
  need(market.value.tradeDate === date && filings.value.observedOn === date,
    'ROTATION_BASELINE', 'baseline input dates must agree');
  need(state.value.directions.every(d => d.lastEvaluatedDate === date
    && judgment.value.directions.find(row => row.id === d.directionId)?.representative.code === d.incumbent),
  'ROTATION_BASELINE', 'baseline judgment/state identities and date must agree');
  return memoryReceipt({ ...u4Header('baseline'), date, originRef, priorBaselineRef,
    judgmentRef: judgment.ref, rubricRef: rubric.ref, marketRef: market.ref, filingsRef: filings.ref, stateRef: state.ref,
    directions: evaluateDirections({ judgment, rubric, market, filings, date }) }, 'baseline');
}

export function verifyBaseline({ baseline, judgment, rubric, market, filings, state, originRef }) {
  need(baseline, 'ROTATION_BASELINE_REQUIRED', 'exact previous baseline required');
  const b = verifyReceipt(baseline);
  need(b.schema === 'imap.rotation-baseline/TEST-v1' && b.provenance === 'TEST/SYNTHETIC'
    && sameRef(b.originRef, originRef), 'ROTATION_BASELINE', 'baseline origin differs from policy');
  const expected = buildBaseline({ judgment, rubric, market, filings, state, date: b.date, originRef, priorBaselineRef: b.priorBaselineRef });
  need(same(b, expected.value), 'ROTATION_BASELINE', 'baseline refs or calculations cannot be reproduced');
  return b;
}
