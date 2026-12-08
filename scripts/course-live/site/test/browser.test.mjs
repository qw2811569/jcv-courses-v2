// macOS＋Playwright：實際像素解 QR、兩個隔離瀏覽器身分玩 v2、講者翻頁。兩個身分≠兩支手機。
// 設 JC121_EVIDENCE_DIR=<絕對路徑> 會另存截圖與解碼結果（不含秘密）。
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {SITE_DIR} from '../config.mjs';
import {addCredential, credentialsPath} from '../credentials.mjs';
import {createGateway} from '../gateway.mjs';
import {publish, qr} from '../publish.mjs';
import {packageRuntime} from '../runtime.mjs';
import {startService} from '../services.mjs';
import {allowPublishInThisProcess, close, makeRoots, PUBLIC_HOST, request, seedContent, site} from './helpers.mjs';

allowPublishInThisProcess();

let chromium = null;
try { ({chromium} = await import('playwright')); if (!fs.existsSync(chromium.executablePath())) chromium = null; } catch { chromium = null; }
const canDecode = process.platform === 'darwin' && spawnSync('/usr/bin/swiftc', ['--version']).status === 0;
const evidence = process.env.JC121_EVIDENCE_DIR && path.isAbsolute(process.env.JC121_EVIDENCE_DIR) ? process.env.JC121_EVIDENCE_DIR : null;

