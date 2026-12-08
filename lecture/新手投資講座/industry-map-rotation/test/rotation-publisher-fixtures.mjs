// TEST/SYNTHETIC. Invented 9000..9039; no real pool or transport.
import { rm } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { admissionFixture, assertLegacyEngine } from './rotation-admission-fixtures.mjs';
import { selectRotation } from '../rotation/select.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { publicationIdentity } from '../rotation/publication-contracts.mjs';
import { createTestPublicationRoot } from '../rotation/publish.mjs';
export { assertLegacyEngine };

export async function publisherFixture(t, { absent = [], change = () => {} } = {}) {
  const f = admissionFixture(t, f => {
    // Keep each global dataset nonempty when its only pool row is isolated.
    for (const [i, rows] of f.sourceData.entries()) rows.push({ ...rows[0], 公司代號: String(9990 + i) });
    for (const rows of f.sourceData) for (let i = rows.length - 1; i >= 0; i--)
      if (absent.includes(rows[i]['公司代號'])) rows.splice(i, 1);
    change(f);
  });
  const root = await createTestPublicationRoot({ purpose: 'synthetic-test' });
  t.after(() => rm(root, { recursive: true, force: true }));
  function request(batch, expectedCurrent = null, previous = f.previous(batch.options.state)) {
    const intent = publicationIdentity({ policy: f.policy, pool: f.pool, input: batch.result.input,
      state: batch.options.state, cutoffAt: batch.options.cutoffAt, expectedCurrent });
    mkdirSync(join(f.root, 'intents'), { recursive: true });
    f.save(intent.ref.path, intent.bytes);
    if (batch.options.commit) {
      batch.options.commit = f.saveReceipt(memoryReceipt({ ...batch.options.commit.value,
        intentRef: intent.ref, commitId: intent.commitId }, 'commit'));
      batch.result = selectRotation(batch.options);
      [batch.result.selection, batch.result.nextState, ...batch.result.transitions, ...batch.result.pendingDecisions].forEach(f.saveReceipt);
    }
    return f.request(batch, previous);
  }
  const publication = (batch = f.day('2026-11-16'), expectedCurrent = null, previous) => ({
    root, purpose: 'synthetic-test', admissionRequest: request(batch, expectedCurrent, previous),
    expectedCurrent, cutoffAt: batch.options.cutoffAt });
  return { ...f, publicationRoot: root, publication, publicationRequest: request };
}
