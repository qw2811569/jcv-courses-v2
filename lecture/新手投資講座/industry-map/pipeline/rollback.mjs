import { isMainModule } from '../lib/is-main-module.mjs';
import { performance } from 'node:perf_hooks';
import { join } from 'node:path';
import { dataRoot, siteLock, readStatus, verifyRelease, activeRelease, switchCurrent } from './publish.mjs';
import { requireGate } from '../lib/core-data.mjs';
import { atomicJson } from './finmind-budget.mjs';
import { defaultDataRoot } from './raw-store.mjs';
import { safeFailure } from './finmind-credential.mjs';
export async function rollback({ root = defaultDataRoot() } = {}) {
  root = dataRoot(root); const start = performance.now();
  return siteLock(root, async () => {
    const previous = await readStatus(root); const from = await activeRelease(root); const target = previous?.previousReleaseId;
    requireGate(target && target !== from, 'IMAP_ROLLBACK_UNAVAILABLE', 'previous release unavailable');
    await verifyRelease(root, target); await switchCurrent(root, target);
    const result = { ...previous, activeReleaseId: target, previousReleaseId: from, status: 'stopped', reasonCode: 'IMAP_ROLLED_BACK', rollbackAt: new Date().toISOString() };
    await atomicJson(join(root, 'site/status.json'), result);
    return { status: 'LOCAL_ROLLED_BACK', from, releaseId: target, elapsedMs: Math.round(performance.now() - start) };
  });
}
if (isMainModule(import.meta.url)) {
  try { console.log(JSON.stringify(await rollback())); } catch (error) { console.log(JSON.stringify(safeFailure(error))); process.exitCode = 2; }
}
