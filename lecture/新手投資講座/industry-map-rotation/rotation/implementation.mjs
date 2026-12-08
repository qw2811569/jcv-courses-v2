// Final engineering inventory, not a signature or an activation receipt.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, relative, dirname } from 'node:path';
import { canonicalSha256, sha256 } from './contracts.mjs';
import { carryImplementation } from './carry-implementation.mjs';

const repo = fileURLToPath(new URL('../../../../', import.meta.url));
export function rotationImplementation() {
  const carry = carryImplementation(), paths = new Set(carry.files.map(r => r.path));
  const visit = path => {
    if (paths.has(path)) return;
    paths.add(path);
    if (!/\.(mjs|js)$/.test(path)) return;
    const bytes = readFileSync(resolve(repo, path), 'utf8');
    for (const match of bytes.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?)['"](\.[^'"]+)['"]/g))
      visit(relative(repo, resolve(repo, dirname(path), match[1])));
  };
  const walk = path => {
    for (const entry of readdirSync(resolve(repo, path), { withFileTypes: true })) {
      if (['test', 'archive'].includes(entry.name)) continue;
      const name = `${path}/${entry.name}`;
      if (entry.isDirectory()) walk(name);
      else if (/\.(mjs|json|jsonl|css|js|cjs|txt|woff2)$/.test(name) && !name.endsWith('.test.mjs')) visit(name);
    }
  };
  walk('lecture/新手投資講座/industry-map-rotation');
  walk('lecture/新手投資講座/industry-map');
  // Computed renderer URLs and U7 export/readback consumers are not static imports.
  for (const path of ['lecture/新手投資講座/industry-map/render/page-v3-charts.js',
    'scripts/imap/rotation-ledger-export-intake.mjs', 'scripts/imap/rotation-ledger-export-readback.mjs',
    'scripts/imap/monitor.mjs', 'scripts/imap/production-monitor.mjs']) visit(path);
  const files = [...paths].sort().map(path => ({ path, sha256: sha256(readFileSync(resolve(repo, path))) }));
  return { schema: 'imap.rotation-implementation/TEST-v1', provenance: 'TEST/SYNTHETIC',
    carryClosureSha256: carry.closureSha256, files, closureSha256: canonicalSha256(files) };
}
