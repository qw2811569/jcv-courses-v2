import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const here = path.dirname(fileURLToPath(import.meta.url));
const course = path.resolve(here, '..');
const prep = new JSDOM(fs.readFileSync(path.join(course, '奎叔完整備課-2026-09-15.html'), 'utf8')).window.document;
const deck = new JSDOM(fs.readFileSync(path.join(course, '分享教材/classroom-929-route.html'), 'utf8')).window.document;
const slides = [...deck.querySelectorAll('[data-slide]')];
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const get = (selector) => {
  const node = prep.querySelector(selector);
  if (!node) throw new Error(`Missing prep selector: ${selector}`);
  return clean(node.textContent);
};
const para = (selector, index = 0) => {
  const nodes = [...prep.querySelectorAll(selector)];
  if (!nodes[index]) throw new Error(`Missing prep paragraph: ${selector} [${index}]`);
  return clean(nodes[index].textContent);
};
const caseNote = (prefix) => {
  const found = [...prep.querySelectorAll('#factor-history details.case929')]
    .find((node) => clean(node.querySelector('summary')?.textContent ?? '').startsWith(prefix));
  if (!found) throw new Error(`Missing case: ${prefix}`);
  return [clean(found.querySelector('summary').textContent), ...[...found.querySelectorAll('p')].slice(0, 2).map((node) => clean(node.textContent))];
};
const phase = (n) => n <= 4 ? '遊戲與揭曉' : n <= 10 ? '轉・缺・漲・財' : n <= 16 ? '本人交易與籌碼' : n === 17 ? '休息' : n <= 29 ? '產業與全市場' : n <= 42 ? '估值三把尺' : '分桌與課後';

