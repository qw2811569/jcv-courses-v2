// v3.3 source 23049d12d463ef56193e40bb554d543f4c171448 (bundle b33c3e37...).
// siteLock / withRunLock copied verbatim; budget inner withLock lifted with its path/setup.
import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { GateError } from '../../lib/core-data.mjs';
export async function siteLock(root, callback) {
  await mkdir(join(root, 'state'), { recursive: true, mode: 0o700 }); const path = join(root, 'state/publish.lock');
  try { await mkdir(path); } catch { throw new GateError('IMAP_PUBLISH_BUSY', 'publisher lock held or interrupted'); }
  try { return await callback(); } finally { await rm(path, { force: true, recursive: true }); }
}
export async function budgetLock(root, fn) {
    const lock = join(root, 'state/finmind-budget.lock');
    await mkdir(join(root, 'state'), { recursive: true, mode: 0o700 });
    try { await mkdir(lock, { mode: 0o700 }); } catch { throw new GateError('FINMIND_BUDGET_BUSY', 'another caller or interrupted budget lock'); }
    try { return await fn(); } finally { await rm(lock, { recursive: true, force: true }); }
  }
/** Kernel flock survives competing processes and releases on crash/closed pipe. */
export async function withRunLock(root, callback) {
  await mkdir(join(root, 'state'), { recursive: true, mode: 0o700 });
  const holder = spawn('flock', ['--nonblock', '--conflict-exit-code', '75', join(root, 'state/run.lock'), '/bin/sh', '-c', 'printf READY; cat >/dev/null'], { stdio: ['pipe', 'pipe', 'ignore'] });
  let ready = false;
  const closed = new Promise(resolve => holder.once('close', resolve));
  try {
    await new Promise((resolve, reject) => {
      holder.once('error', () => reject(new GateError('IMAP_LOCK_UNAVAILABLE', 'flock unavailable')));
      holder.once('close', () => { if (!ready) reject(new GateError('IMAP_RUN_BUSY', 'another run holds the lock')); });
      holder.stdout.once('data', bytes => {
        if (bytes.toString() === 'READY') { ready = true; resolve(); }
        else reject(new GateError('IMAP_LOCK_UNAVAILABLE', 'lock handshake failed'));
      });
    });
    return await callback();
  } finally { holder.stdin.end(); if (!ready) holder.kill(); await closed; }
}
