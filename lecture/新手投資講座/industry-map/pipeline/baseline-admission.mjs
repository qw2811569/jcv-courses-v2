import { canonicalJson, sha256, dateValue, requireGate, GateError } from '../lib/core-data.mjs';
import { admitDiffIdentity, calculateDirections } from './assemble.mjs';
import { selectRenewalBaseline } from './renewal-baseline.mjs';

const tracked = row => ({ scores: row.scores, seat: row.seat, seatExclusions: row.seatExclusions, expiry: row.expiry });

/** Admit every baseline/rule-transition predicate that is independent of today's provider rows. */
export function admitBaseline({ baseline, judgment, judgmentBytes, rubric, rubricBytes, approval, evaluationDate, root, evidenceRoot }) {
  baseline = selectRenewalBaseline({ baseline, judgmentBytes, rubric, approval, root, evidenceRoot });
  if (!baseline) return;
  if (baseline.scope === 'critical-early') {
    let fullMarketDateValid = false;
    try { dateValue(baseline.fullMarket?.tradeDate); fullMarketDateValid = true; } catch {}
    requireGate(baseline.fullMarket?.schema === 'imap.market/v1' && fullMarketDateValid
      && baseline.fullMarket.tradeDate <= evaluationDate, 'G-PROV-01', 'prior full market lineage unavailable');
  }
  try {
    requireGate(baseline.assembled?.schema === 'imap.assembled/v1' && baseline.judgmentBytes && baseline.rubricBytes
      && baseline.market?.tradeDate <= evaluationDate && baseline.evaluationDate <= evaluationDate
      && baseline.assembled.judgment.sha256 === sha256(baseline.judgmentBytes) && baseline.assembled.rubric.sha256 === sha256(baseline.rubricBytes)
      && canonicalJson(JSON.parse(baseline.judgmentBytes)) === canonicalJson(baseline.judgment)
      && canonicalJson(JSON.parse(baseline.rubricBytes)) === canonicalJson(baseline.rubric), 'G-DIFF-01', 'baseline inputs/hash missing');
    const previous = calculateDirections(baseline);
    requireGate(previous.every(row => canonicalJson(tracked(row)) === canonicalJson(tracked(baseline.assembled.directions.find(item => item.representative.code === row.representative.code)))), 'G-DIFF-01', 'baseline cannot be reproduced');
    admitDiffIdentity(judgment.directions, baseline.judgment.directions);
    const ruleChanged = sha256(rubricBytes) !== baseline.assembled.rubric.sha256;
    requireGate(!ruleChanged || (approval.approval.role === 'owner'
      && approval.approval.ownerRulings.some(ref => ref.id === rubric.ownerRuling && ref.scope === 'rubricVersion')
      && judgment.basedOn.sha256 === baseline.assembled.judgment.sha256
      && canonicalJson(judgment.directions) === canonicalJson(baseline.judgment.directions)), 'G-DIFF-01', 'rule revision requires owner-approved migration baseline');
    // A same-rubric judgment transition remains admissible here and is attributed by assemble.
    void judgmentBytes;
  } catch (error) {
    if (error instanceof GateError && ['G-DIFF-01', 'G-PROV-01'].includes(error.code)) throw error;
    throw new GateError('G-DIFF-01', 'baseline inputs/hash missing');
  }
}
