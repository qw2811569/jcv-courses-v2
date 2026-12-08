// U8 combines the U5 durable adoption with the retryable, isolated U7 sidecar.
import { publish, readCurrent } from './publish.mjs';
import { runRotationLedger } from './ledger-adapter.mjs';
import { need, isTimestamp } from './state.mjs';
import { assemble } from './assemble.mjs';

export async function commitRotation(options) {
  const { root, purpose, admissionRequest, now, checkpoint = async () => {} } = options;
  need(purpose === 'synthetic-test', 'ROTATION_WRITER_CLOSED', 'runtime remains closed');
  const e = admissionRequest?.engineOptions;
  const today = isTimestamp(now) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)) : null;
  need(today && e?.date === today && Date.parse(e.cutoffAt) <= Date.parse(now)
    && (e.runMode ?? 'full') === 'full' && (e.fullStatus ?? 'succeeded') === 'succeeded',
  'ROTATION_COMMIT_CLOCK', 'only same-day successful full can commit');
  const clock = options.clock ?? (() => new Date().toISOString());
  function checkAt(assembled, instant) {
    need(isTimestamp(instant) && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei',
      year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant)) === e.date
      && Date.parse(instant) >= Date.parse(e.cutoffAt), 'ROTATION_COMMIT_CLOCK', 'actual day changed before activation');
    for (const row of assembled.directions) if (row.carry)
      need(Date.parse(row.carry.effectiveFrom) <= Date.parse(instant)
        && Date.parse(instant) <= Date.parse(row.carry.effectiveUntil),
      'ROTATION_CARRY_EXPIRED', 'carry expired at actual publication time');
  }
  // This also guards same-intent retries: U5's already-switched branch has no
  // before-switch checkpoint, but must not reactivate an expired carry view.
  checkAt(assemble(admissionRequest).assembled.value, clock());
  const publication = await publish({ ...options, checkpoint: async (phase, detail) => {
    await checkpoint(phase, detail);
    if (['prepared', 'before-switch', 'before-rename'].includes(phase))
      checkAt(detail.candidate.objects.assembled.value, clock());
  } });
  await checkpoint('publication-committed');
  const current = await readCurrent({ root, purpose }), c = current.artifacts.assembled.coverage;
  let ledger;
  if (c.active !== 20 || c.carried || c.pending) {
    ledger = { status: 'TEST_REJECTED', reasonCode: 'ROTATION_LEDGER_INELIGIBLE' };
  } else {
    try {
      ledger = await runRotationLedger({ policy: admissionRequest.policy, purpose, publicationRoot: root,
        admissionRequest, now, config: options.ledgerConfig });
    } catch (error) {
      // Publication already committed. Keep that truth and retry U7 with the SAME intent.
      ledger = { status: 'TEST_PENDING', reasonCode: error.code ?? 'ROTATION_LEDGER_FAILED' };
    }
  }
  await checkpoint('ledger-completed');
  return { ...publication, ledger };
}
