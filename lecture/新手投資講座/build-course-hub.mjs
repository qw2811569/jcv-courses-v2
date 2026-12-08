// Build the single VM entry point. Keep this separate from the generated
// classroom pages so a stale hand-maintained hub cannot silently ship.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const C = import.meta.dirname;
const out = path.join(C, '分享教材', 'course-hub.html');
const valuationSource = path.join(C, '估值三把尺_九堂互動課.html');
const valuationAsset = path.join(C, '分享教材', 'valuation-ai-ccl.html');
const afterClassAsset = path.join(C, '分享教材', 'after-class.html');
const gameScenario = JSON.parse(fs.readFileSync(path.join(C, 'stock-game-929', 'scenario.json'), 'utf8'));
const artifact = 'https://claude.ai/code/artifact/145917dc-6c65-412d-a76b-b6b77d9a988a';
const publicBase = 'https://34-80-207-76.sslip.io/invest-class/';
const materialsManifest = JSON.parse(fs.readFileSync(path.join(C, 'current-materials-manifest.json'), 'utf8'));
// The hub is a local generated asset.  It must advertise the local content
// round while publish_drift is open; otherwise a rebuilt local page can still
// claim that it is the older published round.
const release = materialsManifest.local_content_release || materialsManifest.version;
const updated = materialsManifest.updated;
const classroomHTML = fs.readFileSync(path.join(C, '分享教材/classroom.html'), 'utf8');
const slideCount = (classroomHTML.match(/<section class="slide(?: [^"]*)?" data-slide/g) || []).length;
assert.ok(slideCount > 0, 'course hub requires a built classroom with slides');
const classroom929HTML = fs.readFileSync(path.join(C, '分享教材/classroom-929.html'), 'utf8');
const classroom929RouteHTML = fs.readFileSync(path.join(C, '分享教材/classroom-929-route.html'), 'utf8');
const slide929RouteCount = (classroom929RouteHTML.match(/<section class="slide(?: [^"]*)?" data-slide/g) || []).length;
assert.equal(slide929RouteCount, 44, '9/29 Taipei live route deck must contain 44 slides');
const slide929Count = (classroom929HTML.match(/<section class="slide(?: [^"]*)?" data-slide/g) || []).length;
assert.equal(slide929Count, 70, '9/29 Taipei deck must contain twenty individual factor cases');
const localLinks = [
  'classroom.html', 'classroom-929-route.html', 'course-hub-929.html', 'after-class.html', 'after-class-929.html', 'pen-market-game.html',
  'market-observer.html', 'market-observer-929.html', 'arrival.html', 'valuation-ai-ccl.html', 'pen-game-control.html', 'factor-929.html'
];
assert.ok(fs.existsSync(valuationSource), `nine-lesson valuation source missing: ${valuationSource}`);
assert.ok(fs.existsSync(afterClassAsset), `course after-class page missing: ${afterClassAsset}`);
if (process.argv.includes('--write')) fs.copyFileSync(valuationSource, valuationAsset);
for (const href of localLinks) {
  assert.ok(fs.existsSync(path.resolve(path.dirname(out), href)), `course hub local link missing: ${href}`);
}
// The service pages are published by the VM as canonical routes.  They are
// not copied into 分享教材/, so a relative link to the local lecture source
// would pass the local build but 404 from the public VM release.
const publicLinks = {
  course: `${publicBase}course/`,
  signup: `${publicBase}signup/`,
  host: `${publicBase}host/`,
  dashboard: `${publicBase}dashboard/`,
  game929: `${publicBase}game-929/real-v2/projection.html`,
  game929player: `${publicBase}game-929/real-v2/player.html`,
  pdf: `${publicBase}materials/招生簡章-2026-09-20.pdf`
};

const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const card = ({href, tag, title, desc, kind=''}) => `<article class="card ${kind}"><a href="${esc(href)}"><div class="tag">${esc(tag)}</div><h2>${esc(title)}</h2><div class="desc">${esc(desc)}</div></a></article>`;

