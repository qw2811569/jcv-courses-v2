import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { recordOfficialAdmission, storeRaw } from '../pipeline/raw-store.mjs';

const base = new URL('fixtures/gdata03-prod/', import.meta.url);
export async function nativeFixture() {
  const manifest = JSON.parse(await readFile(new URL('manifest.json', base)));
  const decoded = new Map();
  for (const [path, expected] of Object.entries(manifest.files)) {
    const compressed = await readFile(new URL(path, base));
    assert.equal(sha256(compressed), expected.sha256, 'original compressed fixture: ' + path);
    const bytes = gunzipSync(compressed);
    assert.equal(bytes.length, expected.decodedBytes);
    assert.equal(sha256(bytes), expected.decodedSha256, 'original decoded fixture: ' + path);
    decoded.set(path, bytes);
  }
  const records = new Map([...manifest.requiredAdmissions, manifest.baselineContainer].map(ref => {
    const bytes = decoded.get('admissions/' + ref + '.json.gz'); const record = JSON.parse(bytes);
    assert.equal(sha256(bytes), ref);
    assert.equal(sha256(canonicalJson(record.admissionPreimage)), record.admissionSha256);
    return [ref, record];
  }));
  const raw = hash => decoded.get('raw/' + hash + '.json.gz');
  const responses = sources => sources.map(source => ({ ...source, data: JSON.parse(raw(source.rawSha256)) }));
  const baseline = records.get(manifest.baselineContainer).admissionPreimage.baseline;
  const parentRef = baseline.officialContext.contextRef;
  const immediate = records.get(parentRef).admissionPreimage.baseline;
  assert.equal(sha256(canonicalJson(immediate)), records.get(manifest.baselineContainer).admissionPreimage.baselineLineageBinding.marketBaselineSha256);
  return { manifest, records, raw, responses, baseline, immediate,
    options: { tradeDate: '2026-10-30', calendar: records.get(parentRef).admissionPreimage.calendar,
      representativeCodes: records.get(parentRef).admissionPreimage.representativeCodes,
      criticalCodes: records.get(parentRef).admissionPreimage.criticalCodes } };
}

/** Re-materialize only private root/context references in a fresh controlled
 * CAS using the real writers. Native business values and raw bytes stay intact.
 * Original admissions remain separately hash-verified; this is not a native
 * /var/lib readback or the omitted 66 MB complete inputs.json. */
export async function materializeNative(fixture, root) {
  const snapshots = new Map([...fixture.records.values()].map(record => {
    const market = record.admissionPreimage.baseline; return [sha256(canonicalJson(market)), market];
  }));
  const refs = new Map(); const markets = new Map();
  for (const ref of fixture.manifest.requiredAdmissions) {
    for (const source of fixture.records.get(ref).sources) {
      const bytes = fixture.raw(source.rawSha256);
      assert.ok(bytes, 'original official raw in fixture');
      assert.equal(await storeRaw(bytes, { root, url: source.url, fetchedAt: source.fetchedAt }), source.rawSha256);
    }
  }
  const market = async original => {
    const key = sha256(canonicalJson(original));
    if (markets.has(key)) return markets.get(key);
    const copy = structuredClone(original);
    if (original.officialContext?.contextRef) {
      const selected = await admission(original.officialContext.contextRef);
      copy.officialContext.contextRef = selected;
      copy.source.officialAdmission = selected;
    }
    markets.set(key, copy); return copy;
  };
  const admission = async ref => {
    if (refs.has(ref)) return refs.get(ref);
    const original = fixture.records.get(ref); assert.ok(original, 'native admission closure present');
    const opening = structuredClone(original.admissionPreimage);
    opening.baseline = await market(original.admissionPreimage.baseline);
    if (opening.baselineLineageBinding) {
      const selected = snapshots.get(opening.baselineLineageBinding.marketBaselineSha256);
      assert.ok(selected, 'exact native lineage body present');
      opening.baselineLineageBinding.marketBaselineSha256 = sha256(canonicalJson(await market(selected)));
      opening.baselineLineageBinding.evidenceRoot = root;
    }
    const selected = await recordOfficialAdmission({ root, context: original.context, admissionPreimage: opening,
      admissionSha256: sha256(canonicalJson(opening)), sources: original.sources });
    refs.set(ref, selected); return selected;
  };
  const baseline = await market(fixture.baseline); const immediate = await market(fixture.immediate);
  return { baseline, lineage: { marketBaseline: immediate, evidenceRoot: root }, refs };
}

export function nativeOfficialFetch(fixture, requests = []) {
  const sources = new Map(fixture.manifest.sameDaySources.map(source => [source.url, source]));
  return async url => {
    const key = String(url); requests.push(key); const source = sources.get(key);
    assert.ok(source, 'no transport outside original four official URLs: ' + key);
    return new Response(fixture.raw(source.rawSha256));
  };
}
