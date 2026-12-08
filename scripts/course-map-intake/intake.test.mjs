// 合成正反例：只在臨時目錄造假檔，不讀寫正式路徑、不連網、不產生 QR、不取包外實際內容。
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {
  APPROVAL_SCHEMA, MANIFEST_NAME, MANIFEST_SCHEMA, REPO_ROOT, SITE_CONFIG_PATH,
  UsageError, checkIntake, siteAllowlist,
} from './intake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, 'intake.mjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const COMMIT = 'a'.repeat(40);
const SRC_SHA = 'b'.repeat(64);
const REAL_BASELINE = JSON.parse(fs.readFileSync(path.join(HERE, 'baseline.json'), 'utf8'));
const tmpRoots = [];

function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'jc123-'));
  tmpRoots.push(d);
  return d;
}
test.after(() => { for (const d of tmpRoots) fs.rmSync(d, {recursive: true, force: true}); });

function write(dir, rel, data) {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), {recursive: true});
  fs.writeFileSync(path.join(dir, rel), data);
  return sha(Buffer.from(data));
}

const SUBMITTER = {party: 'P5', actor: 'asst-selfmedia', at: '2026-12-14T18:00:00+08:00'};
const CHECKER = {party: 'P5', actor: 'p5-independent-recompute', at: '2026-12-14T20:00:00+08:00', ref: 'synthetic-review-ref'};
const BINDING = (files) => ({
  researchCommit: '/research/commit', dataCutoff: '/data/cutoff', sourcePackageSha256: '/source/sha256',
  outputs: Object.fromEntries(files.map((f, i) => [f, `/outputs/${i}/sha256`])),
});

// 齊全的合成課堂包。regen 可覆寫重產收據內容；over 覆寫 manifest 欄位。
function classroomPkg(over = {}, {html = 'classroom-20261214.html', body = '<html>合成課堂地圖</html>', regen = null} = {}) {
  const dir = tmp();
  const fileSha = write(dir, html, body);
  const regenDoc = regen ?? {
    research: {commit: COMMIT}, data: {cutoff: '2026-12-11T13:30:00+08:00'}, source: {sha256: SRC_SHA},
    outputs: [{path: html, sha256: fileSha}],
  };
  const regenSha = write(dir, 'regen-receipt.json', JSON.stringify(regenDoc));
  const m = {
    schema: MANIFEST_SCHEMA, mode: 'classroom', courseDate: '2026-12-19', editionDate: '2026-12-14', dataCutoff: '2026-12-11',
    research: {repo: 'qw2811569/jcv-self-media', commit: COMMIT, version: 'synthetic-v1'},
    sourcePackage: {locator: 'synthetic-p5-source-package', sha256: SRC_SHA},
    regenReceipt: {path: 'regen-receipt.json', sha256: regenSha},
    regenBinding: BINDING([html]),
    files: [{path: html, sha256: fileSha}], submittedBy: SUBMITTER, independentCheck: CHECKER, ...over,
  };
  write(dir, MANIFEST_NAME, JSON.stringify(m));
  return {dir, m, fileSha};
}

const SITE_CONFIG = JSON.parse(fs.readFileSync(SITE_CONFIG_PATH, 'utf8'));
const ALLOW = siteAllowlist(SITE_CONFIG);

function sitePkg(over = {}, {approval = {}, skip = [], extra = null, approvalFile = true, dropApproval = []} = {}) {
  const dir = tmp();
  const files = [];
  const shaOf = {};
  for (const f of ALLOW) {
    if (skip.includes(f)) continue;
    shaOf[f] = write(dir, f, `合成站台檔 ${f}`);
    files.push({path: f, sha256: shaOf[f]});
  }
  if (extra) files.push({path: extra, sha256: write(dir, extra, 'extra')});
  const snapshot = {id: 'snap-synthetic-001', createdAt: '2026-12-15T10:00:00+08:00'};
  let approvalRef = null;
  if (approvalFile) {
    const a = {
      schema: APPROVAL_SCHEMA, scope: 'industry-map-site', snapshotId: snapshot.id, files: shaOf,
      approver: {party: '本人', actor: 'owner'}, approvedAt: '2026-12-15T12:00:00+08:00',
      relayedBy: 'HA', sourceRef: 'synthetic-owner-message', ...approval,
    };
    for (const k of dropApproval) delete a[k];
    approvalRef = {path: 'approval-receipt.json', sha256: write(dir, 'approval-receipt.json', JSON.stringify(a))};
  }
  const m = {
    schema: MANIFEST_SCHEMA, mode: 'site', snapshot, approval: approvalRef, files,
    submittedBy: {party: 'P4', actor: 'asst-courses', at: '2026-12-15T11:00:00+08:00'},
    independentCheck: {party: 'HA', actor: 'ha-macbook', at: '2026-12-15T13:00:00+08:00', ref: 'synthetic-ha-check'},
    ...over,
  };
  write(dir, MANIFEST_NAME, JSON.stringify(m));
  return {dir, m};
}

