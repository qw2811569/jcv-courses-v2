// 已知紅燈基準（JC-108）：讓 run-all 分得出「本來就紅」和「新壞的」。
//
// run-all 的 49 步固定有一批紅燈（原因分類在 migration/claude-p4-result.md §4），
// 維護的人每次看到同一串紅，分不出有沒有新壞，這套檢查就等於失效。這裡不修舊內容，
// 而是把每個已知紅燈的「錯誤指紋」記下來：同一步、同樣的錯誤才算已知紅；
// 沒記過的紅是新紅；記過但指紋變了也算失敗（同一支 gate 換了一種壞法）。
//
// 純函式、不碰檔案系統以外的東西，讓測試用合成步驟結果就能蓋滿四種情況。
import crypto from 'node:crypto';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

export const BASELINE_VERSION = 1;
export const BASELINE_CATEGORIES = ['source', 'env'];

const ANSI = /\u001b\[[0-9;]*m/g;

// 指紋要跨機器、跨 worktree、跨 node 次版本穩定，所以只留「錯誤說了什麼」：
// 去掉 repo 絕對路徑（含 file:// URL 的編碼寫法）、stack frame、Node 版本行，
// 以及 uncaught exception 開頭那段「檔案:行號＋原始碼片段＋^」（改 gate 原始碼排版
// 就會動，卻不代表錯誤變了）。數字、中文訊息原樣保留：它們才是「壞法」本身。
export function normalizeOutput(text, root) {
  let out = String(text ?? '').replace(ANSI, '');
  const forms = new Set();
  if (root) {
    forms.add(root);
    forms.add(pathToFileURL(root).href);
    forms.add(encodeURI(root));
  }
  // 長的先換，避免短前綴把長形式切碎。
  for (const form of [...forms].sort((a, b) => b.length - a.length)) out = out.split(form).join('<ROOT>');
  const kept = [];
  let skippingExcerpt = false;
  for (const raw of out.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (skippingExcerpt) {
      if (line === '') skippingExcerpt = false;
      continue;
    }
    if (/^(file:\/\/|node:)\S*:\d+$/.test(line) || /^<ROOT>\S*:\d+$/.test(line)) {
      skippingExcerpt = true;
      continue;
    }
    if (line === '') continue;
    if (/^\s+at\s/.test(line)) continue;
    if (/^Node\.js v\d/.test(line)) continue;
    kept.push(line);
  }
  return kept.join('\n');
}

export function fingerprint({status, stdout, stderr}, root) {
  const body = `status=${status}\n--stderr--\n${normalizeOutput(stderr, root)}\n--stdout--\n${normalizeOutput(stdout, root)}\n`;
  return {sha256: crypto.createHash('sha256').update(body).digest('hex'), normalized: body};
}

// --baseline <檔> 或 --baseline=<檔>；沒給值是用法錯誤，不是「沒開」。
export function parseBaselineArg(argv) {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--baseline') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error('--baseline 需要一個基準檔路徑');
      return value;
    }
    if (a.startsWith('--baseline=')) {
      const value = a.slice('--baseline='.length);
      if (!value) throw new Error('--baseline= 後面是空的');
      return value;
    }
  }
  return null;
}

// 讀不到、壞掉、有重複或指到不存在的步驟，一律丟錯（fail closed）：
// 基準檔本身壞了還放行，等於整套分辨機制是假的。
export function validateBaseline(data, knownScripts) {
  const fail = (m) => { throw new Error(`已知紅燈基準無效：${m}`); };
  if (!data || typeof data !== 'object') fail('不是 JSON 物件');
  if (data.version !== BASELINE_VERSION) fail(`version 應為 ${BASELINE_VERSION}`);
  if (!Array.isArray(data.entries)) fail('缺少 entries 陣列');
  const seen = new Set();
  for (const [i, e] of data.entries.entries()) {
    const at = `entries[${i}]`;
    if (!e || typeof e !== 'object') fail(`${at} 不是物件`);
    if (typeof e.script !== 'string' || !e.script) fail(`${at}.script 缺少`);
    if (knownScripts && !knownScripts.has(e.script)) fail(`${at}.script「${e.script}」不是 run-all 的任何一步`);
    if (seen.has(e.script)) fail(`「${e.script}」重複`);
    seen.add(e.script);
    if (!BASELINE_CATEGORIES.includes(e.category)) fail(`${at}.category 只能是 ${BASELINE_CATEGORIES.join('／')}`);
    if (typeof e.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(e.sha256)) fail(`${at}.sha256 要是 64 位小寫十六進位`);
    if (typeof e.needle !== 'string' || !e.needle) fail(`${at}.needle 缺少`);
    if (typeof e.reason !== 'string' || !e.reason) fail(`${at}.reason 缺少`);
    if (typeof e.ref !== 'string' || !e.ref) fail(`${at}.ref 缺少`);
  }
  return data;
}

export function loadBaseline(file, knownScripts) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`讀不到已知紅燈基準 ${file}：${error.message}`);
  }
  return validateBaseline(data, knownScripts);
}

// results: [{script, ok, status, stdout, stderr}]；沒跑到的基準項（例如沒開 --strict-owner）
// 既不算變綠也不算紅，單純略過。
export function evaluateBaseline(results, baseline, root) {
  const byScript = new Map(baseline.entries.map((e) => [e.script, e]));
  const knownRed = [];
  const newRed = [];
  const changed = [];
  const nowGreen = [];
  for (const r of results) {
    const entry = byScript.get(r.script);
    if (r.ok) {
      if (entry) nowGreen.push({script: r.script, category: entry.category, reason: entry.reason});
      continue;
    }
    const fp = fingerprint(r, root);
    if (!entry) {
      newRed.push({script: r.script, sha256: fp.sha256});
    } else if (entry.sha256 === fp.sha256) {
      knownRed.push({script: r.script, category: entry.category});
    } else {
      changed.push({
        script: r.script,
        category: entry.category,
        expectedSha256: entry.sha256,
        actualSha256: fp.sha256,
        needleFound: fp.normalized.includes(entry.needle),
      });
    }
  }
  return {knownRed, newRed, changed, nowGreen, exitCode: newRed.length > 0 || changed.length > 0 ? 1 : 0};
}

export function formatReport(ev) {
  const lines = [];
  lines.push('===== 已知紅燈基準 =====');
  lines.push(`已知紅 ${ev.knownRed.length}、新紅 ${ev.newRed.length}、已知紅特徵變了 ${ev.changed.length}、已知紅變綠 ${ev.nowGreen.length}`);
  for (const n of ev.newRed) lines.push(`NEW      ${n.script}  新紅（基準裡沒有這一步）sha256=${n.sha256}`);
  for (const c of ev.changed) {
    lines.push(`CHANGED  ${c.script}  已知紅但錯誤特徵變了（${c.needleFound ? '原本的關鍵句還在，細節不同' : '原本的關鍵句不見了'}）`);
    lines.push(`         基準 sha256=${c.expectedSha256}`);
    lines.push(`         現在 sha256=${c.actualSha256}`);
  }
  for (const g of ev.nowGreen) lines.push(`GREEN    ${g.script}  已知紅變綠（${g.category}）：請把這一項從基準檔移除；不算失敗`);
  if (ev.exitCode) lines.push('結果：有新壞的（新紅或已知紅特徵變了），exit 1。確認是刻意改動後，再更新基準。');
  else lines.push('結果：沒有新壞的，只剩已知紅燈，exit 0。');
  return lines.join('\n');
}
