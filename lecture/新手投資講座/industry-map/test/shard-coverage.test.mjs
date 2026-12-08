// Guards the test:imap process sharding: a sharded file is never run as a partial split without its sibling shards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHARDED } from './shard-config.mjs';

const imapRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const repo = resolve(imapRoot, '../..');

test('every sharded test file has exactly its sibling shard wrappers', () => {
  for (const [path, count] of Object.entries(SHARDED)) {
    const file = join(imapRoot, path), dir = dirname(file), stem = basename(file, '.test.mjs');
    assert.ok(existsSync(file), path + ' exists');
    assert.ok(count >= 2);
    const wrappers = readdirSync(dir).filter(name => name.startsWith(stem + '.shard') && name.endsWith('.test.mjs')).sort();
    const expected = Array.from({ length: count - 1 }, (_, i) => `${stem}.shard${i + 1}of${count}.test.mjs`).sort();
    assert.deepEqual(wrappers, expected, path);
    for (const name of wrappers) assert.equal(readFileSync(join(dir, name), 'utf8').includes('await runShard(import.meta.url);'), true, name);
  }
});

test('test:imap loads the shard preload and still globs every IMAP test file', () => {
  const script = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).scripts['test:imap'];
  assert.match(script, /--import "?\.\/lecture\/新手投資講座\/industry-map\/test\/shard-preload\.mjs"? /);
  assert.ok(script.includes('industry-map/**/*.test.mjs') && script.includes('industry-map-rotation/**/*.test.mjs'));
});
