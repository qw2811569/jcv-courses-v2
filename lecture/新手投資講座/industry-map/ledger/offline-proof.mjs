// Executed only by the offline fixture test under Linux seccomp network denial.
import assert from 'node:assert/strict';
import { runLedgerDaily } from './daily.mjs';
let denied = false;
try { await fetch('http://127.0.0.1:8123'); } catch (error) { denied = error.code === 'EPERM' || error.cause?.code === 'EPERM'; }
assert.equal(denied, true, 'network must be denied by Linux seccomp policy');
console.log('network denied');
console.log(JSON.stringify(await runLedgerDaily({ root: process.argv[2], ledgerRoot: process.argv[3], asOfDate: '2026-10-12', now: '2026-10-12T23:59:59+08:00' })));
