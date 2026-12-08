import { readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { PAGE_V2_FILES, scanPageV2Bytes } from '../../lecture/新手投資講座/industry-map/render/output-gates-v2.mjs';
import { assertChartReadability } from '../../lecture/新手投資講座/industry-map/render/verify-page-v3-preview.mjs';
import { sha256, canonicalJson } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
const out = resolve(process.argv[2] ?? 'migration/industry-map/page-v3-preview');
const full = join(out, 'full'); const files = Object.fromEntries(await Promise.all(PAGE_V2_FILES.map(async name => [name, await readFile(join(full, name))])));
let canaryBlocked = 0;
for (const name of PAGE_V2_FILES) {
  assert.throws(() => scanPageV2Bytes({ ...files, [name]: Buffer.concat([files[name], Buffer.from('IMAP_V3_PRIVATE_CANARY')]) }, { canaries: ['IMAP_V3_PRIVATE_CANARY'] }), /G-REND-02/); canaryBlocked++;
}
const html = await readFile(join(out, 'standalone.html')); const receipt = JSON.parse(await readFile(join(out, 'standalone-receipt.json')));
assert.equal(receipt.standaloneSha256, sha256(html)); assert.equal(receipt.fullHtmlSha256, sha256(files['index.html']));
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } }); const errors = []; const requests = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('request', r => requests.push(r.url()));
  await page.route('http**://**/*', r => r.abort());
  const fileUrl = pathToFileURL(join(out, 'standalone.html')).href;
  await page.goto(fileUrl); await page.evaluate(() => document.fonts.ready);
  assert.match(await page.locator('#status').textContent(), /^正常/);
  assert.equal(await page.evaluate(() => document.fonts.check('14px Inter')), true);
  for (const id of ['B1', 'C1', 'D1', 'E1', 'F3', 'G2']) {
    await page.locator('#' + id).scrollIntoViewIfNeeded();
    await page.waitForFunction(id => document.querySelector('#' + id + ' svg path,#' + id + ' svg circle,#' + id + ' svg line'), id);
  }
  const readability = await assertChartReadability(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []); assert.deepEqual(requests, [fileUrl]);
  await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: join(out, 'standalone-390.png'), fullPage: true });
  const result = { status: 'PASS_OFFLINE_PRIVATE_STANDALONE', standaloneSha256: sha256(html), htmlBytes: html.length, canaryFilesBlocked: canaryBlocked, chartsDrawn: 6, ...readability, sameFileFontLoaded: true, normalEmbeddedStatus: true, requests, jsErrors: errors, limitation: 'All cards and details self-contained; unchanged lazy query still requires the matching release data/stocks.json when clicked.' };
  await writeFile(join(out, 'standalone-browser-receipt.json'), canonicalJson(result)); console.log(canonicalJson(result));
} finally { await browser.close(); }
