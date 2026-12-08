#!/usr/bin/env node
// 課程地圖離線收件檢查（JC-123）。只讀一個收件目錄，把比對結果印到 stdout；
// 不寫檔、不連網、不產生 QR、不發布，也不改 site-install 的 mapRoot。
// 結果只代表「離線比對是否相符」，實際核准由相應 owner 回原處查證。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..', '..');
export const SITE_CONFIG_PATH = path.join(REPO_ROOT, 'scripts', 'course-live', 'site', 'site-config.json');
export const BASELINE_PATH = path.join(HERE, 'baseline.json');
export const MANIFEST_NAME = 'intake-manifest.json';
export const MANIFEST_SCHEMA = 'p4.course-map-intake/v1';
export const APPROVAL_SCHEMA = 'p4.course-map-site-approval/v1';
export const RECEIPT_SCHEMA = 'p4.course-map-intake-receipt/v1';
export const MODES = ['classroom', 'site'];
// 正式 runtime 根；收件目錄不得落在這裡（工具也不會寫入任何地方）。
export const PROTECTED_ROOTS = ['/Volumes/JCV-Projects/runtime'];

const EXIT = {MATCH: 0, RETURN: 1, MATCH_PENDING: 3};
const MEANING = {
  MATCH: '離線比對相符：檔案、雜湊與欄位對得上。這不是核准或簽收；仍須由 ownerChecks 列的 owner 回原處查證。',
  MATCH_PENDING: '已讀到的部分沒有矛盾，但缺欄位、證據、獨立確認或批准收據（見 pending）。補齊前不得當交付或上線依據。',
  RETURN: '資料矛盾、不合格或用錯模式，依 reasons 修正後重交。',
};
const SHA = /^[0-9a-f]{64}$/;
const COMMIT = /^[0-9a-f]{40}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SELF_CLAIM_KEYS = ['approved', 'approval_status', 'status', 'ownerRuling', 'authorized', 'signedOff'];
const MODE_ONLY_FIELDS = {
  classroom: ['editionDate', 'courseDate', 'dataCutoff', 'research', 'sourcePackage', 'regenReceipt', 'regenBinding'],
  site: ['snapshot', 'approval'],
};
const O_NOFOLLOW = fs.constants.O_NOFOLLOW ?? 0;

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
const isText = v => typeof v === 'string' && v.trim() !== '';

function inside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export class UsageError extends Error {}

// 收件目錄只能是一般目錄，且不在正式 runtime 或 repo 內（repo 只允許 .tmp/）。
export function assertPackageDir(dir, {protectedRoots = PROTECTED_ROOTS, repoRoot = REPO_ROOT} = {}) {
  let st;
  try { st = fs.lstatSync(dir); } catch { throw new UsageError(`收件目錄不存在：${dir}`); }
  if (st.isSymbolicLink()) throw new UsageError(`收件目錄本身不可是符號連結：${dir}`);
  if (!st.isDirectory()) throw new UsageError(`不是目錄：${dir}`);
  const real = fs.realpathSync(dir);
  for (const root of protectedRoots) {
    let rootReal = root;
    try { rootReal = fs.realpathSync(root); } catch { /* 不存在就照字面比 */ }
    if (inside(real, rootReal)) throw new UsageError(`拒絕讀正式路徑：${dir}`);
  }
  const repoReal = fs.realpathSync(repoRoot);
  if (inside(real, repoReal) && !inside(real, path.join(repoReal, '.tmp'))) {
    throw new UsageError(`收件目錄不可在 repo 內（只允許 .tmp/）：${dir}`);
  }
  return real;
}

// 盤點只用 readdir 的型別，不跟隨連結、不開任何檔。
function inventory(root) {
  const files = [];
  const bad = [];
  const visit = rel => {
    for (const ent of fs.readdirSync(path.join(root, rel), {withFileTypes: true})) {
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) visit(r);
      else if (ent.isFile()) files.push(r);
      else bad.push(r); // 符號連結、FIFO、socket、裝置檔
    }
  };
  visit('');
  return {files: files.sort(), bad: bad.sort()};
}