const codes = r => r.reasons.map(x => x.code);
const pend = r => r.pending.map(x => x.code);
function rewrite(dir, fn) {
  const m = JSON.parse(fs.readFileSync(path.join(dir, MANIFEST_NAME), 'utf8'));
  fs.writeFileSync(path.join(dir, MANIFEST_NAME), JSON.stringify(fn(m) ?? m));
}
function cli(...args) {
  return spawnSync(process.execPath, [CLI, ...args], {encoding: 'utf8'});
}
// 合成基準：把指定 bytes 當成歷史成品，代表真實歷史件（測試不讀真實 9/29 檔）。
function baselineWith(historical) {
  const p = path.join(tmp(), 'baseline.json');
  fs.writeFileSync(p, JSON.stringify({classroom: {...REAL_BASELINE.classroom, historicalFiles: historical}}));
  return p;
}

test('site-config 的實際欄位是 map.realm／map.files（路由 → mapRoot 相對檔名）', () => {
  assert.equal(SITE_CONFIG.map.realm, 'industry-map');
  assert.ok(Object.keys(SITE_CONFIG.map.files).every(r => r.startsWith('/industry-map/')));
  assert.ok(ALLOW.includes('index.html') && ALLOW.includes('status.json'));
  assert.deepEqual(ALLOW, [...new Set(Object.values(SITE_CONFIG.map.files))].sort());
});

test('正例：課堂版齊全且重產收據對回同一版 → MATCH（退出碼 0），但不自稱核准', () => {
  const {dir} = classroomPkg();
  const r = checkIntake(dir, 'classroom');
  assert.equal(r.result, 'MATCH', JSON.stringify([r.reasons, r.pending]));
  assert.match(r.authorization, /不簽收/);
  assert.ok(r.ownerChecks.some(c => /自填收據/.test(c.check)));
  assert.equal(cli('--mode', 'classroom', dir).status, 0);
});

test('檔名日期：YYYY-MM-DD、YYYYMMDD、MMDD 都收，其他寫法退回', () => {
  for (const name of ['classroom-2026-12-14.html', 'classroom-20261214.html', 'classroom-1214.html']) {
    assert.equal(checkIntake(classroomPkg({}, {html: name}).dir, 'classroom').result, 'MATCH', name);
  }
  for (const name of ['classroom-12-14.html', 'classroom-2026-12-15.html', 'classroom.html']) {
    assert.ok(codes(checkIntake(classroomPkg({}, {html: name}).dir, 'classroom')).includes('UNDATED_FILE'), name);
  }
});

test('完整日期檔名核完整年月日：錯年的末四碼不能冒充 MMDD', () => {
  for (const name of ['classroom-20251214.html', 'classroom-2025-12-14.html', 'classroom-1214-20251214.html', 'classroom-20261214-2025-12-14.html']) {
    assert.ok(codes(checkIntake(classroomPkg({}, {html: name}).dir, 'classroom')).includes('UNDATED_FILE'), name);
  }
  for (const name of ['classroom-1214-v2.html', 'map20261214.html', 'classroom-2026-12-14-r1.html']) {
    assert.equal(checkIntake(classroomPkg({}, {html: name}).dir, 'classroom').result, 'MATCH', name);
  }
});

