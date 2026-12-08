import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const area = 'lecture/新手投資講座/industry-map';
const entries = [
  { name: 'ledger/daily.mjs', path: area + '/ledger/daily.mjs', args: () => [], status: 1, output: /--root required/ },
  // A root inside the program is rejected before runLive can write state or read credentials.
  { name: 'pipeline/run-live.mjs', path: area + '/pipeline/run-live.mjs', args: release => ['--root', release], status: 2, output: /G-PROV-01/ },
  { name: 'scripts/imap/run-monitor-isolated.mjs', path: 'scripts/imap/run-monitor-isolated.mjs', args: () => ['--invalid'], status: 1, output: /MONITOR_FAILED/ },
];

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'imap-cli-entry-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const release = join(root, 'releases/x');
  mkdirSync(release, { recursive: true });
  for (const directory of ['ledger', 'pipeline', 'lib', 'engine', 'render', 'schema']) {
    cpSync(join(repo, area, directory), join(release, area, directory), {
      recursive: true, filter: path => !path.endsWith('.test.mjs'),
    });
  }
  cpSync(join(repo, 'scripts/imap'), join(release, 'scripts/imap'), {
    recursive: true, filter: path => !path.endsWith('.test.mjs') && !path.endsWith('/e2e'),
  });
  const legacyEngine = 'frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs';
  cpSync(join(repo, legacyEngine), join(release, legacyEngine));
  // Only dependency resolution is shared; the tested program files are real copies.
  symlinkSync(join(repo, 'node_modules'), join(release, 'node_modules'), 'dir');
  const current = join(root, 'current');
  symlinkSync('releases/x', current, 'dir');
  return { root, release, current };
}

function inventory(root) {
  return readdirSync(root, { recursive: true }).sort();
}

for (const entry of entries) {
  for (const mode of ['real absolute', 'current absolute', 'relative from current']) {
    test(`${entry.name}: ${mode} enters CLI without external IO`, t => {
      const { root, release, current } = fixture(t);
      const before = inventory(root);
      const path = mode === 'real absolute' ? join(release, entry.path)
        : mode === 'current absolute' ? join(current, entry.path) : './' + entry.path;
      const result = spawnSync(process.execPath, [path, ...entry.args(release)], {
        cwd: mode === 'relative from current' ? current : root,
        env: { PATH: process.env.PATH, HOME: join(root, 'home'), NODE_PATH: '' },
        encoding: 'utf8', timeout: 15000,
      });
      const output = result.stdout + result.stderr;
      t.diagnostic(JSON.stringify({ entry: entry.name, mode, status: result.status, stdout: result.stdout.trim(), stderr: result.stderr.trim() }));
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      assert.deepEqual(inventory(root), before, 'invalid arguments must not create runtime artifacts');
      assert.equal(result.status, entry.status, output || 'silent success: no output or runtime artifacts');
      assert.match(output, entry.output);
    });
  }
}
