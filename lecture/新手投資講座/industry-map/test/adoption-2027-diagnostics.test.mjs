import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { verifyPrepared } from '../../../../scripts/imap/adoption-chain-2027.mjs';
import { sha256 } from '../lib/core-data.mjs';

function directory(t, manifest) {
  const root = mkdtempSync(join(tmpdir(), 'imap-check-diagnostics-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'incoming'));
  writeFileSync(join(root, 'incoming/manifest.json'), JSON.stringify(manifest));
  return { root, directory: 'incoming' };
}

test('check explains that a research manifest is not prepare output', t => {
  for (const inputs of [undefined, null]) {
    const options = directory(t, { status: 'INTERMEDIATE_CANDIDATE_NOT_ADOPTABLE', files: [], inputs });
    assert.throws(() => verifyPrepared(options), error => {
      assert.match(error.message, /incoming\/manifest\.json/);
      assert.match(error.message, /prepare-generated manifest.*inputs/);
      assert.match(error.message, /--rubric.*--judgment/);
      return true;
    });
  }
});

test('check still hashes exact UTF-8 bytes and rejects prepared input drift', t => {
  const bytes = '{ "研究": "候選" }\r\n';
  const ref = { path: 'incoming/input.json', sha256: sha256(bytes) };
  const options = directory(t, { inputs: { judgment: ref }, files: [], notProven: ['簽核未完成'] });
  writeFileSync(join(options.root, ref.path), bytes);
  assert.equal(verifyPrepared(options).status, 'MATCH_PENDING_SIGNATURES');
  writeFileSync(join(options.root, ref.path), JSON.stringify(JSON.parse(bytes)) + '\n');
  assert.throws(() => verifyPrepared(options), error => error.code === 'G-ENG-02' && error.message.includes(ref.path));
});
