import { chromium } from '../../../../../../node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const target = path.resolve(process.env.COURSE_HTML || 'docs/self-media/lecture/新手投資講座/分享教材/market-observer.html');
const url = 'https://34-80-207-76.sslip.io/invest-class/materials/market-observer.html';
const output = path.resolve('docs/self-media/lecture/新手投資講座/完整備課網站驗收/2026-09-20-R93-map/live-browser.json');
const html = await fs.readFile(target);
const browser = await chromium.launch({ headless: true, executablePath: '/Users/chenkuichen/Library/Caches/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
const results = {};
for (const [name, width] of [['desktop1280', 1280], ['mobile390', 390]]) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.locator('.score-card').first().waitFor();
  assert.equal(await page.locator('#candidate-comparison .score-card').count(), 6);
  assert.equal(await page.locator('#candidate-comparison li').count(), 8);
  const checks = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.score-card')];
    return {
      viewport: innerWidth,
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
      scoreCardCount: cards.length,
      scoreCardsVisible: cards.length > 0 && cards.every(card => {
        const r = card.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }),
    };
  });
  assert.equal(checks.horizontalOverflow, false, `${name}: horizontal overflow`);
  assert.equal(checks.scoreCardsVisible, true, `${name}: score cards not visible`);
  assert.deepEqual(errors, [], `${name}: JS errors`);
  results[name] = { ...checks, errors };
  await context.close();
}
await browser.close();
const result = { html_sha256: crypto.createHash('sha256').update(html).digest('hex'), target, results };
await fs.writeFile(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
