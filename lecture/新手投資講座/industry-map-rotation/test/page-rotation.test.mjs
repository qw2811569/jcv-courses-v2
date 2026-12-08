// TEST/SYNTHETIC. Offline U5 producer + real Chromium; no live/preview entry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { JSDOM } from 'jsdom';
import { pageFixture, scenarios } from './page-rotation-fixtures.mjs';
import { assertLegacyEqual } from './candidate-market-fixtures.mjs';
import { coreFixture } from '../../industry-map/test/core-fixtures.mjs';
import { assemble as legacyAssemble } from '../../industry-map/pipeline/assemble.mjs';
import { publicFiles } from '../../industry-map/pipeline/publish.mjs';
import { pageRotationFiles, rotationLabels } from '../render/page-rotation-adapter.mjs';
import { renderPageRotation, pendingReasons } from '../render/page-rotation.mjs';
import { rotationChartData } from '../render/page-rotation-chart-data.mjs';
import { memoryReceipt } from '../rotation/state.mjs';

test('U6 no-policy U0 full/critical-early/valid carry/STOP golden bytes, asset list and fingerprints BYTE_EQUAL', async t => {
  await assertLegacyEqual(t);
  const options = { ...coreFixture(), releaseId: '20261012-2000-12345678' };
  const output = legacyAssemble(options), expected = publicFiles(output, options.market, options);
  const actual = pageRotationFiles({ policy: null, legacyResult: output, legacyMarket: options.market, legacyOptions: options,
    get engineOptions() { throw Error('no-policy U5 read'); } });
  assert.deepEqual(actual, expected);
  console.log('U6 DISPATCH: absent policy -> same legacy index/packet/assets bytes; new assets=0');
});

test('U6 TEST/SYNTHETIC U5 packets preserve twenty cards, nulls, same-day ranks and exclusive coverage', async t => {
  for (const scenario of scenarios) await t.test(scenario, async t => {
    const f = await pageFixture(t, scenario), p = f.packet.value;
    const dom = new JSDOM(f.html).window.document;
    assert.equal(dom.querySelectorAll('.direction-card').length, 20);
    assert.equal(dom.querySelectorAll('[data-direction-row]').length, 20);
    const c = p.coverage;
    assert.equal(c.active + c.carried + c.pending, 20);
    assert.equal(dom.querySelector('#active-coverage').textContent, `${c.active}/20`);
    assert.equal(dom.querySelector('#carried-count').textContent, String(c.carried));
    assert.equal(dom.querySelector('#pending-count').textContent, String(c.pending));
    for (const row of p.directions) {
      const card = dom.querySelector(`.direction-card[data-direction-id="${row.directionId}"]`);
      assert.equal(card.querySelector('[data-date]').dataset.date, p.evaluationDate);
      assert.equal(card.querySelector('[data-coverage]').dataset.coverage, `${c.active}/20`);
      if (row.availability !== 'active') for (const key of ['close', 'rank', 'score', 'upside'])
        assert.equal(card.querySelector(`[data-metric="${key}"]`).textContent, '待補');
      else assert.equal(row.rank, 1 + p.directions.filter(r => r.availability === 'active' && r.scores.total > row.scores.total).length);
    }
    const chart = rotationChartData(p);
    if (!c.active) {
      assert.equal(chart, null); assert.equal(dom.querySelectorAll('.charts svg,.chart-text tr').length, 0);
    } else {
      assert.deepEqual(new Set(chart.directionIds), new Set(p.directions.filter(r => r.availability === 'active').map(r => r.directionId)));
      for (const r of p.directions.filter(r => r.availability !== 'active')) {
        assert.ok(!chart.data.top.some(v => v.name === r.representative.name));
        assert.ok(!dom.querySelector('.charts').textContent.includes(r.representative.name));
      }
    }
    assert.doesNotMatch(f.html, /NaN|Infinity|PRIVATE OWNER CANARY|ownerRef|reviewer|internalRef|TEST independent reviewer/);
    if (scenario === 'partial') assert.equal(c.active, 19);
    if (scenario === 'empty') assert.equal(c.active, 0);
    if (scenario === 'pin') assert.match(dom.querySelector('.direction-card').textContent, /釘選.*2026-11-16 至 2026-12-11/s);
    if (scenario === 'pin-invalid') assert.match(dom.querySelector('.direction-card').textContent, /不會自行換成別家公司/);
    if (scenario === 'handover') assert.match(dom.querySelector('.direction-card').textContent, /前任 9000 · 換手日 2026-11-23/);
    if (scenario === 'no-priority') assert.equal(dom.querySelector('h1').textContent, '今天沒有優先研究席');
    if (scenario === 'peer-missing') assert.match(dom.querySelector('.direction-card').textContent, /同業缺少有效價格/);
    if (scenario === 'carry') {
      assert.deepEqual([c.active, c.carried, c.pending], [17, 3, 0]);
      for (const field of dom.querySelectorAll('.carry-field')) {
        assert.match(field.textContent, /來源 2026-11-13 · 2026Q2/);
        assert.match(field.textContent, /2026-11-18 23:59:59.999（台北時間）/);
      }
    }
    if (scenario === 'expired') {
      assert.deepEqual([c.active, c.carried, c.pending], [17, 0, 3]);
      assert.equal(dom.querySelectorAll('.carry-box').length, 0);
      assert.throws(() => f.f.read());
    }
    console.log(`U6 ${scenario}: ${p.evaluationDate} active=${c.active}/20 carried=${c.carried} pending=${c.pending}; cards=20; current nulls preserved`);
    if (scenario === 'full') assert.equal(f.files()['index.html'], f.html);
  });
});

