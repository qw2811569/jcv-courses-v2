#!/usr/bin/env node
// JC-120 受管包裝：只由 builder.py 在 materials-920（公開目標）的 sandbox 內呼叫。
// 暫存區裡的 課堂主稿.json、assets/pen-game-resources.json 已由 builder.py 剔除講者／主持欄位（學員版）。
//   - public-hooks.mjs 讓 sync-current-prep-game.mjs 成為空模組：不重產主持資源或私人教案，私欄不會被寫回。
//   - build-course-materials.mjs 的 private.html 寫入一律丟棄（內容也只來自學員版資料）。
// 產生器本身（repo 既有、受信安裝版）不改。
//   node materials-public.mjs <sandbox 課程目錄> <輸出目錄>
import fs from 'node:fs';
import path from 'node:path';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';

const [course, out] = process.argv.slice(2).map((p) => p && path.resolve(p));
if (!course || !out) { console.error('usage: materials-public.mjs <course> <out>'); process.exit(64); }
register(pathToFileURL(path.join(path.dirname(new URL(import.meta.url).pathname), 'public-hooks.mjs')).href);
const privatePage = path.join(out, 'private.html');
const lessonPlan = path.join(course, '一支筆市場遊戲-15分鐘教案.md');
const same = (p, target) => typeof p === 'string' && path.resolve(p) === target;
const {writeFileSync, existsSync} = fs;
fs.writeFileSync = function (p, data, ...rest) {
  if (same(p, privatePage) || same(p, lessonPlan)) return;
  return writeFileSync.call(this, p, data, ...rest);
};
process.argv = [process.argv[0], path.join(course, 'build-course-materials.mjs'), '--require-figures', '--out', out];
await import(pathToFileURL(path.join(course, 'build-course-materials.mjs')).href);
if (existsSync(privatePage) || existsSync(lessonPlan)) { console.error('private output reached disk'); process.exit(3); }
console.log(JSON.stringify({ok: true, private_page_written: false, story_game_rebuilt: false}));