test('資料截止核台北收盤時點：盤中矛盾、等值時區相符、精度不足待核', () => {
  const run = cutoff => {
    const p = classroomPkg();
    const regen = JSON.parse(fs.readFileSync(path.join(p.dir, 'regen-receipt.json'), 'utf8'));
    regen.data.cutoff = cutoff;
    const s = write(p.dir, 'regen-receipt.json', JSON.stringify(regen));
    rewrite(p.dir, m => { m.regenReceipt.sha256 = s; });
    return checkIntake(p.dir, 'classroom');
  };
  for (const v of ['2026-12-11T13:30:00+08:00', '2026-12-11T13:30+08:00', '2026-12-11T05:30:00Z', '2026-12-11T05:30:00.000Z', '2026-12-11T00:30:00-05:00']) {
    assert.equal(run(v).result, 'MATCH', v);
  }
  for (const v of ['2026-12-11T12:00:00+08:00', '2026-12-11T13:29:59+08:00', '2026-12-11T04:00:00Z', '2026-12-10T13:30:00+08:00', '2026-12-12T13:30:00+08:00', '2026-12-10']) {
    const r = run(v);
    assert.equal(r.result, 'RETURN', v);
    assert.ok(r.reasons.some(x => x.code === 'REGEN_CONTRADICTION' && /dataCutoff/.test(x.detail)), v);
  }
  // 只有日期、沒時區、晚於收盤（20:05 是取件）、看不懂、非字串：待核
  for (const v of ['2026-12-11', '2026-12-11T13:30:00', '2026-12-11T20:05:00+08:00', '2026-12-11 收盤', 20261211]) {
    const r = run(v);
    assert.equal(r.result, 'MATCH_PENDING', String(v));
    assert.deepEqual(pend(r), ['CUTOFF_UNVERIFIED'], String(v));
  }
});

test('收據以 null 或空字串留白：待補，不當矛盾', () => {
  for (const blank of [null, '']) {
    const p = classroomPkg({}, {regen: {research: {commit: blank}, data: {cutoff: blank}, source: {sha256: blank}, outputs: [{sha256: blank}]}});
    const r = checkIntake(p.dir, 'classroom');
    assert.equal(r.result, 'MATCH_PENDING', `${JSON.stringify(blank)}: ${JSON.stringify(r.reasons)}`);
    assert.equal(r.pending.filter(x => x.code === 'REGEN_FIELD_MISSING').length, 4);
  }
  // 只有一欄留白、其他一致：仍待補；另一欄有具體不同值：退回
  const one = classroomPkg({}, {regen: {research: {commit: COMMIT}, data: {cutoff: '2026-12-11T13:30:00+08:00'}, source: {sha256: null}, outputs: [{sha256: sha(Buffer.from('<html>合成課堂地圖</html>'))}]}});
  assert.deepEqual(pend(checkIntake(one.dir, 'classroom')), ['REGEN_FIELD_MISSING']);
  const mixed = classroomPkg({}, {regen: {research: {commit: 'c'.repeat(40)}, data: {cutoff: '2026-12-11T13:30:00+08:00'}, source: {sha256: null}, outputs: [{sha256: sha(Buffer.from('<html>合成課堂地圖</html>'))}]}});
  assert.equal(checkIntake(mixed.dir, 'classroom').result, 'RETURN');
});

test('正例：站台版齊全 → MATCH，逐檔對上 map.files，HA 待核快照與雜湊', () => {
  const {dir} = sitePkg();
  const r = checkIntake(dir, 'site');
  assert.equal(r.result, 'MATCH', JSON.stringify(r.reasons));
  assert.deepEqual(r.files.map(f => f.path).sort(), ALLOW);
  assert.deepEqual(r.siteConfig.allowlist, ALLOW);
  assert.ok(r.ownerChecks.some(c => c.owner === 'HA' && c.check.includes('snap-synthetic-001') && /雜湊/.test(c.check)));
});

test('站台批准收據缺 relayedBy 退回', () => {
  const {dir} = sitePkg({}, {dropApproval: ['relayedBy']});
  assert.ok(codes(checkIntake(dir, 'site')).includes('APPROVAL_INVALID'));
});

