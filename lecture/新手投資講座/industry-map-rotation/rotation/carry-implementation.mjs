// Content closure for the isolated TEST reader, never a production R9 signature.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, relative, resolve } from 'node:path';
import { sha256, canonicalSha256 } from './contracts.mjs';

const repo = fileURLToPath(new URL('../../../../', import.meta.url));
export function carryImplementation() {
  const paths = new Set(['package.json', 'package-lock.json']);
  const visit = path => {
    if (paths.has(path)) return;
    paths.add(path);
    const bytes = readFileSync(resolve(repo, path), 'utf8');
    for (const match of bytes.matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)) {
      visit(relative(repo, resolve(repo, dirname(path), match[1])));
    }
  };
  for (const name of ['admission', 'carry-binding', 'carry-implementation', 'carry-state'])
    visit(`lecture/新手投資講座/industry-map-rotation/rotation/${name}.mjs`);
  // These readers load schemas by computed URLs, outside the static import graph.
  for (const root of ['industry-map', 'industry-map-rotation']) {
    const base = `lecture/新手投資講座/${root}/schema`;
    for (const name of readdirSync(resolve(repo, base)).filter(n => n.endsWith('.json'))) paths.add(`${base}/${name}`);
  }
  // The intake reader resolves its schemas, roster and fixed official calendars at runtime.
  for (const name of ['rotation-research-intake-v1.schema.json', 'rotation-research-intake-v2.schema.json',
    'rotation-research-intake-r1.json']) paths.add(`scripts/imap/${name}`);
  for (const base of ['lecture/新手投資講座/industry-map/research/calendar', 'docs/specs/imap/proposals/2027-calendar']) {
    for (const name of readdirSync(resolve(repo, base)).filter(n => /^\d{4}\.json$/.test(n))) paths.add(`${base}/${name}`);
  }
  const files = [...paths].sort().map(path => ({ path, sha256: sha256(readFileSync(resolve(repo, path))) }));
  return { schema: 'imap.rotation-carry-implementation/TEST-v1', provenance: 'TEST/SYNTHETIC',
    files, closureSha256: canonicalSha256(files) };
}