// Each entry is the oral cue for the route deck page with the same 1-based index.
// Source sections are intentional: the private prep is chapter-based, while the deck is page-based.
const entries = [
  { source: 'overview', notes: [para('#overview > p', 0), '我前面先玩十輪，再看四因子與自己的三筆交易；休息後接 AI 的生活需求、產業，最後實算本益比。台下問題多時按 G 跳頁，保留實算和分桌交接。'] },
  { source: 'game', notes: [get('#game .talk'), '老師用平板讓祕密主力從兩張剪報選一張；選卡前主力不知道消息日期與對應股價。選好後，全場先看剪報與該歷史交易日的開盤價，再各自決定買、賣或觀望。鎖單後才看執行日收盤與資產變化；新聞發布日、沒選的消息、真假查核和四因子標籤都留到十輪終局揭曉。好消息也可能遇到獲利了結，壞消息也可能碰上進場承接。'] },
  { source: 'game', notes: [para('#game > .talk', 2), '先揭曉排行榜，再把十張已選消息和沒選的消息放回歷史日 K。十輪日期不必連續；圖補回被遊戲跳過的日子。讓大家先說自己在哪個價位改變了決定。'] },
  { source: 'game,method-929', notes: [para('#game > p', 2), '請看跌停後收回、漲停後留不住高點那兩段。位是它在整段走勢的哪裡，價是衝出去後收盤留下多少，量跟平常比，驗是後面幾根 K 有沒有延續。單根 K 不能替我們說出誰在買或誰在賣。', para('#game > .talk', 3)] },
  { source: 'factor-history', notes: ['這二十例是事後挑的，期間最高收盤漲幅中位約 +35.41%；這不是看到新聞就能賺到的報酬。高點後曾跌超過兩成的有十二例，其中八例到三個月期末還是離高點超過兩成。四組裡三組的期末中位跑輸大盤。消息人人看得到，價格往往先反映。', '我們先把新聞分成四種問題：原本的生意是否轉成新獲利引擎？客戶真的買不到嗎？同規格的東西真的漲價嗎？財報最後留下多少？再看最高漲幅與三個月期末，不能只挑漲過的高點說自己當時能賣到。'] },
  { source: 'factor-history', notes: caseNote('南亞 1303｜2026-05-26') },
  { source: 'factor-history', notes: caseNote('華邦電 2344｜2026-02-10') },
  { source: 'factor-history', notes: caseNote('南亞科 2408｜2026-01-19') },
  { source: 'factor-history', notes: caseNote('緯創 3231｜2026-05-08') },
  { source: 'factor-history', notes: [para('#factor-history > .talk', 2).replace(/^第 48 頁，/, ''), '華邦電的例子提醒我：同一個 222 元，拿當時舊的每股獲利和後來公布的新獲利去除，倍數會差很多。事後公布的第二季數字只能拿來檢查，不能假裝六月高點時就知道。'] },
  { source: 'overview,opening-929', notes: [para('#overview > p', 2), get('#opening-929 > p'), '台上先記這個順序：四因子看產業約五成，三把尺看價差約三成，K 線與籌碼約兩成。這是講課心法。籌碼和上下車待會也會由彥愷老師說明他的做法。'] },
  { source: 'overview,val-pe', notes: ['緯創用同一份未來四季每股 17.94 元來比：12 倍基準約 215 元，對 9/24 收盤 184.5 元是約 +16.7%；15 倍上緣約 269 元，是約 +45.9%。上緣有價差，還要問獲利能否做到、兩三個月有沒有具名事件，以及市場願不願意給 15 倍。', '本輪截至 9/24 沒有股票同時過價差、具名事件與每股獲利傳導三關。研究排序和當下買價要分開講。'] },
  { source: 'chips', notes: [para('#chips .bodycopy .stage-only > p', 0), '圖畫的是南亞現股，我的交易是權證。6/2 買權證；6/5 股價跌回富邦新店買盤區，我當時重查但沒有減碼。6/22 股價越過 20 日高後又從 118 收到 112.5 元，我先賣九成；7/1 清掉剩餘尾倉。這是我回憶的交易時點，不能拿現股 K 線冒充權證報酬。'] },
  { source: 'chips', notes: [para('#chips .bodycopy .stage-only > p', 1), '群創現股 5/26 買、6/1 賣。這張真 K 線能看價格和量；我當時看到的大戶、散戶持有變化，須回到籌碼 K 線核對。'] },
  { source: 'chips', notes: [para('#chips .bodycopy .stage-only > p', 2), '華邦電我在 5/18、6/8 分兩次買，6/15 賣。兩個買點的價格環境不同，請學員看同一個需求故事如何配合不同的買價與部位。'] },
  { source: 'chips', notes: [para('#chips .bodycopy .stage-only > p', 3), '兩隻腳和頸線只是辨認價格型態；有沒有吸籌，還得看持有人與分點資料怎麼變。'] },
  { source: 'overview', notes: ['我們休息十分鐘。回來從生活需求出發，追到台灣公司的交貨與獲利，最後把「我覺得會漲」算成一段價格。'] },
  { source: 'ai', notes: [para('#ai .bodycopy .stage-only > p', 0), para('#ai .bodycopy .stage-only > p', 1), '省下的時間如果比費用貴，使用者或公司就有理由付錢。從這筆錢往回追，才知道機房為什麼要增加設備。'] },
  { source: 'ai', notes: [para('#ai .bodycopy .stage-only > p', 3), para('#ai .bodycopy .stage-only > p', 4), para('#ai .bodycopy .stage-only > p', 5), para('#ai .bodycopy .stage-only > p', 6), '這一頁四層圖要一口氣走完：我們查資料、寫東西，機房就得現算、搬資料、持續供電散熱；算力、傳輸、電與熱同時卡住。台灣公司各接住其中一段，但接到硬體訂單還要追公司能否留下獲利。'] },
  { source: 'ai', notes: ['這頁的箭頭從「單位成本下降」走向「使用量放大」，再問總支出會不會往上。省電或模型運算更有效率，一次使用更便宜，可能讓更多人把更多工作交給它；總需求仍要用實際用量和支出核對。', '下方記憶體圖分三種工作：NOR 保存開機程式；一般 DRAM 暫存工作資料；HBM 是用堆疊和寬介面高速搬資料的 DRAM，供 GPU 與 ASIC 運算使用。要看各產品自己的容量、報價和獲利，不把它們都叫作同一種缺貨。'] },
  { source: 'sectors', notes: ['我們從 1,975 檔上市櫃普通股開始，把市場與官方分類整理成 60 組、34 種產業名稱，再把做同一段生意的公司收斂成 20 個研究方向。這樣先看全市場，再問我們熟悉的股票排在哪裡。', '同一把尺共 100 分：轉、缺、漲、財合計 60 分，估值 20 分，第四季具名催化 20 分。9/18 的估值價與 9/27、9/29 的證據重判都要註明日期；分數決定先研究誰，現場買價仍須過價差、事件與每股獲利傳導三關。截至 9/24 收盤，沒有一檔三關全過。'] },
  { source: 'company-factor-cues-929', notes: [para('#company-factor-cues-929 > p', 0)] },
  { source: 'company-factor-cues-929', notes: [para('#company-factor-cues-929 > p', 1)] },
  { source: 'company-factor-cues-929', notes: [para('#company-factor-cues-929 > p', 2)] },
  { source: 'company-factor-cues-929', notes: [para('#company-factor-cues-929 > p', 3)] },
  { source: 'sectors', notes: ['這五家公司是估值算例，不是下一批買進名單。每月營收先看東西有沒有交出去；季報再看營益率、歸母淨利與每股留下多少。', '緯創追整櫃交貨和歸母；華邦電追報價、成本與新可轉債股數；世芯追量產收入和倍數；技嘉核對目標價的獲利與期限；勤誠追拉貨認列與毛利。新數字出來，再替換模型假設和當日買價。'] },
  { source: 'competing-directions-929', notes: [para('#competing-directions-929', 0), '聯茂與南亞在 9/18 同分 59，卻因現價不同，價差完全不同。這頁要讓學員看到：熱門只是研究起點，估值價格每天會動。'] },
  { source: 'all-sector-decisions', notes: ['排序看的是同一套研究問題：轉 20、缺 16、漲 14、財 10，估值和第四季催化各 20。轉要看新引擎是否真的改變營收與本業獲利；只有方向、未拆利潤就給半分。', '聯茂 9/20 高雄場講過，9/21 開盤 515 元到 9/24 收盤 595 元，約 +15.53%。股價先走，原模型價差從 36.47% 收到 15.83%，9/27 重新評轉、9/29 重新評漲後，研究分也由 59 改 51。這是規則隨證據和買價更新的例子。'] },
  { source: 'all-sector-decisions', notes: ['這二十個方向都擺在同一把尺上。分數代表先花時間查哪個產業，並不是保證報酬的排名。', '請看圖上的深色段是轉：南亞營收與本業獲利已變，聯茂材料升級方向已見但利潤未拆，華邦電現階段仍主要是原有記憶體的報價循環。全表使用 9/18 的歷史價差；今天若股價改了，估值分也要重算。'] },
  { source: 'val-start', notes: [para('#val-start .bodycopy .stage-only > p', 0), '先用一句話說公式：價格等於未來四季每股賺多少，乘上我願意付幾倍。緯創的 17.94 元是研究假設，15 倍是上緣情境，269 元要跟 9/24 的 184.5 元比較。接下來兩個數字都拆給大家看。'] },
  { source: 'val-start', notes: [para('#val-start .bodycopy .stage-only > p', 1), para('#val-start .bodycopy .stage-only > p', 2), 'PS 看做了多少生意，PE 看每股留下多少，PB 看資產扣負債後的家當；一把尺回答一個問題。'] },
  { source: 'val-pe', notes: [para('#val-pe .bodycopy .stage-only > p', 0), '緯創未來四季每股 17.94 元，乘 12～15 倍是約 215～269 元；和 9/24 收盤 184.5 元相比，基準約 +16.69%、上緣約 +45.86%。17.94 從營收一路算來，12～15 倍的來源第 38 頁再拆。'] },
  { source: 'val-pe', notes: ['每 100 元營收，先假設零件與製造成本吃掉 94.50 元，只剩 5.50 元。這 5.50 還不是股東的獲利，後面要扣費用、業外、稅與非控制股東。', '這是緯創這輪的研究假設，不是每家公司固定的成本率。'] },
  { source: 'val-pe', notes: ['把上一頁剩的 5.50 元放大看：費用再扣 1.90 元，業外淨損扣 0.45 元，稅前留下 3.15 元。', '圖被放大約 18 倍是為了讓大家看得清楚，整條仍然只代表剛剛的 5.50 元，不能把圖形長度誤認成獲利變多。'] },
  { source: 'val-pe', notes: ['稅前 3.15 元，乘稅後保留 76%，約剩 2.39 元；再乘歸屬母公司股東 58.6%，約剩 1.40 元。先扣稅、再分歸母，兩次比例的基數不同。', '所以每 100 元營收，緯創股東在這組假設下留下約 1.40 元，歸母淨利率約 1.402884%。'] },
  { source: 'val-pe', notes: [para('#val-pe .bodycopy .stage-only > p', 1), '第三季營收 11,382.84 億乘未捨入的歸母淨利率約 1.402884%，得到歸母約 159.69 億；除以約 36.78 億股，單季每股約 4.34 元。七、八月營收已公告；九月營收與這些利潤比例都還是研究假設。'] },
  { source: 'val-pe', notes: [para('#val-pe .bodycopy .stage-only > p', 2), '這三段各自估完後相加，再除同一個 36.78 億股。4.34 元是第三季單季，17.94 元是跨四季合計，不能把 4.34 直接乘四。'] },
  { source: 'val-pe', notes: [para('#val-pe .bodycopy .stage-only > p', 3), '用未捨入每股 17.9406 元算，12 倍約 215.29 元、15 倍約 269.11 元；對 9/24 收 184.5 元分別是 +16.69% 和 +45.86%。15 倍是媒體轉述同窗美銀資料的外部參考，12 倍是我們自己打八折的壓力測試，並沒有公定合理倍數。'] },
  { source: 'val-pe', notes: ['本益比的模型價同時取決於每股獲利與倍數。每股 17.94 元如果只做到八折，15 倍對應的價格，和 17.94 元乘打八折的 12 倍幾乎一樣；價格相近，要追的原因卻不同。', '九月營收、第三季營益率與歸母、第四季整櫃交貨出來後，我會先換掉預估，再問市場願給幾倍。這張敏感度表讓兩種錯誤分開看。'] },
  { source: 'val-pb', notes: [para('#val-pb .bodycopy .stage-only > p', 0), para('#val-pb .bodycopy .stage-only > p', 1), '這張仍用 9/15 的教學基準；要比較今天的股票，先把現價和同業資料更新到同一天。'] },
  { source: 'val-ps', notes: [para('#val-ps .bodycopy .stage-only > p', 0), para('#val-ps .bodycopy .stage-only > p', 1), para('#val-ps .bodycopy .stage-only > p', 2)] },
  { source: 'val-practice', notes: ['分桌時每人選一檔，填五句：它賣什麼、誰付錢；轉缺漲財哪一項已有證據；用 PE、PB 或 PS 哪把尺；預估獲利與倍數各是多少，對照現價還有多少空間；下一份要查哪個數字。最後寫下失效條件：哪個營收、毛利或每股獲利數字，或者哪個收盤價一出現，我就撤掉原本估的空間。', '分桌老師會幫大家找一個反證問題，彥愷老師接著示範自己的 K 線與籌碼上下車方法。'] },
  { source: 'handoff', notes: [get('#handoff > p'), '我們公司有不同派別的上下車方法；我用故事和吸籌派籌讀一段，彥愷接著用他的 K 線與籌碼方法帶大家實作。'] },
  { source: 'extensions', notes: ['掃簡報上的同一個 QR，就會進到課後入口，帶走兩份資料：全市場產業地圖可回看二十個方向的排序與待驗證事項；估值三把尺小教室可自己換數字，看假設價格和當日股價差多少。', '簡報裡有 9/16、9/18、9/24 不同的歷史價格截面。課後重新判斷，先換成當天的股價與最新財報。'] },
];