test('兩種用途不可互代', () => {
  const c = classroomPkg();
  const s = sitePkg();
  assert.deepEqual(codes(checkIntake(c.dir, 'site')), ['MODE_MISMATCH']);
  assert.deepEqual(codes(checkIntake(s.dir, 'classroom')), ['MODE_MISMATCH']);
  assert.equal(cli('--mode', 'site', c.dir).status, 1);
  rewrite(c.dir, m => ({...m, mode: 'site', snapshot: {id: 'x', createdAt: 'y'}}));
  const r1 = checkIntake(c.dir, 'site');
  assert.equal(r1.result, 'RETURN');
  for (const k of ['FOREIGN_FIELD', 'NOT_IN_ALLOWLIST', 'ALLOWLIST_FILE_MISSING']) assert.ok(codes(r1).includes(k), k);
  rewrite(s.dir, m => ({...m, mode: 'classroom', courseDate: '2026-12-19', editionDate: '2026-12-14', dataCutoff: '2026-12-11'}));
  const r2 = checkIntake(s.dir, 'classroom');
  assert.equal(r2.result, 'RETURN');
  for (const k of ['FOREIGN_FIELD', 'UNDATED_FILE']) assert.ok(codes(r2).includes(k), k);
  const s2 = sitePkg({}, {approval: {scope: 'classroom-1219'}});
  assert.ok(codes(checkIntake(s2.dir, 'site')).includes('APPROVAL_SCOPE'));
});

test('真實 baseline 列了 9/29 凍結版與隔離重產版，以及 #113 合併提交', () => {
  const h = Object.fromEntries(REAL_BASELINE.classroom.historicalFiles.map(x => [x.name, x.sha256]));
  assert.equal(h['market-observer-929.html'], '7a6950e37cee2118c77f1b1c2a72bbbb017c35f7ecf2b48fad8c6f3c823ee16c');
  assert.equal(h['market-observer-929-rebuild.html'], '67df2c14bb923e7dccb684629c7a3952bddd3e7a7a779eb2931a046be30955e6');
  assert.deepEqual(REAL_BASELINE.classroom.historicalResearchCommits.map(x => x.commit), ['157ca1f658db206ae105664f7b8079f47fb630c0']);
  assert.equal(REAL_BASELINE.classroom.dataCutoff, '2026-12-11');
});

test('9/29 凍結版與隔離重產版都不算本月交付，改名也退回', () => {
  for (const name of REAL_BASELINE.classroom.historicalFiles.map(x => x.name)) {
    assert.ok(codes(checkIntake(classroomPkg({}, {html: name}).dir, 'classroom')).includes('HISTORICAL_FILE'), name);
  }
  // 兩份歷史件各以合成 bytes 代表，改成 12 月檔名，其餘證據齊全仍退回。
  for (const [i, name] of ['market-observer-929.html', 'market-observer-929-rebuild.html'].entries()) {
    const body = `<html>synthetic-historical-${i}</html>`;
    const base = baselineWith(REAL_BASELINE.classroom.historicalFiles.map(h => (h.name === name ? {...h, sha256: sha(Buffer.from(body))} : h)));
    const r = checkIntake(classroomPkg({}, {html: 'classroom-20261214.html', body}).dir, 'classroom', {baselinePath: base});
    assert.equal(r.result, 'RETURN', name);
    assert.ok(r.reasons.some(x => x.code === 'HISTORICAL_FILE' && x.detail.includes(name)), name);
  }
  const old = classroomPkg({courseDate: '2026-09-29', editionDate: '2026-09-29'}, {html: 'classroom-20260929.html'});
  const r2 = checkIntake(old.dir, 'classroom');
  assert.ok(codes(r2).includes('COURSE_DATE') && codes(r2).includes('HISTORICAL_EDITION'));
  const r113 = checkIntake(classroomPkg({research: {repo: 'qw2811569/jcv-self-media', commit: '157ca1f658db206ae105664f7b8079f47fb630c0', version: 'rs-71'}}).dir, 'classroom');
  assert.ok(codes(r113).includes('HISTORICAL_RESEARCH'));
});

test('出檔日與資料截止分開：截點不符退回，出檔日早於截點退回', () => {
  assert.ok(codes(checkIntake(classroomPkg({dataCutoff: '2026-12-10'}).dir, 'classroom')).includes('DATA_CUTOFF'));
  const early = classroomPkg({editionDate: '2026-12-05'}, {html: 'classroom-20261205.html'});
  assert.ok(codes(checkIntake(early.dir, 'classroom')).includes('HISTORICAL_EDITION'));
  assert.equal(checkIntake(classroomPkg({editionDate: '2026-12-11'}, {html: 'classroom-20261211.html'}).dir, 'classroom').result, 'MATCH');
});

