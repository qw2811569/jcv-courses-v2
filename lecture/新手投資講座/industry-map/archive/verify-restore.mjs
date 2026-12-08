#!/usr/bin/env node
// Byte restoration only: provenance paths and old Git state are never read.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';

const TRIAGE_SHA = 'e1c56a3c7de21d4aaac92fd7740cf59c7b46facb99ead96c34f38b6ac777d14c';
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const safePath = (value) => typeof value === 'string' && value.length > 0 &&
  !value.includes('\\') && !path.posix.isAbsolute(value) &&
  value.split('/').every((part) => part && part !== '.' && part !== '..');

export function verifyRestore(directory, manifestName = 'RESTORE-MANIFEST.json') {
  if (Number(process.versions.node.split('.')[0]) < 22) throw Error('Node >= 22 required');
  const root = path.resolve(directory);
  if (!fs.lstatSync(root).isDirectory() || fs.lstatSync(root).isSymbolicLink()) throw Error('Invalid root');
  // Reject symlinked ancestors as well, so no inventory read escapes the clone.
  for (let parent = path.dirname(root); ; parent = path.dirname(parent)) {
    if (fs.lstatSync(parent).isSymbolicLink()) throw Error('Symlinked root ancestor');
    if (parent === path.dirname(parent)) break;
  }
  if (!['RESTORE-MANIFEST.json', 'MANIFEST.json'].includes(manifestName)) throw Error('Invalid manifest name');
  const manifestPath = path.join(root, manifestName);
  if (!fs.lstatSync(manifestPath).isFile() || fs.lstatSync(manifestPath).isSymbolicLink()) throw Error('Invalid manifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const archive = manifestName === 'RESTORE-MANIFEST.json';
  if (manifest.schema !== (archive ? 'imap.restore-manifest/v1' : 'imap.legacy-judgment-manifest/v1')) throw Error('Invalid schema');
  if (!Array.isArray(manifest.files) || !manifest.files.length) throw Error('Empty inventory');
  const supplements = archive ? manifest.supplementalFiles : [];
  if (!Array.isArray(supplements)) throw Error('Invalid supplemental inventory');
  const expected = new Map();
  for (const entry of [...manifest.files, ...supplements]) {
    if (!safePath(entry.path) || entry.path === manifestName || expected.has(entry.path) ||
      !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || !/^[a-f0-9]{64}$/.test(entry.sha256)) throw Error('Invalid or duplicate entry');
    expected.set(entry.path, entry);
  }
  const actual = new Set();
  function walk(dir) {
    for (const item of fs.readdirSync(dir, {withFileTypes: true})) {
      const abs = path.join(dir, item.name);
      const rel = path.relative(root, abs).split(path.sep).join('/');
      if (item.isSymbolicLink()) throw Error(`Symlink: ${rel}`);
      if (item.isDirectory()) walk(abs);
      else if (item.isFile()) {
        if (rel === manifestName) continue;
        actual.add(rel);
        const entry = expected.get(rel);
        if (!entry) throw Error(`Extra file: ${rel}`);
        const bytes = fs.readFileSync(abs);
        if (bytes.length !== entry.bytes || sha(bytes) !== entry.sha256) throw Error(`Bytes/SHA mismatch: ${rel}`);
      } else throw Error(`Unsupported entry: ${rel}`);
    }
  }
  walk(root);
  for (const rel of expected.keys()) if (!actual.has(rel)) throw Error(`Missing file: ${rel}`);
  const files = manifest.files.length;
  const bytes = manifest.files.reduce((total, entry) => total + entry.bytes, 0);
  if (manifest.totals?.files !== files || manifest.totals?.bytes !== bytes) throw Error('Invalid totals');
  if (archive) {
    if (supplements.length !== 1 || supplements[0].path !== 'SECRET-TRIAGE.json' || supplements[0].sha256 !== TRIAGE_SHA) throw Error('Invalid triage binding');
    if (!Array.isArray(manifest.externalFiles) || manifest.externalFiles.length !== 2) throw Error('Invalid external mapping');
    const externalPaths = new Set();
    for (const entry of manifest.externalFiles) {
      const listed = expected.get(entry.path);
      if (typeof entry.path !== 'string' || externalPaths.has(entry.path) || !entry.path.startsWith('_external/') || !safePath(entry.sourceRepoRelativePath) ||
        entry.path !== `_external/${entry.sourceRepoRelativePath}` ||
        !listed || listed.sha256 !== entry.sha256 || listed.bytes !== entry.bytes) throw Error('Invalid external mapping');
      externalPaths.add(entry.path);
    }
    if (manifest.files.filter((entry) => entry.path.startsWith('_external/')).length !== 2) throw Error('External inventory mismatch');
  }
  return {status: 'PASS', files, bytes, supplementalFiles: supplements.length,
    supplementalBytes: supplements.reduce((total, entry) => total + entry.bytes, 0),
    inventoryFiles: actual.size, externalFiles: archive ? manifest.externalFiles.length : manifest.files.filter((entry) => entry.path.startsWith('_external/')).length,
    ...(archive ? {triageSha256: TRIAGE_SHA} : {})};
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const root = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), 'legacy-929');
    console.log(JSON.stringify(verifyRestore(root, process.argv[3] || 'RESTORE-MANIFEST.json'), null, 2));
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
