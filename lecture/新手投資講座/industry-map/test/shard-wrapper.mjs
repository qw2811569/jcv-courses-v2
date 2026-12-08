// Used by `<name>.shard<k>of<n>.test.mjs`: run shard k of the original test file in this process.
import { registerShards, imapRoot } from './shard-register.mjs';
import { SHARDED } from './shard-config.mjs';
import { resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
export async function runShard(wrapperUrl) {
  const file = fileURLToPath(wrapperUrl);
  const m = /^(.*)\.shard(\d+)of(\d+)\.test\.mjs$/.exec(file);
  if (!m) throw new Error('not a shard wrapper: ' + file);
  const original = m[1] + '.test.mjs', index = Number(m[2]), count = Number(m[3]);
  const key = relative(imapRoot, original).split('\\').join('/');
  if (SHARDED[key] !== count || index < 1 || index >= count) throw new Error('shard-config mismatch for ' + key);
  registerShards(path => (path === key ? index : 0));
  await import(pathToFileURL(original).href);
}
