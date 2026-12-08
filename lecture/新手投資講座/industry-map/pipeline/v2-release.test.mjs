import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { coreFixture } from '../test/core-fixtures.mjs';
import { assemble } from './assemble.mjs';
import { ingestEarlyMarket } from './early-market.mjs';
import { publish, verifyRelease, publicFiles } from './publish.mjs';
import { scanPageV2Bytes, PAGE_V2_RELEASE_FILES } from '../render/output-gates-v2.mjs';
import { sha256 } from '../lib/core-data.mjs';
const deadline = '2099-01-01T00:00:00Z';
test('real staged v2 assets are manifested, scanned, copied, immutable and reject tampering', async t => {
  const root = await mkdtemp('/tmp/imap-v2-release-'); t.after(() => rm(root, { recursive: true, force: true }));
  const input = coreFixture(); const one = await publish({ root, input, nextExpectedAt: deadline });
  const files = await verifyRelease(root, one.releaseId); assert.deepEqual(Object.keys(files).sort(), [...PAGE_V2_RELEASE_FILES].sort());
  const manifest = JSON.parse(await readFile(join(root, 'manifests', one.releaseId + '.json')));
  for (const [name, bytes] of Object.entries(files)) {
    assert.equal(sha256(bytes), manifest.files[name].sha256);
    assert.deepEqual(bytes, await readFile(join(one.staging, name)));
    assert.throws(() => scanPageV2Bytes({ ...files, [name]: Buffer.concat([bytes, Buffer.from('PRIVATE_RESOURCE_CANARY')]) }, { allowedFiles: PAGE_V2_RELEASE_FILES, canaries: ['PRIVATE_RESOURCE_CANARY'] }), /G-REND-02/);
  }
  assert.ok(manifest.gates.includes('G-DET-01')); assert.ok(manifest.codeClosure['lecture/新手投資講座/industry-map/render/page-v2-client.js']);
  await writeFile(join(one.path, 'assets/fonts/OFL.txt'), 'changed'); await assert.rejects(verifyRelease(root, one.releaseId), /G-PUB-01/);
});
test('synthetic previous-session early v2 uses prior-date heat, KPI and a working lazy stock query', async t => {
  const root = await mkdtemp('/tmp/imap-v2-prior-'); t.after(() => rm(root, { recursive: true, force: true }));
  const prior = coreFixture('2026-10-12'); prior.releaseId = assemble(prior).packet.packet.releaseId; prior.assembled = assemble(prior).assembled;
  const current = coreFixture('2026-10-13'); const documents = Object.fromEntries(['TWSE','TPEx'].map(m => [m, { date: '20261013', stat: 'OK', tables: [{ fields: m === 'TWSE' ? ['證券代號','證券名稱','收盤價','漲跌(+/-)','漲跌價差'] : ['代號','名稱','收盤','漲跌'], data: current.market.stocks.filter(r => r.market === m).map(r => m === 'TWSE' ? [r.code,r.name,r.close,'+','0'] : [r.code,r.name,r.close,'0']) }] }]));
  const { snapshot } = await ingestEarlyMarket({ tradeDate: current.market.tradeDate, calendar: current.calendar, judgment: current.judgment, root, fetchImpl: async url => Response.json(documents[String(url).includes('twse.com') ? 'TWSE' : 'TPEx']) });
  const input = { ...current, scope: 'critical-early', market: snapshot, fullMarket: prior.market, marketBaseline: prior.market, baseline: prior, releaseId: '20261013-1510-12345678' };
  const published = await publish({ root, input, nextExpectedAt: deadline });
  const files = await verifyRelease(root, published.releaseId); files['status.json'] = await readFile(join(root,'site/status.json'));
  assert.match(String(files['index.html']), /全市場資料截至 2026-10-12\(Mon\)/);
  const server = createServer((req,res) => { const key = req.url === '/' ? 'index.html' : req.url.slice(1); res.writeHead(files[key] ? 200 : 404, { 'Content-Type': key.endsWith('.html') ? 'text/html; charset=utf-8' : key.endsWith('.woff2') ? 'font/woff2' : 'application/json' }); res.end(files[key] ?? '{}'); });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  try {
    const page = await browser.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    for (const width of [1280,390,375]) {
      await page.setViewportSize({ width, height: 900 }); await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' });
      await page.waitForFunction(()=>!document.getElementById('status').textContent.includes('尚未讀回'));
      assert.match(await page.locator('#status').textContent(), /^正常/);
      assert.match(await page.locator('.hero-chart .srcline').innerText(), /列距不代表價差/);
      await page.locator('#load-stocks').click(); await page.waitForFunction(() => document.getElementById('load-stocks').hidden);
      await page.locator('#stock-search').fill('3231'); assert.equal(await page.locator('#query-result tbody tr').count(), 1);
      assert.match(await page.locator('#query-status').textContent(), /2026-10-12\(Mon\)/);
      assert.match(await page.locator('#query-result').textContent(), /2026-10-12\(Mon\)/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
});

test('publication file producer rejects missing factors and unexplained seats while accepting complete notes', () => {
  const input = coreFixture();
  const result = assemble(input);
  assert.doesNotThrow(() => publicFiles(result, input.market, input));
  const missing = structuredClone(result); const row = missing.packet.packet.directions[0];
  row.factorGaps = row.factorGaps.filter(g => g.factor !== '財'); row.scores.breakdown.財 = 0;
  assert.throws(() => publicFiles(missing, input.market, input), /G-REND-01/);
  const unexplained = structuredClone(result); const r = unexplained.packet.packet.directions[0];
  Object.assign(r, { seat: 'watch', seatExclusions: [], majorGaps: [] });
  r.scores.total = 60; r.valuation.comparable = true;
  r.valuation.upsidePct = { exact: '20/1', display: '20.00' };
  assert.throws(() => publicFiles(unexplained, input.market, input), /G-REND-01/);
});
