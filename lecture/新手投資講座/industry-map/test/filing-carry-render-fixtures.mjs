// Offline TEST/CANDIDATE presentation fixture; no publish or adoption writer.
import { readFile } from 'node:fs/promises';
import { carryFixture } from './filing-carry-fixtures.mjs';
import { ingestFilings } from '../pipeline/filings.mjs';
import { calculateDirections } from '../pipeline/assemble.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { projectPacket } from '../lib/packet-projector.mjs';
import { renderPageV3 } from '../render/page-v3.mjs';
import { marketSummary } from '../render/market-summary.mjs';

export async function carryRenderFixture(t) {
  const f = await carryFixture(t); await f.savePolicy();
  const { snapshot } = await ingestFilings({ ...f, observedOn: '2026-11-14' });
  const rubricBytes = await readFile(new URL('../research/rubric/' + f.judgment.rubricVersion + '.json', import.meta.url), 'utf8');
  const rubric = JSON.parse(rubricBytes), market = f.f.baseline;
  const envelope = filings => ({ schema: 'imap.assembled/v1', marketTradeDate: market.tradeDate, evaluationDate: '2026-11-13',
    judgment: { bundleId: f.judgment.bundleId, sha256: sha256(canonicalJson(f.judgment)), approvedAt: '2026-10-09' },
    rubric: { version: rubric.version, sha256: sha256(rubricBytes) }, baseline: null,
    coverage: { directions: 20, repriced: 20, notRepriced: [] },
    directions: calculateDirections({ judgment: f.judgment, rubric, market, filings, evaluationDate: '2026-11-13' }) });
  const before = envelope(f.accepted.snapshot), after = envelope(snapshot);
  const options = { rubric, rubricBytes, marketSummary: marketSummary(market), releaseId: '20261030-2000-abcdef12' };
  const packet = projectPacket(after, options);
  return { ...f, snapshot, before, after, options, packet,
    html: renderPageV3(packet.packet, options), defaultHtml: renderPageV3(before, options) };
}
