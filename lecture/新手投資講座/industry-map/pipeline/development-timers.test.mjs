import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, stat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const installer = fileURLToPath(new URL('../../../../scripts/imap/install-development-timers.sh', import.meta.url));

test('development timer preserves credential paths literally without creating credential files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'imap-timers-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bin = join(root, 'bin'); await mkdir(bin);
  const commands = {
    curl: '#!/bin/sh\ncase "$*" in *project-id) echo serious-courage-498515-g0;; *) echo jcv-code-dev;; esac\n',
    loginctl: '#!/bin/sh\necho yes\n',
    python3: '#!/bin/sh\nexit 0\n',
    'systemd-analyze': '#!/bin/sh\nexit 0\n',
    systemctl: '#!/bin/sh\nexit 0\n',
  };
  for (const [name, body] of Object.entries(commands)) await writeFile(join(bin, name), body, { mode: 0o755 });
  for (const scenario of ['default', 'xdg', 'percent', 'override', 'control']) {
    const home = join(root, scenario); await mkdir(home);
    const env = { HOME: home, USER: 'fixture-user', PATH: bin + ':/usr/bin:/bin' };
    let expected = join(home, '.config/jcv-courses/imap.env');
    if (scenario === 'xdg') { env.XDG_CONFIG_HOME = join(home, 'config with spaces'); expected = join(env.XDG_CONFIG_HOME, 'jcv-courses/imap.env'); }
    if (scenario === 'percent') { expected = join(home, 'literal %n/imap.env'); env.IMAP_FINMIND_ENV_FILE = expected; }
    if (scenario === 'override') { expected = join(home, 'literal %n "quoted" \\ path.env'); env.IMAP_FINMIND_ENV_FILE = expected; }
    if (scenario === 'control') env.IMAP_FINMIND_ENV_FILE = join(home, 'invalid\npath.env');
    const result = spawnSync('/bin/bash', [installer], { env, encoding: 'utf8', timeout: 10000 });
    assert.equal(result.error, undefined);
    if (scenario === 'control') {
      assert.equal(result.status, 2);
      await assert.rejects(stat(join(home, '.config/systemd/user')), { code: 'ENOENT' });
      continue;
    }
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /請本人放置/);
    await assert.rejects(stat(expected), { code: 'ENOENT' });
    const unit = await readFile(join(home, '.config/systemd/user/jcv-imap.service'), 'utf8');
    const line = unit.split('\n').find(value => value.startsWith('Environment="IMAP_FINMIND_ENV_FILE='));
    assert.ok(line);
    if (expected.includes('%n')) assert.match(line, /%%n/);
    assert.equal(JSON.parse(line.slice('Environment='.length)).replaceAll('%%', '%'), 'IMAP_FINMIND_ENV_FILE=' + expected);
    assert.match(unit, /UnsetEnvironment=FINMIND_TOKEN/);
  }
});
