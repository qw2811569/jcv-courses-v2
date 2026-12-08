// No CLI/scheduler is installed. Absent policy delegates directly to legacy.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { runLive } from '../../industry-map/pipeline/run-live.mjs';
import { withFileLock } from '../../industry-map/pipeline/run-lock.mjs';
import { canonicalJson, sha256 } from './contracts.mjs';
import { need, isTimestamp, verifyReceipt, sameRef } from './state.mjs';
import { readCurrent } from './publish.mjs';
import { commitRotation } from './commit.mjs';
import { earlyDisplay } from './early.mjs';

export const taipeiDay = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei',
  year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));

async function durable(path, bytes) {
  const { open } = await import('node:fs/promises');
  const h = await open(path, 'wx', 0o600);
  try { await h.writeFile(bytes); await h.sync(); } finally { await h.close(); }
}
async function syncDir(path) {
  const { open } = await import('node:fs/promises');
  const h = await open(path, 'r'); try { await h.sync(); } finally { await h.close(); }
}
async function journal(root, attemptId, phase, value) {
  const dir = join(root, 'attempts'); await mkdir(dir, { recursive: true, mode: 0o700 });
  const stat = await lstat(dir); need(stat.isDirectory() && !stat.isSymbolicLink(), 'ROTATION_PATH', 'attempt directory redirected');
  const bytes = canonicalJson(value), ref = { path: `attempts/${attemptId}-${phase}.json`, sha256: sha256(bytes) };
  await durable(join(root, ref.path), bytes); await syncDir(dir);
  if (phase === 'start') {
    const temp = join(root, `.attempt-${attemptId}`);
    await durable(temp, canonicalJson(ref)); await rename(temp, join(root, 'latest-attempt.json')); await syncDir(root);
  }
  return ref;
}
export async function readRunAttempt(root) {
  let ref;
  try { ref = JSON.parse(await readFile(join(root, 'latest-attempt.json'))); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  need(/^attempts\/[a-f0-9-]{36}-start\.json$/.test(ref.path), 'ROTATION_ATTEMPT', 'invalid attempt pointer');
  const bytes = await readFile(join(root, ref.path));
  need(sha256(bytes) === ref.sha256, 'ROTATION_ATTEMPT', 'attempt SHA drift');
  const start = JSON.parse(bytes);
  need(start.schema === 'imap.rotation-run/TEST-v1' && start.provenance === 'TEST/SYNTHETIC'
    && ref.path === `attempts/${start.attemptId}-start.json` && start.state === 'started',
  'ROTATION_ATTEMPT', 'invalid lifecycle start');
  let finish = null;
  try { finish = JSON.parse(await readFile(join(root, ref.path.replace('-start.json', '-finish.json')))); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  need(!finish || (finish.schema === start.schema && finish.provenance === start.provenance
    && finish.attemptId === start.attemptId && finish.now === start.now && finish.runMode === start.runMode
    && finish.state === 'finished'), 'ROTATION_ATTEMPT', 'mixed lifecycle');
  need(canonicalJson(ref) === canonicalJson(JSON.parse(await readFile(join(root, 'latest-attempt.json')))),
    'ROTATION_ATTEMPT_RACING', 'attempt generation changed while reading');
  return { start, finish };
}

export function createRotationRunner(legacy = runLive) {
  return async function run(options = {}) {
    // Do not inspect another field, invoke a clock or create a directory here.
    if (options.policy === null || options.policy === undefined) return legacy(options);
    const { policy, purpose, root, admissionRequest, runMode = 'full', checkpoint = async () => {} } = options;
    const p = verifyReceipt(policy, 'policy');
    need(purpose === 'synthetic-test' && p.provenance === 'TEST/SYNTHETIC'
      && p.status === 'pending' && p.ownerRuling === null, 'ROTATION_RUN_CLOSED', 'R9/runtime activation remains closed');
    // U5 validates the marked isolated root before ANY U8 write.
    await readCurrent({ root, purpose });
    try {
      const lock = await lstat(join(root, 'orchestrator.flock'));
      need(lock.isFile() && !lock.isSymbolicLink(), 'ROTATION_PATH', 'orchestrator lock redirected');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    return withFileLock(join(root, 'orchestrator.flock'), async () => {
      // Read actual time inside the lock. Injected clocks are TEST-only.
      const now = (options.clock ?? (() => new Date().toISOString()))();
      need(isTimestamp(now), 'ROTATION_CLOCK', 'actual explicit timestamp required');
      const attemptId = randomUUID(), started = { schema: 'imap.rotation-run/TEST-v1', provenance: 'TEST/SYNTHETIC',
        attemptId, now, runMode, state: 'started' };
      await journal(root, attemptId, 'start', started);
      await checkpoint('started');
      let result;
      try {
        need(['full', 'critical-early'].includes(runMode), 'ROTATION_FULL_REQUIRED', 'unknown run mode');
        need(p.validFrom <= taipeiDay(now) && p.validUntil >= taipeiDay(now), 'ROTATION_VALIDITY', 'policy outside actual day');
        if (runMode === 'critical-early') {
          const e = options.early;
          need(e?.date === taipeiDay(now) && isTimestamp(e.cutoffAt) && taipeiDay(e.cutoffAt) === e.date
            && Date.parse(e.cutoffAt) <= Date.parse(now), 'ROTATION_CLOCK', 'early input must belong to actual day');
          result = { status: 'TEST_EARLY_DISPLAY', display: earlyDisplay(e) };
        } else {
          const e = admissionRequest?.engineOptions;
          need(sameRef(policy.ref, admissionRequest?.policy?.ref), 'ROTATION_RUN_CLOSED', 'one exact policy required');
          need(e?.date === taipeiDay(now) && isTimestamp(e.cutoffAt) && taipeiDay(e.cutoffAt) === e.date
            && Date.parse(e.cutoffAt) <= Date.parse(now), 'ROTATION_CLOCK', 'stale/future input cannot advance state');
          need((e.runMode ?? 'full') === 'full' && (e.fullStatus ?? 'succeeded') === 'succeeded',
            'ROTATION_FULL_REQUIRED', 'only successful full input advances state');
          result = await commitRotation({ ...options, now });
        }
      } catch (error) {
        result = { status: 'STOP', reasonCode: error.code ?? 'ROTATION_RUN_FAILED' };
      }
      const finished = { ...started, state: 'finished', result };
      await journal(root, attemptId, 'finish', finished);
      return result;
    }, { busyCode: 'ROTATION_RUN_BUSY' });
  };
}
export const run = createRotationRunner();
