// run-all 的「已知紅燈基準」測試（JC-108）。用合成步驟結果測四種情況，不跑真的 49 步：
//   新紅 → exit 1；只有已知紅 → exit 0；已知紅特徵變了 → exit 1；已知紅變綠 → 列出且 exit 0。
// 另測指紋正規化、基準檔驗證、--baseline 參數，以及 repo 裡提交的基準檔本身有效。
//
//   node --test lecture/新手投資講座/run-all-baseline.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {STEPS} from './run-all-checks.mjs';
import {REPO_ROOT} from './lib/repo-root.mjs';
import {
  evaluateBaseline, fingerprint, formatReport, loadBaseline, normalizeOutput, parseBaselineArg, validateBaseline,
} from './lib/known-red-baseline.mjs';

const C = path.dirname(fileURLToPath(import.meta.url));
const ROOT = '/work/jcv-courses';
const BASELINE_FILE = path.join(C, 'checks', 'known-red-baseline.json');

const red = (script, stderr, extra = {}) => ({script, ok: false, status: 1, stdout: '', stderr, ...extra});
const green = (script) => ({script, ok: true, status: 0, stdout: 'ok', stderr: ''});
const entryFor = (result, needle, category = 'source') => ({
  script: result.script, category, sha256: fingerprint(result, ROOT).sha256, needle, reason: '合成', ref: 'migration/claude-p4-result.md §4',
});
const baselineOf = (...entries) => ({version: 1, entries});

const A = red('check-a.mjs', 'Error: 私人備課 缺少 順位判準\n    at foo (file:///x.mjs:1:1)');
const B = red('check-b.mjs', "AssertionError: No module named 'pypdf'");
const entryA = entryFor(A, '缺少 順位判準');
const entryB = entryFor(B, 'pypdf', 'env');

test('只有已知紅：已知紅 2、新紅 0，exit 0', () => {
  const ev = evaluateBaseline([A, B, green('check-c.mjs')], baselineOf(entryA, entryB), ROOT);
  assert.equal(ev.knownRed.length, 2);
  assert.equal(ev.newRed.length, 0);
  assert.equal(ev.changed.length, 0);
  assert.equal(ev.nowGreen.length, 0);
  assert.equal(ev.exitCode, 0);
  assert.match(formatReport(ev), /已知紅 2、新紅 0、已知紅特徵變了 0、已知紅變綠 0/);
});

test('新紅：基準裡沒有的步驟變紅，exit 1 並列出該步與指紋', () => {
  const fresh = red('check-new.mjs', 'Error: 新壞掉');
  const ev = evaluateBaseline([A, B, fresh], baselineOf(entryA, entryB), ROOT);
  assert.equal(ev.knownRed.length, 2);
  assert.deepEqual(ev.newRed.map((x) => x.script), ['check-new.mjs']);
  assert.equal(ev.exitCode, 1);
  const report = formatReport(ev);
  assert.match(report, /已知紅 2、新紅 1/);
  assert.match(report, /NEW\s+check-new\.mjs/);
});

test('已知紅的錯誤特徵變了：exit 1，並說明關鍵句還在或不見了', () => {
  const sameNeedle = red('check-a.mjs', 'Error: 私人備課 缺少 順位判準\n另外多一行新的錯');
  const evSame = evaluateBaseline([sameNeedle, B], baselineOf(entryA, entryB), ROOT);
  assert.equal(evSame.exitCode, 1);
  assert.equal(evSame.knownRed.length, 1);
  assert.equal(evSame.newRed.length, 0);
  assert.equal(evSame.changed[0].script, 'check-a.mjs');
  assert.equal(evSame.changed[0].needleFound, true);
  assert.match(formatReport(evSame), /CHANGED\s+check-a\.mjs.*關鍵句還在/);

  const otherReason = red('check-a.mjs', 'TypeError: 完全不同的壞法');
  const evOther = evaluateBaseline([otherReason, B], baselineOf(entryA, entryB), ROOT);
  assert.equal(evOther.exitCode, 1);
  assert.equal(evOther.changed[0].needleFound, false);
  assert.match(formatReport(evOther), /關鍵句不見了/);

  // 退出碼不同也算特徵變了（同樣訊息但從 exit 1 變成被 signal 殺掉）。
  const killed = red('check-a.mjs', A.stderr, {status: null});
  assert.equal(evaluateBaseline([killed], baselineOf(entryA), ROOT).exitCode, 1);
});

test('已知紅變綠：列出提醒更新基準，但不算失敗（exit 0）', () => {
  const ev = evaluateBaseline([green('check-a.mjs'), B], baselineOf(entryA, entryB), ROOT);
  assert.deepEqual(ev.nowGreen.map((x) => x.script), ['check-a.mjs']);
  assert.equal(ev.knownRed.length, 1);
  assert.equal(ev.exitCode, 0);
  const report = formatReport(ev);
  assert.match(report, /已知紅 1、新紅 0、已知紅特徵變了 0、已知紅變綠 1/);
  assert.match(report, /GREEN\s+check-a\.mjs.*從基準檔移除/);
});

test('混合：變綠不會掩蓋新紅', () => {
  const ev = evaluateBaseline([green('check-a.mjs'), B, red('check-new.mjs', 'boom')], baselineOf(entryA, entryB), ROOT);
  assert.equal(ev.nowGreen.length, 1);
  assert.equal(ev.newRed.length, 1);
  assert.equal(ev.exitCode, 1);
});