const html = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>台股波段實戰分享會｜課程入口</title>
<style>
:root{--paper:#f5f0e6;--ink:#24231f;--muted:#6f6a60;--red:#b64b35;--line:#d8cdbb;--card:#fffdf7;--blue:#285f77}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Noto Sans TC","PingFang TC",sans-serif;line-height:1.7}
main{max-width:980px;margin:0 auto;padding:clamp(24px,5vw,64px) clamp(18px,4vw,42px) 70px}.eyebrow{font-size:.78rem;letter-spacing:.16em;color:var(--red);font-weight:700}.rule{height:3px;width:54px;background:var(--red);margin:16px 0 22px}h1{font-size:clamp(2rem,5vw,3.6rem);line-height:1.15;letter-spacing:.02em;margin:0 0 12px}h2{font-size:1.25rem;margin:0 0 10px}p{margin:7px 0}.lead{font-size:1.05rem;max-width:720px}.meta{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0 32px}.pill{border:1px solid var(--line);background:#fbf7ed;padding:6px 12px;border-radius:999px;font-size:.9rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:18px}.card{background:var(--card);border:1px solid var(--line);padding:20px 20px 18px;min-height:158px;box-shadow:0 2px 0 rgba(53,39,24,.04)}.card.primary{border-top:5px solid var(--red)}.card.public{border-top:5px solid var(--blue)}.card.private{border-top:5px solid #8b7654;background:#fbf5e9}.card a{color:inherit;text-decoration:none;display:block;height:100%}.card a:hover h2{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}.tag{font-size:.75rem;letter-spacing:.1em;color:var(--muted);font-weight:700}.desc{color:#57534b;font-size:.92rem;line-height:1.55;margin-top:8px}.small{font-size:.84rem;color:var(--muted)}footer{border-top:1px solid var(--line);margin-top:40px;padding-top:18px;color:var(--muted);font-size:.85rem}footer a{color:var(--blue)}
@media(max-width:560px){main{padding-top:32px}.card{min-height:0}.meta{margin-bottom:24px}}
</style>
</head>
<body>
<main>
  <div class="eyebrow">2026.09.29 臺北場 · 2026.09.20 高雄場</div><div class="rule"></div>
  <h1>台股下半年波段實戰分享會<br>課程入口</h1>
  <p class="lead">9/29 臺北場請開新版投影簡報：四因子二十例各有一頁，逐檔列出轉、缺、漲、財與真實日 K。9/20 高雄場的簡報和課後教材保留在下方。</p>
  <div class="meta"><span class="pill">9/29 臺北場現場簡報：${slide929RouteCount} 頁</span><span class="pill">9/20 高雄場：駁二２號共創基地 D 教室</span><span class="pill">9/20 上半場 95 分鐘（含兩次休息）</span><span class="pill">9/20 下半場 55 分鐘</span><span class="pill">課後分享連結免帳密</span><span class="pill">高雄場教材 ${release}；臺北場四因子另更新</span></div>
  <h2>9/29 臺北場先開</h2><p><a href="course-hub-929.html">開啟臺北場專用總入口 ↗</a></p><section class="grid">
    ${card({href:'classroom-929-route.html',tag:'01 · 臺北場現場投影',title:'9/29 課堂簡報',desc:slide929RouteCount+'頁現場路線版：從十輪真假消息、真實日 K，接回本人交易、四因子、產業與三把尺。',kind:'primary'})}
    ${card({href:'factor-929.html',tag:'現場展示 · 20 檔逐例',title:'四因子 20 例專頁',desc:'每檔可回看新聞後最高漲幅、期末與真實日 K；現場挑案例展示。',kind:'public'})}
    ${card({href:artifact,tag:'講師專用 · 私人備稿',title:'9/29 原本的完整備稿',desc:'Claude 原生私人備課網站，需講師帳號權限；十輪新版已與本機備稿逐位元組核對。',kind:'private'})}
    ${card({href:publicLinks.game929,tag:'02 · 臺北場開場遊戲',title:'十回合股市小劇場：現場投影',desc:'十回合逐步揭曉雙消息卡；隨機主力，身分與起始條件終局揭曉。市場不設有限張數；投影同步顯示全場決策與真實歷史成交價，並於第十回合後下一交易日按持股未實現價值加現金計算終局。',kind:'public'})}
    ${card({href:publicLinks.game929player,tag:'臺北場學員互動',title:'十回合遊戲學員頁',desc:'學員掃碼參與十回合；一般玩家以 100 萬元模擬資金下單，買賣動作不限次數。隨機主力，身分與起始條件終局揭曉；第十回合後下一交易日按持股未實現價值加現金計算終局。',kind:'public'})}
    <article class="card private"><div class="tag">講師專用 · 平板</div><h2>十回合遊戲操作台</h2><div class="desc">請在老師平板開啟已提供的私人主持連結。至少兩位玩家加入後，依序按「① 隨機抽主力」與「② 開始遊戲」；主力由系統抽出，玩家不能自選。</div></article>
    ${card({href:'after-class-929.html',tag:'9/29 課後分享 · 免帳密',title:'學員課後兩份資料',desc:'僅收錄估值三把尺九堂互動課與全市場地圖；開啟即可閱讀。',kind:'public'})}
    ${card({href:'market-observer-929.html',tag:'9/18 價格＋9/27 重審 · 免帳密',title:'全市場觀察器',desc:'看 20 個方向的重審排序，以及高雄場優先名單四家到 9/24 的走勢；初分方向已標示。',kind:'public'})}
    ${card({href:'valuation-ai-ccl.html',tag:'課後練習 · 免帳密',title:'估值三把尺｜九堂互動課',desc:'從早餐店的生意走到 PB、PE、PS 與 AI 個股，逐課練習怎麼判斷價格。',kind:'public'})}
    ${card({href:'factor-929.html',tag:'03 · 事件原件 · 免帳密',title:'轉缺漲財：20 則真實新聞',desc:'簡報中的四種因子各五例；可點開原始消息、完整日 K 與三個月價格計算。',kind:'public'})}
  </section>
  <h2>9/20 高雄場教材</h2><section class="grid">
    ${card({href:'classroom.html',tag:'高雄場投影存檔',title:'9/20 課堂簡報',desc:slideCount+'頁投影版：兩頁規則遊戲、AI 與生活、產業選股、四因子8事件真實K線、本人交易與估值互動。',kind:'primary'})}
    ${card({href:'after-class.html',tag:'03 · 課後分享 · 免帳密',title:'學員課後分享包',desc:'產業分工、20 個方向評分、關鍵個股推理、估值試算、問答與延伸資料，開啟即可閱讀。',kind:'primary'})}
    ${card({href:'pen-market-game.html',tag:'高雄場開場互動',title:'一支筆市場遊戲',desc:'9/20 高雄場使用的五輪同步遊戲。',kind:'public'})}
    ${card({href:'pen-game-control.html',tag:'高雄場老師平板',title:'股市小劇場控制台',desc:'9/20 五輪遊戲的消息與價格操作頁。',kind:'private'})}
    ${card({href:'arrival.html',tag:'9/20 高雄場報到',title:'高雄場地與交通',desc:'駁二２號共創基地 D 教室的地址、輕軌／捷運與 Google 地圖。',kind:'public'})}
    ${card({href:'after-class.html#factor-history',tag:'9/20 高雄場 8 例',title:'四因子舊版案例',desc:'以消息發布前一交易日收盤起算；9/29 臺北場的 20 例與新口徑請看上方專頁。',kind:'public'})}
    ${card({href:'market-observer.html',tag:'9/20 高雄場研究存檔',title:'舊版產業觀察器',desc:'保留高雄場當時的評分口徑；9/29 新排序請看上方新版觀察器。',kind:'public'})}
  </section>
  <h2 style="margin-top:34px">互動與研究工具</h2><section class="grid">
    ${card({href:'after-class.html#friday-reprice',tag:'週五收盤重估 · 2026-09-18',title:'33檔候選，價格空間還剩多少？',desc:'20檔價格試算、13檔待補模型；同窗基準、條件試算與外部目標分開比較。',kind:'public'})}
    ${card({href:'market-observer-929.html',tag:'05 · 9/29 課後工具 · 免帳密',title:'全市場觀察器',desc:'20 個方向的轉、缺、漲、財與估值觀察；已重判轉因子。',kind:'public'})}
    ${card({href:'valuation-ai-ccl.html#lesson-7',tag:'07 · 九堂互動課 · 免帳密',title:'從產業故事看 AI 個股',desc:'直接從第七課看散熱、記憶體與 CCL，練習把產業消息接到出貨、利潤與股價。',kind:'public'})}
    ${card({href:'after-class.html#ai',tag:'9/20 講義 · 生活中的硬體需求',title:'從初代 iPhone 到 AI 手機',desc:'比較三代手機的記憶體與電池，接回煤炭與效率的歷史：更省，為什麼總需求仍可能增加？',kind:'public'})}
    ${card({href:'market-observer-929.html',tag:'08 · 9/29 全市場產業地圖',title:'20 個方向與評分',desc:'9/27 重判轉因子後的排序、證據與缺口。',kind:'public'})}
  </section>
  <h2 style="margin-top:34px">9/20 高雄場課程與服務頁</h2><section class="grid">
    ${card({href:publicLinks.course,tag:'課程說明',title:'課程內容',desc:'完整課綱、學習目標與 150 分鐘流程。'})}
    ${card({href:publicLinks.signup,tag:'報名資訊',title:'活動報名',desc:'活動資訊與報名入口。'})}
    ${card({href:publicLinks.host,tag:'講師介紹',title:'講師與分桌老師',desc:'認識當天的教學分工。'})}
    ${card({href:publicLinks.dashboard,tag:'下半場實作',title:'持倉看板',desc:'分桌實作使用的產品說明頁。'})}
    ${card({href:'https://34-80-207-76.sslip.io/podcast-cron/industry-map/#lecture',tag:'研究延伸 · 需登入',title:'產業地圖',desc:'Podcast 產業地圖的課程延伸與研究脈絡，沿用既有登入保護。'})}
    ${card({href:publicLinks.pdf,tag:'課程文件',title:'招生簡章 PDF',desc:'可下載、列印的正式課程簡章。'})}
  </section>
  <footer>9/20 高雄場教材基準：${updated}（${release}）；9/29 臺北場四因子採新版事件研究。課後觀察器與分享包依頁內資料版次更新。Claude 講稿內容仍由 Artifact 權限控管。<br><a href="${publicLinks.course}">回到課程首頁</a></footer>
</main>
</body>
</html>
`;

const check = () => {
  assert.match(html, new RegExp(`高雄場教材 ${release}`));
  assert.match(html, /9\/20 上半場 95 分鐘/);
  assert.match(html, /9\/20 下半場 55 分鐘/);
  assert.match(html, /課後分享連結免帳密/);
  assert.match(html, /課後分享 · 免帳密/);
  assert.match(html, /課後工具 · 免帳密/);
  assert.match(html, /九堂互動課 · 免帳密/);
  assert.match(html, new RegExp(artifact.replaceAll('/', '\\/')));
  assert.doesNotMatch(html, /你的私人講稿網址|R18 教材|R17 教材|秘密卡分隊發放/);
  assert.ok(!html.includes(gameScenario.name), 'course hub must not spoil the game answer');
  for (const href of localLinks) assert.match(html, new RegExp(`href="${href.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
  for (const href of Object.values(publicLinks)) assert.match(html, new RegExp(`href="${href.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
};
check();
if (process.argv.includes('--check')) {
  assert.ok(fs.existsSync(valuationAsset), `course hub valuation asset missing: ${valuationAsset}`);
  assert.equal(fs.readFileSync(valuationAsset, 'utf8'), fs.readFileSync(valuationSource, 'utf8'), 'valuation asset differs from nine-lesson source');
}
assert.match(fs.readFileSync(afterClassAsset, 'utf8'), /id=["']all-sector-decisions["']/i, 'after-class page lacks the 20-direction score anchor');
if (process.argv.includes('--write')) fs.writeFileSync(out, html);
if (process.argv.includes('--check')) assert.equal(fs.readFileSync(out, 'utf8'), html, 'course-hub.html differs; run build-course-hub.mjs --write');
console.log(JSON.stringify({ok:true,mode:process.argv.includes('--write')?'write':'check',file:path.relative(C,out),sha256:crypto.createHash('sha256').update(html).digest('hex'),release,artifact}, null, 2));