test('缺欄位或證據＝待補（MATCH_PENDING），不會 MATCH', () => {
  for (const [field, code] of [['dataCutoff', 'MISSING_EVIDENCE'], ['research', 'MISSING_EVIDENCE'], ['sourcePackage', 'MISSING_EVIDENCE'], ['regenBinding', 'REGEN_BINDING_UNVERIFIED']]) {
    const {dir} = classroomPkg({[field]: undefined});
    const r = checkIntake(dir, 'classroom');
    assert.equal(r.result, 'MATCH_PENDING', `${field}: ${JSON.stringify(r.reasons)}`);
    assert.ok(pend(r).includes(code), field);
  }
  const noRegen = classroomPkg({regenReceipt: undefined, regenBinding: undefined});
  fs.rmSync(path.join(noRegen.dir, 'regen-receipt.json'));
  const r0 = checkIntake(noRegen.dir, 'classroom');
  assert.equal(r0.result, 'MATCH_PENDING');
  assert.ok(r0.pending.some(p => p.path === 'regenReceipt'));
  // 收據缺某值、收據不是 JSON、某成品沒綁：都是待補
  const missing = classroomPkg({}, {regen: {research: {commit: COMMIT}, data: {cutoff: '2026-12-11'}, outputs: [{sha256: 'x'}]}});
  rewrite(missing.dir, m => { m.regenBinding.outputs['classroom-20261214.html'] = '/outputs/5/sha256'; });
  const r1 = checkIntake(missing.dir, 'classroom');
  assert.equal(r1.result, 'MATCH_PENDING', JSON.stringify(r1.reasons));
  assert.equal(r1.pending.filter(p => p.code === 'REGEN_FIELD_MISSING').length, 2);
  const text = classroomPkg();
  const tsha = write(text.dir, 'regen-receipt.json', 'plain text receipt');
  rewrite(text.dir, m => { m.regenReceipt.sha256 = tsha; });
  assert.deepEqual(pend(checkIntake(text.dir, 'classroom')), ['REGEN_BINDING_UNVERIFIED']);
});

test('重產收據對不回同一版＝資料矛盾（RETURN）', () => {
  const wrongCommit = classroomPkg({}, {regen: {research: {commit: 'c'.repeat(40)}, data: {cutoff: '2026-12-11'}, source: {sha256: SRC_SHA}, outputs: [{sha256: 'placeholder'}]}});
  const r1 = checkIntake(wrongCommit.dir, 'classroom');
  assert.equal(r1.result, 'RETURN');
  assert.equal(r1.reasons.filter(x => x.code === 'REGEN_CONTRADICTION').length, 2, '研究 commit 與成品雜湊各一');
  const wrongCut = classroomPkg({}, {regen: {research: {commit: COMMIT}, data: {cutoff: '2026-12-04'}, source: {sha256: SRC_SHA}, outputs: []}});
  rewrite(wrongCut.dir, m => { m.regenBinding.outputs = {}; });
  assert.ok(checkIntake(wrongCut.dir, 'classroom').reasons.some(x => x.code === 'REGEN_CONTRADICTION' && /dataCutoff/.test(x.detail)));
  const wrongSrc = classroomPkg({sourcePackage: {locator: 'x', sha256: 'd'.repeat(64)}});
  assert.ok(checkIntake(wrongSrc.dir, 'classroom').reasons.some(x => x.code === 'REGEN_CONTRADICTION' && /sourcePackage/.test(x.detail)));
  const strayOut = classroomPkg();
  rewrite(strayOut.dir, m => { m.regenBinding.outputs['other.html'] = '/outputs/0/sha256'; });
  assert.ok(codes(checkIntake(strayOut.dir, 'classroom')).includes('REGEN_CONTRADICTION'));
  const badRepo = classroomPkg({research: {repo: 'someone/else', commit: COMMIT, version: 'v'}});
  assert.ok(codes(checkIntake(badRepo.dir, 'classroom')).includes('RESEARCH_VERSION'));
});

