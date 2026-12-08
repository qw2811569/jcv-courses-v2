import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {verifyRestore} from './verify-restore.mjs';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'imap-restore-test-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const bytes = Buffer.from([0, 10, 13, 255]);
  fs.mkdirSync(path.join(root, 'nested'));
  fs.writeFileSync(path.join(root, 'nested/data.bin'), bytes);
  const manifest = {schema: 'imap.legacy-judgment-manifest/v1',
    sourceRoot: '/nonexistent-source-must-not-be-read',
    files: [{path: 'nested/data.bin', bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex')}],
    totals: {files: 1, bytes: bytes.length}};
  const save = () => fs.writeFileSync(path.join(root, 'MANIFEST.json'), JSON.stringify(manifest));
  save();
  return {root, manifest, save, verify: () => verifyRestore(root, 'MANIFEST.json')};
}

test('accepts exact bytes without consulting source provenance', (t) => {
  assert.deepEqual(fixture(t).verify(), {status: 'PASS', files: 1, bytes: 4, supplementalFiles: 0, supplementalBytes: 0, inventoryFiles: 1, externalFiles: 0});
});
test('rejects one changed byte at unchanged size', (t) => {
  const f = fixture(t); fs.writeFileSync(path.join(f.root, 'nested/data.bin'), Buffer.from([0, 10, 13, 254]));
  assert.throws(f.verify, /Bytes\/SHA mismatch/);
});
test('rejects an extra file', (t) => {
  const f = fixture(t); fs.writeFileSync(path.join(f.root, 'extra'), 'x'); assert.throws(f.verify, /Extra file/);
});
test('rejects a missing file', (t) => {
  const f = fixture(t); fs.unlinkSync(path.join(f.root, 'nested/data.bin')); assert.throws(f.verify, /Missing file/);
});
test('rejects a symlinked inventory file', (t) => {
  const f = fixture(t); fs.renameSync(path.join(f.root, 'nested/data.bin'), path.join(f.root, 'target'));
  fs.symlinkSync('../target', path.join(f.root, 'nested/data.bin')); assert.throws(f.verify, /Symlink/);
});
for (const badPath of ['../outside', '/outside', 'nested/../data.bin', 'nested\\data.bin']) test(`rejects unsafe path ${badPath}`, (t) => {
  const f = fixture(t); f.manifest.files[0].path = badPath; f.save(); assert.throws(f.verify, /Invalid or duplicate entry/);
});
test('rejects duplicate manifest entry', (t) => {
  const f = fixture(t); f.manifest.files.push(f.manifest.files[0]); f.save(); assert.throws(f.verify, /Invalid or duplicate entry/);
});
test('rejects empty manifest and incorrect totals', (t) => {
  const f = fixture(t); f.manifest.totals.bytes++; f.save(); assert.throws(f.verify, /Invalid totals/);
  f.manifest.files = []; f.save(); assert.throws(f.verify, /Empty inventory/);
});

function archiveFixture(t) {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.root, 'MANIFEST.json'));
  f.manifest.schema = 'imap.restore-manifest/v1';
  f.manifest.externalFiles = [];
  for (const name of ['one', 'two']) {
    const rel = `_external/${name}`; const bytes = Buffer.from(name);
    fs.mkdirSync(path.join(f.root, '_external'), {recursive: true});
    fs.writeFileSync(path.join(f.root, rel), bytes);
    const entry = {path: rel, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex')};
    f.manifest.files.push(entry);
    f.manifest.externalFiles.push({...entry, sourceRepoRelativePath: name});
  }
  const triage = fs.readFileSync(new URL('./legacy-929/SECRET-TRIAGE.json', import.meta.url));
  fs.writeFileSync(path.join(f.root, 'SECRET-TRIAGE.json'), triage);
  f.manifest.supplementalFiles = [{path: 'SECRET-TRIAGE.json', bytes: triage.length, sha256: crypto.createHash('sha256').update(triage).digest('hex')}];
  f.manifest.totals = {files: 3, bytes: 10};
  f.save = () => fs.writeFileSync(path.join(f.root, 'RESTORE-MANIFEST.json'), JSON.stringify(f.manifest));
  f.save(); f.verify = () => verifyRestore(f.root);
  return f;
}

test('archive accepts both external files and pinned triage', (t) => {
  const f = archiveFixture(t); const result = f.verify();
  assert.equal(result.status, 'PASS'); assert.equal(result.files, 3); assert.equal(result.externalFiles, 2); assert.equal(result.inventoryFiles, 4);
});
for (const mutation of ['byte', 'extra', 'missing']) test(`archive rejects ${mutation}`, (t) => {
  const f = archiveFixture(t);
  if (mutation === 'byte') fs.writeFileSync(path.join(f.root, '_external/one'), 'One');
  if (mutation === 'extra') fs.writeFileSync(path.join(f.root, 'extra'), 'x');
  if (mutation === 'missing') fs.unlinkSync(path.join(f.root, '_external/one'));
  assert.throws(f.verify, /Bytes\/SHA mismatch|Extra file|Missing file/);
});
test('archive rejects changed triage even when manifest hash is updated', (t) => {
  const f = archiveFixture(t); const bytes = Buffer.from('changed');
  fs.writeFileSync(path.join(f.root, 'SECRET-TRIAGE.json'), bytes);
  f.manifest.supplementalFiles[0] = {path: 'SECRET-TRIAGE.json', bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex')}; f.save();
  assert.throws(f.verify, /Invalid triage binding/);
});
test('archive rejects duplicate external mapping', (t) => {
  const f = archiveFixture(t); f.manifest.externalFiles[1] = f.manifest.externalFiles[0]; f.save();
  assert.throws(f.verify, /Invalid external mapping/);
});
