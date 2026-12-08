import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { canonicalJson, dateValue } from '../lib/core-data.mjs';
import { assertProjection, projectionHash } from './projection.mjs';

export const defaultProjectionRoot = fileURLToPath(new URL('../../../../.tmp/imap-projection/', import.meta.url));
async function writeHead(root, head) {
  const temporary = join(root, '.head-' + randomUUID());
  try {
    await writeFile(temporary, canonicalJson(head), { flag: 'wx', mode: 0o600 });
    await rename(temporary, join(root, 'head.json'));
  } finally { await rm(temporary, { force: true }); }
}

/** Only the local builder writes files. The reader has no corresponding write route. */
export async function saveProjection({ result, asOfDate, outputRoot = defaultProjectionRoot }) {
  dateValue(asOfDate);
  await mkdir(outputRoot, { recursive: true });
  if (!result.ok) {
    const head = { status: 'blocked', asOfDate, blindspots: [{ code: 'projection_blocked' }] };
    await writeHead(outputRoot, head); // Invalidate an earlier successful head as well.
    return head;
  }
  try {
    assertProjection(result.projection);
    if (result.projection.asOfDate !== asOfDate) throw new Error();
  } catch {
    const head = { status: 'blocked', asOfDate, blindspots: [{ code: 'projection_blocked' }] };
    await writeHead(outputRoot, head);
    return head;
  }
  const projection = result.projection, releaseId = projectionHash(projection);
  const blindspots = { schema: 'imap.projection-blindspots/v1', releaseId, asOfDate: projection.asOfDate,
    reportStale: projection.reportStale, issues: [...projection.blindspots, ...(projection.daily?.issues ?? [])] };
  const manifest = { schema: 'imap.projection-manifest/v1', releaseId, channel: 'candidate', asOfDate: projection.asOfDate,
    generatedAt: projection.generatedAt, schemaVersions: ['imap.projection/v1'], sourceRefs: projection.sourceRefs,
    files: { 'prediction-summary.json': releaseId, 'prediction-blindspots.json': projectionHash(blindspots) } };
  const contents = { 'prediction-summary.json': canonicalJson(projection), 'prediction-blindspots.json': canonicalJson(blindspots), 'manifest.json': canonicalJson(manifest) };
  const temporary = join(outputRoot, '.release-' + randomUUID());
  try {
    await mkdir(temporary, { mode: 0o700 });
    for (const [name, bytes] of Object.entries(contents)) await writeFile(join(temporary, name), bytes, { flag: 'wx', mode: 0o600 });
    try { await rename(temporary, join(outputRoot, releaseId)); }
    catch (error) {
      if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
      for (const [name, bytes] of Object.entries(contents)) if (await readFile(join(outputRoot, releaseId, name), 'utf8') !== bytes) throw new Error('projection_release_conflict');
    }
    const head = { status: 'complete', coverageStatus: projection.coverageStatus, asOfDate: projection.asOfDate, releaseId };
    await writeHead(outputRoot, head);
    return head;
  } catch {
    await writeHead(outputRoot, { status: 'blocked', asOfDate, blindspots: [{ code: 'projection_blocked' }] });
    throw new Error('projection_files_unavailable');
  } finally { await rm(temporary, { recursive: true, force: true }); }
}

export async function readLocalProjection(root = defaultProjectionRoot) {
  try {
    const head = JSON.parse(await readFile(join(root, 'head.json'), 'utf8'));
    if (head.status !== 'complete' || !/^[a-f0-9]{64}$/.test(head.releaseId)) throw new Error();
    const directory = join(root, head.releaseId);
    const projection = JSON.parse(await readFile(join(directory, 'prediction-summary.json'), 'utf8'));
    const blindspots = JSON.parse(await readFile(join(directory, 'prediction-blindspots.json'), 'utf8'));
    const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'));
    if (projectionHash(projection) !== head.releaseId || manifest.releaseId !== head.releaseId
      || manifest.files['prediction-summary.json'] !== head.releaseId
      || manifest.files['prediction-blindspots.json'] !== projectionHash(blindspots)
      || head.asOfDate !== projection.asOfDate) throw new Error();
    return assertProjection(projection);
  } catch { throw new Error('projection_unavailable'); }
}
