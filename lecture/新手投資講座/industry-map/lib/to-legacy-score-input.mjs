import { computeValuation, toEngineUpsidePct, RUBRIC_V1 } from './valuation-math.mjs';
import { validateJudgment } from './judgment-validation.mjs';

function sourceStrings(sources) {
  return [...new Set(sources.map(source => {
    const value = source.url ?? source.internalRef;
    if (typeof value !== 'string' || !value.trim()) throw new TypeError('source requires nonempty url or internalRef');
    return value;
  }))];
}

/** Prices must all come from one snapshot, keyed by stock code as decimal strings. */
export function toLegacyScoreInput(bundle, prices, rubric = RUBRIC_V1) {
  validateJudgment(bundle);
  if (!prices || typeof prices !== 'object' || Array.isArray(prices)) throw new TypeError('prices must be a code-to-decimal object');
  return { directions: bundle.directions.map(row => {
    const v = row.valuation;
    const input = { method: v.method === 'conditional' ? 'pe' : v.method,
      comparable: v.comparable, quality: v.quality, close: prices[row.representative.code] };
    if (input.method === 'pe') Object.assign(input, { eps: v.eps.value, multiple: v.multiple.value });
    if (input.method === 'pb') {
      input.bvps = v.bvps.value;
      if (v.pb.mode === 'fixed') input.pb = v.pb.value;
      else input.peer = { close: prices[v.pb.peer.code], bvps: v.pb.peerBvps.value };
    }
    const result = computeValuation(input, rubric);
    const exact = result.upsidePct?.exact;
    const [n, d] = exact ? exact.split('/').map(BigInt) : [];
    return {
      id: row.id, direction: row.direction, representative: { ...row.representative },
      factors: Object.fromEntries(Object.entries(row.factors).map(([key, factor]) => [key, {
        level: factor.level, ...(factor.gapStatus ? { gapStatus: factor.gapStatus } : {}),
        reason: factor.reason, sources: sourceStrings(factor.sources),
      }])),
      valuation: { ...(rubric.negativeBands?.length ? { exactValuation: result } : {}), comparable: v.method === 'none' ? false : v.comparable,
        baseUpsidePct: exact ? toEngineUpsidePct({ n, d }) : null,
        multipleQuality: v.quality, multipleSourceTier: v.multiple?.sourceTier,
        basis: v.legacyBasis, sources: sourceStrings(v.sources) },
      catalyst: { event: row.catalyst.event, dated: row.catalyst.dated,
        profitLink: row.catalyst.profitLink, reason: row.catalyst.reason, sources: sourceStrings(row.catalyst.sources) },
    };
  }) };
}
