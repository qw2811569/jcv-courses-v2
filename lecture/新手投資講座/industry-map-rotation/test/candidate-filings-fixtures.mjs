// TEST/SYNTHETIC only: 9000..9039 are invented identities, never an R1 pool.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { syntheticFixture } from './synthetic-fixtures.mjs';
import { legacyOutputs } from './legacy-fixtures.mjs';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';
import { FILINGS_SOURCES, filingsFromResponses } from '../../industry-map/pipeline/filings.mjs';
import { filingPolicyBindings } from '../../industry-map/pipeline/filing-carry-policy.mjs';
import { storeRaw } from '../../industry-map/pipeline/raw-store.mjs';
import { canonicalJson as legacyCanonicalJson } from '../../industry-map/lib/core-data.mjs';

export const observedOn = '2026-11-17';
export const cutoffAt = '2026-11-17T12:00:00Z';
export function candidateFilingsFixture(t) {
  const f = syntheticFixture(t), slices = new Map();
  const sourceData = ['twse', 'financial', 'tpex'].map(name => JSON.parse(readFileSync(new URL(`./fixtures/candidate-filings/TEST-SYNTHETIC-${name}.json`, import.meta.url))));
  const refreshResearch = (code, change = () => {}) => {
    const direction = f.pool.directions.find(d => d.candidates.some(c => c.code === code));
    const c = direction.candidates.find(c => c.code === code);
    const slice = slices.get(code) ?? { provenance: 'TEST/SYNTHETIC', directionId: direction.directionId, code, market: c.market,
      periodEnd: '2026-09-30', factors: [{ id: 'TEST financial', value: '1' }],
      valuation: { eps: { value: '2', periodEnd: '2026-09-30' }, multiple: '10' }, catalyst: { label: 'TEST only' }, headlineTemplate: 'SYNTHETIC' };
    change(slice); slices.set(code, slice);
    const ref = f.save(`TEST-research-${code}.json`, slice);
    const locator = { repo: 'TEST/SYNTHETIC', commit: '1'.repeat(40), artifactRef: ref, jsonPointer: '' };
    c.researchSliceRef = ref; c.ownerPoolRuling = { status: 'approved', ref: f.evidence }; // TEST assumption only.
    c.validity.periodEnd = slice.periodEnd;
    c.research = { status: 'complete', contractRef: f.evidence, missingFields: [], locator,
      factorsRef: ref, valuationInputsRef: ref, catalystRef: ref, headlineTemplateRef: ref,
      fieldEvidence: ['/factors', '/valuation', '/catalyst'].map(jsonPointer => ({
        directionId: direction.directionId, candidateCode: code, fieldKey: jsonPointer.slice(1), jsonPointer,
        valueRef: ref, rawRef: ref, reviewRef: f.evidence, locator, dataPeriod: slice.periodEnd,
        observedAt: '2026-11-16T00:00:00Z', publishedAt: null, firstObservedAt: '2026-11-16T00:00:00Z',
        fetchedAt: '2026-11-16T00:00:00Z', sourceAvailableAt: '2026-11-16T00:00:00Z', validFrom: '2026-11-16T00:00:00Z', validUntil: '2026-12-01', invalidatedAt: null })),
      producedAt: '2026-11-16T01:00:00Z', reviewAvailableAt: '2026-11-16T02:00:00Z', availableAt: '2026-11-16T02:00:00Z',
      approvedAt: '2026-11-16T03:00:00Z', effectiveFrom: '2026-11-16T03:00:00Z', researchVersionSha: ref.sha256, invalidatedAt: null, revalidationEvents: [] };
    return c;
  };
  for (const d of f.pool.directions) for (const c of d.candidates) refreshResearch(c.code);
  const savePool = () => f.save('TEST-U2-pool.json', f.pool);
  const sources = () => FILINGS_SOURCES.map((source, index) => ({ ...source,
    fetchedAt: '2026-11-17T10:00:00Z', rawRef: f.save(`TEST-U2-raw-${index}.json`, sourceData[index]) }));
  const input = () => ({ root: f.root, observedOn, cutoffAt, poolRef: savePool(), sources: sources() });
  return { ...f, sourceData, slices, refreshResearch, savePool, sources, input,
    candidate: code => f.pool.directions.flatMap(d => d.candidates).find(c => c.code === code),
    remove: code => { for (const rows of sourceData) for (let i = rows.length - 1; i >= 0; i--) if (rows[i]['公司代號'] === code) rows.splice(i, 1); } };
}

