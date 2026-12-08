import { canonicalJson, requireGate } from '../lib/core-data.mjs';
import { snapshotCalendar } from './calendar.mjs';
import { validateMarket } from './market-ingest.mjs';
import { readOfficialAdmission } from './raw-store.mjs';

/** Keep the comparison baseline intact, but reopen a pre-session ancestor for
 * same-day IPO eligibility. A second same-day release is not an older session.
 * Walk only authenticated openings; never repair or synthesize saved markets. */
export function admissionLineage({ baseline, lineage, tradeDate, root, calendar }) {
  if (!lineage?.marketBaseline || lineage.marketBaseline.tradeDate < tradeDate) return lineage;
  const valid = condition => requireGate(condition, 'G-DATA-03', 'market baseline lineage invalid');
  valid(lineage.evidenceRoot === root && baseline?.tradeDate === tradeDate
    && lineage.marketBaseline.tradeDate === tradeDate);
  let current = baseline; const visited = new Set();
  while (true) {
    const ref = current.officialContext?.contextRef;
    valid(ref && !visited.has(ref)); visited.add(ref);
    const admission = readOfficialAdmission({ root, contextRef: ref });
    const opening = admission?.admissionPreimage; const parent = opening?.baseline;
    valid(parent?.schema === 'imap.market/v1' && parent.tradeDate <= current.tradeDate);
    if (current === baseline) valid(canonicalJson(parent) === canonicalJson(lineage.marketBaseline));
    validateMarket(current, { expectedTradeDate: current.tradeDate, calendar: snapshotCalendar(current, calendar),
      representativeCodes: opening.representativeCodes, criticalCodes: opening.criticalCodes,
      baseline: parent, evidenceRoot: root });
    if (parent.tradeDate < tradeDate) return { marketBaseline: parent, evidenceRoot: root };
    current = parent;
  }
}
