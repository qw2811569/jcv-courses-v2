// Regenerate the 9/29 private run-of-show and page references from the live route.
// Preserve the 20 factor cases, market data, notebook key, and unrelated prep content.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = import.meta.dirname;
const file = path.join(root, '奎叔完整備課-2026-09-15.html');
const startTag = '<section class="prep929" id="overview">';
const endTag = '<section class="prep929" id="opening-929">';
const html = fs.readFileSync(file, 'utf8');
const start = html.indexOf(startTag);
const end = html.indexOf(endTag, start + startTag.length);
assert.ok(start >= 0 && end > start, 'cannot locate original overview');
const overview = `<section class="prep929" id="overview"><h2>9/29 上台順序｜40＋10＋35＋10</h2><p>現場投影用 <a href="https://34-80-207-76.sslip.io/invest-class/materials/classroom-929-route.html">43 頁路線版簡報</a>。70 頁母版留作課後查閱；現場不逐頁唸完 43 頁，主線講清楚，其餘按 G 跳到需要的頁面。前段先完成遊戲，再視互動時間挑四因子代表例和本人交易；休息 10 分鐘；後 35 分鐘帶需求、產業到估值主線；最後約 10 分鐘交給彥愷與分桌老師。時間依現場問答調整。</p><div class="table-wrap"><table><thead><tr><th>段落</th><th>現場版頁碼</th><th>台上要完成的事</th></tr></thead><tbody><tr><td>前 40 分</td><td>1–4 → 5–10 → 11–15；16 視時間</td><td>玩十輪並揭曉真實走勢；若遊戲延長，縮短案例口說，不砍估值實算與分桌交接；用四因子四個代表例和估值分母示範；說明判斷標準，再用南亞、群創、華邦電交易帶位價量。W 底第 16 頁有時間再看。</td></tr><tr><td>休息 10 分</td><td>17</td><td>讓大家換氣，準備從生活需求接到產業。</td></tr><tr><td>後 35 分</td><td>18–28 → 29–41 擇要</td><td>18–21 快帶生活需求與市場漏斗；22–28 挑產業例和排序；29–41 走估值主線，依時間挑頁示範，不逐頁讀完。</td></tr><tr><td>交接約 10 分</td><td>42–43</td><td>交代分桌實作和課後入口；彥愷及分桌老師接手。按 G 輸入頁碼跳頁。</td></tr></tbody></table></div><p>若當日安排接近 150 分鐘，前述教材與交接約 95 分鐘後，餘下約 55 分鐘可彈性留給彥愷示範自己的 K 線與籌碼方法、兩位分桌老師陪學員寫下四因子主張、選用估值尺與假設、目前價格和失效條件或下一份待追蹤財報，最後留問答並說明一個月持倉看板怎麼用。臺北場實際總長與各段比重依當日安排調整。</p><p>50／30／20 是授課時分配注意力的心法：四因子看產業約五成、估值三把尺約三成、K 線與籌碼約兩成；不是每檔股票的正式加權分數。9/24 官方收盤重算：33 檔底冊中 24 檔有既有基準價，只有緯創的價差超過 40%（+45.86%）；獲利傳導和兩三個月到價尚未閉合，所以目前沒有三至五檔合格名單。產業排序是研究順序，現價與期限分開講。</p></section><section class="prep929" id="method-929"><h2>我的吸籌／派籌：把圖表和真人交易接起來</h2><p>「我不是看一根紅 K 就說主力在買。我先看<strong>位</strong>：是在低位整理、突破、還是漲一段後的高位？再讀<strong>價</strong>：盤中衝到哪裡，收盤留下多少？用<strong>量</strong>和自己前 20 個交易日比，看今天是不是大量交換；最後等<strong>驗</strong>：下一段有沒有守住、再上去，或是跌回來。這四步是我 Obsidian《不說謊的價量》筆記的主線。」</p><p>「我用『吸籌』形容低位反覆測試後，賣壓似乎變少、價格能向上離開的候選過程；用『派籌』形容漲了一段後，上攻開始留不住、再跌離的候選過程。若我能另外看分點和籌碼集中度，才進一步追誰買、誰賣。K 線只有價與總量，不會自己寫出操作者名字。」</p><div class="table-wrap"><table><thead><tr><th>本人交易</th><th>當時可見的位價量</th><th>先看什麼才算成立；後來發生什麼</th></tr></thead><tbody><tr><td>南亞 1303<br>6/2 買權證、6/22 賣九成、7/1 清尾倉</td><td>6/2 越過前 20 日高 107.5 元；盤中 118、收 112.5 元；成交量為前 20 日均量 1.89 倍。</td><td>我先看到富邦新店大量買入，才回頭查電子材料轉機。用價量法回看，若收盤跌回原先突破的 107.5 元就要重查；6/5 收 104.5 元已觸發。我當時仍續抱，還有自己的分點觀察與產業判斷；分點不是聖旨。6/22 先賣九成、7/1 清尾倉。圖為南亞現股，不能拿現股收盤充作權證報酬。</td></tr><tr><td>群創 3481<br>5/26 買現股、6/1 賣現股</td><td>連漲後 5/26 盤中 52.2、收 45.7 元，量為前 20 日均量 2.53 倍；6/1 收 56.1 元。</td><td>巨量回落可能是換手，也可能是出貨；我當時另外看到籌碼集中、散戶減少，才判斷有人承接。若收盤跌破 5/26 低點 44.65 元就重查；5/27 盤中跌到 44.45，收盤卻回到 50.2，尚未觸發「收盤跌破」。6/1 我賣出。籌碼讀數是本人當時觀察，日 K 本身不能指出主力姓名。</td></tr><tr><td>華邦電 2344<br>5/18、6/8 買；6/15 賣</td><td>5/18 首筆開 126、高 134、低 119、收 130.5 元，量為均量 0.93 倍；6/8 第二筆開 146、收 154 元，量為均量 0.67 倍。</td><td>首筆如果用 5/18 低點 119 元作失效線，5/21 收 114 元已破，須重查；不能用後來上漲替早先訊號洗白。6/8 第二筆則看能否守住當日低點 146 元並繼續上行；6/15 我賣出。這兩筆有不同買點與不同的驗證問題。</td></tr></tbody></table></div><p>講到這裡交給彥愷：「我比較先追產業與分點，從吸籌到派籌找自己的上下車；彥愷用另一套 K 線、籌碼條件。兩種派別放在同一檔上對照，你會更容易看出各自何時有用。」日 K 數字：臺灣證券交易所 STOCK_DAY 2026 年 5–7 月原始未還原行情；成交量倍率以事件日前 20 個交易日平均量計。交易日期由本人提供，並非成交價或權證報酬紀錄。</p></section>`;
let routeOverview = overview.replace(
  '說明判斷標準，再用南亞、群創、華邦電交易帶位價量。',
  '用 50／30／20 說明判斷順序；第 12 頁先看緯創 9/24 股價、基準與上緣價帶。這頁口頭交代三關：基準價差至少四成、兩三個月內有具名事件、看得到獲利傳到每股；12 倍基準只有 16.7%，第一關未達；45.9% 是上緣情境，獲利與倍數還待驗。再用南亞、群創、華邦電交易帶位價量。',
);
routeOverview = routeOverview.replace('70 頁母版留作課後查閱', '70 頁母版僅供講師備查；學員課後只看產業地圖與估值小教室');
for (const [before, after] of [
  ['43 頁路線版簡報', '44 頁路線版簡報'],
  ['43 頁，主線講清楚', '44 頁，主線講清楚'],
  ['18–28 → 29–41 擇要', '18–29 → 30–42 擇要'],
  ['22–28 挑產業例和排序；29–41 走估值主線', '22–29 挑產業例、競爭方向和排序；30–42 走估值主線'],
  ['42–43</td>', '43–44</td>'],
]) {
  assert.equal(routeOverview.split(before).length - 1, 1, `overview route map missing: ${before}`);
  routeOverview = routeOverview.replace(before, after);
}
const timingBefore = '18–21 快帶生活需求與市場漏斗；22–29 挑產業例、競爭方向和排序；30–42 走估值主線，依時間挑頁示範，不逐頁讀完。';
const timingAfter = '18–21 用 4 分鐘接生活需求；22–25 用 6 分鐘講四家公司在供應鏈的位置；27–29 用 4 分鐘比較與交代產業地圖。30–32 用 4 分鐘引出估值；33–38 留 12 分鐘跟學員完整算一次；39 用 3 分鐘問假設怎麼變，保留 2 分鐘給換場與提問。後段第 16 分鐘前翻到第 30 頁、第 30 分鐘前翻到第 38 頁。第 26、40–42 頁是加看頁；若仍超時，第 39 頁用一句話帶過，排序只講第 27 頁，完整地圖留課後；第 43–44 頁留給交接。';
assert.equal(routeOverview.split(timingBefore).length - 1, 1, '35-minute route timing missing');
routeOverview = routeOverview.replace(timingBefore, timingAfter);
let out = html.slice(0, start) + routeOverview + html.slice(end);
// The method belongs immediately after the overview; it is included above.
const gameStartTag = '<article class="lesson prep929" id="game">';
const gameStart = out.indexOf(gameStartTag);
const gameEnd = out.indexOf('</article>', gameStart + gameStartTag.length);
assert.ok(gameStart >= 0 && gameEnd > gameStart, 'cannot locate original game lesson');
const gameScenario = JSON.parse(fs.readFileSync(path.join(root, 'stock-game-929/v2-mode/scenario-v2.json'), 'utf8'));
assert.equal(gameScenario.rounds.length, 10, 'ten-round game card count changed');
const roundPrompts = [
  '第一眼想跟，還是先等價格？',
  '這輪的買賣要用多少現金或持股？',
  '已持股的人，這輪想加還是減？',
  '這句話的原始來源在哪裡？',
  '若下一輪仍能交易，現在要買、賣還是等？',
  '這張消息是已公布事實，還是推估？',
  '兩張消息會把我們帶到同一天嗎？',
  '若手上還有股票，跳過的日子怎麼算？',
  '當時股價已經反映多少？',
  '終局前，哪項證據仍待驗？',
];
const gameRows = gameScenario.rounds.map((round, index) => `<tr><td>${index + 1}</td><td>【${round.cards.good.truthStatus}】${round.cards.good.playHeadline}<br>發布 ${round.cards.good.publishedAt.slice(0, 10)}</td><td>【${round.cards.bad.truthStatus}】${round.cards.bad.playHeadline}<br>發布 ${round.cards.bad.publishedAt.slice(0, 10)}</td><td>${roundPrompts[index]}</td></tr>`).join('');
const game = `<article class="lesson prep929" id="game"><div class="meta">9/29 臺北場 · 十輪雙消息卡遊戲</div><h2>先玩十輪，再把真假消息放回真實日 K</h2><p class="lead">抽出一位主力，主力起始有 10 張股票與現金 10 萬元；其他學員都是股民，各有現金 100 萬元。這個差異只供講師和系統操作，遊戲前不公開；終局揭曉後再按各自起始資產算報酬率。每輪主力在手機上只看到「偏好／偏壞」與消息層級，選全班要跳進哪一段歷史；老師用平板控制公布、鎖單和結算，也可代主力點選。大家只看被選的消息，選買、賣或觀望。股民與主力十輪每輪都可買、賣或觀望，不限成交動作次數；張數仍受手上現金與持股限制。兩卡會跳到不同真實日期，十輪日期可以不連續；盤前或盤中消息用發布當日開盤價，13:30 收盤後消息用下一交易日開盤價，並以執行日收盤記帳。盤中用已過去的開盤價只是教學回放，並非可實際成交的回測；持股跨過的日子照真實走勢計價。終局依第十輪選卡的執行日，取其下一交易日收盤價計持股未實現價值，再加現金排總資產名次：選偏好卡為 2021-08-05(Thu) 收 221 元；選偏壞卡為 2021-08-09(Mon) 收 229 元。</p><div class="talk"><h3>上台直接說</h3><p>「今天你們都是股民，其中一位會秘密抽到主力；資源差異和身分先保密，終局一起揭曉。每輪主力先挑一張消息，大家看完只要選買、賣或等。十輪每輪都可以買、賣或等，沒有四次成交上限；觀望也讓手上股票繼續隨價格變動。每輪可能隔了好幾天，手上的股票不會停止漲跌。最後我們揭曉這家公司、主力是誰、另一張沒選的消息，還有消息哪些是真的、哪些只說一半或根本沒被證實。」</p></div><div class="table-wrap"><table><thead><tr><th>輪次</th><th>偏好剪報</th><th>偏壞剪報</th><th>主持提問</th></tr></thead><tbody>${gameRows}</tbody></table></div><div class="talk"><h3>老師平板操作</h3><p>主力手機先選好／壞剪報；若手機不方便，由老師在平板代點。老師公布選中卡與新聞發布日，等每個人各自送出買、賣或觀望，再鎖單、揭曉對應的當日或次一交易日開盤價與執行日收盤價。未選卡、真假查核與四因子標籤先收著，十輪終局才一起揭曉；過程不提前透露。每輪兩張卡分屬不同真實日期的歷史剪報，主力選的是全班要走的歷史片段；教室選卡不會改動真實股價。</p></div><div class="talk"><h3>十輪揭曉後這樣帶</h3><p>「先揭曉主力起始十張股票加十萬元現金、其他人各一百萬元現金，再看排行榜：選最後一張偏好卡，以 8/5 收盤 221 元計持股；選偏壞卡，以 8/9 收盤 229 元計持股。持股未實現價值加現金，依總資產排名；另列各自起始資產算出的報酬率，猜中主力另給徽章。現在看看沒選到的消息、十張已選消息各自的新聞發布日，以及當時真實報導講了什麼。股市裡真假消息混在一起，都是可能推動買賣的雜訊。主力在遊戲裡可能放出真的、片面的，甚至是加工的假消息；好壞只是第一眼的印象。先想你因此做了什麼動作，再核對原文、價格、成交量與後續走勢。」</p><p>「揭曉的是 2021 年萬海。簡報第 3 頁是整段真實日 K；投影揭曉圖會把十張已選消息標在各自的新聞發布日，並列未選卡、執行日與完整走勢。6/23 急跌後很快收回，7/1 高位放量後又回落。先說我們觀察到什麼，再談吸籌或派籌這種判讀；若要追誰在買賣，再看分點與籌碼。」</p></div><p><b>揭曉後接現場版第 3–4 頁：</b>「完整 K 線補回十輪跳過的日子；第 4 頁放大看急跌收回與高位大量。消息只是引人下單的起點，位、價、量、驗告訴我這一段行情有沒有接受它。接著看我自己的南亞、群創、華邦電交易。」</p><p><a href="https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/projection.html">現場投影與揭曉</a> · <a href="https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/player.html">學員加入</a> · <a href="https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/host.html">老師平板</a> · <a href="https://34-80-207-76.sslip.io/invest-class/materials/classroom-929-route.html">臺北場現場版簡報</a></p></article>`;
assert.equal(gameScenario.rounds.find(round => round.id === 'r4')?.cards.bad.truthStatus, '假', 'round seven rumor changed');
const gameWithRumorNote = game.replace('</tbody></table></div><div class="talk"><h3>老師平板操作', '</tbody></table></div><p class="stage-only">第 7 輪偏壞卡是課堂加工的「已設運價上限？」傳聞；2021-07-20(Tue) 自由財經原文只提市場可能打壓運價，沒有說已設上限。市場常在查證之前就先交易，真消息、片面說法和假傳聞都可能變成買賣雜訊。揭曉時讓學員對照原文、行政命令與真實日 K；這張加工卡當年沒有發布，真實價格呈現的是當天市場整體交易。</p><div class="talk"><h3>老師平板操作');
assert.notEqual(gameWithRumorNote, game, 'rumor note insertion missing');
const gameAfterK = gameWithRumorNote.replace('接著看我自己的南亞、群創、華邦電交易。」</p>', '第 4 頁看完，再翻第 5 頁，用四因子判斷這些消息能不能變成生意。」</p>');
assert.notEqual(gameAfterK, gameWithRumorNote, 'game-to-factor route insertion missing');
const linkStart = '<p><a href="https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/projection.html">';
const gameWithFactorBridge = gameAfterK.replace(
  linkStart,
  '<div class="talk"><h3>第 4 頁後，翻到四因子</h3><p>「剛才的消息有真、有片面，也有我們加工的假傳聞；大家看了都可能先下單，這就是市場的雜訊。第 3、4 頁留下的是交易的價量。現在翻第 5 頁：季報賺到錢是財，新航線是待驗的轉，訂新船只是缺的線索，運價要看實際成交才算漲。接下來換今年上半年的真實消息，看故事、最高漲幅與高點後的回撤。」</p></div>' + linkStart,
);
assert.notEqual(gameWithFactorBridge, gameAfterK, 'game factor bridge insertion missing');
out = out.slice(0, gameStart) + gameWithFactorBridge + out.slice(gameEnd + '</article>'.length);

