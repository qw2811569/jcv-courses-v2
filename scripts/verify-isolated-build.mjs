#!/usr/bin/env node
// 把教材完整 build 到隔離 outdir（不覆寫 分享教材/ 與私人備課頁），再用現有產物當 consumer 對帳：
//   - build-course-materials.mjs 自己的 gate（--require-figures、圖片來源白名單、公開頁不得含私人段落）
//   - outdir/source-manifest.json 宣告的 hash = outdir 實際 bytes；兩個研究輸入 hash = frozen manifest
//   - after-class.html 必須跟已出貨的 分享教材/after-class.html 同 bytes（run-all 第 1 步就是重建它）
//   - 遊戲投影／控制台副本 = game-live 原檔
//   - classroom.html、private.html 只回報是否與出貨版相同：出貨版依 run-all 第 1 步說明是凍結的，不據此判紅
// 用法：node scripts/verify-isolated-build.mjs [--out DIR] [--compare REFERENCE_DIR]
//   --compare：逐檔 byte 比對另一個 outdir（例如原 layout baseline 的 build），證明搬遷沒改產物。
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const course = path.join(repo, 'lecture/新手投資講座');
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? path.resolve(args[args.indexOf(name) + 1]) : null);
const out = opt('--out') || path.join(repo, '.tmp/build/materials');
const compare = opt('--compare');
// This verifier removes its output before rebuilding. Limit that mutation to
// its own scratch subtree so --out cannot remove a checkout or course source.
const buildRoot = path.join(repo, '.tmp/build');
if (!out.startsWith(buildRoot + path.sep)) {
  throw new Error('--out must be a child directory of this repo .tmp/build');
}
let ancestor = path.dirname(out);
while (ancestor !== repo) {
  if (fs.existsSync(ancestor) && fs.lstatSync(ancestor).isSymbolicLink()) {
    throw new Error('--out ancestor must not be a symlink');
  }
  ancestor = path.dirname(ancestor);
}
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const failures = [];
const info = {};

fs.rmSync(out, {recursive: true, force: true});
fs.mkdirSync(out, {recursive: true});
execFileSync(process.execPath, [path.join(course, 'build-course-materials.mjs'), '--require-figures', '--out', out], {cwd: repo, stdio: ['ignore', 'ignore', 'inherit']});

const expected = ['private.html', 'classroom.html', 'after-class.html', 'pen-market-game.html', 'pen-game-control.html', 'source-manifest.json'];
for (const name of expected) if (!fs.existsSync(path.join(out, name))) failures.push(`${name}: not produced`);

if (!failures.length) {
  const manifest = JSON.parse(fs.readFileSync(path.join(out, 'source-manifest.json'), 'utf8'));
  for (const [name, {sha256}] of Object.entries(manifest.files)) {
    if (sha(path.join(out, name)) !== sha256) failures.push(`source-manifest.json: ${name} hash does not match the built file`);
  }
  if ((manifest.pending_figures || []).length) failures.push(`pending figures: ${manifest.pending_figures.length}`);
  const frozen = JSON.parse(fs.readFileSync(path.join(repo, 'migration/frozen-inputs.json'), 'utf8'));
  const byConsumer = new Map(frozen.files.map((e) => [e.consumerPath, e]));
  for (const key of ['score_input_source', 'reprice_input_source']) {
    const rel = path.relative(path.join(repo), path.resolve(course, manifest[key].path)).split(path.sep).join('/');
    const entry = byConsumer.get(rel);
    if (!entry) failures.push(`${key}: ${rel} is not a frozen input`);
    else if (entry.sha256 !== manifest[key].sha256) failures.push(`${key}: built from ${manifest[key].sha256.slice(0, 16)}…, frozen capture is ${entry.sha256.slice(0, 16)}…`);
  }
  if (sha(path.join(out, 'after-class.html')) !== sha(path.join(course, '分享教材/after-class.html'))) failures.push('after-class.html differs from shipped 分享教材/after-class.html');
  if (sha(path.join(out, 'pen-market-game.html')) !== sha(path.join(course, 'game-live/projection.html'))) failures.push('pen-market-game.html is not game-live/projection.html');
  if (sha(path.join(out, 'pen-game-control.html')) !== sha(path.join(course, 'game-live/controller.html'))) failures.push('pen-game-control.html is not game-live/controller.html');
  info.classroom_equals_shipped = sha(path.join(out, 'classroom.html')) === sha(path.join(course, '分享教材/classroom.html'));
  info.private_equals_shipped = sha(path.join(out, 'private.html')) === sha(path.join(course, '奎叔完整備課-2026-09-15.html'));
  info.outputs = Object.fromEntries(expected.map((name) => [name, {sha256: sha(path.join(out, name)), bytes: fs.statSync(path.join(out, name)).size}]));
}

if (compare) {
  const names = new Set([...fs.readdirSync(out), ...fs.readdirSync(compare)]);
  info.compare = {reference: compare, identical: [], different: []};
  for (const name of [...names].sort()) {
    const a = path.join(out, name);
    const b = path.join(compare, name);
    const same = fs.existsSync(a) && fs.existsSync(b) && sha(a) === sha(b);
    info.compare[same ? 'identical' : 'different'].push(name);
  }
  if (info.compare.different.length) failures.push(`differs from reference build: ${info.compare.different.join(', ')}`);
}

console.log(JSON.stringify({result: failures.length ? 'FAIL' : 'PASS', out: path.relative(repo, out) || out, failures, ...info}, null, 1));
process.exit(failures.length ? 1 : 0);