// 只開盤點過的包內一般檔；開檔用 O_NOFOLLOW，開了再 fstat 確認仍是一般檔。
function makeReader(root, regular, onRead) {
  return rel => {
    if (!regular.has(rel)) throw new Error(`not an inventoried regular file: ${rel}`);
    const full = path.join(root, rel);
    if (!inside(full, root)) throw new Error(`escape: ${rel}`);
    onRead?.(rel);
    const fd = fs.openSync(full, fs.constants.O_RDONLY | O_NOFOLLOW);
    try {
      if (!fs.fstatSync(fd).isFile()) throw new Error(`not a regular file: ${rel}`);
      return fs.readFileSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  };
}

function safeRel(p) {
  return isText(p) && !p.startsWith('/') && !p.includes('\\') && !p.split('/').some(s => s === '' || s === '.' || s === '..');
}

function loadJsonFile(file) {
  const bytes = fs.readFileSync(file);
  return {bytes, sha256: sha256(bytes), json: JSON.parse(bytes.toString('utf8'))};
}

// RFC 6901 JSON Pointer；回傳 {found, value}，格式不合拋錯。
function pointer(doc, ptr) {
  if (typeof ptr !== 'string' || (ptr !== '' && !ptr.startsWith('/'))) throw new Error('bad pointer');
  let cur = doc;
  for (const raw of ptr === '' ? [] : ptr.slice(1).split('/')) {
    const key = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(cur) ? !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= cur.length : !isObj(cur) || !Object.hasOwn(cur, key)) return {found: false};
    cur = cur[Array.isArray(cur) ? Number(key) : key];
  }
  return {found: true, value: cur};
}

// site-config.json 的 map.files：路由 → mapRoot 下相對檔名。收件看的是去重後的檔名集合。
export function siteAllowlist(siteConfig) {
  if (!isObj(siteConfig?.map) || !isObj(siteConfig.map.files) || !isText(siteConfig.map.realm)) {
    throw new UsageError('site-config.json 缺 map.realm 或 map.files');
  }
  return [...new Set(Object.values(siteConfig.map.files))].sort();
}

// 地圖頁檔名接受的日期寫法（封閉清單）：YYYY-MM-DD、YYYYMMDD、MMDD。
export function dateTokens(date) {
  const [y, m, d] = date.split('-');
  return [`${y}-${m}-${d}`, `${y}${m}${d}`, `${m}${d}`];
}

// 檔名日期判定：先找完整日期（YYYY-MM-DD 或獨立 8 位數字），有就逐一核完整年月日，
// 全部等於出檔日才算；沒有完整日期時，才接受獨立 4 位數字等於 MMDD。
// 完整日期的末四碼不會被當成獨立的 MMDD。
export function fileNameDateOk(name, date) {
  const [iso, ymd, md] = dateTokens(date);
  const full = [];
  const rest = name.replace(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g, hit => { full.push(hit); return '-'; });
  const runs = rest.match(/\d+/g) ?? [];
  for (const r of runs) if (r.length === 8) full.push(`${r.slice(0, 4)}-${r.slice(4, 6)}-${r.slice(6)}`);
  if (full.length) return full.every(f => f === iso);
  return runs.some(r => r === md) && !runs.includes(ymd);
}

