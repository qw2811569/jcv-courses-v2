#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const defaultManifest = fileURLToPath(new URL('./retired-market-wide-manifest.json', import.meta.url));
const args = process.argv.slice(2);
if (args.length > 1 || args[0] === '--help') {
  console.log('Usage: node verify-retired-manifest.mjs [manifest.json]');
  process.exit(args[0] === '--help' ? 0 : 1);
}
const failures = [];
const fail = message => failures.push(message);
const sorted = entries => [...entries].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
function safeRelative(relative) {
  return typeof relative === 'string' && relative.length > 0 &&
    !relative.includes('\\') && !path.isAbsolute(relative) &&
    relative.split('/').every(part => part && part !== '.' && part !== '..');
}
async function hashFile(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
function walk(root, relative = '', result = { files: [], symlinks: [] }) {
  for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
    const rel = path.posix.join(relative, entry.name);
    const target = path.join(root, rel);
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink()) result.symlinks.push({ path: rel, target: fs.readlinkSync(target) });
    else if (stat.isDirectory()) walk(root, rel, result);
    else if (stat.isFile()) result.files.push({ path: rel, bytes: stat.size });
    else fail(`Unsupported source entry: ${rel}`);
  }
  return result;
}
try {
  const manifest = JSON.parse(fs.readFileSync(args[0] || defaultManifest, 'utf8'));
  if (manifest.schema !== 'imap.retired-manifest/v1') throw Error('Unsupported schema');
  if (!path.isAbsolute(manifest.sourceRoot) || fs.lstatSync(manifest.sourceRoot).isSymbolicLink()) throw Error('Source root must be an absolute directory, not a symlink');
  if (!/^[0-9a-f]{40}$/.test(manifest.sourceRepoHead)) throw Error('Invalid sourceRepoHead');
  const root = fs.realpathSync(manifest.sourceRoot);
  const git = (...command) => execFileSync('git', ['-C', root, ...command], { encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } });
  const head = git('rev-parse', 'HEAD').trim();
  if (head !== manifest.sourceRepoHead) fail(`HEAD changed: ${head}`);
  const tracked = new Set(git('ls-files', '--full-name', '-z').split('\0'));
  const repo = fs.realpathSync(git('rev-parse', '--show-toplevel').trim());
  const actual = walk(root);
  const files = sorted(actual.files);
  const symlinks = sorted(actual.symlinks);
  for (const [label, entries] of [['files', manifest.files], ['symlinks', manifest.symlinks]]) {
    if (!Array.isArray(entries) || entries.some(entry => !safeRelative(entry.path))) throw Error(`Invalid ${label} paths`);
    if (new Set(entries.map(entry => entry.path)).size !== entries.length) throw Error(`Duplicate ${label} paths`);
    if (JSON.stringify(entries.map(entry => entry.path)) !== JSON.stringify(sorted(entries).map(entry => entry.path))) fail(`${label} is not path sorted`);
  }
  if (JSON.stringify(files.map(entry => entry.path)) !== JSON.stringify(manifest.files.map(entry => entry.path))) fail('Regular file inventory changed (added, removed, or changed type)');
  if (JSON.stringify(symlinks.map(entry => [entry.path, entry.target])) !== JSON.stringify(manifest.symlinks.map(entry => [entry.path, entry.target]))) fail('Symlink inventory or targets changed');
  const expected = new Map(manifest.files.map(entry => [entry.path, entry]));
  let bytes = 0;
  let untracked = 0;
  for (const file of files) {
    bytes += file.bytes;
    const gitTracked = tracked.has(path.relative(repo, path.join(root, file.path)).split(path.sep).join('/'));
    if (!gitTracked) untracked++;
    const entry = expected.get(file.path);
    const sha256 = await hashFile(path.join(root, file.path));
    if (!entry) continue;
    if (entry.bytes !== file.bytes) fail(`Size differs: ${file.path}`);
    if (entry.sha256 !== sha256) fail(`SHA256 differs: ${file.path}`);
    if (entry.gitTracked !== gitTracked) fail(`gitTracked differs: ${file.path}`);
  }
  for (const link of manifest.symlinks) {
    const gitTracked = tracked.has(path.relative(repo, path.join(root, link.path)).split(path.sep).join('/'));
    if (link.gitTracked !== gitTracked) fail(`Symlink gitTracked differs: ${link.path}`);
  }
  const externalFiles = manifest.externalFiles || [];
  if (!Array.isArray(externalFiles) || new Set(externalFiles.map(entry => entry.path)).size !== externalFiles.length) throw Error('Invalid external file inventory');
  for (const entry of externalFiles) {
    if (!path.isAbsolute(entry.sourcePath) || !fs.lstatSync(entry.sourcePath).isFile()) throw Error(`External source must be a regular file: ${entry.path}`);
    if (fs.statSync(entry.sourcePath).size !== entry.bytes || await hashFile(entry.sourcePath) !== entry.sha256) fail(`External source differs: ${entry.path}`);
  }
  const totals = { files: files.length, bytes, untracked };
  for (const key of Object.keys(totals)) if (totals[key] !== manifest.totals?.[key]) fail(`Total differs: ${key}`);
  for (const message of failures) console.error(`FAIL ${message}`);
  if (failures.length) process.exitCode = 1;
  else {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', weekday: 'short' }).format(new Date());
    console.log(`PASS ${date}(${weekday}) source HEAD ${head}`);
    console.log(`PASS SHA256/inventory/gitTracked: ${files.length} files; ${bytes} bytes; ${untracked} untracked`);
    if (externalFiles.length) console.log(`PASS external dependencies: ${externalFiles.length} files; ${externalFiles.reduce((total, entry) => total + entry.bytes, 0)} bytes; excluded from SRC totals`);
    console.log(`PASS symlinks: ${symlinks.length}; no symlinks followed; source was read only`);
  }
} catch (error) {
  console.error(`FAIL ${error.message}`);
  process.exitCode = 1;
}
