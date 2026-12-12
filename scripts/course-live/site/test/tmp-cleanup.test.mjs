// 12/12 t8：makeRoots 的暫存根沒刪，一小時吃掉內碟約 2 GiB。這裡確認程序結束時會刪乾淨（含唯讀檔），KEEP_TEST_TMP=1 才保留。
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {tempBase} from './helpers.mjs';

const HELPERS = pathToFileURL(path.join(import.meta.dirname, 'helpers.mjs')).href;
const CHILD = `
import fs from 'node:fs'; import path from 'node:path';
const {makeRoots, tempBase} = await import(${JSON.stringify(HELPERS)});
const roots = await makeRoots();
const locked = path.join(roots.base, 'map-approved'); fs.mkdirSync(locked);
fs.writeFileSync(path.join(locked, 'a.json'), '{}'); fs.chmodSync(path.join(locked, 'a.json'), 0o444); fs.chmodSync(locked, 0o555);
const other = tempBase('jc121-other-');
const early = await makeRoots(); early.cleanup();
console.log(JSON.stringify({roots: roots.base, other, early: early.base, earlyGone: !fs.existsSync(early.base)}));
`;

function run(env) {
  const tmp = tempBase('jc121-tmpcheck-');
  const out = spawnSync(process.execPath, ['--input-type=module', '-e', CHILD], {encoding: 'utf8', env: {...process.env, TMPDIR: tmp, ...env}});
  assert.equal(out.status, 0, out.stderr);
  const got = JSON.parse(out.stdout.trim().split('\n').pop());
  for (const dir of [got.roots, got.other, got.early]) assert.ok(dir.startsWith(fs.realpathSync(tmp) + path.sep), dir);
  return {tmp, got, left: fs.readdirSync(tmp)};
}

test('makeRoots／tempBase 的暫存根在程序結束時刪掉，唯讀檔也刪得掉', () => {
  const {got, left} = run({KEEP_TEST_TMP: ''});
  assert.equal(got.earlyGone, true, 'cleanup() 當場刪');
  assert.deepEqual(left, []);
});

test('KEEP_TEST_TMP=1 保留現場', () => {
  const {got, left} = run({KEEP_TEST_TMP: '1'});
  assert.equal(got.earlyGone, true, '明確 cleanup() 不受 KEEP 影響');
  assert.deepEqual(left.sort(), [path.basename(got.other), path.basename(got.roots)].sort());
});