// 重產收據的資料截止值對 baseline 的 dataCutoffAt（台北收盤時點）。
// 回傳 match／contradiction／unverified：明寫盤中或別日＝矛盾；等值時點（可換時區）＝相符；
// 只有日期、沒時區、晚於收盤（可能是取件時間）或格式看不懂＝待核。
export function judgeCutoff(value, cutoffAt) {
  const target = Date.parse(cutoffAt);
  const targetDate = cutoffAt.slice(0, 10);
  const offset = cutoffAt.slice(-6); // 例如 +08:00
  if (typeof value !== 'string') return {verdict: 'unverified', why: '不是日期字串'};
  const dateOnly = /^(\d{4}-\d{2}-\d{2})$/.exec(value);
  if (dateOnly) return dateOnly[1] === targetDate ? {verdict: 'unverified', why: '只有日期，不能證明是收盤'} : {verdict: 'contradiction', why: `截止日 ${value} 不是 ${targetDate}`};
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!m) return {verdict: 'unverified', why: '格式看不懂，不能證明是收盤'};
  if (!m[5]) {
    return m[1] === targetDate ? {verdict: 'unverified', why: '時間沒有時區，不能證明是台北收盤'} : {verdict: 'unverified', why: '時間沒有時區，無法換算日期'};
  }
  const at = Date.parse(value);
  if (Number.isNaN(at)) return {verdict: 'unverified', why: '時間無法解析'};
  if (at === target) return {verdict: 'match'};
  const offsetMin = (offset[0] === '-' ? -1 : 1) * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6)));
  const local = new Date(at + offsetMin * 60000).toISOString().slice(0, 10);
  if (local !== targetDate) return {verdict: 'contradiction', why: `截止時點換算台北為 ${local}，不是 ${targetDate}`};
  if (at < target) return {verdict: 'contradiction', why: '截止時點早於收盤（盤中），資料範圍不同'};
  return {verdict: 'unverified', why: '晚於收盤的時點可能是取件時間，不能證明是收盤資料'};
}

