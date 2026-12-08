import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {parse} from 'parse5';

const C=import.meta.dirname;
const read=name=>fs.readFileSync(path.join(C,name),'utf8');
const deck=read('分享教材/classroom-929.html');
const route=read('分享教材/classroom-929-route.html');
const prep=read('奎叔完整備課-2026-09-15.html');
const hub=read('分享教材/course-hub-929.html');
const afterClass=read('分享教材/after-class-929.html');
const generalHub=read('分享教材/course-hub.html');
const observer=read('分享教材/market-observer-929.html');
const slides=[];
function visit(node){if(node.tagName==='section'&&node.attrs?.some(a=>a.name==='data-slide'))slides.push(node);for(const child of node.childNodes||[])visit(child);}
visit(parse(deck));
assert.equal(slides.length,70);
const routeSlides=[];
function visitRoute(node){if(node.tagName==='section'&&node.attrs?.some(a=>a.name==='data-slide'))routeSlides.push(node);for(const child of node.childNodes||[])visitRoute(child);}
visitRoute(parse(route));
assert.equal(routeSlides.length,44);
const text=node=>node.nodeName==='#text'?node.value:(node.childNodes||[]).map(text).join(' ');
const slide=n=>text(slides[n-1]).replace(/\s+/g,' ');
const routeSlide=n=>text(routeSlides[n-1]).replace(/\s+/g,' ');
const classes=node=>(node.attrs||[]).find(attr=>attr.name==='class')?.value.split(/\s+/)||[];
const descendants=node=>{const out=[];function walk(current){out.push(current);for(const child of current.childNodes||[])walk(child)}walk(node);return out};
assert.ok(routeSlide(44).includes('課後，只帶走兩份資料')&&routeSlide(44).includes('after-class-929.html')&&!routeSlide(44).includes('course-hub-929.html'),'on-stage learner QR must lead to two-resource handout');
assert.ok(routeSlide(1).includes('PE 實算；PB、PS 認得用途')&&!routeSlide(1).includes('三把尺實算'),'opening valuation promise must match live route');
assert.ok(routeSlide(5).includes('先漲多少，後來留多少'),'factor comparison must match the speaker prep');
assert.ok(routeSlide(12).includes('用本益比換成價格')&&routeSlide(12).includes('三關未齊，尚無合格個股')&&!routeSlide(12).includes('用三把尺拆'),'price teaser must match PE demonstration and candidate gate');
assert.ok(routeSlide(12).includes('+16.7%，未達四成')&&prep.includes('基準與上緣價帶')&&prep.includes('基準價差至少四成')&&!routeSlide(8).includes('？。'),'final Claude review copy fixes must remain in route and prep');
assert.ok(routeSlide(22).includes('15 倍上緣')&&routeSlide(22).includes('12 倍基準約 215 元')&&routeSlide(22).includes('未達四成'),'Wistron intro must distinguish upside scenario from base case');
assert.ok(routeSlide(21).includes('截至 9/24 收盤')&&routeSlide(27).includes('截至 9/24 收盤'),'historic research verdict must carry its price date');
assert.ok(classes(routeSlides[17]).includes('route-human-need'),'slide 18 must retain its human-need layout treatment');
assert.equal(descendants(routeSlides[17]).filter(node=>['hs-friction','hs-tool','hs-proof'].some(name=>classes(node).includes(name))).length,3,'slide 18 must retain need, AI handoff, and payment proof');
assert.ok(routeSlide(18).includes('菜單看不懂')&&routeSlide(18).includes('幾十封信讀不完')&&routeSlide(18).includes('3,000')&&routeSlide(18).includes('付費席次'),'slide 18 must retain its concrete need and payment evidence');
assert.ok(route.includes('body.deck .human-story')&&route.includes('.route-focus-factor'),'route layout regression styles missing');
assert.ok(classes(routeSlides[20]).includes('route-research-funnel')&&route.includes('.route-research-funnel .fn-row:nth-child(4)'),'slide 21 funnel hierarchy styles missing');
assert.ok(routeSlide(27).includes('同分 59')&&routeSlide(27).includes('聯茂')&&routeSlide(27).includes('南亞'),'slide 27 score tie counterexample missing');
for(const n of [6,7,8,9]){
  const nodes=descendants(routeSlides[n-1]);
  const focused=nodes.filter(node=>classes(node).includes('route-focus-factor'));
  assert.equal(focused.length,1,`slide ${n} must identify one primary factor row`);
  const heading=nodes.find(node=>node.tagName==='h2');
  const mark=descendants(focused[0]).find(node=>classes(node).includes('f929-factor-mark'));
  assert.ok(mark&&text(heading).trim().startsWith(text(mark).trim()),`slide ${n} focused factor must match its title`);
}
assert.ok(routeSlide(5).includes('高點後曾跌逾 20%')&&routeSlide(6).includes('高點到期末')&&!routeSlide(6).includes('高點後回撤'),'post-peak and end-window declines must be distinct');
assert.ok(!routeSlide(7).includes('見課後材料')&&!routeSlide(8).includes('見課後材料'),'live slides cannot promise unavailable learner resources');
assert.ok(routeSlide(17).includes('本益比先算一段價格')&&!routeSlide(17).includes('三把尺算出價格'),'break transition must match PE demonstration');
assert.ok(routeSlide(43).includes('本益比算過一遍')&&!routeSlide(43).includes('三把尺講完'),'handoff must match required teaching route');

