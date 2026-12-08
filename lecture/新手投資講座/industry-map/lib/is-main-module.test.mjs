import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainModule } from './is-main-module.mjs';

test('isMainModule resolves both paths and returns false for absent or missing entries', t => {
  const root = mkdtempSync(join(tmpdir(), 'imap-main-module-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const entry = join(root, '入口 with spaces.mjs');
  const other = join(root, 'imported.mjs');
  const link = join(root, 'current.mjs');
  writeFileSync(entry, ''); writeFileSync(other, ''); symlinkSync(entry, link);
  const original = process.argv;
  try {
    process.argv = [process.execPath, entry];
    assert.equal(isMainModule(pathToFileURL(entry).href), true);
    assert.equal(isMainModule(pathToFileURL(link).href), true);
    assert.equal(isMainModule(pathToFileURL(other).href), false);
    process.argv[1] = link;
    assert.equal(isMainModule(pathToFileURL(entry).href), true);
    process.argv[1] = join(root, 'missing.mjs');
    assert.equal(isMainModule(pathToFileURL(entry).href), false);
    process.argv = [process.execPath];
    assert.equal(isMainModule(pathToFileURL(entry).href), false);
  } finally { process.argv = original; }
});
