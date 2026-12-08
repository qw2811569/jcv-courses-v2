#!/usr/bin/env node
// 驗 frozen teaching inputs（migration/frozen-inputs.json）沒有漂、沒有多、沒有逃出 repo。
// 這些檔是 P5/P3 原檔的凍結副本，不是 canonical；課程 build 只准讀（或在副本內 idempotent 重寫）。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(repo, 'migration/frozen-inputs.json'), 'utf8'));
const frozenRoot = path.join(repo, manifest.layout.frozenRoot);
const failures = [];
const fail = (msg) => failures.push(msg);
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// 1. 每一檔都在、bytes 跟擷取時一樣。
const listed = new Set();
for (const entry of manifest.files) {
  const abs = path.join(repo, entry.path);
  listed.add(abs);
  if (!['P3', 'P4', 'P5'].includes(entry.owner)) fail(`${entry.path}: owner ${entry.owner} is not P3/P4/P5`);
  if (!['frozen-noncanonical', 'p4-generated-copy'].includes(entry.status)) fail(`${entry.path}: status ${entry.status} is not a frozen status`);
  if (!fs.existsSync(abs)) { fail(`${entry.path}: missing`); continue; }
  const actual = sha(abs);
  if (actual !== entry.sha256) fail(`${entry.path}: sha256 ${actual.slice(0, 16)}… != manifest ${entry.sha256.slice(0, 16)}… (drifted from the frozen capture)`);
  if (fs.statSync(abs).size !== entry.size) fail(`${entry.path}: size ${fs.statSync(abs).size} != manifest ${entry.size}`);
}

// 2. frozen 樹裡不能有清單外的檔（不准偷偷擴大成整包 P5）。lecture symlink 不往下走。
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    const st = fs.lstatSync(abs);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) walk(abs);
    else if (!listed.has(abs) && path.basename(abs) !== 'README.md') fail(`${path.relative(repo, abs)}: not listed in migration/frozen-inputs.json`);
  }
};
walk(frozenRoot);

// 3. 三個 symlink 指向約定位置，而且解析後仍在 repo 內。
const realRepo = fs.realpathSync(repo);
for (const [link, target] of Object.entries(manifest.layout.symlinks)) {
  const abs = path.join(repo, link);
  let actual = null;
  try { actual = fs.readlinkSync(abs); } catch { fail(`${link}: not a symlink`); continue; }
  if (actual !== target) fail(`${link}: points to ${actual}, expected ${target}`);
  const resolved = fs.realpathSync(abs);
  if (!resolved.startsWith(realRepo + path.sep)) fail(`${link}: resolves outside the repo (${resolved})`);
}

// 4. P5 模組推 root 的兩種寫法都必須停在 frozenRoot，不得走到外層工作區。
const realFrozen = fs.realpathSync(frozenRoot);
for (const entry of manifest.files.filter((e) => e.path.endsWith('.mjs'))) {
  let dir = path.dirname(fs.realpathSync(path.join(repo, entry.path)));
  let found = null;
  while (path.dirname(dir) !== dir) {
    if (fs.existsSync(path.join(dir, 'docs/self-media'))) { found = dir; break; }
    dir = path.dirname(dir);
  }
  if (found !== realFrozen) fail(`${entry.path}: findRepo-style walk stops at ${found}, expected ${realFrozen}`);
}
const coverageView = manifest.files.find((e) => e.path.endsWith('pipeline/research-coverage-view.mjs'));
if (coverageView) {
  const sevenUp = path.resolve(path.dirname(fs.realpathSync(path.join(repo, coverageView.path))), '../../../../../../..');
  if (sevenUp !== realFrozen) fail(`research-coverage-view.mjs root resolves to ${sevenUp}, expected ${realFrozen}`);
}

const result = {result: failures.length ? 'FAIL' : 'PASS', files: manifest.files.length, sourceHead: manifest.sourceHead, failures};
console.log(JSON.stringify(result, null, 1));
process.exit(failures.length ? 1 : 0);
