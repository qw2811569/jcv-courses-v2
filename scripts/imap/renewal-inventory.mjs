import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

export const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
export const imapPath = 'lecture/新手投資講座/industry-map';
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export function researchFiles(root = repoRoot) {
  const walk = dir => readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en')).flatMap(entry => {
    if (entry.isSymbolicLink()) throw new Error('research symlink requires explicit inventory: ' + entry.name);
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [relative(root, path)];
  });
  return walk(resolve(root, imapPath, 'research'));
}
export function researchHashes(root = repoRoot) {
  return Object.fromEntries(researchFiles(root).map(file => [file, digest(readFileSync(resolve(root, file)))]));
}
function endDate(value) {
  const date = /^(20\d{2}-\d{2}-\d{2})(?:\([A-Za-z]+\))?$/.exec(value);
  if (date) return date[1];
  const quarter = /^(20\d{2})Q([1-4])$/.exec(value);
  if (quarter) return quarter[1] + '-' + ['03-31', '06-30', '09-30', '12-31'][Number(quarter[2]) - 1];
  return null;
}
export function consequence(file, pointer) {
  if (file.includes('/rubric/') && pointer === '/effectiveTo') return 'G-ENG-03; S2 / assemble; batch STOP';
  if (file.includes('/rubric/') && pointer === '/effectiveFrom') return 'G-ENG-03 before effectiveFrom; start boundary, not expiration';
  if (file.includes('/approvals/') && pointer === '/validUntil') return 'G-ENG-02; checkApproval; selected/recursive approval STOP (superseded record is ancestry only)';
  if (file.includes('/approvals/') && pointer === '/validFrom') return 'G-ENG-02 before validFrom; start boundary, not expiration';
  if (file.includes('/calendar/') && pointer === '/year') return 'G-CAL-01 outside covered calendar year; batch STOP; JC-54 dependency';
  if (file.includes('/judgment/') && pointer.endsWith('/validUntil')) return 'no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained';
  if (file.includes('/judgment/') && pointer.endsWith('/eps/periodEnd')) return 'not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP';
  if (file.includes('/judgment/') && pointer.endsWith('/periodEnd')) return 'not expiry; accounting reference, no automatic freshness gate';
  if (file.includes('/rubric/')) return 'semantic period only; no automatic expiry gate; research review required';
  return 'historical/context only; no direct pipeline expiry gate';
}
// Walk lexical order so numeric object keys and escaped strings retain exact locations.
function stringLeaves(doc, visit) {
  let at = 0;
  const space = () => { while (/\s/.test(doc[at] ?? '') && at < doc.length) at++; };
  const string = () => {
    const token = /"(?:\\.|[^"\\])*"/y; token.lastIndex = at;
    const match = token.exec(doc); if (!match) throw new Error('invalid JSON string');
    at = token.lastIndex; return JSON.parse(match[0]);
  };
  const walk = (pointer, keyAt = at) => {
    space();
    if (doc[at] === '{') {
      at++; space();
      while (doc[at] !== '}') {
        const start = at; const key = string(); space(); at++; space();
        walk(pointer + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1'), start);
        space(); if (doc[at] !== ',') break; at++; space();
      }
      at++;
    } else if (doc[at] === '[') {
      at++; space(); let index = 0;
      while (doc[at] !== ']') {
        walk(pointer + '/' + index++); space(); if (doc[at] !== ',') break; at++; space();
      }
      at++;
    } else if (doc[at] === '"') visit(pointer, string(), keyAt);
    else {
      const start = at; while (at < doc.length && !/[\s,}\]]/.test(doc[at])) at++;
      visit(pointer, JSON.parse(doc.slice(start, at)), keyAt);
    }
  };
  JSON.parse(doc); walk('');
}
/** All JSON/JSONL temporal string leaves; source line comes from the original bytes. */
export function inventory({ root = repoRoot, cutoff = '2027-03-31' } = {}) {
  const files = researchFiles(root); const rows = [];
  for (const file of files.filter(file => /\.jsonl?$/.test(file))) {
    const bytes = readFileSync(resolve(root, file), 'utf8');
    const docs = file.endsWith('.jsonl') ? bytes.trimEnd().split('\n') : [bytes];
    let baseLine = 0;
    for (const doc of docs) {
      stringLeaves(doc, (pointer, value, at) => {
        const key = pointer.split('/').at(-1);
        if (value === null && /^(effectiveTo|validUntil|periodEnd)$/i.test(key)) {
          rows.push({ file, line: baseLine + doc.slice(0, at).split('\n').length, pointer, value, date: null, kind: 'unknown-period', effect: consequence(file, pointer) });
          return;
        }
        const date = file.includes('/calendar/') && key === 'year' && Number.isInteger(value) ? value + '-12-31' : typeof value === 'string' ? endDate(value) : null;
        if (!date || date > cutoff) return;
        const kind = /^(effectiveTo|validUntil)$/i.test(key) ? 'expiry' : /^(periodEnd|end|to|catalystQuarter|year)$/i.test(key) ? 'period' : /expir|deadline|until|due|valid|effective/i.test(key) ? 'review-field' : 'context';
        rows.push({ file, line: baseLine + doc.slice(0, at).split('\n').length, pointer, value, date, kind, effect: consequence(file, pointer) });
      });
      baseLine += doc.split('\n').length;
    }
  }
  return { cutoff, filesScanned: files.length, jsonFilesScanned: files.filter(file => /\.jsonl?$/.test(file)).length, hashes: researchHashes(root), rows };
}
if (isMainModule(import.meta.url)) {
  process.stdout.write(JSON.stringify(inventory(), null, 2) + '\n');
}
