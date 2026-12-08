#!/usr/bin/env node
// JC-120 受管 PDF 產生器：只由 scripts/course-live/content/builder.py 呼叫。
// 方法沿用 JC-117 preflight（headless Chromium、斷網、page.pdf）與 render-materials.mjs 的 page.pdf。
// 不開 GUI 視窗；所有非 file:/data:/blob: 請求一律中止並記錄，不連外網。
//
//   node render-pdf.mjs --kind deck|a4|css --in <file.html> --out <file.pdf> --report <file.json>
//        --allow-root <sandbox 課程目錄> --policy <public-links.json> --base-path /invest-class/materials/
//
// 只放行 allow-root 底下的 file: 請求。列印前把所有 <a href> 改成學員能用的網址：
// 相對連結以 base-path 解成新站 HTTPS；核准清單外的站內路徑、舊站、loopback、file: 一律拿掉連結。
//
// deck：每個 section.slide 一頁 16:9（1600×900 px）；a4：A4 加頁碼；css：沿用頁面自己的 @page。
// 成功 exit 0；輸入不合格（空白頁、沒有投影頁、破圖、PDF 結構不對）exit 2；用法錯誤 exit 64。
import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const arg = (k) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const kind = arg('kind');
const input = arg('in') && path.resolve(arg('in'));
const out = arg('out') && path.resolve(arg('out'));
const reportPath = arg('report') && path.resolve(arg('report'));
const allowRoot = arg('allow-root') && fs.realpathSync(path.resolve(arg('allow-root')));
const policyFile = arg('policy');
const basePath = arg('base-path');
if (!['deck', 'a4', 'css'].includes(kind) || !input || !out || !reportPath || !fs.existsSync(input) ||
    !allowRoot || !policyFile || !/^\/[^\s]*\/$/.test(basePath || '')) {
  console.error('usage: --kind deck|a4|css --in file.html --out file.pdf --report file.json --allow-root dir --policy file --base-path /x/');
  process.exit(64);
}
const policy = JSON.parse(fs.readFileSync(policyFile, 'utf8'));
const insideRoot = (u) => {
  try {
    const p = fs.realpathSync(decodeURIComponent(new URL(u).pathname));
    return p === allowRoot || p.startsWith(allowRoot + path.sep);
  } catch { return false; }
};

const DECK_W = 1600;
const DECK_H = 900;
const blocked = new Set();
const failed = [];
const pageErrors = [];
const problems = [];