export function checkIntake(dir, mode, opts = {}) {
  if (!MODES.includes(mode)) throw new UsageError(`--mode 只能是 ${MODES.join('／')}`);
  const root = assertPackageDir(dir, opts);
  const baselineFile = loadJsonFile(opts.baselinePath ?? BASELINE_PATH);
  const siteFile = loadJsonFile(opts.siteConfigPath ?? SITE_CONFIG_PATH);
  const reasons = [];
  const pending = [];
  const notes = [];
  const fail = (code, detail, where) => reasons.push(where ? {code, path: where, detail} : {code, detail});
  const wait = (code, owner, detail, where) => pending.push(where ? {code, owner, path: where, detail} : {code, owner, detail});

  const receipt = {
    schema: RECEIPT_SCHEMA,
    checker: {version: 2},
    mode,
    result: null,
    meaning: null,
    authorization: '本工具不授權、不核准、不簽收；輸入裡的自稱核准與自填收據一律不當簽收。',
    baseline: {path: path.relative(REPO_ROOT, opts.baselinePath ?? BASELINE_PATH), sha256: baselineFile.sha256},
    siteConfig: null,
    manifestSha256: null,
    files: [],
    reasons,
    pending,
    ownerChecks: [],
    notes,
  };

  const finish = () => {
    const key = x => `${x.code}\u0000${x.path ?? ''}\u0000${x.detail}`;
    reasons.sort((a, b) => key(a).localeCompare(key(b)));
    pending.sort((a, b) => key(a).localeCompare(key(b)));
    receipt.result = reasons.length ? 'RETURN' : pending.length ? 'MATCH_PENDING' : 'MATCH';
    receipt.meaning = MEANING[receipt.result];
    return receipt;
  };

  if (mode === 'site') {
    const allow = siteAllowlist(siteFile.json);
    receipt.siteConfig = {path: path.relative(REPO_ROOT, opts.siteConfigPath ?? SITE_CONFIG_PATH), sha256: siteFile.sha256, mapRealm: siteFile.json.map.realm, allowlist: allow};
  }

  // 先盤點；有任何連結或特殊檔就停，一個檔都不開。
  const tree = inventory(root);
  if (tree.bad.length) {
    for (const s of tree.bad) fail('SYMLINK_OR_SPECIAL', '收件目錄不收符號連結或特殊檔；已停止，未開啟任何收件檔', s);
    return finish();
  }
  const regular = new Set(tree.files);
  const read = makeReader(root, regular, opts.onRead);

  if (!regular.has(MANIFEST_NAME)) { fail('MANIFEST_MISSING', `缺 ${MANIFEST_NAME}`); return finish(); }
  const manBytes = read(MANIFEST_NAME);
  receipt.manifestSha256 = sha256(manBytes);
  let m;
  try { m = JSON.parse(manBytes.toString('utf8')); } catch { fail('MANIFEST_INVALID', '不是合法 JSON', MANIFEST_NAME); return finish(); }
  if (!isObj(m)) { fail('MANIFEST_INVALID', '頂層須為物件', MANIFEST_NAME); return finish(); }
  if (m.schema !== MANIFEST_SCHEMA) fail('MANIFEST_SCHEMA', `schema 須為 ${MANIFEST_SCHEMA}`, MANIFEST_NAME);

  for (const k of SELF_CLAIM_KEYS) if (Object.hasOwn(m, k)) notes.push({code: 'SELF_CLAIM_IGNORED', detail: `manifest 的 ${k} 不採計；核准只看批准收據與 owner 查證`});

  // 兩種用途不可互代：模式要一致，也不可夾帶另一模式的欄位。
  if (m.mode !== mode) { fail('MODE_MISMATCH', `manifest.mode=${JSON.stringify(m.mode)}，指令要求 ${mode}；課堂版與受保護站台版不可互代`); return finish(); }
  const other = MODES.find(x => x !== mode);
  for (const k of MODE_ONLY_FIELDS[other]) if (Object.hasOwn(m, k)) fail('FOREIGN_FIELD', `${k} 屬於 ${other} 模式，不可放進 ${mode} 收件`, MANIFEST_NAME);

  // 提出者與獨立確認者
  const sub = m.submittedBy;
  if (!isObj(sub) || !isText(sub.party) || !isText(sub.actor) || !isText(sub.at)) fail('SUBMITTER_MISSING', 'submittedBy 須有 party、actor、at', MANIFEST_NAME);
  const ind = m.independentCheck;
  const indOwner = mode === 'classroom' ? 'P5 研究端（研究簽收／獨立重算，非提出者）' : 'HA 或指定 owner（回原處查批准來源，非提出者）';
  if (ind == null) wait('INDEPENDENT_CHECK_MISSING', indOwner, '尚無獨立確認紀錄');
  else if (!isObj(ind) || !isText(ind.party) || !isText(ind.actor) || !isText(ind.at) || !isText(ind.ref)) fail('INDEPENDENT_CHECK_INVALID', 'independentCheck 須有 party、actor、at、ref，或填 null', MANIFEST_NAME);
  else if (isObj(sub) && ind.actor === sub.actor) wait('INDEPENDENT_CHECK_NOT_INDEPENDENT', indOwner, '確認者與提出者相同，不算獨立確認');

  // 地圖檔清單
  const listed = new Map();
  if (!Array.isArray(m.files) || m.files.length === 0) {
    fail('NO_MAP_FILES', 'files 須列出至少一個地圖檔');
  } else {
    for (const [i, f] of m.files.entries()) {
      const where = `files/${i}`;
      if (!isObj(f) || !safeRel(f.path)) { fail('BAD_PATH', 'path 須為收件目錄內的相對路徑', where); continue; }
      if (f.path === MANIFEST_NAME) { fail('BAD_PATH', 'manifest 不可列為地圖檔', where); continue; }
      if (listed.has(f.path)) { fail('DUPLICATE_PATH', '同一檔列了兩次', f.path); continue; }
      listed.set(f.path, f);
    }
  }
  if (Object.hasOwn(m, 'sourcePr') && (!Array.isArray(m.files) || m.files.length === 0 || (mode === 'classroom' && m.regenReceipt == null))) {
    fail('PR_MERGE_NOT_DELIVERY', 'PR 合併只代表程式改了，不等於有本月重產的地圖檔與收據');
  }

  // 收據類附件：先確認是包內一般檔，再開、再比雜湊。
  const sideFiles = new Set();
  const bindSide = (ref, field) => {
    if (!isObj(ref) || !safeRel(ref.path) || !SHA.test(ref.sha256 ?? '')) { fail('BAD_REF', `${field} 須為 {path, sha256}`, MANIFEST_NAME); return null; }
    if (ref.path === MANIFEST_NAME || listed.has(ref.path)) { fail('BAD_REF', `${field} 不可指向 manifest 或地圖檔`, ref.path); return null; }
    sideFiles.add(ref.path);
    if (!regular.has(ref.path)) { fail('FILE_MISSING', `${field} 指向的檔不在收件目錄`, ref.path); return null; }
    const bytes = read(ref.path);
    const actual = sha256(bytes);
    if (actual !== ref.sha256) { fail('SHA_MISMATCH', `${field} 雜湊不符：實算 ${actual}`, ref.path); return null; }
    return bytes;
  };

  // 逐檔雜湊
  const actualSha = new Map();
  for (const [p, f] of listed) {
    const row = {path: p, expectedSha256: SHA.test(f.sha256 ?? '') ? f.sha256 : null, actualSha256: null, bytes: null};
    receipt.files.push(row);
    if (!row.expectedSha256) fail('BAD_SHA', 'sha256 須為 64 位小寫十六進位', p);
    if (!regular.has(p)) { fail('FILE_MISSING', '列了但收件目錄沒有', p); continue; }
    const bytes = read(p);
    row.actualSha256 = sha256(bytes);
    row.bytes = bytes.length;
    actualSha.set(p, row.actualSha256);
    if (row.expectedSha256 && row.actualSha256 !== row.expectedSha256) fail('SHA_MISMATCH', `實算 ${row.actualSha256}`, p);
    if (f.bytes != null && f.bytes !== bytes.length) fail('SIZE_MISMATCH', `實際 ${bytes.length} bytes`, p);
  }

  if (mode === 'classroom') checkClassroom();
  else checkSite();

  for (const p of tree.files) {
    if (p !== MANIFEST_NAME && !listed.has(p) && !sideFiles.has(p)) fail('UNLISTED_FILE', '收件目錄有未列入 manifest 的檔', p);
  }
  return finish();

  function checkClassroom() {
    const base = baselineFile.json.classroom;
    const P5 = 'P5 研究端';
    if (m.courseDate !== base.courseDate) fail('COURSE_DATE', `courseDate 須為本次課程 ${base.courseDate}；其他場次不算本月交付`, MANIFEST_NAME);

    // 資料截止（收盤）與出檔日分開：截點由本人裁決，改期要改 baseline；出檔日須在截點後、上課前。
    if (m.dataCutoff == null) wait('MISSING_EVIDENCE', P5, `缺 dataCutoff（應為 ${base.dataCutoff} ${base.dataCutoffBasis}）`, 'dataCutoff');
    else if (m.dataCutoff !== base.dataCutoff) fail('DATA_CUTOFF', `dataCutoff 須為 ${base.dataCutoff}（${base.dataCutoffBasis}）；改期須本人裁決並改 baseline`, MANIFEST_NAME);
    if (!DATE.test(m.editionDate ?? '')) fail('EDITION_DATE', 'editionDate（出檔日）須為 YYYY-MM-DD', MANIFEST_NAME);
    else if (m.editionDate < base.dataCutoff || m.editionDate > base.courseDate) {
      fail('HISTORICAL_EDITION', `出檔日 ${m.editionDate} 不在資料截止 ${base.dataCutoff} 與上課日 ${base.courseDate} 之間；舊版只能當歷史教材`, MANIFEST_NAME);
    }

    // 研究版本
    const r = m.research;
    if (r == null) wait('MISSING_EVIDENCE', P5, '缺 research（P5 研究 repo、40 位 commit、版本）', 'research');
    else if (!isObj(r) || r.repo !== base.researchRepo || !COMMIT.test(r.commit ?? '') || !isText(r.version)) {
      fail('RESEARCH_VERSION', `research 須為 {repo: "${base.researchRepo}", commit: 40 位, version}`, MANIFEST_NAME);
    } else {
      const h = base.historicalResearchCommits.find(x => x.commit === r.commit);
      if (h) fail('HISTORICAL_RESEARCH', `research.commit 是 ${h.note}，不是 12 月研究版本`, MANIFEST_NAME);
    }

    // 來源包：P5 端可回查的位置與雜湊；本工具不讀包外內容，只核格式並與重產收據互對。
    const sp = m.sourcePackage;
    if (sp == null) wait('MISSING_EVIDENCE', P5, '缺 sourcePackage（P5 來源包定位與 SHA256）', 'sourcePackage');
    else if (!isObj(sp) || !isText(sp.locator) || !SHA.test(sp.sha256 ?? '')) fail('BAD_REF', 'sourcePackage 須為 {locator, sha256}', MANIFEST_NAME);

    // 重產收據與綁定
    let regen = null;
    if (m.regenReceipt == null) wait('MISSING_EVIDENCE', P5, '缺當月重產收據 regenReceipt', 'regenReceipt');
    else regen = bindSide(m.regenReceipt, 'regenReceipt');
    if (regen) checkRegenBinding(regen, base);

    // 歷史成品：檔名或內容等於 9/29 凍結版或 9/29 隔離重產版，改名也退回。
    const histName = new Map(base.historicalFiles.map(h => [h.name, h]));
    const histSha = new Map(base.historicalFiles.map(h => [h.sha256, h]));
    let html = 0;
    for (const [p] of listed) {
      const name = path.posix.basename(p);
      if (/\.html?$/i.test(name)) html++;
      if (histName.has(name)) fail('HISTORICAL_FILE', `沿用 ${name} 檔名；12 月須另出新檔（D11），不覆蓋 9/29 版`, p);
      const h = histSha.get(actualSha.get(p));
      if (h) fail('HISTORICAL_FILE', `內容與 ${h.name}（${h.note}）相同，改名也不算本月交付`, p);
      if (DATE.test(m.editionDate ?? '') && /\.html?$/i.test(name) && !fileNameDateOk(name, m.editionDate)) {
        fail('UNDATED_FILE', `地圖頁檔名須帶出檔日（${dateTokens(m.editionDate).join('、')} 其一）；檔名裡的完整日期須逐一等於出檔日`, p);
      }
    }
    if (listed.size && html === 0) fail('NO_MAP_FILES', '課堂版至少要有一個 .html 地圖頁');
    receipt.ownerChecks.push(
      {owner: P5, check: '回 P5 原處確認：重產收據是當月隔離重產的原件，研究 commit、來源包與成品雜湊是同一版；研究簽收由 P5 獨立確認者出具，不以提出者自填收據代替'},
      {owner: 'P4', check: '只把相符的新檔接進課堂教材；不覆蓋 market-observer-929.html，不當對外核准'},
    );
  }

  // regenBinding 指出重產收據裡哪個 JSON Pointer 放研究 commit、資料截止、來源包雜湊與各成品雜湊。
  // 不改 P5 格式：P4 在 manifest 寫對照。缺對照或缺值＝待補；值對不上＝資料矛盾。
  function checkRegenBinding(bytes, base) {
    const P = 'P4 收件人（依 P5 收據格式填 regenBinding）';
    let doc;
    try { doc = JSON.parse(bytes.toString('utf8')); } catch {
      wait('REGEN_BINDING_UNVERIFIED', P, '重產收據不是 JSON，無法離線對回研究版本與成品；需人工對照', m.regenReceipt.path);
      return;
    }
    const b = m.regenBinding;
    if (b == null) { wait('REGEN_BINDING_UNVERIFIED', P, '缺 regenBinding，重產收據尚未對回研究版本、資料截止、來源包與成品', 'regenBinding'); return; }
    if (!isObj(b) || !isObj(b.outputs)) { fail('BAD_REF', 'regenBinding 須有 researchCommit、dataCutoff、sourcePackageSha256 三個 JSON Pointer 與 outputs {檔名: JSON Pointer}', MANIFEST_NAME); return; }
    const look = (field, ptr) => {
      if (ptr == null) { wait('REGEN_BINDING_UNVERIFIED', P, `regenBinding 缺 ${field}`, `regenBinding/${field}`); return {found: false}; }
      try {
        const got = pointer(doc, ptr);
        // 路徑不存在、null 或空字串都是明確留白：待補，不當矛盾。
        if (!got.found || got.value === null || got.value === '') {
          wait('REGEN_FIELD_MISSING', 'P5 研究端', `重產收據在 ${ptr} 沒有值${got.found ? `（${JSON.stringify(got.value)}）` : ''}`, `regenBinding/${field}`);
          return {found: false};
        }
        return got;
      } catch { fail('BAD_REF', `regenBinding.${field} 不是合法 JSON Pointer`, MANIFEST_NAME); return {found: false}; }
    };
    const expect = (field, got, want) => {
      if (!got.found || want == null) return;
      if (got.value !== want) fail('REGEN_CONTRADICTION', `重產收據的 ${field}=${JSON.stringify(got.value)}，manifest 為 ${JSON.stringify(want)}`, m.regenReceipt.path);
    };
    expect('researchCommit', look('researchCommit', b.researchCommit), isObj(m.research) ? m.research.commit : null);
    const cut = look('dataCutoff', b.dataCutoff);
    if (cut.found) {
      const j = judgeCutoff(cut.value, base.dataCutoffAt);
      if (j.verdict === 'contradiction') fail('REGEN_CONTRADICTION', `重產收據的 dataCutoff=${JSON.stringify(cut.value)}：${j.why}；應為 ${base.dataCutoffAt}（${base.dataCutoffBasis}）`, m.regenReceipt.path);
      else if (j.verdict === 'unverified') wait('CUTOFF_UNVERIFIED', 'P5 研究端', `重產收據的 dataCutoff=${JSON.stringify(cut.value)}：${j.why}；應能證明為 ${base.dataCutoffAt}（${base.dataCutoffBasis}）`, 'regenBinding/dataCutoff');
    }
    expect('sourcePackageSha256', look('sourcePackageSha256', b.sourcePackageSha256), isObj(m.sourcePackage) ? m.sourcePackage.sha256 : null);
    for (const k of Object.keys(b.outputs)) if (!listed.has(k)) fail('REGEN_CONTRADICTION', 'regenBinding.outputs 指向本件沒有的檔', k);
    for (const [p] of listed) {
      if (!Object.hasOwn(b.outputs, p)) { wait('REGEN_BINDING_UNVERIFIED', P, '此成品沒有綁到重產收據', p); continue; }
      const got = look(`outputs/${p}`, b.outputs[p]);
      if (got.found && actualSha.has(p) && got.value !== actualSha.get(p)) {
        fail('REGEN_CONTRADICTION', `重產收據記的成品雜湊 ${JSON.stringify(got.value)} 與本件實算 ${actualSha.get(p)} 不同`, p);
      }
    }
  }

  function checkSite() {
    const allow = receipt.siteConfig.allowlist;
    for (const p of listed.keys()) if (!allow.includes(p)) fail('NOT_IN_ALLOWLIST', `不在 site-config.json map.files 的檔名清單`, p);
    for (const a of allow) if (!listed.has(a)) fail('ALLOWLIST_FILE_MISSING', 'map.files 需要此檔，manifest 沒列', a);
    const s = m.snapshot;
    if (!isObj(s) || !isText(s.id) || !isText(s.createdAt)) fail('SNAPSHOT_ID', 'snapshot 須有 id、createdAt', MANIFEST_NAME);
    if (m.approval == null) {
      wait('APPROVAL_RECEIPT_MISSING', '本人（經 HA 轉達；由 HA 回原處查證）', '受保護站台版要明確的批准收據');
    } else {
      const bytes = bindSide(m.approval, 'approval');
      if (bytes) checkApproval(bytes, s);
    }
    const id = isObj(s) && isText(s.id) ? s.id : '(缺)';
    receipt.ownerChecks.push(
      {owner: 'HA', check: `回本人原始批准紀錄核實：批准的快照是 ${id}，逐檔雜湊與本收據 files 的 actualSha256 相同。離線收據彼此對得上，不能代替這一步`},
      {owner: 'P4／HA', check: '接上 mapRoot 屬正式部署，另走 prod-request；本工具不改 site-install'},
    );
  }

  function checkApproval(bytes, snapshot) {
    let a;
    try { a = JSON.parse(bytes.toString('utf8')); } catch { fail('APPROVAL_INVALID', '批准收據不是合法 JSON', m.approval.path); return; }
    const where = m.approval.path;
    if (!isObj(a) || a.schema !== APPROVAL_SCHEMA) { fail('APPROVAL_INVALID', `schema 須為 ${APPROVAL_SCHEMA}`, where); return; }
    if (a.scope !== 'industry-map-site') fail('APPROVAL_SCOPE', 'scope 須為 industry-map-site；課堂用途的簽收不能代替', where);
    if (!isObj(snapshot) || a.snapshotId !== snapshot.id) fail('APPROVAL_SNAPSHOT', '批准收據的 snapshotId 與 manifest.snapshot.id 不同', where);
    if (!isObj(a.approver) || !isText(a.approver.party) || !isText(a.approver.actor) || !isText(a.approvedAt) || !isText(a.relayedBy) || !isText(a.sourceRef)) {
      fail('APPROVAL_INVALID', '須有 approver{party,actor}、approvedAt、relayedBy、sourceRef', where);
    } else if (isObj(sub) && a.approver.actor === sub.actor) {
      fail('APPROVAL_SELF', '批准者與提出者相同；自己批准自己不算', where);
    }
    if (!isObj(a.files)) { fail('APPROVAL_INVALID', 'files 須為 {檔名: sha256}', where); return; }
    for (const k of Object.keys(a.files).sort()) {
      if (!listed.has(k)) fail('APPROVAL_FILES', '批准收據列的檔不在本次快照', k);
      else if (a.files[k] !== actualSha.get(k)) fail('APPROVAL_FILES', '批准的雜湊與實際檔不同', k);
    }
    for (const k of listed.keys()) if (!Object.hasOwn(a.files, k)) fail('APPROVAL_FILES', '本次快照的檔沒在批准收據中', k);
  }
}

function parseArgs(argv) {
  let mode = null;
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--mode') mode = argv[++i];
    else if (argv[i].startsWith('--mode=')) mode = argv[i].slice(7);
    else if (argv[i].startsWith('-')) throw new UsageError(`不認得的參數 ${argv[i]}`);
    else rest.push(argv[i]);
  }
  if (!mode || rest.length !== 1) throw new UsageError('用法：node scripts/course-map-intake/intake.mjs --mode classroom|site <收件目錄>');
  return {mode, dir: rest[0]};
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const {mode, dir} = parseArgs(process.argv.slice(2));
    const r = checkIntake(dir, mode);
    process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
    process.exitCode = EXIT[r.result];
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exitCode = 2;
  }
}
