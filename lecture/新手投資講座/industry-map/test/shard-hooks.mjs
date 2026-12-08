// Module customization hook: for the listed parent modules, `node:test` resolves to shard-shim.mjs with that shard.
let entries = [];
export function initialize(data) { entries = data.entries; }
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'node:test' && context.parentURL) {
    const hit = entries.find(entry => entry.parent === context.parentURL);
    if (hit) return { url: new URL('./shard-shim.mjs?index=' + hit.index + '&count=' + hit.count, import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
