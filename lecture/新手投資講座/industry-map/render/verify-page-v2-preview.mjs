#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { PAGE_V2_FILES, scanPageV2Bytes } from './output-gates-v2.mjs';
import { gzipSync } from 'node:zlib';
export async function verifyPageV2Preview(root) {
  const files = Object.fromEntries(await Promise.all(PAGE_V2_FILES.map(async name => [name, await readFile(join(root, name))])));
  const staticGates = scanPageV2Bytes(files, { canaries: ['IMAP_PAGE_V2_PRIVATE_CANARY'] });
  const requests = []; const server = createServer((req, res) => {
    const key = req.url === '/' ? 'index.html' : req.url.slice(1);
    requests.push(key); const bytes = Object.hasOwn(files, key) ? files[key] : null;
    res.writeHead(bytes ? 200 : 404, { 'Content-Type': key.endsWith('.html') ? 'text/html; charset=utf-8' : key.endsWith('.woff2') ? 'font/woff2' : 'application/json', 'Cache-Control': 'no-store' }); res.end(bytes ?? '{}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
    const base = `http://127.0.0.1:${server.address().port}/`; const externalRequests = []; const errors = []; const sizes = []; const checks = [];
    const page = await browser.newPage(); page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (!r.url().startsWith(base)) externalRequests.push(r.url()); });
    const assertNoOverflow = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    for (const width of [1280, 390, 375]) {
      await page.setViewportSize({ width, height: 900 }); requests.length = 0;
      await page.goto(base, { waitUntil: 'networkidle' }); await page.evaluate(() => document.fonts.ready);
      assert.ok((await page.locator('#status').textContent()).startsWith('正常：'));
      assert.equal(requests.includes('data/stocks.json'), false, 'stocks must remain lazy');
      assert.ok(requests.includes('assets/fonts/InterVariable.woff2'), 'font fetched from same origin');
      assert.equal(await page.locator('.details .table-wrap details').count(), 20);
      assert.equal(await page.evaluate(() => document.fonts.check('600 16px Inter')), true);
      await assertNoOverflow();
      assert.equal(await page.locator('.chart-scroll svg').count(), 6);
      assert.equal(await page.locator('.chart-scroll svg:visible').count(), 5);
      assert.equal(await page.locator('.threshold-narrow').isVisible(), width <= 640);
      assert.equal(await page.locator('.threshold-wide').isVisible(), width > 640);
      const charts = await page.locator('.chart-scroll:visible').evaluateAll(frames => frames.map(frame => {
        const svg = frame.querySelector('svg');
        const fontSizes = [...svg.querySelectorAll('text')].map(text => {
          const matrix = text.getScreenCTM();
          return parseFloat(getComputedStyle(text).fontSize) * Math.hypot(matrix.a, matrix.b);
        });
        return { title: svg.querySelector('title').textContent, minFontPx: Math.min(...fontSizes),
          svgWidth: svg.getBoundingClientRect().width, frameWidth: frame.clientWidth, contentWidth: frame.scrollWidth };
      }));
      assert.ok(charts.every(chart => chart.minFontPx >= 10), 'SVG screen font must be at least 10px');
      assert.ok(charts.every(chart => chart.svgWidth <= chart.frameWidth + 0.01), 'SVG must fit its container');
      assert.ok(charts.every(chart => chart.contentWidth <= chart.frameWidth), 'chart containers must have no horizontal scroll');
      const headline = await page.locator('.hero-outcome').evaluate(element => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT); const rects = [];
        while (walker.nextNode()) { const range = document.createRange(); range.selectNodeContents(walker.currentNode); rects.push(...range.getClientRects()); }
        return { text: element.textContent, lines: new Set(rects.map(rect => Math.round(rect.top))).size,
          width: element.getBoundingClientRect().width, containerWidth: element.closest('h1').clientWidth };
      });
      assert.equal(headline.text, '只有緯創同時過三關'); assert.equal(headline.lines, 1, 'hero second line must remain one line');
      assert.ok(headline.width <= headline.containerWidth, 'hero headline must fit its column');
      const mobileCards = await page.locator('.direction-card').evaluateAll(cards => cards.map(card => ({
        fields: [...card.querySelectorAll('dt')].map(e => e.textContent),
        singleValueElements: [...card.querySelectorAll('dd')].every(e => e.childNodes.length === 1 && e.firstElementChild?.classList.contains('cell-value')),
        collapsed: !card.querySelector('details').open, details: card.querySelectorAll('details').length, links: card.querySelectorAll('a[href^="#detail-"]').length
      })));
      if (width <= 640) {
        assert.equal(await page.locator('.direction-card:visible').count(), 20);
        assert.equal(await page.locator('.direction-table').isVisible(), false);
        for (const card of mobileCards) {
          assert.deepEqual(card.fields, ['名次', '方向', '代表股', '收盤（元）', '總分', '估值空間', '席位']);
          assert.ok(card.singleValueElements && card.collapsed && card.details === 1 && card.links === 0);
        }
      }
      const path = join(root, `preview-${width}.png`); await page.screenshot({ path, fullPage: true });
      await page.screenshot({ path: join(root, `hero-${width}.png`) });
      if (width <= 640) await page.locator('.direction-card').first().screenshot({ path: join(root, `mobile-card-${width}.png`) });
      if (width === 1280) {
        let i = 1; for (const svg of await page.locator('.chart-scroll svg:visible').all()) await svg.screenshot({ path: join(root, `chart-${i++}-full.png`) });
      } else if (width === 375) await page.locator('.threshold-narrow svg').screenshot({ path: join(root, 'chart-threshold-narrow.png') });
      sizes.push({ width, charts, headline, mobileCardChecks: width <= 640 ? mobileCards.length : 0, height: await page.evaluate(() => document.documentElement.scrollHeight), scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth), screenshot: `preview-${width}.png`, sha256: sha256(await readFile(path)) });
      await page.locator('summary:visible').first().focus(); await page.keyboard.press('Enter');
      assert.equal(await page.locator('details:visible').first().getAttribute('open'), ''); await assertNoOverflow();
      if (width <= 640) {
        const card = page.locator('.direction-card').first();
        assert.ok((await card.locator('details').textContent()).includes('六分項'));
        assert.ok((await card.locator('details').textContent()).includes('缺口標籤'));
        assert.ok((await card.locator('details').textContent()).includes('估值口徑'));
        await card.screenshot({ path: join(root, `mobile-card-expanded-${width}.png`) });
        const expandedCardsFit = await page.locator('.direction-card').evaluateAll(cards => cards.every(card => {
          const details = card.querySelector('details'); details.open = true;
          const fits = card.scrollWidth <= card.clientWidth && document.documentElement.scrollWidth <= innerWidth;
          details.open = false; return fits;
        }));
        assert.equal(expandedCardsFit, true, 'every expanded mobile card must fit the page');
      }
      await page.locator('#load-stocks').click(); await page.waitForFunction(() => document.getElementById('load-stocks').hidden);
      await page.locator('#stock-search').fill('3231');
      assert.equal(await page.locator('#query-result tbody tr').count(), 1); assert.ok((await page.locator('#query-result').textContent()).includes('緯創')); assert.ok((await page.locator('#query-result').textContent()).includes('電腦及週邊設備業 · 上市')); assert.ok(!(await page.locator('#query-result').textContent()).includes('產業別'));  await assertNoOverflow();
      await page.locator('#stock-search').fill('緯創'); assert.equal(await page.locator('#query-result tbody tr').count(), 1);
      await page.locator('#stock-search').fill(''); await page.locator('#direction-filter').selectOption('0'); assert.equal(await page.locator('#query-result tbody tr').count(), 1);
      await page.locator('#direction-filter').selectOption(''); const opt = await page.locator('#industry-filter option').nth(1).getAttribute('value'); await page.locator('#industry-filter').selectOption(opt); assert.ok(await page.locator('#query-result tbody tr').count() > 0); await assertNoOverflow();
    }
    checks.push('three viewport screenshots, five visible Pi D3 charts, CSS wide/narrow switch, SVG width <= container, SVG fonts >=10px, zero page/chart horizontal scroll, hero second line fits one line, 20 collapsed mobile cards with single-element values and in-card details, same-origin font loaded, keyboard details, lazy stock load, code/name/industry/direction search');
    const originalStatus = JSON.parse(String(files['status.json']));
    for (const [label, body, expected] of [
      ['missing', null, '狀態不明'], ['wrong release', { ...originalStatus, activeReleaseId: 'wrong' }, '狀態不明'], ['invalid deadline', { ...originalStatus, nextExpectedAt: 'invalid' }, '狀態不明'], ['overdue', { ...originalStatus, nextExpectedAt: '2000-01-01T00:00:00Z' }, '停更'], ['stopped', { ...originalStatus, status: 'stopped' }, '停更'], ['delayed', { ...originalStatus, status: 'delayed' }, '資料延遲'], ['unknown status', { ...originalStatus, status: 'unrecognized' }, '狀態不明']
    ]) {
      await page.route('**/status.json', route => route.fulfill({ status: body ? 200 : 404, contentType: 'application/json', body: JSON.stringify(body ?? {}) }));
      await page.goto(base, { waitUntil: 'networkidle' }); assert.ok((await page.locator('#status').textContent()).startsWith(expected), label);
      await page.unroute('**/status.json'); checks.push('status: ' + label);
    }
    for (const [label, status, body] of [['HTTP failure', 503, '{}'], ['invalid JSON', 200, 'bad'], ['wrong date', 200, JSON.stringify({ tradeDate: '2025-10-08', stocks: [] })]]) {
      await page.route('**/data/stocks.json', route => route.fulfill({ status, contentType: 'application/json', body }));
      await page.goto(base, { waitUntil: 'networkidle' }); await page.locator('#load-stocks').click();
      await page.waitForFunction(() => document.getElementById('query-status').textContent.includes('載入失敗'));
      assert.equal(await page.locator('.details .table-wrap details').count(), 20); await assertNoOverflow();
      await page.unroute('**/data/stocks.json'); await page.locator('#load-stocks').click(); await page.waitForFunction(() => document.getElementById('load-stocks').hidden);
      checks.push('stock failure visible and retry succeeds: ' + label);
    }
    let canaryBlocked = 0;
    for (const name of PAGE_V2_FILES) {
      try { scanPageV2Bytes({ ...files, [name]: Buffer.concat([files[name], Buffer.from('IMAP_PAGE_V2_PRIVATE_CANARY')]) }, { canaries: ['IMAP_PAGE_V2_PRIVATE_CANARY'] }); }
      catch (e) { assert.equal(e.code, 'G-REND-02'); canaryBlocked++; }
    }
    assert.equal(canaryBlocked, PAGE_V2_FILES.length); assert.deepEqual(externalRequests, []); assert.deepEqual(errors, []);
    const receipt = { status: 'PASS_LOCAL_BROWSER', gates: ['G-REND-01', ...staticGates], sizes, externalRequests, jsErrors: errors, canaryFilesBlocked: canaryBlocked, checks, htmlBytes: files['index.html'].length, stocksGzipBytes: gzipSync(files['data/stocks.json']).length, htmlSha256: sha256(files['index.html']), publicReleaseManifestSha256: sha256(files['release.json']) };
    await writeFile(join(root, 'browser-receipt.json'), canonicalJson(receipt)); return receipt;
  } finally { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const root = resolve(process.argv[2] ?? 'migration/industry-map/page-v2-preview'); process.stdout.write(canonicalJson(await verifyPageV2Preview(root)));
}
