// TEST/SYNTHETIC only. No true pool or market data.
import { publisherFixture, assertLegacyEngine } from './rotation-publisher-fixtures.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { previousFromCommit } from '../rotation/publish.mjs';
import { run } from '../rotation/run.mjs';
export { assertLegacyEngine };

export const runOptions = (f, options = f.publication()) => ({ ...options, policy: options.admissionRequest.policy,
  clock: () => options.cutoffAt });
export async function runFixture(t, options) {
  const f = await publisherFixture(t, options);
  let current = null;
  async function daily(date, opts = {}) {
    const state = current ? memoryReceipt(current.artifacts.state, 'state') : f.seed;
    const judgment = current ? memoryReceipt(current.artifacts.judgment, 'judgment') : f.priorJudgment;
    if (current) [state, judgment, ...Object.values(previousFromCommit(current)), ...current.eventHistory,
      memoryReceipt(current.artifacts.selection, 'selection')].forEach(f.saveReceipt);
    const batch = f.day(date, { scores: { '9001': '75' }, ...opts, state, judgment });
    const publication = f.publication(batch, current?.pointer.commitId ?? null,
      current ? previousFromCommit(current) : undefined);
    if (current) publication.admissionRequest.existingEvents = current.eventHistory;
    const options = runOptions(f, publication);
    const result = await run(options);
    const { readCurrent } = await import('../rotation/publish.mjs');
    current = await readCurrent({ root: options.root, purpose: options.purpose });
    return { options, batch, current, result };
  }
  function early(batch) {
    return { root: f.root, date: batch.options.date, cutoffAt: batch.options.cutoffAt,
      sources: ['TWSE', 'TPEx'].map(market => {
        const s = batch.options.market.value.sources.find(s => s.url.includes(market === 'TWSE' ? '/MI_INDEX?' : '/dailyQuotes?'));
        return { market, rawRef: s.rawRef, fetchedAt: s.fetchedAt };
      }) };
  }
  return { ...f, daily, early };
}