test('U6 refuses mismatched packet/selection/state/pin and invalid current values; private supplemental data never reaches HTML', async t => {
  const f = await pageFixture(t, 'pin'), p = structuredClone(f.packet.value);
  p.selectionRef.sha256 = '0'.repeat(64);
  assert.throws(() => rotationLabels(p, { ...f.result.admitted, pins: f.request.engineOptions.pins }), { code: 'ROTATION_PAGE_BINDING' });
  const stale = structuredClone(f.result.admitted.nextState.value);
  stale.directions[0].lastEvaluatedDate = '2026-11-13';
  assert.throws(() => rotationLabels(f.packet.value, { ...f.result.admitted, nextState: memoryReceipt(stale), pins: f.request.engineOptions.pins }), { code: 'ROTATION_PAGE_BINDING' });
  const pending = await pageFixture(t, 'partial'), bad = structuredClone(pending.packet.value);
  bad.directions[0].rank = 1;
  assert.throws(() => renderPageRotation(bad, { labels: pending.labels }), { code: 'ROTATION_NULL' });
  const privatePin = structuredClone(f.request.engineOptions.pins[0].value); privatePin.code = '9999';
  assert.throws(() => rotationLabels(f.packet.value, { ...f.result.admitted, pins: [memoryReceipt(privatePin)] }), { code: 'ROTATION_PAGE_BINDING' });
  // Supplemental fields are whitelisted, not raw selection/pin/review JSON.
  assert.doesNotMatch(f.html, /PRIVATE OWNER CANARY|ownerRef|"path"|"candidates"|researchSliceRef|approvedAt/);
});

test('U6 return after cross-day: page lifecycle rechecks saved snapshot/carry immediately and resumes periodic expiry', async t => {
  const f = await pageFixture(t, 'carry');
  const client = readFileSync(new URL('../render/page-rotation-client.js', import.meta.url), 'utf8');
  // Controlled lifecycle events and clock, not a claim of native bfcache use.
  // Use the real U5 packet HTML and unchanged browser client as the consumer.
  for (const returnBeforeExpiry of [false, true]) {
    const dom = new JSDOM(f.html, { runScripts: 'outside-only' }), { window } = dom;
    t.after(() => window.close());
    const BaseDate = window.Date;
    let now = Date.parse(f.packet.value.cutoffAt), sequence = 0;
    const timers = new Map();
    window.Date = class extends BaseDate {
      constructor(...args) { super(...(args.length ? args : [now])); }
      static now() { return now; }
    };
    window.setInterval = callback => { timers.set(++sequence, callback); return sequence; };
    window.clearInterval = id => timers.delete(id);
    window.eval(client);
    const read = () => ({ warningHidden: window.document.getElementById('snapshot-age').hidden,
      expired: window.document.querySelectorAll('.carry-expired').length, timers: timers.size });
    assert.deepEqual(read(), { warningHidden: true, expired: 0, timers: 1 });
    window.dispatchEvent(new window.PageTransitionEvent('pagehide', { persisted: true }));
    assert.equal(timers.size, 0);
    now = Date.parse(returnBeforeExpiry ? '2026-11-18T23:59:59+08:00' : '2026-11-19T00:00:00+08:00');
    window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
    assert.deepEqual(read(), { warningHidden: false, expired: returnBeforeExpiry ? 0 : 6, timers: 1 });
    // A duplicate pageshow must not accumulate timers; a later timer tick must
    // catch expiry without a reload or another page transition.
    window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
    assert.equal(timers.size, 1);
    now = Date.parse('2026-11-19T00:00:30+08:00');
    for (const callback of timers.values()) callback();
    assert.deepEqual(read(), { warningHidden: false, expired: 6, timers: 1 });
    window.dispatchEvent(new window.PageTransitionEvent('pagehide', { persisted: true }));
    assert.equal(timers.size, 0);
    window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
    assert.deepEqual(read(), { warningHidden: false, expired: 6, timers: 1 });
    assert.equal(window.document.getElementById('active-coverage').textContent, '17/20');
    console.log(`LIFECYCLE returnBeforeExpiry=${returnBeforeExpiry}: stale warning shown; expired=6; timers=1 after return/tick/repeated navigation; dated coverage=17/20`);
  }
});

