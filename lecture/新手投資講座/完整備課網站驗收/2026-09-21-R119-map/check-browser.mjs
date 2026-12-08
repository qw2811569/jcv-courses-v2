import { chromium } from '../../../../../../node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const target = path.resolve(process.env.COURSE_HTML || 'docs/self-media/lecture/新手投資講座/分享教材/market-observer.html');
const url = process.env.COURSE_URL || 'https://34-80-207-76.sslip.io/invest-class/materials/market-observer.html';
const output = path.resolve('docs/self-media/lecture/新手投資講座/完整備課網站驗收/2026-09-21-R119-map/browser.json');
const html = await fs.readFile(target);
const browser = await chromium.launch({ headless: true, executablePath: '/Users/chenkuichen/Library/Caches/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
const forbidden = ['回課後研究室', '主講簡報', '20方向與四因子', '全市場數據底稿', '看全部產業', '資料怎麼看'];
const results = {};
for (const [name, width] of [['desktop1280', 1280], ['mobile390', 390], ['mobile375', 375]]) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.locator('#selection-verdict').waitFor();
  const checks = await page.evaluate((forbiddenLabels) => {
    const verdict = document.querySelector('#selection-verdict');
    const bodyText = document.body.innerText;
    return {
      viewport: innerWidth,
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
      verdictVisible: Boolean(verdict && verdict.getBoundingClientRect().height > 0),
      prioritySeats: document.querySelectorAll('#selection-verdict .verdict-columns > div:first-child li').length,
      watchSeats: document.querySelectorAll('#selection-verdict .verdict-columns > div:nth-child(2) li').length,
      topRows: document.querySelectorAll('#selection-verdict .verdict-table tbody tr').length,
      forbiddenLabels: forbiddenLabels.filter(label => bodyText.includes(label)),
    };
  }, forbidden);
  assert.equal(checks.horizontalOverflow, false, `${name}: horizontal overflow`);
  assert.equal(checks.verdictVisible, true, `${name}: selection verdict is not visible`);
  assert.equal(checks.prioritySeats, 5, `${name}: priority seat count`);
  assert.equal(checks.watchSeats, 2, `${name}: watch seat count`);
  assert.equal(checks.topRows, 5, `${name}: verdict table rows`);
  assert.deepEqual(checks.forbiddenLabels, [], `${name}: internal nav labels leaked`);
  assert.deepEqual(errors, [], `${name}: JS errors`);
  results[name] = { ...checks, errors };
  await context.close();
}
await browser.close();
const result = { url, html_sha256: crypto.createHash('sha256').update(html).digest('hex'), target, results };
await fs.writeFile(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
