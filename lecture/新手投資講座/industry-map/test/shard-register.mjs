import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { SHARDED } from './shard-config.mjs';
export const imapRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export function registerShards(indexFor) {
  const entries = Object.entries(SHARDED).map(([path, count]) => ({ parent: pathToFileURL(resolve(imapRoot, path)).href, index: indexFor(path), count }));
  register('./shard-hooks.mjs', { parentURL: import.meta.url, data: { entries } });
}