test('沒跑到的基準項（例如沒開 --strict-owner）略過，不算變綠也不算紅', () => {
  const ev = evaluateBaseline([B], baselineOf(entryA, entryB), ROOT);
  assert.equal(ev.nowGreen.length, 0);
  assert.equal(ev.exitCode, 0);
});

test('指紋正規化：換 repo 路徑、行號、stack frame、Node 版本不影響；訊息內容不同就不同', () => {
  const make = (root, line, node) => red('check-x.mjs', [
    `file://${root}/lecture/check-x.mjs:${line}`,
    '  throw new Error(`x`);',
    '        ^',
    '',
    `Error: 缺檔 ${root}/.tmp/a.json 實際 5 張`,
    `    at file://${root}/lecture/check-x.mjs:${line}:9`,
    '    at async run (node:internal/x:1:1)',
    '',
    `Node.js v${node}`,
  ].join('\n'));
  const a = fingerprint(make('/home/u/worktrees/t1', 114, '24.13.1'), '/home/u/worktrees/t1');
  const b = fingerprint(make('/other/place/jcv-courses', 120, '24.14.0'), '/other/place/jcv-courses');
  assert.equal(a.sha256, b.sha256);
  assert.match(a.normalized, /缺檔 <ROOT>\/\.tmp\/a\.json 實際 5 張/);
  assert.doesNotMatch(a.normalized, /Node\.js v|\bat \w|\^/);
  const different = make('/home/u/worktrees/t1', 114, '24.13.1');
  different.stderr = different.stderr.replace('實際 5 張', '實際 6 張');
  assert.notEqual(fingerprint(different, '/home/u/worktrees/t1').sha256, a.sha256);
  // file:// URL 形式（中文路徑會被編碼）也要換掉。
  const url = normalizeOutput('see file:///home/u/%E6%96%B0/x.mjs here', '/home/u/新');
  assert.match(url, /<ROOT>/);
});

test('基準檔驗證：壞檔、重複、不存在的步驟、壞 sha 都丟錯（fail closed）', () => {
  const known = new Set(['check-a.mjs', 'check-b.mjs']);
  assert.doesNotThrow(() => validateBaseline(baselineOf(entryA, entryB), known));
  assert.throws(() => validateBaseline(null, known), /不是 JSON 物件/);
  assert.throws(() => validateBaseline({version: 2, entries: []}, known), /version/);
  assert.throws(() => validateBaseline({version: 1}, known), /entries/);
  assert.throws(() => validateBaseline(baselineOf(entryA, entryA), known), /重複/);
  assert.throws(() => validateBaseline(baselineOf({...entryA, script: 'check-typo.mjs'}), known), /不是 run-all 的任何一步/);
  assert.throws(() => validateBaseline(baselineOf({...entryA, sha256: 'abc'}), known), /sha256/);
  assert.throws(() => validateBaseline(baselineOf({...entryA, category: 'other'}), known), /category/);
  assert.throws(() => validateBaseline(baselineOf({...entryA, needle: ''}), known), /needle/);
  assert.throws(() => validateBaseline(baselineOf({...entryA, reason: ''}), known), /reason/);
  assert.throws(() => validateBaseline(baselineOf({...entryA, ref: ''}), known), /ref/);
  assert.throws(() => loadBaseline('/nonexistent/baseline.json', known), /讀不到已知紅燈基準/);
});

test('--baseline 參數：兩種寫法、沒給值是錯、沒給就是 null（預設行為不變）', () => {
  assert.equal(parseBaselineArg([]), null);
  assert.equal(parseBaselineArg(['--strict-owner']), null);
  assert.equal(parseBaselineArg(['--baseline', 'x.json']), 'x.json');
  assert.equal(parseBaselineArg(['--strict-owner', '--baseline=y.json']), 'y.json');
  assert.throws(() => parseBaselineArg(['--baseline']), /需要/);
  assert.throws(() => parseBaselineArg(['--baseline', '--strict-owner']), /需要/);
  assert.throws(() => parseBaselineArg(['--baseline=']), /空的/);
});

test('repo 裡提交的基準檔有效：每一項都對得到 run-all 的步驟', () => {
  const baseline = loadBaseline(BASELINE_FILE, new Set([...STEPS.map((s) => s[0]), 'check-owner-requirements.mjs']));
  assert.ok(baseline.entries.length > 0);
});

test('CLI：基準檔讀不到或無效時在跑任何一步之前就 exit 2；--list 不受影響', () => {
  const run = (...args) => spawnSync(process.execPath, [path.join(C, 'run-all-checks.mjs'), ...args], {cwd: REPO_ROOT, encoding: 'utf8'});
  const missing = run('--baseline', '/nonexistent/known-red.json');
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /讀不到已知紅燈基準/);
  assert.doesNotMatch(missing.stdout, /^(PASS|FAIL)\s/m);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'known-red-'));
  try {
    const bad = path.join(dir, 'bad.json');
    fs.writeFileSync(bad, JSON.stringify(baselineOf({...entryA, script: 'check-typo.mjs'})));
    const invalid = run(`--baseline=${bad}`);
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /不是 run-all 的任何一步/);
    assert.doesNotMatch(invalid.stdout, /^(PASS|FAIL)\s/m);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }

  const listed = run('--list', '--baseline', '/nonexistent/known-red.json');
  assert.equal(listed.status, 0);
  assert.equal((listed.stdout.match(/^STEP\s/gm) || []).length, STEPS.length);
});