test('U6 missing price windows and expired research have different plain-language reasons', () => {
  const row = { availability: 'pending', reasonCodes: ['ROTATION_WINDOW_MISSING'] };
  const missingWindow = pendingReasons(row).join('');
  assert.match(missingWindow, /價格區間/);
  assert.doesNotMatch(missingWindow, /過期/);
  const stale = pendingReasons({ ...row, reasonCodes: ['FILINGS_RESEARCH_STALE'] }).join('');
  assert.match(stale, /研究或財報資料已過期/);
  assert.doesNotMatch(stale, /價格區間/);
});

test('U6 real Chromium at 390x844 and 1280x800: all synthetic scenarios, filters, chart controls and cross-day expiry', async t => {
  const scratch = await mkdtemp(join(tmpdir(), 'imap-U6-browser-TEST-SYNTHETIC-'));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const screenshots = process.env.JC80_SCREENSHOT_DIR ?? scratch;
  await mkdir(screenshots, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  for (const scenario of scenarios) {
    const f = await pageFixture(t, scenario);
    for (const [width, height] of [[390, 844], [1280, 800]]) await t.test(`${scenario} ${width}x${height}`, async () => {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      const errors = [], network = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => { network.push(route.request().url()); return route.abort(); });
      // Render at the packet's cutoff; expiry is then advanced explicitly below.
      await page.clock.install({ time: new Date(f.packet.value.cutoffAt) });
      await page.setContent(f.html, { waitUntil: 'load' });
      assert.equal(await page.locator('.direction-card:visible').count(), width < 760 ? 20 : 0);
      assert.equal(await page.locator('[data-direction-row]:visible').count(), width >= 760 ? 20 : 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await page.locator('#evaluation-date').textContent(), f.packet.value.evaluationDate);
      await page.screenshot({ path: join(screenshots, `${scenario}-${width}x${height}.png`) });
      await page.selectOption('#availability-filter', 'waiting');
      assert.match(await page.locator('#filter-status').textContent(), new RegExp(`顯示 ${f.packet.value.coverage.pending} 個方向`));
      await page.selectOption('#availability-filter', '');
      if (f.packet.value.coverage.active) {
        await page.locator('#E1').scrollIntoViewIfNeeded();
        await page.locator('#E1 .chart-replay').click();
        const direction = rotationChartData(f.packet.value).rows[0].direction;
        await page.selectOption('#parallel-picker', direction);
        assert.match(await page.locator('#parallel-readout').textContent(), /轉.*財/);
        assert.ok(await page.locator('#E1-chart g[data-direction]').count() > 0);
        await page.locator('#B1').scrollIntoViewIfNeeded();
        await page.locator('#B1 .chart-replay').click();
        const hit = page.locator('#B1-chart [role="button"]').first();
        if (await hit.count()) {
          await hit.focus(); await page.keyboard.press('Enter');
          assert.match(await page.locator('#B1-readout').textContent(), /分.*%/);
        }
        await page.locator('#C1 .chart-replay').click();
        await page.locator('#D1 .chart-replay').click();
        await page.locator('#G2 .chart-replay').click();
        assert.equal(await page.locator('.chart-error').count(), 0);
      }
      if (scenario === 'carry') {
        // Exercise the browser's lifecycle event contract with a controlled
        // clock; this does not assert that Chromium chose its native bfcache.
        await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
        await page.clock.setSystemTime(new Date('2026-11-19T00:00:00+08:00'));
        await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
        assert.equal(await page.locator('#snapshot-age').isVisible(), true);
        assert.equal(await page.locator('.carry-expired').count(), 6);
        await page.clock.runFor(30001);
        assert.equal(await page.locator('.carry-expired').count(), 6);
        assert.match(await page.locator('[data-carry-state]').first().textContent(), /沿用已到期/);
        // These are dated snapshot counts, not freshly computed today counts.
        assert.equal(await page.locator('#active-coverage').textContent(), '17/20');
      }
      assert.deepEqual(errors, []); assert.deepEqual(network, []);
      console.log(`BROWSER ${scenario} ${width}x${height}: PASS; overflow=0; pageerrors=0; external requests=0`);
      await page.close();
    });
  }
});
