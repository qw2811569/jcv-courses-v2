import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { PAGE_V2_FILES, scanPageV2Bytes } from './output-gates-v2.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
const charts = ['B1', 'C1', 'D1', 'E1', 'F3', 'G2'];
export async function assertChartReadability(page) {
  const fonts = await page.evaluate(() => Object.fromEntries(['A3', 'B1', 'C1', 'D1', 'E1', 'F3', 'G2'].map(id => [id, [...document.querySelectorAll('#' + id + ' svg text')].map(n => {
    const m = n.getScreenCTM();
    return { text: n.textContent, actualPx: m ? parseFloat(getComputedStyle(n).fontSize) * Math.hypot(m.c, m.d) : null };
  })])));
  const minimumFontPx = {};
  const textCounts = {};
  for (const [id, texts] of Object.entries(fonts)) {
    if (id === 'A3' && !texts.length) { minimumFontPx[id] = null; textCounts[id] = 0; continue; }
    assert.ok(texts.length > 0, id + ' has SVG text');
    for (const n of texts) assert.ok(Number.isFinite(n.actualPx) && n.actualPx >= (id === 'G2' ? 11 : 10), `${id} text ${JSON.stringify(n.text)} actual ${n.actualPx}px`);
    minimumFontPx[id] = Math.min(...texts.map(n => n.actualPx));
    textCounts[id] = texts.length;
  }
  const heroLast = await page.locator('#E1-chart').evaluate(svg => {
    const paths = [...svg.querySelectorAll('path[data-direction]')];
    const hero = svg.querySelector('path[data-hero="true"]');
    return !!hero && paths.every(p => p === hero || !!(p.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  assert.equal(heroLast, true, 'E1 first-place path follows every other direction path');
  return { minimumFontPx, textCounts, allSvgTextAtLeast10px: true, g2TextAtLeast11px: true, heroLast };
}
export async function verifyPageV3Files(files, { out, screenshots = false } = {}) {
  const gates = scanPageV2Bytes(files); const errors = []; const external = []; const checks = [];
  const server = createServer((req, res) => {
    const name = req.url === '/' ? 'index.html' : req.url.slice(1);
    const bytes = files[name]; res.writeHead(bytes ? 200 : 404, { 'Content-Type': name.endsWith('.html') ? 'text/html; charset=utf-8' : name.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); res.end(bytes ?? '{}');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
    const page = await browser.newPage(); page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => { if (!request.url().startsWith(base)) external.push(request.url()); });
    if (out) await mkdir(out, { recursive: true });
    for (const width of [1280, 390, 375]) {
      await page.setViewportSize({ width, height: 900 }); await page.goto(base, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready); assert.equal(await page.evaluate(() => document.fonts.check('14px Inter')), true);
      assert.equal(await page.locator('#A3').isVisible(), true);
      assert.equal(await page.locator('.chart-card.dark').count(), 1);
      for (const id of charts) {
        const card = page.locator('#' + id); await card.scrollIntoViewIfNeeded();
        await page.waitForFunction(id => !!document.querySelector('#' + id + '-chart svg path, #' + id + '-chart path, #' + id + '-chart circle, #' + id + '-chart line, #' + id + ' .chart-error'), id);
        await page.waitForTimeout(screenshots ? 2400 : 100);
        assert.equal(await card.locator('svg').count(), 1);
        assert.ok(await card.locator('svg path,svg circle,svg line').count() > 0, id);
        const fits = await card.evaluate(el => { const a = el.getBoundingClientRect(), b = el.querySelector('svg').getBoundingClientRect(); return b.left >= a.left - 1 && b.right <= a.right + 1 && el.scrollWidth <= el.clientWidth; });
        assert.equal(fits, true, id + ' within card');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        if (screenshots) await card.screenshot({ path: join(out, `chart-${id}-${width}.png`) });
      }
      const readability = await assertChartReadability(page);
      assert.equal(await page.locator('#G2-chart line[data-tick]').count(), 20);
      assert.equal(await page.locator('#E1-chart path[data-direction]').count(), 20);
      assert.equal(await page.locator('#F3-chart').evaluate(el => el.classList.contains('revealed')), true);
      assert.match(await page.locator('#G2-chart').textContent(), /20 個方向/);
      assert.equal(await page.locator('#C1-chart text[transform]').count(), 0);
      if (width <= 640) assert.equal(await page.locator('.direction-card').count(), 20);
      const option = await page.locator('#parallel-picker option').nth(2).getAttribute('value');
      await page.locator('#parallel-picker').selectOption(option); assert.match(await page.locator('#parallel-readout').textContent(), /估值/);
      await page.locator('#parallel-picker').selectOption('');
      const paths = await page.locator('#G2-chart line[data-tick]').count(); await page.locator('[data-chart="G2-chart"]').click(); assert.equal(await page.locator('#G2-chart line[data-tick]').count(), paths);
      const f3 = page.locator('#F3-chart'); await page.locator('[data-chart="F3-chart"]').click(); assert.ok(await f3.locator('svg path[style*="animation"]').count() > 0);
      assert.match(await page.locator('#status').textContent(), /^正常/);
      if (screenshots) { await page.locator('#A3').screenshot({ path: join(out, `chart-A3-${width}.png`) });await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: join(out, `preview-${width}.png`), fullPage: true }); }
      await page.locator('#load-stocks').click(); await page.waitForFunction(() => document.getElementById('load-stocks').hidden);
      await page.locator('#stock-search').fill('3231'); assert.equal(await page.locator('#query-result tbody tr').count(), 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      checks.push({ width, ...readability, sixCharts: true, twentyTicks: true, parallelSelection: true, replay: true, noOverflow: true, query: true, sameOriginFont: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const id of charts) await page.locator('#' + id).scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    await assertChartReadability(page);
    await page.setViewportSize({ width: 375, height: 900 });
    await page.waitForTimeout(100);
    checks.push({ resizeWithoutReload: true, ...await assertChartReadability(page) });
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(base, { waitUntil: 'networkidle' });
    for (const id of charts) { await page.locator('#' + id).scrollIntoViewIfNeeded(); await page.waitForTimeout(80); }
    assert.equal(await page.locator('#F3-chart svg path[style*="animation"]').evaluateAll(ps => ps.every(p => getComputedStyle(p).animationName === 'none')), true);
    checks.push({ reducedMotion: true });
    // The renderer guard must expose one failure while the other five cards still work.
    await page.route(base + '/', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: String(files['index.html']).replace('const X0=48', "throw Error('fixture');const X0=48") }));
    await page.goto(base, { waitUntil: 'networkidle' }); await page.locator('#B1').scrollIntoViewIfNeeded();
    await page.locator('#B1 .chart-error').waitFor(); assert.match(await page.locator('#B1').textContent(), /圖表無法顯示，數字請見本圖文字表/);
    for (const id of charts.filter(id => id !== 'B1')) { await page.locator('#' + id).scrollIntoViewIfNeeded(); await page.waitForTimeout(80); assert.ok(await page.locator('#' + id + ' svg path,#' + id + ' svg line,#' + id + ' svg circle').count() > 0); }
    checks.push({ isolatedVisibleFailure: true });
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    const receipt = { status: 'PASS_LOCAL_V3_BROWSER_NOT_DEPLOYED', gates, htmlBytes: Buffer.byteLength(files['index.html']), htmlSha256: sha256(files['index.html']), checks, jsErrors: errors, externalRequests: external };
    if (out) await writeFile(join(out, 'browser-receipt.json'), canonicalJson(receipt)); return receipt;
  } finally { if (browser) await browser.close(); await new Promise(r => server.close(r)); }
}
export async function verifyPageV3Preview(root) {
  const files = Object.fromEntries(await Promise.all(PAGE_V2_FILES.map(async name => [name, await readFile(join(root, name))])));
  return verifyPageV3Files(files, { out: root, screenshots: true });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) console.log(canonicalJson(await verifyPageV3Preview(resolve(process.argv[2]))));
