import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const verifier = fileURLToPath(new URL('./verify-retired-manifest.mjs', import.meta.url));
function fixture(run) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'imap-manifest-test-'));
  try {
    const repo = path.join(temp, 'repo'), src = path.join(repo, 'corpus');
    fs.mkdirSync(src, { recursive: true });
    const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    git('init', '-q');
    fs.writeFileSync(path.join(src, 'tracked.json'), '{}\n');
    fs.writeFileSync(path.join(src, 'untracked.md'), 'frozen\n');
    // A dangling outside pointer must be listed without opening it.
    fs.symlinkSync('/does-not-exist/imap-witness', path.join(src, 'outside-link'));
    git('add', 'corpus/tracked.json');
    git('-c', 'user.name=Manifest Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture');
    const manifest = {
      schema: 'imap.retired-manifest/v1', sourceRoot: src, sourceRepoHead: git('rev-parse', 'HEAD').trim(),
      files: ['tracked.json', 'untracked.md'].map((name, i) => {
        const bytes = fs.readFileSync(path.join(src, name));
        return { path: name, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), gitTracked: i === 0 };
      }),
      symlinks: [{ path: 'outside-link', target: '/does-not-exist/imap-witness', gitTracked: false }],
      totals: { files: 2, bytes: 10, untracked: 1 },
    };
    const execute = () => {
      const file = path.join(temp, 'manifest.json');
      fs.writeFileSync(file, JSON.stringify(manifest));
      return spawnSync(process.execPath, [verifier, file], { encoding: 'utf8' });
    };
    run({ src, git, manifest, execute });
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}
test('baseline verifies tracked/untracked bytes and never follows dangling symlink', () => fixture(({execute}) => assert.equal(execute().status, 0)));
test('same-size content mutation is rejected', () => fixture(({src,execute}) => {fs.writeFileSync(path.join(src,'tracked.json'),'[]\n'); assert.equal(execute().status,1);}));
test('new untracked file is rejected', () => fixture(({src,execute}) => {fs.writeFileSync(path.join(src,'extra'),'x'); assert.equal(execute().status,1);}));
test('missing file is rejected', () => fixture(({src,execute}) => {fs.unlinkSync(path.join(src,'untracked.md')); assert.equal(execute().status,1);}));
test('symlink target mutation is rejected', () => fixture(({src,execute}) => {const p=path.join(src,'outside-link');fs.unlinkSync(p);fs.symlinkSync('/other',p);assert.equal(execute().status,1);}));
test('file changed to symlink is rejected without reading target', () => fixture(({src,execute}) => {const p=path.join(src,'tracked.json');fs.unlinkSync(p);fs.symlinkSync('/other',p);assert.equal(execute().status,1);}));
test('Git tracking mutation is rejected', () => fixture(({git,execute}) => {git('add','corpus/untracked.md');assert.equal(execute().status,1);}));
test('HEAD mutation is rejected', () => fixture(({manifest,execute}) => {manifest.sourceRepoHead='0'.repeat(40);assert.equal(execute().status,1);}));
test('path traversal manifest is rejected', () => fixture(({manifest,execute}) => {manifest.files[0].path='../outside';assert.equal(execute().status,1);}));
test('wrong totals and duplicate paths are rejected', () => fixture(({manifest,execute}) => {manifest.totals.bytes++;assert.equal(execute().status,1);manifest.files.push(manifest.files[0]);assert.equal(execute().status,1);}));
test('external source bytes are verified independently from SRC totals', () => fixture(({src,manifest,execute}) => {
  const file=path.join(path.dirname(src),'external.json');fs.writeFileSync(file,'{}\n');
  manifest.externalFiles=[{path:'@external/model.json',sourcePath:file,bytes:3,sha256:crypto.createHash('sha256').update('{}\n').digest('hex')}];
  assert.equal(execute().status,0);fs.writeFileSync(file,'[]\n');assert.equal(execute().status,1);
}));
