// TEST/CANDIDATE only. Real official raw, with a hypothetical local adoption
// envelope in a fresh temporary root. This is not a production receipt/readback.
import { readFile, mkdir, writeFile, mkdtemp, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { nativeFixture } from './gdata03-native-fixtures.mjs';
import { filingsFromResponses } from '../pipeline/filings.mjs';
import { storeRaw } from '../pipeline/raw-store.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { filingPolicyBindings } from '../pipeline/filing-carry-policy.mjs';

export const policyPath = root => join(root, 'policies/filing-season-carry-forward.json');
let native;
export async function carryFixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'jc60-TEST-CANDIDATE-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const f = await (native ??= nativeFixture());
  const judgment = JSON.parse(await readFile(new URL('../research/judgment/' + f.manifest.judgmentBundleId + '.json', import.meta.url)));
  const accepted = filingsFromResponses({ judgment, responses: f.responses(f.manifest.acceptedFilings), observedOn: '2026-10-30' });
  const releaseId = '20261030-2000-abcdef12';
  const input = { releaseId, scope: 'full', evaluationDate: '2026-10-30', runDate: '2026-10-30', filings: accepted.snapshot };
  const manifest = { schema: 'imap.internal-release/v1', releaseId, scope: 'full', marketTradeDate: '2026-10-30',
    inputs: { filingsSha256: accepted.sha256 }, gates: ['G-DATA-01', 'G-DATA-03', 'G-ENG-02', 'G-DET-01'] };
  const receiptPath = 'runs/attempts/00000000-0000-4000-8000-000000000060-finish.json';
  const receipt = { schema: 'imap.attempt/v1', state: 'finished', report: { status: 'LOCAL_PUBLISHED', releaseId, scope: 'full', historicalReplay: false,
    date: '2026-10-30', runDate: '2026-10-30', gates: ['G-PUB-01'], filingsFetches: f.manifest.acceptedFilings } };
  for (const path of ['policies', 'runs/attempts', 'manifests', 'site', 'calculations/' + releaseId]) await mkdir(join(root, path), { recursive: true });
  for (const source of f.manifest.acceptedFilings) await storeRaw(f.raw(source.rawSha256), { root, ...source });
  await writeFile(join(root, 'calculations', releaseId, 'inputs.json'), canonicalJson(input));
  await writeFile(join(root, 'manifests', releaseId + '.json'), canonicalJson(manifest));
  await writeFile(join(root, receiptPath), canonicalJson(receipt));
  await symlink('releases/' + releaseId, join(root, 'site/current'));
  const template = JSON.parse(await readFile(new URL('fixtures/filing-season-carry-forward/TEST-CANDIDATE.json', import.meta.url)));
  const decision = { ...template.decision, prior: { releaseId, receiptPath, receiptSha256: sha256(canonicalJson(receipt)),
    inputSha256: sha256(canonicalJson(input)), manifestSha256: sha256(canonicalJson(manifest)) } };
  const policy = { schema: 'imap.filing-carry-policy/v1', status: 'approved', role: 'owner',
    ownerRuling: 'TEST/CANDIDATE assumed approval only', ownerWords: 'TEST/CANDIDATE no actual owner words',
    decidedAt: '2026-11-13T00:00:00+08:00', validFrom: '2026-11-14', validUntil: '2026-12-03',
    judgmentSha256: sha256(canonicalJson(judgment)), ...filingPolicyBindings(),
    decision, decisionSha256: sha256(canonicalJson(decision)) };
  const savePolicy = async () => {
    policy.decisionSha256 = sha256(canonicalJson(policy.decision));
    await writeFile(policyPath(root), canonicalJson(policy));
  };
  const responses = f.responses(f.manifest.latestFilings);
  const originalData = new Map(responses.map(row => [row.url, canonicalJson(row.data)]));
  const fetchImpl = async url => {
    const response = responses.find(row => row.url === String(url));
    if (!response) throw Error('TEST/CANDIDATE forbids external transport');
    return new Response(canonicalJson(response.data) === originalData.get(response.url)
      ? f.raw(response.rawSha256) : JSON.stringify(response.data));
  };
  return { root, f, judgment, accepted, input, manifest, receipt, policy, responses, savePolicy, fetchImpl };
}