// Keep the private prep navigation and lesson callouts aligned with the live route.
function replaceOne(before, after, label, previous = null) {
  if (label === 'live PE price and date' && out.includes('最後才選倍數（現場版第 32、38–39 頁）')) return;
  const beforeCount = out.split(before).length - 1;
  const afterCount = out.split(after).length - 1;
  const handoutSafe = after
    .replaceAll('70 頁母版第 9–22 頁的 9/16 估值案例留給課後閱讀', '70 頁母版第 9–22 頁的 9/16 估值案例僅供講師備查')
    .replaceAll('70 頁母版第 24 頁完整排序（課後）', '70 頁母版第 24 頁完整排序（講師備查）');
  if (beforeCount === 1 && afterCount === 0) out = out.replace(before, after);
  else if (previous && beforeCount === 0 && afterCount === 0 && out.split(previous).length - 1 === 1) out = out.replace(previous, after);
  else assert.ok(beforeCount === 0 && (afterCount === 1 || (handoutSafe !== after && out.split(handoutSafe).length - 1 === 1)), `${label}: expected one source or generated match, found ${beforeCount}/${afterCount}`);
}

replaceOne(
  '<a href="#ai">AI跟我們的生活，到底有什麼關係？</a><a href="#sectors">九月底到十二月：先看需求，怎麼變成生意</a><a href="#factor-history">四因子 20 例與高點回吐</a><a href="#chips">我的三筆交易：看故事，也看籌碼</a>',
  '<a href="#factor-history">四因子 20 例與高點回吐</a><a href="#chips">我的三筆交易：看故事，也看籌碼</a><a href="#ai">AI跟我們的生活，到底有什麼關係？</a><a href="#sectors">九月底到十二月：先看需求，怎麼變成生意</a>',
  'prep navigation order',
);
replaceOne(
  '<div class="meta">9/29 臺北場 · 前 40 分的第 2 段：約 8 分鐘</div><h2>先找到需求，再問錢流向哪一段</h2><p class="stage-only"><b>第 8 頁看全市場收斂，第 23–24 頁講新的研究排序。</b>第 9–22 頁是 9/16 估值示範，留給課後看；現場按 G 直接跳到第 23 頁。產業分工先用第 4–8 頁的生活需求與全市場漏斗講清楚。</p>',
  '<div class="meta">9/29 臺北場 · 休息後第 1 段：約 10 分鐘</div><h2>先找到需求，再問錢流向哪一段</h2><p class="stage-only"><b>休息後從第 18 頁接回。</b>第 18–21 頁快帶生活需求、資料中心瓶頸與全市場漏斗；第 22–25 頁挑產業例子；第 26 頁只是五檔估值算例，不是下一批優先股；第 27–29 頁才比較熱門方向與研究排序。70 頁母版第 9–22 頁的 9/16 估值案例留給課後閱讀。後段按主線挑頁，按 G 跳頁，不逐頁唸完。</p>',
  'sectors live route intro',
  '<div class="meta">9/29 臺北場 · 休息後第 1 段：約 10 分鐘</div><h2>先找到需求，再問錢流向哪一段</h2><p class="stage-only"><b>休息後從第 18 頁接回。</b>第 18–21 頁快帶生活需求、資料中心瓶頸與全市場漏斗；第 22–25 頁挑產業例子；第 26 頁只是五檔估值算例，不是下一批優先股；第 27–29 頁才比較熱門方向與研究排序。9–22 頁的 9/16 估值案例屬 70 頁母版課後閱讀。後段按主線挑頁，按 G 跳頁，不逐頁唸完。</p>',
);
replaceOne(
  '<a href="#opening-929">開場：轉缺漲財</a><a href="#game">五輪股市小劇場</a>',
  '<a href="#game">十輪股市小劇場</a><a href="#opening-929">遊戲後：轉缺漲財</a>',
  'game first in private prep navigation',
  '<a href="#game">五輪股市小劇場</a><a href="#opening-929">遊戲後：轉缺漲財</a>',
);
replaceOne('<h2>我開場要說的四個字</h2>', '<h2>遊戲揭曉後，才說這四個字</h2>', 'no factor reveal before game');
replaceOne(
  '收束後休息，回來進估值三把尺。',
  '收束後休息。回來從第 18 頁的生活需求接 AI 產業，第 27–29 頁比較方向與排序，第 30 頁才開始三把尺。',
  'post-break speaker route',
);
replaceOne(
  '第 26–29 頁接估值示範、熱門方向比較與排序。',
  '第 26 頁只是五檔估值算例，不是下一批優先股；第 27–29 頁才比較熱門方向與研究排序。',
  'five valuation examples are not a shortlist',
);
replaceOne(
  '還能說有47%嗎？',
  '還能說有 +45.86% 的價差嗎？',
  'live PE activity baseline',
);
replaceOne(
  '現價183元是2026年9月16日收盤的比較基準。',
  '現場版用 2026-09-24(Thu) 收盤 184.5 元，269 元上緣情境價差 +45.86%；9/16 的 183 元是母版歷史算例。',
  'live PE teacher note baseline',
);
replaceOne(
  '269元是這份獲利情境配15倍算出的價格，比較的是9月16日的183元。',
  '269 元是這份獲利情境配 15 倍算出的上緣情境價；現場對 9/24 收盤 184.5 元，價差約 +45.86%。',
  'live PE Q and A baseline',
);
replaceOne(
  '<a href="https://34-80-207-76.sslip.io/invest-class/materials/classroom-929.html">簡報第 24 頁完整排序</a> · <a href="https://34-80-207-76.sslip.io/invest-class/materials/market-observer-929.html">20 方向的公開資料與評分</a>',
  '<a href="https://34-80-207-76.sslip.io/invest-class/materials/classroom-929-route.html">路線版第 27–29 頁：熱門方向、排序與分數</a> · <a href="https://34-80-207-76.sslip.io/invest-class/materials/classroom-929.html">70 頁母版第 24 頁完整排序（課後）</a> · <a href="https://34-80-207-76.sslip.io/invest-class/materials/market-observer-929.html">20 方向的公開資料與評分</a>',
  'sectors slide links',
  '<a href="https://34-80-207-76.sslip.io/invest-class/materials/classroom-929-route.html">路線版第 27–28 頁：排序與分數</a> · <a href="https://34-80-207-76.sslip.io/invest-class/materials/classroom-929.html">70 頁母版第 24 頁完整排序（課後）</a> · <a href="https://34-80-207-76.sslip.io/invest-class/materials/market-observer-929.html">20 方向的公開資料與評分</a>',
);
const competingCue = '<div class="talk" id="competing-directions-929"><h3>第 27 頁：熱門方向為何分數不同</h3><p>「這頁用同一把尺，價格都先固定在 9/18 比。聯茂的 Q4 催化，加上調價線索、財報與估值，共拿 59；材料升級這格「轉」先拿 10，追新材料獲利。緯創整櫃交付和估值拿 54；9/18 的 15 倍情境價差 +44.29%，12 倍則是 +15.44%。同一個 269 元情境，對照 9/16 或 9/24 收盤，價差自然不同。南亞也是 59，但 9/18 的基準價差只有 +0.95%，所以研究分數高，不代表 9/18 當時價位還有同樣的波段。奇鋐要追液冷交貨能留下多少毛利；華邦電的報價與獲利有進度，還要看第四季的新事件和股數；光聖追訂單變成份額與毛利；世芯的量產轉型有進度，9/18 模型價差只有 +8.11%；台積電是產業核心，這兩三個月的新增催化要另外證明。下一頁看中砂等前段排名；第 29 頁把 20 個方向攤開。」</p></div>';
const oldCompetingCue = competingCue.replace('共拿 59', '共拿 66').replace('南亞也是 59', '南亞也是 66');
if (out.includes(oldCompetingCue)) out = out.replace(oldCompetingCue, competingCue);
const competingLink = '<a href="https://34-80-207-76.sslip.io/invest-class/materials/classroom-929-route.html">路線版第 27–29 頁：熱門方向、排序與分數</a>';
const malformedCue = `<p>${competingCue}${competingLink}`;
if (out.includes(malformedCue)) out = out.replace(malformedCue, `${competingCue}<p>${competingLink}`);
else if (!out.includes('id="competing-directions-929"')) {
  assert.equal(out.split(`<p>${competingLink}`).length - 1, 1, 'competitor cue anchor missing');
  out = out.replace(`<p>${competingLink}`, `${competingCue}<p>${competingLink}`);
}
out = out.replaceAll('加上漲價、財報與估值，共拿 59', '加上調價線索、財報與估值，共拿 59');
out = out.replace('下一頁會把中砂及其餘方向一起攤開。', '下一頁看中砂等前段排名；第 29 頁把 20 個方向攤開。');
out = out.replace('聯茂的新材料升級與 Q4 出貨窗口把分數拉到 59；緯創整櫃交付和價格空間拿 54。', '聯茂的 Q4 催化，加上調價線索、財報與估值，共拿 59；材料升級這格「轉」先拿 10，追新材料獲利。緯創整櫃交付和估值拿 54；9/18 的 15 倍情境價差 +44.29%，12 倍則是 +15.44%。');
out = out.replace('南亞也是 59，但當時的基準價差只有 0.95%', '南亞也是 59，但 9/18 的基準價差只有 +0.95%');
out = out.replace('12 倍則是 +15.44%。南亞也是', '12 倍則是 +15.44%。同一個 269 元情境，對照 9/16 或 9/24 收盤，價差自然不同。南亞也是');
out = out.replace('不代表這個價位還有同樣的波段', '不代表 9/18 當時價位還有同樣的波段');
out = out.replace('9/18 模型價差只有 8.11%', '9/18 模型價差只有 +8.11%');
// The learner handout has exactly two resources; keep spoken cues from
// promising the 70-page archive, case appendix, or an internal presenter hub.
for (const [before, after] of [
  ['70 頁母版第 9–22 頁的 9/16 估值案例留給課後閱讀', '70 頁母版第 9–22 頁的 9/16 估值案例僅供講師備查'],
  ['70 頁母版第 24 頁完整排序（課後）', '70 頁母版第 24 頁完整排序（講師備查）'],
  ['完整 20 案分析留在 70 頁母版第 25–45 頁，其他 16 案與第 46–48 頁課後再看', '完整 20 案現場可切四因子 20 例專頁；70 頁母版第 25–48 頁僅供講師備查'],
  ['課後資料與估值：9/29 課程總入口；全市場觀察表：9/29 新版', '課後只給 9/29 學員分享頁：產業地圖＋估值小教室'],
  ['都留在課後卡', '留在講師備課註解'],
  ['留在課後表讓你逐格看', '留在講師備課表逐格檢查'],
  ['>課程總入口</a>', '>學員課後分享頁</a>'],
  ['/invest-class/materials/course-hub-929.html', '/invest-class/materials/after-class-929.html'],
]) out = out.replaceAll(before, after);
// The 20-case exhibit is a presenter-only live switch, not a third learner handout.
out = out.replaceAll('課後加看：其餘案例怎麼對照', '講師備查：其餘案例怎麼對照');
out = out.replaceAll('完整研究細節（課後／私人備課）', '完整研究細節（講師備查）');
out = out.replaceAll('只有緯創的價差超過 40%（+45.86%）；獲利傳導和兩三個月到價尚未閉合，所以目前沒有三至五檔合格名單。', '只有緯創採 15 倍上緣時有 +45.86% 價差；12 倍基準僅約 +16.7%。目前零檔同時通過價差、具名事件與獲利傳導三關；兩三個月是否達價，要到期對帳。');
out = out.replaceAll('緯創的估值價差 +45.86% 過第一關，但還要驗營益率、歸母與 Q4 整櫃交貨，所以先放條件席', '緯創用 15 倍上緣才有 +45.86%，12 倍基準約 +16.7%；營益率、歸母與 Q4 整櫃交貨還要驗，所以只放條件席');
out = out.replaceAll('聯茂這一筆跑出來，其他三筆也一起留下來追。', '四家從 9/21 開盤到 9/24 收盤平均約 +3.16%，同期大盤 +1.73%；只是四個交易日的中途觀察，不能當方法驗證。');
out = out.replaceAll('本講義的課堂估值固定用 <b>2026-09-16（三）收盤</b>，方便同窗比較；', '70 頁母版與試算器預設用 <b>2026-09-16（三）收盤</b>；現場 44 頁路線版的緯創估值改對 <b>2026-09-24（四）收盤 184.5 元</b>，兩個價差不能混算；');
out = out.replaceAll('高點後 -', '高點到期末 -');
out = out.replaceAll('8/5 股價到 169 元，回撤 23.87%；8/6 才公布第二季 EPS 5.40', '8/5 收 169 元，距高點 -23.87%；途中 7/30 曾到 118.5 元，離高點 -46.62%；8/6 才公布第二季 EPS 5.40');
out = out.replaceAll('再重算三把尺的空間', '再重算本益比的價帶');
out = out.replaceAll('高點後曾跌逾兩成的有 12 例；到三個月期末仍低逾兩成的有 8 例', '高點後曾跌逾兩成的有 12 例；其中 8 例到三個月期末仍低逾兩成');
out = out.replaceAll('最高收盤、三個月期末與高點回吐放在一起', '最高收盤、三個月期末與高點到期末的差距放在一起');
out = out.replaceAll('20 則教學案例，消息後最高收盤漲幅中位數 +35.41%；8 例後來從高點回吐超過 20%。轉組三個月中位 +14.32%，財組 +28.62%。這說明四個字不是報酬率排名。知道為何漲，只答了半題；估值、營收毛利和籌碼，才能幫我們繼續問何時下車。', '這 20 例是事後挑的，期間最高收盤漲幅中位 +35.41%，不能當消息的效果。高點後曾跌逾兩成的有 12 例；到三個月期末仍低逾兩成的有 8 例。四組裡三組期末中位跑輸大盤，消息人人看得到，股價常先反映。四個字幫我找故事，買不買還得回到價格；下半場再用本益比示範。');
out = out.replaceAll('四組都翻給大家看，但各停一正一反：', '講師備查；若台下追問，可從 70 頁母版各抽一正一反，不在現場逐頁刷完：');
out = out.replaceAll('電子材料不是剛開始做。第一季電子材料營收占比', '電子材料不是剛開始做，2025 年第四季營收占比已達 50.9%。第一季電子材料營收占比');
out = out.replace('href="https://34-80-207-76.sslip.io/invest-class/materials/factor-929.html">20 則案例與真實 K 線', 'href="https://34-80-207-76.sslip.io/invest-class/materials/factor-929.html#summary">20 則案例與真實 K 線');
if (!out.includes('開課前把四因子 20 例專頁預開在第二分頁')) out = out.replace('路線版第 5 頁先講結論</h3>', '路線版第 5 頁先講結論</h3><p>開課前把四因子 20 例專頁預開在第二分頁，跳到 #summary，瀏覽器放大到 150%；若要現場展示，只打開一張案例卡，約兩分鐘後切回簡報。</p>');
replaceOne(
  '<div class="meta">9/29 臺北場 · 前 40 分的第 4 段：約 10 分鐘</div><h2>一則消息，先看因子，再看路徑</h2>',
  '<div class="meta">9/29 臺北場 · 前 40 分的第 2 段：約 10 分鐘</div><h2>一則消息，先看因子，再看路徑</h2>',
  'factor-history timing',
);
replaceOne('<h3>第 25 頁先講結論</h3>', '<h3>路線版第 5 頁先講結論</h3>', 'factor-history live heading');
replaceOne(
  '<p><b>現場講的順序：</b>第 25 頁先讓大家猜哪一組最強；接著看南亞第 26 頁、缺的第 31 頁、漲的第 36 頁、財的第 41 頁。四頁都先說消息，再看四格證據、期間最高收盤、三個月末與回撤。其餘 16 個案例和第 46–48 頁留給課後加看；按 G 跳頁，不要在台上快速刷完。</p>',
  '<p><b>現場講的順序：</b>路線版第 5 頁先看消息後漲了多少、最後留下多少；第 6–9 頁各挑轉、缺、漲、財的代表例，再用第 10 頁看華邦電 EPS 分母變化。完整 20 案現場可切四因子 20 例專頁；70 頁母版第 25–48 頁僅供講師備查；現場不刷完全部案例，按 G 跳頁。</p>',
  'factor-history slide map',
  '<p><b>現場講的順序：</b>路線版第 5 頁先讓大家猜哪一格走得遠；第 6–9 頁各挑轉、缺、漲、財的代表例，再用第 10 頁看華邦電 EPS 分母變化。完整 20 案現場可切四因子 20 例專頁；70 頁母版第 25–48 頁僅供講師備查；現場不刷完全部案例，按 G 跳頁。</p>',
);
out = out.replaceAll('真實日 K 見簡報第 ', '真實日 K 見 70 頁母版第 ');
replaceOne(
  '<div class="meta">9/29 臺北場 · 前 40 分的第 5 段：約 5 分鐘</div><h2>我的三筆交易：看故事，也看籌碼</h2><p class="lead">把我的判斷放回當時的真實價格，看看消息、買點與賣點怎麼接在一起。</p>',
  '<div class="meta">9/29 臺北場 · 前 40 分的第 3 段：約 8 分鐘 · 路線版第 13–16 頁</div><h2>我的三筆交易：看故事，也看籌碼</h2><p class="lead">把我的判斷放回當時的真實價格，看看消息、買點與賣點怎麼接在一起。</p><p class="stage-only"><b>南亞權證：</b>6/2 買進，6/22 賣出九成，7/1 清掉尾倉；圖畫的是南亞現股，不代表權證報酬。路線版第 13–15 頁帶三筆本人交易，第 16 頁 W 底看時間決定是否略過。</p>',
  'chips live route and Nanya exit',
);
replaceOne(
  '<b>最後才選倍數。</b>17.94 × 15 倍 ≈ <b>269 元</b>，對 9/16 的 183 元是 <b>+47.05%</b>。',
  '<b>最後才選倍數。</b>現場版第 12、32、38 頁統一用 9/24 收盤 184.5 元：17.94 × 15 倍 ≈ <b>269 元</b>，價差 <b>+45.86%</b>。70 頁母版的 183 元、+47.05% 是 9/16 的教學截面。',
  'live PE price and date',
);
replaceOne(
  '≈ <b>269 元</b>，對 183 元 <b>+47.05%</b><br>',
  '≈ <b>269 元</b>，現場對 9/24 的 184.5 元 <b>+45.86%</b><br>',
  'live PE cue card',
);
replaceOne(
  '<section id="valuation-diagrams" aria-label="估值圖解"><div class="reading-diagram"',
  '<section id="valuation-diagrams" aria-label="估值圖解"><p class="stage-only"><b>現場版估值口徑：</b>第 12、32、38 頁對照 2026-09-24(Thu) 收盤 184.5 元，269 元上緣情境的價差約 +45.86%；下方母版圖解的 183 元、+47.05% 是 9/16 的歷史截面，兩個基準日別混講。</p><div class="reading-diagram"',
  'valuation diagram live baseline',
);
out = out.replaceAll('四因子 20 例、五輪遊戲', '四因子 20 例、十輪遊戲');
out = out.replaceAll('<option>五輪股市小劇場</option>', '<option>十輪股市小劇場</option>');
// Drop a dormant 9/20 launch handler left in the shared prep shell.
out = out.replace(/<script>document\.getElementById\("game-launch"\)[\s\S]*?<\/script>/, '');
out = out.replaceAll('也用三把尺問現在的價格還剩多少', '也用本益比示範如何算一段合理價格；PB、PS 的用途可以回家接著看');
const peTeachingBefore = '<p><b>最後才選倍數。</b>現場版第 12、32、38 頁統一用 9/24 收盤 184.5 元：17.94 × 15 倍 ≈ <b>269 元</b>，價差 <b>+45.86%</b>。70 頁母版的 183 元、+47.05% 是 9/16 的教學截面。如果把 EPS 改成 14.35、倍數退到 12 倍，價格約 172.20 元，<b>反而低於現價</b>。這個落差就是今天最重要的一句：<b>價格不是答案，答案取決於交貨、毛利與倍數這三個假設。</b></p>';
const peTeachingAfter = '<p><b>最後才選倍數（現場版第 32、38–39 頁）。</b>「倍數沒有一個公式會替我算出公定價。先找同一段獲利的外部參考：<a href="https://technews.tw/2026/09/10/wistron-ai-server-2/" target="_blank" rel="noopener">2026-09-10 的媒體摘要</a>轉述美銀用緯創 2026 下半年到 2027 上半年獲利乘 <b>15 倍</b>；我們沒有券商全文，所以把它當上緣參考。接著問獲利有多可信：2027 上半年還沒發生，毛利、歸母比例與新股數都可能讓每股獲利改變。我先把 15 倍打八折，作 <b>12 倍壓力情境</b>；八折是我們自己選的測試幅度，不是交易所或市場算出的合理倍數。用未捨入的每股 17.9406 元算，12 倍約 <b>215.29 元</b>、15 倍約 <b>269.11 元</b>；對 9/24 收盤 184.5 元，分別約 +16.69% 與 +45.86%。現價除以這份預估獲利約 <b>10.28 倍</b>，要有四成價差須市場給約 <b>14.40 倍</b>，而且獲利要做到。九月營收、營益率、歸母淨利和第四季交貨陸續公布後，重新決定原來的倍數還站不站得住。」若要自己挑一個倍數，先用同一未來四季的同業預估獲利算出可比的前瞻本益比，再逐項看成長、毛利、收現和稀釋差異；這次沒有完整的同窗同業資料，12～15 倍就稱研究情境，不稱市場公認合理值。交易所列的同業本益比用過去四季實績，和這裡的未來四季不同，不能直接平均後乘上我們的預估 EPS。70 頁母版的 183 元、+47.05% 是 9/16 的歷史截面。</p>';
const previousPeTeaching = out.match(/<p><b>最後才選倍數（現場版第 32、38–39 頁）。<\/b>[\s\S]*?<\/p>/)?.[0] ?? null;
replaceOne(peTeachingBefore, peTeachingAfter, 'private PE multiple teaching', previousPeTeaching);
const companyFactorBefore = '<p class="lead">手機從初代 iPhone 到今天，需要更多記憶體、電力與資料傳輸；AI 進入工作、搜尋、醫療及製造，資料中心要讓算力跑得動，散熱、記憶體、線路材料和交換器都在同一條鏈上。需求重要，不等於每檔股價都有空間。</p><div class="talk">';
const companyFactorAfter = '<p class="lead">手機從初代 iPhone 到今天，需要更多記憶體、電力與資料傳輸；AI 進入工作、搜尋、醫療及製造，資料中心要讓算力跑得動，散熱、記憶體、線路材料和交換器都在同一條鏈上。需求重要，不等於每檔股價都有空間。</p><div class="stage-only" id="company-factor-cues-929"><h3>第 22–25 頁｜四家公司到底哪個因子成立</h3><p><b>緯創（整櫃）：</b>你用 AI 摘要、寫程式時，背後要有運算主機連同供電、網路和散熱交成一櫃。Microsoft 已公布超過三千萬個 Copilot 付費席位，這說明使用需求，不等於緯創接到同樣比例的訂單。<b>轉待驗</b>：整櫃新平台有交付展望，新業務獲利占比未拆；<b>缺、漲未證</b>；<b>財已見</b>：第二季營益改善。下一步看交貨、營益率、歸母與新股數，才知道錢有沒有到每股。</p><p><b>奇鋐（液冷）：</b>NVIDIA 的 GB200 NVL72 一櫃約 120 kW，採液冷；這是機架設計需求，不是奇鋐營收。冷板貼晶片，把熱帶進水路，才能避免過熱降速。<b>轉待驗</b>：液冷量產是否成為新的獲利引擎；<b>缺、漲未證</b>；<b>財已見</b>：第二季毛利率與營益率改善。9/24 收 3,555 元，原模型價 4,071.49 元的價差只剩約 14.53%；下一步問液冷實際交貨、份額與毛利，才知道能否維持這個模型價。</p><p><b>華邦電（NOR）：</b>路由器、車機或設備開機，處理器先讀 NOR 裡的韌體；用途是真的，但不能說每一台都用華邦電。<b>轉未成立</b>：目前主要是既有記憶體報價循環；<b>缺待驗</b>：要查交期、庫存和同產品供給；<b>漲待追</b>：公司稱 Q2 部分產品報價改善，NOR 同規格漲幅待查；<b>財已見</b>：營益改善。還要看可轉債轉股後每股獲利是否被稀釋。</p><p><b>聯茂（CCL）：</b>高速訊號在伺服器板上跑，材料損耗要更低；公司簡報中的 M4 與 M8 是不同材料等級，損耗數字可比，但不能直接當出貨成長。銅箔、玻纖與樹脂壓成基材，PCB 廠再做線路。<b>轉待驗</b>：低損耗料的獲利占比未拆；<b>缺未證</b>；<b>漲待驗</b>：公司已揭露一般材料調價，仍須拆同規格售價、成本轉嫁與產品升級；<b>財已見</b>：第二季營益率上升。9/24 股價已先走，原模型價差剩約 15.83%。</p><p>這四頁的生活與產業數字只證明需求和產品用途；要選股，必須接到這家公司交貨、毛利、歸母和現價。原件可當場開給學員看：<a href="https://www.wistron.com/en/Newsroom/2026-08-04" target="_blank" rel="noopener">緯創 Q2</a>、<a href="https://www.microsoft.com/en-us/investor/events/fy-2026/earnings-fy-2026-q4" target="_blank" rel="noopener">Microsoft 需求</a>、<a href="https://mopsov.twse.com.tw/nas/STR/301720260812M001.pdf" target="_blank" rel="noopener">奇鋐法說</a>、<a href="https://docs.nvidia.com/dgx/dgxgb200-user-guide/hardware.html" target="_blank" rel="noopener">NVIDIA 機架</a>、<a href="https://www.winbond.com/export/sites/winbond/about-winbond/investor/investor-conference/2Q26-investor-conference_EN_Final.pdf" target="_blank" rel="noopener">華邦電法說</a>、<a href="https://www.iteqcorp.com/wp-content/uploads/2026/08/2026-Aug_ITEQ_IR-Presentation-%E4%B8%AD%E6%96%87.pdf" target="_blank" rel="noopener">聯茂法說</a>。</p></div><div class="talk">';
const previousCompanyFactors = out.match(/<p class="lead">手機從初代 iPhone[\s\S]*?<div class="talk">/)?.[0] ?? null;
replaceOne(companyFactorBefore, companyFactorAfter, 'four-company factor cue', previousCompanyFactors);
// The 9/29 price-factor regrade subtracts seven points for an unseparated
// same-spec price claim. Keep the speaker table aligned with the published map.
for (const [before, after] of [
  ['投影上的 66→58，是換成', '投影上的 59→51，是換成'],
  ['研究分也從 66 變 58', '研究分也從 59 變 51'],
  ['<td>聯茂</td><td>66／10</td>', '<td>聯茂</td><td>59／10</td>'],
  ['<td>南亞</td><td>66／20</td>', '<td>南亞</td><td>59／20</td>'],
  ['<tr><td>12</td><td>被動元件</td><td>國巨</td><td>24／0</td></tr><tr><td>12</td><td>金融', '<tr><td>12</td><td>金融'],
  ['<tr><td>15</td><td>ASIC</td><td>世芯-KY</td>', '<tr><td>14</td><td>ASIC</td><td>世芯-KY</td>'],
  ['<tr><td>16</td><td>重電／電網</td><td>華城</td><td>18／0</td></tr><tr><td>17</td>', '<tr><td>15</td><td>重電／電網</td><td>華城</td><td>18／0</td></tr><tr><td>16</td><td>被動元件</td><td>國巨</td><td>17／0</td></tr><tr><td>17</td>'],
  ['南亞、聯茂同為 66。9/24 聯茂收 595 元', '南亞、聯茂同為 59。9/24 聯茂收 595 元'],
  ['總分成 58；同分', '總分成 51；同分'],
  ['轉因子 9/27 重判。', '轉因子 9/27 重判、漲因子 9/29 重評。'],
]) out = out.replaceAll(before, after);
assert.ok(!out.includes('game-929/live/'), 'legacy game launch remains in 9/29 prep');

if (process.argv[2] === '--write') {
  fs.writeFileSync(file, out);
  console.log(`updated ${file}`);
} else if (process.argv[2] === '--check') {
  assert.equal(html, out, 'private prep route is stale');
  console.log('PASS: private prep route current');
} else {
  console.error('Usage: node update-prep-929-route.mjs --write | --check');
  process.exitCode = 2;
}
