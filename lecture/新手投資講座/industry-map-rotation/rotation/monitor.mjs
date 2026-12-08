// Read-only U8 monitor. Existing monitor modules/old scopes stay byte-identical.
import { readCurrent } from './publish.mjs';
import { readRunAttempt, taipeiDay } from './run.mjs';
import { need, isTimestamp } from './state.mjs';

export async function rotationMonitor({ policy, root, purpose, now }) {
  if (policy === null || policy === undefined) return { status: 'disabled' };
  need(purpose === 'synthetic-test' && isTimestamp(now), 'ROTATION_MONITOR_CLOSED', 'explicit TEST clock required');
  try {
    const current = await readCurrent({ root, purpose }), attempt = await readRunAttempt(root);
    const result = attempt?.finish?.result;
    let status = !current ? 'PENDING' : current.manifest.scope === 'rotation-full' ? 'COMPLETE'
      : current.manifest.coverage.active === 0 ? 'PENDING' : 'PARTIAL';
    let reasonCode = null;
    if (attempt && !attempt.finish) { status = 'INCOMPLETE'; reasonCode = 'ROTATION_ATTEMPT_UNFINISHED'; }
    else if (result?.status === 'STOP') { status = 'STOP'; reasonCode = result.reasonCode; }
    else if (result?.status === 'TEST_EARLY_DISPLAY') status = 'EARLY_DISPLAY';
    if (result?.ledger?.status === 'TEST_PENDING') reasonCode = result.ledger.reasonCode;
    const date = result?.display?.date ?? current?.manifest.evaluationDate ?? null;
    const stale = date !== null && date !== taipeiDay(now);
    const carryExpired = current?.artifacts.packet.directions.some(r => r.carry
      && Date.parse(now) > Date.parse(r.carry.effectiveUntil)) ?? false;
    if (carryExpired) { status = 'STOP'; reasonCode = 'ROTATION_CARRY_EXPIRED'; }
    return { schema: 'imap.rotation-monitor/TEST-v1', provenance: 'TEST/SYNTHETIC', status, reasonCode,
      stale, carryExpired, effectiveCommitId: current?.pointer.commitId ?? null,
      effectiveDate: current?.manifest.evaluationDate ?? null, coverage: current?.manifest.coverage ?? null,
      ledger: result?.ledger?.status ?? null };
  } catch (error) {
    return { schema: 'imap.rotation-monitor/TEST-v1', provenance: 'TEST/SYNTHETIC', status: 'STOP',
      reasonCode: error.code ?? 'ROTATION_READER_FAILED', effectiveCommitId: null, coverage: null };
  }
}
