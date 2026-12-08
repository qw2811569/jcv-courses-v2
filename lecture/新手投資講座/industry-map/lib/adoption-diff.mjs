import { canonicalJson } from './core-data.mjs';

export function changedFields(before, after, prefix = '') {
  if (canonicalJson(before) === canonicalJson(after)) return [];
  if (!before || !after || typeof before !== 'object' || typeof after !== 'object' || Array.isArray(before) || Array.isArray(after)) return [{ field: prefix, from: before, to: after }];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().flatMap(key => {
    const field = prefix ? prefix + '.' + key : key;
    if (!(key in before) || !(key in after)) return [{ field, from: before[key] ?? null, to: after[key] ?? null }];
    return changedFields(before[key], after[key], field);
  });
}

export const ownerField = field => /(?:representative|members|\.direction$|\.id$)|^rubric(?:Version$|\.)/.test(field);

export function directionChanges(previous, bundle) {
  return bundle.directions.flatMap(row => changedFields(previous.directions.find(item => item.representative.code === row.representative.code), row, `directions[code=${row.representative.code}]`));
}