if (slides.length !== 44 || entries.length !== slides.length) throw new Error(`Slide/notes count mismatch: ${slides.length}/${entries.length}`);
const pages = entries.map(({ source, notes }, index) => {
  const title = clean(slides[index].querySelector('h1,h2,h3')?.textContent ?? '');
  if (!title || notes.length === 0 || notes.some((line) => line.length < 20)) throw new Error(`Weak notes at slide ${index + 1}`);
  return { slide: index + 1, title, kicker: phase(index + 1), notes, sourceSection: source };
});
const spoken = (page) => pages[page - 1].notes.join(' ');
if (!spoken(2).includes('新聞發布日、沒選的消息、真假查核和四因子標籤都留到十輪終局揭曉') ||
    !spoken(2).includes('先看剪報與該歷史交易日的開盤價')) throw new Error('第 2 頁遊戲日期與開盤價口徑錯位');
if (!spoken(19).includes('智邦 800G') || !spoken(20).includes('NOR') ||
    !spoken(20).includes('DRAM') || !spoken(20).includes('HBM') ||
    /iPhone|煤炭|智邦 800G/.test(spoken(20))) throw new Error('第 19–20 頁 AI／記憶體口條錯位');
if (!spoken(42).includes('撤掉原本估的空間') || !spoken(44).includes('同一個 QR')) throw new Error('估值失效條件或課後 QR 口條遺漏');
const out = path.join(here, 'notes-private.json');
fs.writeFileSync(out, `${JSON.stringify({ version: '2026-09-29-44-page', source: '奎叔完整備課-2026-09-15.html + classroom-929-route.html', pages }, null, 2)}\n`);
console.log(`Wrote ${pages.length} slide notes: ${out}`);
