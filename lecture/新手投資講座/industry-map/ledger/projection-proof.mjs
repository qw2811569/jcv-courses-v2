import { isMainModule } from '../lib/is-main-module.mjs';
// Reproducible offline payload measurement. Never uploads data or calls a model.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { canonicalJson } from '../lib/core-data.mjs';
import { buildProjection, projectionHash } from './projection.mjs';
import { queryProjection } from './query.mjs';
import { projectionFixture, projectionCanaries } from './projection-fixtures.mjs';
import { assertNoLeaks } from './projection-security.mjs';
import { saveProjection, readLocalProjection } from './projection-files.mjs';

export async function measureProjection() {
  const input = projectionFixture(), built = buildProjection(input);
  assert.equal(built.ok, true);
  const projection = built.projection, question = '查股票 2000 的 valuation 核對結果、證據指紋與盲點。';
  const query = { code: '2000', field: 'valuation', asOfDate: projection.asOfDate, releaseId: projectionHash(projection) };
  const answer = queryProjection(projection, query);
  assert.equal(answer.items.length, 1);
  assert.equal(answer.items[0].latestResult.result, projection.reconciliations.find(r => r.predictionId === answer.items[0].predictionId).result);
  assertNoLeaks(projection, projectionCanaries); assertNoLeaks(answer, projectionCanaries);
  const payload = value => ({ utf8Bytes: Buffer.byteLength(canonicalJson(value)), estimatedTokens: Math.ceil(Buffer.byteLength(canonicalJson(value)) / 4) });
  const blocked = [];
  for (const marker of projectionCanaries) {
    const bad = projectionFixture(); bad.reconciliations[0].observations[0].metric = marker;
    const result = buildProjection(bad); assert.equal(result.ok, false); assert.equal(result.projection, undefined);
    blocked.push(result);
  }
  return { projection, answer, blocked, metrics: {
    schema: 'imap.projection-payload-measurement/v1', fixture: 'synthetic-only', question, query,
    projectionSha256: projectionHash(projection), predictions: projection.predictions.length,
    fullRead: payload(projection), idRead: payload(answer), queryCount: 1,
    estimateMethod: 'ceil(UTF-8 bytes / 4); capacity estimate, not native usage',
    nativeTokens: 'unknown', modelCost: 'unknown', externalCalls: 0,
    canariesOmitted: projectionCanaries.length, outwardCanariesBlocked: blocked.length,
  } };
}

if (isMainModule(import.meta.url)) {
  const output = resolve('.tmp/jc47-proof');
  const measured = await measureProjection();
  await mkdir(output, { recursive: true });
  for (const [name, value] of Object.entries({ 'full-read.json': measured.projection, 'id-read.json': measured.answer, 'payload-measurement.json': measured.metrics, 'blocked-receipts.json': measured.blocked })) {
    await writeFile(join(output, name), canonicalJson(value), { mode: 0o600 });
  }
  // Exercise real local files and invalidate the old head after a blocked rebuild.
  await saveProjection({ result: { ok: true, projection: measured.projection }, asOfDate: measured.projection.asOfDate });
  assert.equal(projectionHash(await readLocalProjection()), measured.metrics.projectionSha256);
  await saveProjection({ result: measured.blocked[0], asOfDate: measured.projection.asOfDate });
  await assert.rejects(readLocalProjection(), /projection_unavailable/);
  await writeFile(join(output, 'blocked-head.json'), canonicalJson({ status: 'blocked', previousVersionNotServed: true }));
  await saveProjection({ result: { ok: true, projection: measured.projection }, asOfDate: measured.projection.asOfDate });
  console.log(canonicalJson(measured.metrics));
}
