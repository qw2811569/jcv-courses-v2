import { resolve, join, basename } from 'node:path';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
import { parseArgs, readRegular } from '../../lecture/新手投資講座/industry-map/ledger/intake-files.mjs';
import { intakeBatch as intakeLegacyBatch } from './ledger-export-intake.mjs';
import { batchPattern } from './ledger-export-common.mjs';
import { parseJson, canonicalJson } from '../../lecture/新手投資講座/industry-map-rotation/rotation/ledger-contracts.mjs';
import { intakeRotationBatch, exportLedger, directory } from '../../lecture/新手投資講座/industry-map-rotation/rotation/ledger-files.mjs';
export { exportLedger };
export const defaultDest = fileURLToPath(new URL('../../' + directory, import.meta.url));

/** Legacy dispatch keeps JC-63 validation and destination semantics unchanged. */
export async function intakeBatch({ batchDir, dest, legacyDest }) {
  const manifest = parseJson(await readRegular(join(batchDir, 'manifest.json')));
  if (manifest.schema === 'imap.ledger-export/v1') return intakeLegacyBatch({ batchDir, ...(legacyDest ? { dest: legacyDest } : {}) });
  if (manifest.schema !== 'imap.rotation-ledger-export/v1') throw Error('unknown_contract');
  return intakeRotationBatch({ batchDir, dest: dest ?? defaultDest });
}
export async function intakeInbox({ inbox, dest, legacyDest }) {
  if (!inbox) throw Error('invalid_arguments');
  inbox = resolve(inbox);
  const paths = batchPattern.test(basename(inbox)) ? [inbox] : (await readdir(inbox)).filter(p => batchPattern.test(p)).sort().map(p => join(inbox, p));
  const batches = [];
  for (const batchDir of paths) batches.push(await intakeBatch({ batchDir, dest, legacyDest }));
  return { status: 'accepted', batches };
}
if (isMainModule(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2), ['inbox', 'dest', 'legacy-dest']);
    console.log(canonicalJson(await intakeInbox({ inbox: args.inbox, dest: args.dest, legacyDest: args['legacy-dest'] })));
  } catch { console.log(canonicalJson({ status: 'rejected', code: 'rotation_intake_rejected', backupSuccessful: false })); process.exitCode = 1; }
}
