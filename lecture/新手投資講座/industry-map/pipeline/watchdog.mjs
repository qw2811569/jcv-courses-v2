import { isMainModule } from '../lib/is-main-module.mjs';
import { readStatus, dataRoot, siteLock, activeRelease } from './publish.mjs';
import { atomicJson } from './finmind-budget.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { defaultDataRoot } from './raw-store.mjs';
import { safeFailure } from './finmind-credential.mjs';
export async function watchdog({ root = defaultDataRoot(), now = new Date() } = {}) {
  root = dataRoot(root);
  return siteLock(root, async () => {
    const state = await readStatus(root); const deadline = Date.parse(state?.nextExpectedAt);
    const active = await activeRelease(root);
    if (!state || !Number.isFinite(deadline) || active !== state.activeReleaseId || now.getTime() > deadline) {
      await mkdir(join(root, 'site'), { recursive: true });
      const next = { ...(state ?? {}), schema: 'imap.status/v1', activeReleaseId: active, status: 'stale', reasonCode: 'IMAP_DEADLINE_MISSED', watchdogAt: now.toISOString(), notificationPending: true };
      await atomicJson(join(root, 'site/status.json'), next);
      await mkdir(join(root, 'notifications'), { recursive: true }); await atomicJson(join(root, 'notifications/pending.json'), { reasonCode: next.reasonCode, attemptedAt: now.toISOString() });
      return next;
    }
    return state;
  });
}
if (isMainModule(import.meta.url)) {
  try { console.log(JSON.stringify(await watchdog())); } catch (error) { console.log(JSON.stringify(safeFailure(error))); process.exitCode = 2; }
}
