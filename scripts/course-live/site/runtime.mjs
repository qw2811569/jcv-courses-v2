// 遊戲／翻頁執行版：從受信程式根（審查過的 repo SHA）複製，換掉成品裡的舊 QR 與舊網址。
// repo 原件（9/29 歷史版）不改；HA 安裝後重啟服務才生效。
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {CODE_ROOT, COURSE_DIR, SITE_DIR} from './config.mjs';
import {qrPng, qrSvg} from './qr.mjs';
import {publishRelease, SiteError} from './release.mjs';
import {rewriteLegacyUrls} from './rewrite.mjs';

const PENDING_SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150" role="img" aria-label="課後連結待核准"><rect width="150" height="150" fill="#fff" stroke="#999"/><text x="75" y="70" font-size="16" text-anchor="middle" fill="#555">課後連結</text><text x="75" y="94" font-size="16" text-anchor="middle" fill="#555">待核准</text></svg>');
const GAME_SKIP = /(^|\/)(deploy\/|[^/]*\.test\.mjs$|[^/]*\.md$)/;

function listFiles(base, rel = '') {
  const out = [];
  for (const entry of fs.readdirSync(path.join(base, rel), {withFileTypes: true})) {
    const child = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.name.startsWith('.')) continue;
    if (entry.isSymbolicLink()) throw new SiteError('unsafe_source', child);
    if (entry.isDirectory()) out.push(...listFiles(base, child));
    else if (entry.isFile()) out.push(child);
  }
  return out;
}

function replaceDataUri(html, originalPng, replacement, label) {
  const needle = `data:image/png;base64,${originalPng.toString('base64')}`;
  const count = html.split(needle).length - 1;
  if (count < 1) throw new SiteError('legacy_qr_not_found', label);
  return {html: html.split(needle).join(replacement), count};
}

export function buildRuntimeFiles(site, codeRoot = CODE_ROOT) {
  const course = path.join(codeRoot, COURSE_DIR);
  const read = rel => fs.readFileSync(path.join(course, rel));
  const url = route => site.publicOrigin + route;
  const files = [];
  const report = {};

  for (const rel of listFiles(path.join(course, 'stock-game-929'))) {
    if (GAME_SKIP.test(rel)) continue;
    let bytes = read(`stock-game-929/${rel}`);
    if (rel === 'join-qr.svg') {
      bytes = qrSvg(url('/invest-class/game-929/player.html'), {label: '掃描加入A 航商六回合市場遊戲'});
      report[rel] = 'regenerated';
    } else if (rel === 'v2-mode/join-qr.png') {
      bytes = qrPng(url('/invest-class/game-929/real-v2/player.html'));
      report[rel] = 'regenerated';
    } else if (rel === 'projection.html' || rel === 'v2-mode/projection.html') {
      let {text, stats} = rewriteLegacyUrls(bytes.toString('utf8'), site);
      if (rel === 'projection.html') {
        // 投影頁加入區把短網址拆成「主機<br>/invest-class/game-929/」兩行顯示（無 scheme 的純文字）。
        const display = `>${site.legacyHosts[0]}<br>/invest-class/game-929/<`;
        stats.display = text.split(display).length - 1;
        text = text.split(display).join(`>${site.publicHost}<br>/invest-class/game-929/<`);
      }
      bytes = Buffer.from(text);
      report[rel] = stats;
    }
    files.push({path: `stock-game-929/${rel}`, bytes});
  }
  if (!(report['projection.html']?.replaced >= 1) || report['projection.html'].display !== 1) throw new SiteError('legacy_url_not_found', 'stock-game-929/projection.html');

  for (const rel of ['server.mjs', 'rounds.json']) files.push({path: `game-live/${rel}`, bytes: read(`game-live/${rel}`)});

  let deck = read('presenter-sync/deck.html').toString('utf8');
  const svgUri = route => `data:image/svg+xml;base64,${qrSvg(url(route)).toString('base64')}`;
  const qrRoute = target => {
    const route = site.qr[target];
    if (!route) throw new SiteError('unknown_qr_target', target);
    return route;
  };
  const game = replaceDataUri(deck, read('stock-game-929/v2-mode/join-qr.png'), svgUri(qrRoute(site.deckQr.game)), 'deck game QR');
  // 第 44 頁課後 QR：原落點 after-class-929 未逐頁核准。沒有核准 target 時換成「不是 QR」的文字圖，不指向任何網址。
  const afterClass = site.deckQr.afterClass ? svgUri(qrRoute(site.deckQr.afterClass)) : `data:image/svg+xml;base64,${PENDING_SVG.toString('base64')}`;
  const share = replaceDataUri(game.html, read('assets/after-class-929-qr.png'), afterClass, 'deck after-class QR');
  let deckHtml = share.html;
  let pendingLinks = 0;
  if (!site.deckQr.afterClass) {
    // 同一頁的連結文字也指向未核准的 9/29 課後頁（舊站網址）：換成純文字，不留可點或可抄的舊網址。
    const anchor = `<a href="after-class-929.html" target="_blank" rel="noopener">${site.legacyHosts[0]}/invest-class/materials/after-class-929.html</a>`;
    pendingLinks = deckHtml.split(anchor).length - 1;
    if (pendingLinks !== 1) throw new SiteError('legacy_url_not_found', 'deck after-class link');
    deckHtml = deckHtml.split(anchor).join('<span>課後連結待核准</span>');
  }
  const {text, stats} = rewriteLegacyUrls(deckHtml, site);
  stats.pendingLinks = pendingLinks;
  deck = text;
  report['presenter-sync/deck.html'] = {gameQr: game.count, afterClassQr: site.deckQr.afterClass ? share.count : 0, afterClassPlaceholder: site.deckQr.afterClass ? 0 : share.count, ...stats};
  files.push({path: 'presenter-sync/server.mjs', bytes: read('presenter-sync/server.mjs')});
  files.push({path: 'presenter-sync/deck.html', bytes: Buffer.from(deck)});
  files.push({path: 'presenter-sync/notes.html', bytes: read('presenter-sync/notes.html')});
  return {files, report};
}

// 要切到的執行版先對現有盤面副本試開；不相容就丟 state_incompatible，呼叫端不切換，盤面原封不動。
// 正向更新與 rollback --root runtime 都走這裡。
export function checkStateCompat(install, dir) {
  const run = spawnSync(install.node ?? process.execPath, [path.join(SITE_DIR, 'compat-check.mjs'), dir, install.stateRoot], {encoding: 'utf8', timeout: 120_000});
  let compat;
  try { compat = JSON.parse(run.stdout); } catch { compat = {ok: false, incompatible: [{service: '*', error: 'compat check did not run'}]}; }
  if (!compat.ok) throw Object.assign(new SiteError('state_incompatible'), {compat});
  return compat;
}

export function packageRuntime(site, install, {codeRoot = CODE_ROOT, sourceSha = null} = {}) {
  if (sourceSha !== null && !/^[0-9a-f]{40}$/.test(sourceSha)) throw new SiteError('bad_source_sha');
  const {files, report} = buildRuntimeFiles(site, codeRoot);
  const source = sourceSha;
  let compat = null;
  const beforeSwitch = dir => { compat = checkStateCompat(install, dir); };
  const result = publishRelease(install.runtimeRoot, files, {kind: 'runtime', publicOrigin: site.publicOrigin, source, report, reason: 'runtime'}, {keep: site.limits.keepReleases, beforeSwitch});
  return {...result, compat};
}