function compileDecoder(dir) {
  const out = path.join(dir, 'qr-decode');
  const run = spawnSync('/usr/bin/swiftc', ['-O', '-module-cache-path', path.join(dir, 'swift-cache'), '-o', out, path.join(SITE_DIR, 'test/qr-decode.swift')], {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  return files => JSON.parse(spawnSync(out, files, {encoding: 'utf8'}).stdout);
}

async function rasterize(page, svg, file) {
  await page.setContent(`<body style="margin:0;background:#fff"><img id="q" style="width:480px;height:480px;image-rendering:pixelated" src="data:image/svg+xml;base64,${svg.toString('base64')}"></body>`);
  await page.locator('#q').screenshot({path: file});
  return file;
}

test('QR images decode (from real pixels) to fixed public student URLs only', {skip: !(chromium && canDecode) && 'needs macOS swiftc + playwright'}, async () => {
  const roots = await makeRoots();
  const decode = compileDecoder(roots.base);
  packageRuntime(site, roots.install);
  const runtime = fs.realpathSync(path.join(roots.dirs.runtime, 'current'));
  const expected = new Map();
  const files = [];
  const browser = await chromium.launch({headless: true});
  const servers = [];
  try {
    const page = await browser.newPage();
    // 1. adapter qr：每個核准 target 的 PNG 與 SVG
    for (const [target, route] of Object.entries(site.qr)) {
      const out = qr(site, roots.install, target, roots.dirs.content);
      const png = path.join(roots.dirs.content, out.artifacts[1]);
      const svgPng = await rasterize(page, fs.readFileSync(path.join(roots.dirs.content, out.artifacts[0])), path.join(roots.base, `${target}-svg.png`));
      for (const file of [png, svgPng]) { files.push(file); expected.set(file, site.publicOrigin + encodeURI(route)); }
    }
    // 2. 執行版：v1 join-qr.svg、v2 join-qr.png、講者 deck 內兩個 QR
    const v1 = await rasterize(page, fs.readFileSync(path.join(runtime, 'stock-game-929/join-qr.svg')), path.join(roots.base, 'v1-join.png'));
    files.push(v1); expected.set(v1, `${site.publicOrigin}/invest-class/game-929/player.html`);
    const v2png = path.join(runtime, 'stock-game-929/v2-mode/join-qr.png');
    files.push(v2png); expected.set(v2png, `${site.publicOrigin}/invest-class/game-929/real-v2/player.html`);
    const deck = fs.readFileSync(path.join(runtime, 'presenter-sync/deck.html'), 'utf8');
    const deckQrs = [...deck.matchAll(/data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/g)].map(m => Buffer.from(m[1], 'base64'));
    assert.equal(deckQrs.length, 2, 'game QR + after-class placeholder');
    // 第 44 頁課後 QR 未核准：換成文字圖，解不出任何 QR
    const deckTargets = [`${site.publicOrigin}/invest-class/game-929/real-v2/player.html`, null];
    for (const [i, svg] of deckQrs.entries()) {
      const file = await rasterize(page, svg, path.join(roots.base, `deck-${i}.png`));
      files.push(file); expected.set(file, deckTargets[i]);
    }
    // 3. v2 動態 QR：經 gateway、公開 Host、https
    servers.push(await startService('game-929-v2', site, roots.install));
    const gateway = createGateway({site, install: roots.install});
    await new Promise(resolve => gateway.listen(roots.ports.gateway, '127.0.0.1', resolve));
    servers.push(gateway);
    const live = await request(roots.ports.gateway, {path: '/invest-class/game-929/real-v2/join-qr.svg', host: PUBLIC_HOST});
    const dyn = await rasterize(page, live.body, path.join(roots.base, 'v2-dynamic.png'));
    files.push(dyn); expected.set(dyn, `${site.publicOrigin}/invest-class/game-929/real-v2/player.html`);

    const decoded = decode(files);
    const summary = [];
    for (const file of files) {
      const want = expected.get(file);
      assert.deepEqual(decoded[file], want === null ? [] : [want], path.basename(file));
      assert.ok(!(decoded[file][0] ?? '').includes('sslip.io') && !(decoded[file][0] ?? '').includes('929.html'));
      summary.push({image: path.basename(file), decoded: decoded[file][0] ?? null});
    }
    if (evidence) { fs.mkdirSync(evidence, {recursive: true}); fs.writeFileSync(path.join(evidence, 'qr-decode.json'), JSON.stringify(summary, null, 2) + '\n'); }
  } finally {
    await browser.close();
    for (const server of servers) await close(server);
  }
});

test('two isolated browser identities join v2 via the gateway; presenter deck drives the tablet notes', {skip: !chromium && 'needs playwright'}, async () => {
  const roots = await makeRoots({forwardedProto: 'http'});
  seedContent(roots.dirs.content);
  publish(site, roots.install, 'course-public', roots.dirs.content);
  packageRuntime(site, roots.install);
  addCredential(credentialsPath(roots.install), 'presenter', 'teacher', 'presenter-pass-123', site.realms);
  const servers = [];
  const browser = await chromium.launch({headless: true});
  try {
    for (const name of ['game-929-v2', 'presenter-sync']) servers.push(await startService(name, site, roots.install));
    const gateway = createGateway({site, install: roots.install});
    await new Promise(resolve => gateway.listen(roots.ports.gateway, '127.0.0.1', resolve));
    servers.push(gateway);
    const root = `http://127.0.0.1:${roots.ports.gateway}`;
    const game = `${root}/invest-class/game-929/real-v2`;
    const errors = [];
    const ctx = async options => { const c = await browser.newContext(options); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); return p; };
    const phoneA = await ctx({viewport: {width: 375, height: 812}}), phoneB = await ctx({viewport: {width: 390, height: 844}});
    const host = await ctx({}), projection = await ctx({viewport: {width: 1280, height: 720}});
    await host.goto(`${game}/host.html#token=${roots.secrets.host}`);
    await projection.goto(`${game}/projection.html`);
    await projection.locator('#join-qr').waitFor();
    assert.ok(await projection.locator('#join-qr').evaluate(img => img.complete && img.naturalWidth > 0));
    for (const [page, name] of [[phoneA, '合成甲'], [phoneB, '合成乙']]) {
      await page.goto(`${game}/player.html`);
      await page.locator('#nickname').fill(name);
      await page.locator('#join-form button').click();
      await page.locator('#game').waitFor();
    }
    await host.locator('#status').getByText('2 人', {exact: false}).waitFor();
    await host.getByRole('button', {name: '抽主力'}).click();
    await host.getByRole('button', {name: '開始'}).click();
    // 誰是主力由伺服器隨機抽；看哪支畫面出現選卡。
    await Promise.race([phoneA.locator('#choices').waitFor(), phoneB.locator('#choices').waitFor()]);
    const main = await phoneA.locator('#choices').isVisible() ? phoneA : phoneB;
    const crowd = main === phoneA ? phoneB : phoneA;
    await main.locator('#choice-buttons button').first().click();
    await crowd.locator('#order-form').waitFor({state: 'visible'});
    await crowd.locator('#action').selectOption('buy');
    await crowd.locator('#order-form button').click();
    await host.locator('#host-count').getByText('已下單 1', {exact: false}).waitFor();
    await host.getByRole('button', {name: '鎖定全部訂單'}).click();
    await host.getByRole('button', {name: '按開盤價結算'}).click();
    await projection.locator('#result').waitFor({state: 'visible'});
    await crowd.locator('#result').waitFor({state: 'visible'});
    if (evidence) {
      fs.mkdirSync(evidence, {recursive: true});
      await crowd.screenshot({path: path.join(evidence, 'v2-phone-after-settle.png')});
      await projection.screenshot({path: path.join(evidence, 'v2-projection-after-settle.png')});
    }

    // 講者：匿名 401；登入後筆電翻頁，平板跟著
    const anonymous = await browser.newContext();
    const denied = await (await anonymous.newPage()).goto(`${root}/invest-class/presenter-sync/deck.html`);
    assert.equal(denied.status(), 401);
    const random = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
    const room = random(), key = random();
    const laptop = await ctx({httpCredentials: {username: 'teacher', password: 'presenter-pass-123'}, viewport: {width: 1280, height: 720}});
    const tablet = await ctx({httpCredentials: {username: 'teacher', password: 'presenter-pass-123'}, viewport: {width: 820, height: 1180}});
    await laptop.goto(`${root}/invest-class/presenter-sync/deck.html#room=${room}&key=${key}&invite=${roots.secrets.invite}`);
    await tablet.goto(`${root}/invest-class/presenter-sync/notes.html#room=${room}&key=${key}`);
    await tablet.locator('#count').getByText('第 1 / 44 頁').waitFor({timeout: 15000});
    await laptop.keyboard.press('ArrowRight');
    await tablet.locator('#count').getByText('第 2 / 44 頁').waitFor({timeout: 15000});
    assert.ok(!laptop.url().includes(roots.secrets.invite), 'invite cleared from address bar');
    if (evidence) await tablet.screenshot({path: path.join(evidence, 'presenter-tablet-slide2.png')});
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    for (const server of servers) await close(server);
  }
});

test('editable materials are sandboxed away from presenter credentials; interactive pages and the PDF still work', {skip: !chromium && 'needs playwright'}, async () => {
  const roots = await makeRoots({forwardedProto: 'http'});
  seedContent(roots.dirs.content);
  publish(site, roots.install, 'course-public', roots.dirs.content);
  packageRuntime(site, roots.install);
  addCredential(credentialsPath(roots.install), 'presenter', 'teacher', 'presenter-pass-123', site.realms);
  const servers = [];
  const browser = await chromium.launch({headless: true});
  try {
    for (const name of ['pen-game', 'presenter-sync']) servers.push(await startService(name, site, roots.install));
    const gateway = createGateway({site, install: roots.install});
    await new Promise(resolve => gateway.listen(roots.ports.gateway, '127.0.0.1', resolve));
    servers.push(gateway);
    const root = `http://127.0.0.1:${roots.ports.gateway}`;
    const context = await browser.newContext({httpCredentials: {username: 'teacher', password: 'presenter-pass-123'}});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
    // 講者先在這個分頁開 deck，sessionStorage 存了房間金鑰與邀請碼
    const random = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
    await page.goto(`${root}/invest-class/presenter-sync/deck.html#room=${random()}&key=${random()}&invite=${roots.secrets.invite}`);
    assert.ok(await page.evaluate(() => sessionStorage.getItem('presenter-invite')?.length === 43));
    // 同一分頁換到可編教材：sandbox（opaque origin）讀不到任何同源儲存
    const result = {};
    for (const name of ['course-hub.html', 'classroom.html', 'after-class.html', 'market-observer.html', 'arrival.html', 'valuation-ai-ccl.html']) {
      const response = await page.goto(`${root}/invest-class/materials/${name}`);
      assert.equal(response.status(), 200, name);
      assert.equal(response.headers()['content-security-policy'], site.contentSandboxCsp, name);
      result[name] = await page.evaluate(() => { try { return sessionStorage.getItem('presenter-invite') ?? 'empty'; } catch (error) { return error.name; } });
      assert.equal(result[name], 'SecurityError', name);
      assert.equal(await page.evaluate(() => self.origin), 'null', name);
    }
    // 良性回歸：估值互動課的表單照常運作（腳本有跑、可回饋）
    await page.goto(`${root}/invest-class/materials/valuation-ai-ccl.html`);
    // 按鈕在收合的課次裡，直接觸發它的 click handler，看腳本照常回饋。
    await page.evaluate(() => document.getElementById('copyResearch').click());
    assert.match(await page.evaluate(() => document.getElementById('researchFeedback').textContent), /先完成五項研究框架/);
    // classroom 內嵌的一支筆投影仍讀得到公開盤面
    await page.goto(`${root}/invest-class/materials/classroom.html`);
    // 投影頁所在的投影片是 hidden，用 textContent 輪詢：讀到盤面（開場價 1000）且沒有連線錯誤訊息。
    let frame;
    for (let i = 0; i < 50 && !frame; i++) { frame = page.frames().find(f => f.url().endsWith('/invest-class/materials/pen-market-game.html')); if (!frame) await page.waitForTimeout(200); }
    assert.ok(frame, 'pen projection iframe loaded');
    let text = '';
    for (let i = 0; i < 50 && !/1,?000/.test(text); i++) { await page.waitForTimeout(200); text = await frame.evaluate(() => document.body.textContent); }
    assert.match(text, /1,?000/);
    const stateFetch = await frame.evaluate(async () => { const r = await fetch('/invest-class/api/pen-game/state', {cache: 'no-store'}); return [r.status, (await r.json()).currentPrice]; });
    assert.deepEqual(stateFetch, [200, 1000]);
    assert.equal(await frame.evaluate(() => self.origin), 'null');
    assert.deepEqual(errors, []);
    // 招生 PDF：瀏覽器實際送出的百分比編碼中文網址
    const pdf = await page.request.get(`${root}/invest-class/materials/招生簡章-2026-09-20.pdf`);
    const ascii = await page.request.get(`${root}/invest-class/materials/brochure-2026-09-20.pdf`);
    assert.equal(pdf.status(), 200); assert.equal(pdf.headers()['content-type'], 'application/pdf');
    assert.ok((await pdf.body()).equals(await ascii.body()));
    assert.equal((await page.request.get(`${root}/invest-class/materials/招生簡章-2026-09-21.pdf`)).status(), 404);
    if (evidence) { fs.mkdirSync(evidence, {recursive: true}); fs.writeFileSync(path.join(evidence, 'sandbox-check.json'), JSON.stringify({sessionStorageFromMaterials: result, pdf: {legacyEncoded: pdf.status(), ascii: ascii.status()}}, null, 2) + '\n'); }
  } finally {
    await browser.close();
    for (const server of servers) await close(server);
  }
});