test('單有 #113 合併不能算交付', () => {
  const dir = tmp();
  write(dir, MANIFEST_NAME, JSON.stringify({
    schema: MANIFEST_SCHEMA, mode: 'classroom', courseDate: '2026-12-19', editionDate: '2026-12-14', dataCutoff: '2026-12-11',
    research: {repo: 'qw2811569/jcv-self-media', commit: COMMIT, version: 'synthetic'},
    sourcePr: {repo: 'qw2811569/jcv-self-media', number: 113, merged: true},
    files: [], submittedBy: SUBMITTER, independentCheck: CHECKER,
  }));
  const r = checkIntake(dir, 'classroom');
  assert.equal(r.result, 'RETURN');
  for (const k of ['PR_MERGE_NOT_DELIVERY', 'NO_MAP_FILES']) assert.ok(codes(r).includes(k), k);
  const c = classroomPkg({sourcePr: {number: 113, merged: true}, regenReceipt: null, regenBinding: undefined});
  fs.rmSync(path.join(c.dir, 'regen-receipt.json'));
  assert.ok(codes(checkIntake(c.dir, 'classroom')).includes('PR_MERGE_NOT_DELIVERY'));
});

test('缺檔、錯雜湊、多檔都不通過', () => {
  const a = classroomPkg();
  fs.rmSync(path.join(a.dir, 'classroom-20261214.html'));
  assert.ok(codes(checkIntake(a.dir, 'classroom')).includes('FILE_MISSING'));
  const b = classroomPkg();
  fs.appendFileSync(path.join(b.dir, 'classroom-20261214.html'), 'x');
  assert.ok(codes(checkIntake(b.dir, 'classroom')).includes('SHA_MISMATCH'));
  const c = classroomPkg();
  fs.appendFileSync(path.join(c.dir, 'regen-receipt.json'), ' ');
  assert.ok(codes(checkIntake(c.dir, 'classroom')).includes('SHA_MISMATCH'));
  const d = classroomPkg();
  write(d.dir, 'private-draft.md', '不該在收件包');
  assert.ok(codes(checkIntake(d.dir, 'classroom')).includes('UNLISTED_FILE'));
  const e = sitePkg({}, {skip: ['status.json']});
  assert.ok(codes(checkIntake(e.dir, 'site')).includes('ALLOWLIST_FILE_MISSING'));
  const f = sitePkg({}, {extra: 'debug.html'});
  assert.ok(codes(checkIntake(f.dir, 'site')).includes('NOT_IN_ALLOWLIST'));
  const g = sitePkg({}, {approval: {files: {'index.html': '0'.repeat(64)}}});
  assert.ok(codes(checkIntake(g.dir, 'site')).includes('APPROVAL_FILES'));
  const h = sitePkg({}, {approval: {snapshotId: 'other'}});
  assert.ok(codes(checkIntake(h.dir, 'site')).includes('APPROVAL_SNAPSHOT'));
});

test('先核為包內一般檔才開：遇連結即停，一個檔都不讀，也不取包外內容', () => {
  // 包外的合成「私稿」；不論以何種方式被引用，都不可被開啟。
  const outside = tmp();
  const secretBody = 'SYNTHETIC-OUTSIDE-CONTENT';
  write(outside, 'outside.html', secretBody);
  write(outside, 'outside.json', '{"x":1}');
  const secretSha = sha(Buffer.from(secretBody));

  const cases = [
    ['地圖檔是連結', p => { fs.rmSync(path.join(p.dir, 'classroom-20261214.html')); fs.symlinkSync(path.join(outside, 'outside.html'), path.join(p.dir, 'classroom-20261214.html')); }],
    ['重產收據是連結', p => { fs.rmSync(path.join(p.dir, 'regen-receipt.json')); fs.symlinkSync(path.join(outside, 'outside.json'), path.join(p.dir, 'regen-receipt.json')); }],
    ['manifest 是連結', p => { fs.renameSync(path.join(p.dir, MANIFEST_NAME), path.join(outside, 'm.json')); fs.symlinkSync(path.join(outside, 'm.json'), path.join(p.dir, MANIFEST_NAME)); }],
    ['子目錄是連結', p => { fs.symlinkSync(outside, path.join(p.dir, 'assets')); }],
    ['未引用的連結', p => { fs.symlinkSync(path.join(outside, 'outside.html'), path.join(p.dir, 'extra.html')); }],
  ];
  for (const [label, mutate] of cases) {
    const p = classroomPkg();
    mutate(p);
    const reads = [];
    const r = checkIntake(p.dir, 'classroom', {onRead: rel => reads.push(rel)});
    assert.equal(r.result, 'RETURN', label);
    assert.deepEqual(codes(r).every(c => c === 'SYMLINK_OR_SPECIAL'), true, label);
    assert.deepEqual(reads, [], `${label}：不可開任何收件檔`);
    assert.equal(r.manifestSha256, null, label);
    assert.ok(!JSON.stringify(r).includes(secretSha), label);
  }
  // 正常包：只開 manifest、列出的檔與收據，且都在包內
  const ok = classroomPkg();
  const reads = [];
  checkIntake(ok.dir, 'classroom', {onRead: rel => reads.push(rel)});
  assert.deepEqual([...reads].sort(), [MANIFEST_NAME, 'classroom-20261214.html', 'regen-receipt.json'].sort());
  // 列出的路徑是目錄：不開，記缺檔
  const dirAsFile = classroomPkg();
  fs.mkdirSync(path.join(dirAsFile.dir, 'folder.html'));
  rewrite(dirAsFile.dir, m => { m.files.push({path: 'folder.html', sha256: 'e'.repeat(64)}); });
  const reads2 = [];
  const r2 = checkIntake(dirAsFile.dir, 'classroom', {onRead: rel => reads2.push(rel)});
  assert.ok(codes(r2).includes('FILE_MISSING'));
  assert.ok(!reads2.includes('folder.html'));
});