for(const term of ['合格優先名單','57 分全場第二','66 分全場最高','同為 66 分','研究分 66 →','66／10','66／20','重算 58 分'])assert.ok(!deck.includes(term),`stale deck ranking: ${term}`);
for(const term of ['同分 66','南亞 66 分','研究分 66','66→58','<b>66</b>'])assert.ok(!route.includes(term),`stale route ranking: ${term}`);
for(const [n,term] of [[8,'聯茂、南亞同為 59 分'],[17,'9/27 重判後 37 分'],[19,'低損耗材料升級另給轉 10 分'],[23,'9/21 開盤到 9/24 收盤'],[23,'研究分 59 → 51'],[24,'其餘 18 方向是初分'],[68,'同伴再問一個反證']])assert.ok(slide(n).includes(term),`slide ${n} missing ${term}`);
for(let n=9;n<=22;n++)assert.ok(slide(n).includes('9/16 收盤估值示範'),`slide ${n} missing historical price label`);
for(const term of ['新產品或新業務改變收入與本業獲利結構','電子材料部門營益率從 1.7% 到 13.1%','70 頁母版第 9–22 頁的 9/16 估值案例僅供講師備查','market-observer-929.html','after-class-929.html','9/21 開盤 515 元'])assert.ok(prep.includes(term),`prep missing ${term}`);
assert.ok(!prep.includes('course-hub-929.html') && !prep.includes('70 頁母版留作課後查閱'),'prep still sends learners to presenter material');
assert.ok(prep.includes('也用本益比示範如何算一段合理價格')&&!prep.includes('路線版第 5 頁先讓大家猜哪一格走得遠'),'private prep must match live PE and factor route');
for(const term of ['經營改善帶來新獲利','本業營益率從 1.7% 到 13.1%','market-observer.html','after-class.html'])assert.ok(!prep.includes(term),`prep stale ${term}`);
for(const term of ['classroom-929-route.html','after-class-929.html','factor-929.html','market-observer-929.html','valuation-ai-ccl.html','game-929/real-v2/player.html','game-929/real-v2/projection.html'])assert.ok(hub.includes(term),`9/29 hub missing ${term}`);
for(const stale of ['href="after-class.html"','href="classroom-929.html"'])assert.ok(!hub.includes(stale),`9/29 hub still links old opening: ${stale}`);
const afterClassLinks=[...afterClass.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match=>match[1]);
assert.deepEqual(afterClassLinks,['market-observer-929.html','valuation-ai-ccl.html#lesson-1'],'9/29 learner sharing page must contain only the industry map and valuation lesson');
assert.ok(generalHub.includes('9/29 原本的完整備稿')&&generalHub.includes('market-observer-929.html')&&generalHub.includes('classroom-929-route.html')&&generalHub.includes('game-929/real-v2/player.html')&&generalHub.includes('講師專用 · 私人備稿'),'general hub still routes to old course or version');
for(const term of ['四家四個交易日回看：平均 +3.16%，大盤 +1.73%','快速找方向','覆核深度：','暫 #3','初分 #4','模型價 689.17 元'])assert.ok(observer.includes(term),`observer missing ${term}`);
assert.ok(!observer.includes('<div class="score-priority">'),'observer has conflicting priority rule');
// 9/29 漲 regrade (.tmp/course-reframe-929/20260929-price-factor-regrade.md):
// 聯茂、南亞、國巨 漲 14→7. Pinned here on purpose; a later rescoring must edit these.
const observerText=observer.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
const mapRows=[...observerText.slice(observerText.indexOf('排名／方向 代表股 總分 轉 缺 漲 財 估值 催化')).slice(0,4000).matchAll(/#(\d+) (\S+) (\d{4}) (\S+) (\d+) \/100 (\d+) (\d+) (\d+) (\d+)/g)].map(m=>({rank:+m[1],code:m[3],name:m[4],total:+m[5],turn:+m[6],price:+m[8]}));
assert.equal(mapRows.length,20,'observer ranking table changed shape');
const mapRow=code=>mapRows.find(row=>row.code===code);
for(const [code,rank,total] of [['6213',1,59],['1303',1,59],['2327',16,17]])assert.deepEqual([mapRow(code)?.rank,mapRow(code)?.total,mapRow(code)?.price],[rank,total,7],`observer 9/29 price regrade missing for ${code}`);
assert.deepEqual([mapRow('3661')?.rank,mapRow('1519')?.rank],[14,15],'observer ranks after 國巨 moved changed');
assert.ok(observer.includes('研究分 59 → 51'),'observer 聯茂 9/24 look-back score must be 59 → 51');
const deckRanking=descendants(slides[23]).filter(node=>node.tagName==='tr'&&descendants(node).some(n=>n.tagName==='td')).map(tr=>tr.childNodes.filter(c=>c.tagName==='td').map(td=>text(td).trim()));
assert.deepEqual(deckRanking.map(cells=>[cells[2],cells[3]]),mapRows.map(row=>[row.name,`${row.total}／${row.turn}`]),'deck ranking slide differs from the industry map');
console.log(JSON.stringify({ok:true,slides:slides.length,datedExamples:'9–22',privatePrep:true,publicLinks:true}));
