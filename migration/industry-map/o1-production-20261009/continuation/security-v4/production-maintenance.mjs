// O1 adapter: approved modules need an explicit production state root.
import { rollback } from '/opt/jcv-imap/current/lecture/新手投資講座/industry-map/pipeline/rollback.mjs';
import { watchdog } from '/opt/jcv-imap/current/lecture/新手投資講座/industry-map/pipeline/watchdog.mjs';
import { withRunLock } from '/opt/jcv-imap/current/lecture/新手投資講座/industry-map/pipeline/run-lock.mjs';
import { safeFailure } from '/opt/jcv-imap/current/lecture/新手投資講座/industry-map/pipeline/finmind-credential.mjs';
try {
  const root = '/var/lib/jcv-imap';
  const action = process.argv[2];
  if (!['rollback', 'watchdog'].includes(action)) throw new Error('invalid action');
  const report = await withRunLock(root, () => action === 'rollback' ? rollback({ root }) : watchdog({ root }));
  console.log(JSON.stringify(report));
} catch (error) { console.log(JSON.stringify(safeFailure(error))); process.exitCode = 2; }
