// TEST/SYNTHETIC only. No real list, authorization, credentials or transport.
import { createHash } from 'node:crypto';
import { publisherFixture, assertLegacyEngine } from './rotation-publisher-fixtures.mjs';
import { publish, readCurrent, previousFromCommit } from '../rotation/publish.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { canonicalJson, canonicalSha256 } from '../rotation/contracts.mjs';
import { makeRule } from '../../industry-map/ledger/rules.mjs';
import { rankingParameters } from '../../industry-map/ledger/ranking.mjs';
import { runRotationLedger } from '../rotation/ledger-adapter.mjs';
import { publicationIdentity } from '../rotation/publication-contracts.mjs';
export { assertLegacyEngine };
export const purpose = 'synthetic-test';
export function syntheticConfig() {
  const bytes = canonicalJson({ schema: 'imap.measurement-approval/v1', role: 'owner', status: 'adopted',
    ruleSha256: makeRule('A', rankingParameters).sha256, decidedAt: '2026-11-01T00:00:00Z', allowRepeat: true,
    provenance: 'TEST/SYNTHETIC; not actual owner approval' });
  return { enableA: true, aApprovalBytes: bytes, aApprovalSha256: canonicalSha256(JSON.parse(bytes)) };
}
export async function ledgerFixture(t, options) {
  const f = await publisherFixture(t, options), config = syntheticConfig(); let current = null;
  async function commit(date, opts = {}) {
    // Each future observation has a newly generated TEST document, never a stale prior-month source.
    for (const rows of f.sourceData) for (const row of rows) row['出表日期'] = String(Number(date.slice(0, 4)) - 1911) + date.slice(5).replace('-', '');
    const state = current ? memoryReceipt(current.artifacts.state, 'state') : f.seed;
    const judgment = current ? memoryReceipt(current.artifacts.judgment, 'judgment') : f.priorJudgment;
    if (current) {
      [state, judgment, ...Object.values(previousFromCommit(current)), ...current.eventHistory,
        ...['selection', 'state', 'judgment', 'baseline', 'diff'].map(kind => memoryReceipt(current.artifacts[kind], kind))].forEach(f.saveReceipt);
    }
    const batch = f.day(date, { ...opts, state, judgment });
    const request = f.publication(batch, current?.pointer.commitId ?? null, current ? previousFromCommit(current) : undefined);
    if (opts.overrides?.length) {
      const identity = publicationIdentity({ policy: f.policy, pool: f.pool, input: batch.result.input,
        state, cutoffAt: batch.options.cutoffAt, expectedCurrent: current?.pointer.commitId ?? null });
      request.admissionRequest.overrideCommit = f.saveReceipt(memoryReceipt({ schema: 'imap.rotation-override-full/TEST-v1', provenance: 'TEST/SYNTHETIC',
        inputRef: batch.result.input.ref, priorStateRef: state.ref, selectionRef: batch.result.selection.ref,
        overrideRefs: opts.overrides.map(r => r.ref), intentRef: identity.ref, commitId: identity.commitId,
        effectiveAt: batch.options.cutoffAt }, 'override-commit'));
    }
    await publish(request); current = await readCurrent({ root: request.root, purpose });
    const run = (now = date + 'T12:05:00Z') => runRotationLedger({ policy: f.policy, purpose,
      publicationRoot: request.root, admissionRequest: request.admissionRequest, now, config });
    return { batch, request, current, run };
  }
  return { ...f, config, commit };
}

/** Explicit fake GitHub transport; the readback must label it mock and never backup success. */
export function fakeGithub(files, directory, commit = 'a'.repeat(40)) {
  const gitHash = raw => createHash('sha1').update(Buffer.from('blob ' + raw.length + '\0')).update(raw).digest('hex');
  const blobs = new Map([...files.values()].map(raw => [gitHash(raw), raw]));
  const parts = directory.split('/'), trees = Array.from({ length: parts.length + 1 }, (_, i) => String(i + 1).repeat(40));
  return async endpoint => {
    if (endpoint === 'repos/TEST/SYNTHETIC') return { private: true };
    if (endpoint.endsWith('/git/commits/' + commit)) return { sha: commit, tree: { sha: trees[0] } };
    for (let i = 0; i < parts.length; i++) if (endpoint.endsWith('/git/trees/' + trees[i])) return {
      sha: trees[i], tree: [{ path: parts[i], type: 'tree', mode: '040000', sha: trees[i + 1] }] };
    if (endpoint.endsWith('/git/trees/' + trees.at(-1) + '?recursive=1')) return { sha: trees.at(-1), truncated: false,
      tree: [...files].map(([path, raw]) => ({ path, type: 'blob', mode: '100644', sha: gitHash(raw), size: raw.length })) };
    const hash = endpoint.split('/').at(-1), raw = blobs.get(hash);
    if (endpoint.includes('/git/blobs/') && raw) return { sha: hash, encoding: 'base64', content: raw.toString('base64'), size: raw.length };
    throw Error('TEST unknown transport');
  };
}