const browser = await chromium.launch({
  headless: true,
  args: ['--disable-background-networking', '--no-first-run', '--disable-component-update'],
});
let report;
try {
  const ctx = await browser.newContext({
    offline: true,
    viewport: kind === 'deck' ? {width: DECK_W, height: DECK_H} : {width: 1240, height: 1754},
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
    acceptDownloads: false,
  });
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    if (/^(data|blob):/i.test(u)) return route.continue();
    if (/^file:/i.test(u) && insideRoot(u)) return route.continue();
    blocked.add(/^file:/i.test(u) ? 'file:(outside allowed inputs)' : u.slice(0, 200));
    return route.abort('internetdisconnected');
  });
  const page = await ctx.newPage();
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (!/^(file|data|blob):/i.test(u)) return;
    failed.push(`${u.slice(0, 160)} ${r.failure()?.errorText || ''}`);
  });
  page.on('pageerror', (e) => pageErrors.push(String(e.message).slice(0, 200)));

  await page.goto(pathToFileURL(input).href, {waitUntil: 'load', timeout: 60000});
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({media: 'print'});
  await page.addStyleTag({
    content: '*{animation:none!important;transition:none!important}body.deck section.slide:last-of-type{break-after:auto!important}',
  });
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
  });
  const dom = await page.evaluate(() => ({
    title: document.title,
    textChars: (document.body?.innerText || '').replace(/\s+/g, '').length,
    slides: document.querySelectorAll('section.slide').length,
    broken: [...document.images].filter((i) => !i.naturalWidth).map((i) => (i.currentSrc || i.src).slice(0, 120)),
  }));
  const linkStats = await page.evaluate(({policy, basePath}) => {
    const origin = policy.origin.replace(/\/$/, '');
    const own = new Set([new URL(origin).hostname, ...policy.legacy_hosts]);
    const approved = new Set([...policy.public_paths, ...policy.login_paths]);
    const loop = /^(127(\.\d{1,3}){3}|localhost|0\.0\.0\.0|\[::1\])$/i;
    const stats = {kept: 0, rewritten: 0, removed: 0};
    for (const a of document.querySelectorAll('a[href]')) {
      const raw = a.getAttribute('href').trim();
      if (raw.startsWith('#')) { a.removeAttribute('href'); stats.removed++; continue; }
      let u;
      try { u = new URL(raw, origin + basePath); } catch { a.removeAttribute('href'); stats.removed++; continue; }
      if (u.protocol === 'mailto:') { stats.kept++; continue; }
      if (!/^https?:$/.test(u.protocol) || loop.test(u.hostname) || u.hostname === 'claude.ai') { a.removeAttribute('href'); stats.removed++; continue; }
      if (own.has(u.hostname)) {
        let p = decodeURIComponent(u.pathname);
        p = policy.aliases[p] || p;
        if (u.port || !approved.has(p)) { a.removeAttribute('href'); stats.removed++; continue; }
        const next = origin + encodeURI(p) + u.search + u.hash;
        if (next !== raw) stats.rewritten++; else stats.kept++;
        a.setAttribute('href', next);
        continue;
      }
      stats.kept++;
    }
    return stats;
  }, {policy, basePath});
  if (dom.textChars < 20) problems.push('page has almost no text');
  if (kind === 'deck' && dom.slides < 1) problems.push('deck has no section.slide');
  if (dom.broken.length) problems.push(`broken images: ${dom.broken.length}`);
  if (failed.length) problems.push(`missing local files: ${failed.length}`);
  if (blocked.has('file:(outside allowed inputs)')) problems.push('page tried to load a file outside the build inputs');

  const footerTemplate = '<div style="font-size:9px;width:100%;text-align:center;color:#555;font-family:sans-serif"><span class="pageNumber"></span> / <span class="totalPages"></span></div>';
  const opts = kind === 'deck'
    ? {width: `${DECK_W}px`, height: `${DECK_H}px`, margin: {top: 0, right: 0, bottom: 0, left: 0}}
    : kind === 'a4'
      ? {format: 'A4', margin: {top: '12mm', right: '10mm', bottom: '14mm', left: '10mm'}, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate}
      : {preferCSSPageSize: true};
  fs.mkdirSync(path.dirname(out), {recursive: true});
  await page.pdf({path: out, printBackground: true, ...opts});

  const bytes = fs.readFileSync(out);
  const head = bytes.subarray(0, 8).toString('latin1');
  const tail = bytes.subarray(Math.max(0, bytes.length - 1024)).toString('latin1');
  const pages = (bytes.toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
  if (!head.startsWith('%PDF-') || !tail.includes('%%EOF')) problems.push('output is not a complete PDF');
  if (pages < 1) problems.push('PDF has no pages');
  if (kind === 'deck' && pages !== dom.slides) problems.push(`PDF pages ${pages} != slides ${dom.slides}`);
  const uris = [...bytes.toString('latin1').matchAll(/\/URI\s*\(((?:\\.|[^\\)])*)\)/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
  const ownHosts = new Set([new URL(policy.origin).hostname, ...policy.legacy_hosts]);
  const approvedPaths = new Set([...policy.public_paths, ...policy.login_paths]);
  for (const u of uris) {
    let parsed;
    try { parsed = new URL(u); } catch { problems.push('PDF link is not a URL'); continue; }
    if (!/^(https?|mailto):$/.test(parsed.protocol)) problems.push(`PDF link scheme ${parsed.protocol}`);
    else if (policy.legacy_hosts.includes(parsed.hostname)) problems.push('PDF link to legacy host');
    else if (ownHosts.has(parsed.hostname) && !approvedPaths.has(decodeURIComponent(parsed.pathname))) problems.push('PDF link to unapproved own path');
  }
  report = {
    kind,
    input: path.basename(input),
    output: path.basename(out),
    bytes: bytes.length,
    pages,
    slides: dom.slides,
    title: dom.title,
    text_chars: dom.textChars,
    links: linkStats,
    pdf_link_hosts: [...new Set(uris.map((u) => { try { return new URL(u).hostname || new URL(u).protocol; } catch { return 'invalid'; } }))].sort(),
    pdf_link_count: uris.length,
    blocked_external_requests: [...blocked],
    failed_local_requests: failed,
    page_errors: pageErrors,
    broken_images: dom.broken,
    problems,
  };
} finally {
  await browser.close();
}
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ok: !problems.length, pages: report.pages, problems}));
if (problems.length) process.exitCode = 2;
