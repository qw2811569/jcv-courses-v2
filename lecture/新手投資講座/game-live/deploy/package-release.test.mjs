import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const files = ['server.mjs', 'rounds.json', 'projection.html', 'controller.html'];

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'pen-game-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const app = join(root, 'game live');
  const deploy = join(app, 'deploy');
  const script = join(deploy, 'package-release.sh');
  const output = join(root, 'release output');
  mkdirSync(deploy, { recursive: true });
  mkdirSync(output);
  copyFileSync(new URL('./package-release.sh', import.meta.url), script);
  for (const file of [...files, 'server.test.mjs']) {
    copyFileSync(new URL(`../${file}`, import.meta.url), join(app, file));
  }
  return { root, app, script, output };
}

function tarWrapper(root) {
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'tar'), `#!/bin/bash
set -eu
[[ ! \${TAR_OPTIONS+x} ]] || { echo 'TAR_OPTIONS was not cleared' >&2; exit 1; }
export PATH="$TEST_ORIGINAL_PATH"
if [[ $1 == --format=ustar && $TEST_DROP_LAST == 1 ]]; then
  # Simulate tar succeeding after silently omitting the last payload file.
  set -- "\${@:1:$#-1}"
fi
exec tar "$@"
`, { mode: 0o755 });
  return { ...process.env, PATH: `${bin}:${process.env.PATH}`, TEST_ORIGINAL_PATH: process.env.PATH };
}

test('pen-game release tar contains exactly the four payload files and is named by its SHA-256', (t) => {
  const { root, output } = fixture(t);
  const stdout = execFileSync('game live/deploy/package-release.sh', ['release output'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...tarWrapper(root), TEST_DROP_LAST: '0', TAR_OPTIONS: '--exclude=rounds.json', CDPATH: '.' },
  });
  const sha = stdout.match(/^SHA-256: ([a-f0-9]{64})$/m)?.[1];
  assert.ok(sha, stdout);
  const tarPath = join(output, `${sha}.tar`);
  assert.equal(stdout.split('\n')[0], `tar: ${tarPath}`);
  assert.deepEqual(readdirSync(output), [`${sha}.tar`]);
  assert.equal(createHash('sha256').update(readFileSync(tarPath)).digest('hex'), sha);
  const env = { ...process.env };
  delete env.TAR_OPTIONS;
  const entries = execFileSync('tar', ['-tf', tarPath], { encoding: 'utf8', env }).trimEnd().split('\n');
  assert.deepEqual(entries.sort(), [...files].sort());
});

test('pen-game treats a dash as a relative output directory, not OLDPWD', (t) => {
  const { root, script, output } = fixture(t);
  const stdout = execFileSync(script, ['-'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, OLDPWD: output },
  });
  const sha = stdout.match(/^SHA-256: ([a-f0-9]{64})$/m)?.[1];
  assert.ok(sha, stdout);
  assert.deepEqual(readdirSync(join(root, '-')), [`${sha}.tar`]);
  assert.deepEqual(readdirSync(output), []);
});

test('pen-game resolves symlinks physically before following ..', (t) => {
  const { root, output } = fixture(t);
  const nested = join(output, 'nested');
  mkdirSync(nested);
  symlinkSync(nested, join(root, 'alias'), 'dir');
  const stdout = execFileSync('alias/../../game live/deploy/package-release.sh', ['alias/../packaged'], {
    cwd: root,
    encoding: 'utf8',
  });
  const sha = stdout.match(/^SHA-256: ([a-f0-9]{64})$/m)?.[1];
  assert.ok(sha, stdout);
  assert.equal(stdout.split('\n')[0], `tar: ${join(output, 'packaged', `${sha}.tar`)}`);
  assert.deepEqual(readdirSync(join(output, 'packaged')), [`${sha}.tar`]);
});

test('pen-game rejects an incomplete tar even when tar creation succeeds', (t) => {
  const { root, script, output } = fixture(t);
  const result = spawnSync(script, [output], {
    cwd: root,
    encoding: 'utf8',
    env: { ...tarWrapper(root), TEST_DROP_LAST: '1' },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /tar must contain exactly these files/);
  assert.equal(result.stdout, '');
  assert.deepEqual(readdirSync(output), []);
});

for (const file of files) {
  test(`pen-game packaging fails without ${file} and produces no tar`, (t) => {
    const { root, app, script, output } = fixture(t);
    unlinkSync(join(app, file));
    const result = spawnSync(script, [output], { cwd: root, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /missing required regular file:/);
    assert.ok(result.stderr.includes(file), result.stderr);
    assert.deepEqual(readdirSync(output), []);
  });
}

const unit = readFileSync(new URL('./pen-game.service', import.meta.url), 'utf8');

function assertUnitSettings(text) {
  const limits = new Map();
  const preStarts = [];
  let section;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    const heading = line.match(/^\[([^\]]+)\]$/);
    if (heading) {
      section = heading[1];
      continue;
    }
    const setting = line.match(/^(\w+)\s*=\s*(.*)$/);
    if (!setting) continue;
    const [, key, value] = setting;
    if (section === 'Unit') {
      limits.set(key === 'StartLimitInterval' ? 'StartLimitIntervalSec' : key, value);
    }
    // ExecStartPre accumulates commands; an empty assignment resets the list.
    if (section === 'Service' && key === 'ExecStartPre') {
      if (value) preStarts.push(value);
      else preStarts.length = 0;
    }
  }
  assert.equal(limits.get('StartLimitIntervalSec'), '300', 'effective StartLimitIntervalSec');
  assert.equal(limits.get('StartLimitBurst'), '5', 'effective StartLimitBurst');
  assert.ok(preStarts.includes('/usr/bin/test -f /opt/pen-game/current/server.mjs'), 'effective ExecStartPre');
}

test('pen-game service checks for server.mjs and limits repeated starts', () => {
  assertUnitSettings(unit);
});

test('pen-game unit check rejects a later StartLimitIntervalSec=0', () => {
  assert.throws(() => assertUnitSettings(`${unit}\n[Unit]\nStartLimitIntervalSec=0\n`), /effective StartLimitIntervalSec/);
});

test('pen-game unit check rejects a later StartLimitInterval=0 alias', () => {
  assert.throws(() => assertUnitSettings(`${unit}\n[Unit]\nStartLimitInterval=0\n`), /effective StartLimitIntervalSec/);
});

test('pen-game unit check rejects a later empty ExecStartPre=', () => {
  assert.throws(() => assertUnitSettings(`${unit}\n[Service]\nExecStartPre=\n`), /effective ExecStartPre/);
});