/** Fully synthetic local JC-60 history and TEST assumed policy, not owner evidence. */
export async function syntheticCandidateCarryFixture(t) {
  const f = candidateFilingsFixture(t);
  f.refreshResearch('9000', slice => { slice.periodEnd = '2026-06-30'; slice.valuation.eps.periodEnd = '2026-06-30'; });
  const judgment = { provenance: 'TEST/SYNTHETIC', directions: f.pool.directions.map(d => ({
    id: d.directionId, representative: { code: d.initialSeed, market: d.seed.market }, valuation: { eps: { periodEnd: '2026-06-30' } } })) };
  const priorResponses = FILINGS_SOURCES.map((source, i) => {
    const data = f.sourceData[i].map(row => ({ ...row, '季別': '2', '出表日期': '1151030' }));
    const bytes = canonicalJson(data);
    return { ...source, data, rawSha256: sha256(bytes), fetchedAt: '2026-10-30T12:00:00Z', bytes };
  });
  const filings = filingsFromResponses({ responses: priorResponses, judgment, observedOn: '2026-10-30' }).snapshot;
  const releaseId = '20261030-2000-abcdef70', receiptPath = 'runs/attempts/00000000-0000-4000-8000-000000000070-finish.json';
  const input = { releaseId, scope: 'full', runDate: '2026-10-30', evaluationDate: '2026-10-30', filings };
  const manifest = { schema: 'imap.internal-release/v1', releaseId, scope: 'full', marketTradeDate: '2026-10-30',
    gates: ['G-DATA-01', 'G-DATA-03', 'G-ENG-02', 'G-DET-01'], inputs: { filingsSha256: sha256(legacyCanonicalJson(filings)) } };
  const finish = { schema: 'imap.attempt/v1', state: 'finished', report: { status: 'LOCAL_PUBLISHED', scope: 'full', historicalReplay: false,
    releaseId, date: '2026-10-30', runDate: '2026-10-30', gates: ['G-PUB-01'],
    filingsFetches: priorResponses.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt })) } };
  for (const path of ['policies', 'runs/attempts', 'manifests', 'site', `calculations/${releaseId}`]) mkdirSync(join(f.root, path), { recursive: true });
  for (const response of priorResponses) await storeRaw(response.bytes, { root: f.root, ...response });
  const inputRef = f.save(`calculations/${releaseId}/inputs.json`, input), manifestRef = f.save(`manifests/${releaseId}.json`, manifest), finishRef = f.save(receiptPath, finish);
  symlinkSync(`releases/${releaseId}`, join(f.root, 'site/current'));
  const decision = { targetPeriodEnd: '2026-09-30', graceDays: 3,
    calendar: { from: '2026-11-14', through: '2026-12-03', holidays: [] }, representatives: [{ code: '9000', category: 'general' }],
    prior: { releaseId, receiptPath, receiptSha256: finishRef.sha256, inputSha256: inputRef.sha256, manifestSha256: manifestRef.sha256 } };
  const policy = { schema: 'imap.filing-carry-policy/v1', status: 'approved', role: 'owner',
    ownerRuling: 'TEST/SYNTHETIC assumed policy; not owner evidence', ownerWords: 'TEST/SYNTHETIC no actual owner words',
    decidedAt: '2026-11-14T00:00:00+08:00', validFrom: '2026-11-14', validUntil: '2026-12-03', judgmentSha256: sha256(legacyCanonicalJson(judgment)),
    ...filingPolicyBindings(), decision, decisionSha256: sha256(legacyCanonicalJson(decision)) };
  const savePolicy = () => { policy.decisionSha256 = sha256(legacyCanonicalJson(policy.decision)); f.save('policies/filing-season-carry-forward.json', policy); };
  savePolicy(); f.remove('9000');
  return { ...f, judgment, policy, savePolicy, carry: { root: f.root, judgment }, priorResponses };
}

export async function assertLegacyFilings(t) {
  const expected = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/legacy-bytes.json.gz', import.meta.url))));
  const actual = await legacyOutputs(t);
  assert.deepEqual(actual, expected);
  for (const kind of ['full', 'early', 'carry']) console.log(`LEGACY ${kind}: assembled/packet/all public bytes BYTE_EQUAL`);
  console.log(`LEGACY STOP=${actual.stop.reasonCode}; approval/carry SHA/A-F-G fingerprints/codeClosure BYTE_EQUAL`);
}
