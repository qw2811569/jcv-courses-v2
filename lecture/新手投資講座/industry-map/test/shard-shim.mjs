// Stand-in for `node:test` for one sharded test file: registers only this shard's share of top-level tests.
import real from 'node:test';
const params = new URL(import.meta.url).searchParams;
const index = Number(params.get('index')), count = Number(params.get('count'));
if (!Number.isInteger(index) || !Number.isInteger(count) || count < 1 || index < 0 || index >= count) throw new Error('bad shard ' + import.meta.url);
let seen = 0;
const gate = register => (...args) => (seen++ % count === index ? register(...args) : undefined);
const test = gate(real);
for (const name of ['skip', 'todo', 'only']) test[name] = gate(real[name].bind(real));
for (const name of ['before', 'after', 'beforeEach', 'afterEach', 'describe', 'it', 'suite', 'mock', 'snapshot']) if (name in real) test[name] = real[name];
export default test;
export const before = real.before, after = real.after, beforeEach = real.beforeEach, afterEach = real.afterEach;
export const describe = real.describe, it = real.it, mock = real.mock;
export { test };