test('缺獨立核准仍待核；自稱已核准不採計', () => {
  const a = classroomPkg({independentCheck: null});
  const r1 = checkIntake(a.dir, 'classroom');
  assert.equal(r1.result, 'MATCH_PENDING');
  assert.deepEqual(pend(r1), ['INDEPENDENT_CHECK_MISSING']);
  assert.equal(cli('--mode', 'classroom', a.dir).status, 3);
  const b = classroomPkg({independentCheck: {...CHECKER, actor: SUBMITTER.actor}});
  assert.deepEqual(pend(checkIntake(b.dir, 'classroom')), ['INDEPENDENT_CHECK_NOT_INDEPENDENT']);
  const c = sitePkg({approved: true, status: 'approved'}, {approvalFile: false});
  const r3 = checkIntake(c.dir, 'site');
  assert.equal(r3.result, 'MATCH_PENDING');
  assert.ok(pend(r3).includes('APPROVAL_RECEIPT_MISSING'));
  assert.ok(r3.notes.some(n => n.code === 'SELF_CLAIM_IGNORED'));
  const d = sitePkg({}, {approval: {approver: {party: 'P4', actor: 'asst-courses'}}});
  assert.ok(codes(checkIntake(d.dir, 'site')).includes('APPROVAL_SELF'));
});

test('只讀：不改收件目錄、不寫檔、拒讀正式路徑與 repo 內路徑', () => {
  const {dir} = sitePkg();
  const snap = () => fs.readdirSync(dir, {recursive: true}).sort().map(f => {
    const p = path.join(dir, f);
    return fs.statSync(p).isFile() ? `${f}:${sha(fs.readFileSync(p))}:${fs.statSync(p).mtimeMs}` : f;
  });
  const before = snap();
  const out1 = cli('--mode', 'site', dir);
  const out2 = cli('--mode', 'site', dir);
  assert.deepEqual(snap(), before);
  assert.equal(out1.stdout, out2.stdout, '同一包同一版檢查器，收據逐 byte 相同');
  assert.ok(!out1.stdout.includes(dir), '收據不含收件目錄的絕對路徑');

  const prod = tmp();
  fs.mkdirSync(path.join(prod, 'pkg'));
  assert.throws(() => checkIntake(path.join(prod, 'pkg'), 'site', {protectedRoots: [prod]}), UsageError);
  assert.throws(() => checkIntake(path.join(REPO_ROOT, 'scripts'), 'site'), UsageError);
  const link = path.join(tmp(), 'pkg-link');
  fs.symlinkSync(dir, link);
  assert.throws(() => checkIntake(link, 'site'), UsageError);
  assert.equal(cli('--mode', 'site', path.join(REPO_ROOT, 'docs')).status, 2);
  assert.equal(cli('--mode', 'bogus', dir).status, 2);
  assert.equal(cli(dir).status, 2);

  const src = fs.readFileSync(CLI, 'utf8');
  for (const bad of [/node:(https?|net|dgram|child_process)/, /\bfetch\(/, /writeFile|appendFile|mkdirSync|rmSync|renameSync|copyFile/, /mapRoot\s*=/]) {
    assert.doesNotMatch(src, bad);
  }
});
