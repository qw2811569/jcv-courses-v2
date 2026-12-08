import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPageV3 } from './page-v3.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { classifyFactor, factorSummary, factorNotesHtml, seatNotes, seatNotesHtml, valuationKind, NOTE_FACTORS, FACTOR_KINDS, SUMMARY_DISCLAIMER, SEAT_NOTE_LEAD, SEAT_NOTE_TAIL, VALUATION_EXPLAINER } from './page-v3-notes.mjs';
const root = new URL('../../../../', import.meta.url);
const packetBytes = readFileSync(new URL('migration/industry-map/v2-release/full/packet.json', root), 'utf8');
const packet = JSON.parse(packetBytes);
const rubricBytes = readFileSync(new URL('../research/rubric/2026-10-09-negval.json', import.meta.url));
const rubric = JSON.parse(rubricBytes);
const summary = { tradeDate: packet.marketTradeDate, population: 20, valid: 20, heat: { windows: [5, 20, 60], rows: [] }, heatNote: 'fixture' };
const options = { rubric, rubricBytes, marketSummary: summary };
const render = p => renderPageV3(p, options);
const byId = (p, id) => p.directions.find(r => r.directionId === id);
function detailOf(html, id) {
  const m = new RegExp(`<tr id="detail-${id}"><td colspan="10">([\\s\\S]*?)</td></tr>`).exec(html);
  assert.ok(m, `detail-${id}`); return m[1];
}
const factorLine = (block, factor) => new RegExp(`<li class="factor-note fs-([a-z_]+)"><span class="fn-factor">${factor}</span>　<span class="fn-label">([^<]+)</span>　<span class="fn-text">([^<]*)</span></li>`).exec(block);
const seatKeys = block => [...block.matchAll(/data-seat-note="([^"]+)"/g)].map(m => m[1]);

test('驗收1：六類互斥、加總＝實際因子格數；未知 status 顯示資料缺件並另列', () => {
  const html = render(packet);
  const m = /全部 (\d+) 格因子：已驗 (\d+)、部分 (\d+)、待驗 (\d+)、展望 (\d+)、反向 (\d+)、不適用 (\d+)。/.exec(html);
  assert.ok(m); const [cells, ...six] = m.slice(1).map(Number);
  assert.equal(cells, packet.directions.length * NOTE_FACTORS.length);
  assert.equal(six.reduce((a, b) => a + b, 0), cells);
  assert.ok(html.includes(SUMMARY_DISCLAIMER)); assert.ok(!html.includes('另有資料缺件'));
  // 每格恰好落入一類：逐格分類結果與總覽數字一致。
  const { counts } = factorSummary(packet.directions, rubric);
  assert.deepEqual(FACTOR_KINDS.map(k => counts[k]), six); assert.equal(counts.missing, 0);
  // schema 會擋未知 status，所以用純函式測；資料缺件另列，六類＋缺件＝格數。
  const row = structuredClone(packet.directions[0]); row.factorGaps[0].status = 'surprise';
  const rows = [row, ...packet.directions.slice(1)];
  const s = factorSummary(rows, rubric);
  assert.equal(s.counts.missing, 1); assert.equal(Object.values(s.counts).reduce((a, b) => a + b, 0), cells);
  assert.equal(FACTOR_KINDS.reduce((a, k) => a + s.counts[k], 0), cells - 1);
  const notes = factorNotesHtml(row, rubric);
  assert.match(notes, /fs-missing"><span class="fn-factor">轉<\/span>　<span class="fn-label">資料缺件<\/span>　<span class="fn-text">本項狀態資料不完整，待核對。/);
  assert.ok(!notes.includes('surprise'));
  // 不在 factorGaps 且分數讀不到（或 0 級）也是資料缺件，不自行判成已驗。
  const zero = structuredClone(packet.directions[0]); zero.scores.breakdown.財 = 0;
  assert.equal(classifyFactor(zero, '財', rubric).kind, 'missing');
  assert.equal(classifyFactor(packet.directions[0], '財', { ...rubric, factorWeights: {} }).kind, 'missing');
  const pending = structuredClone(packet.directions[0]); delete pending.scores.breakdown.轉;
  assert.equal(classifyFactor(pending, '轉', rubric).kind, 'missing');
});

test('驗收2：pending 0／0.5、outlook、opposing、not_applicable、完整、部分', () => {
  const p = structuredClone(packet); const r = byId(p, 2);
  r.scores.breakdown = { ...r.scores.breakdown, 轉: 10, 缺: 0, 漲: 0, 財: 0 };
  r.factorGaps = [
    { factor: '轉', status: 'pending', label: '待驗：轉', reason: '半分待驗' },
    { factor: '缺', status: 'pending', label: '待驗：缺', reason: '零分待驗' },
    { factor: '漲', status: 'opposing', label: '反向：漲', reason: '反作用' },
    { factor: '財', status: 'not_applicable', label: '不適用：財', reason: '不適用原因' },
  ];
  const q = byId(p, 3); q.scores.breakdown = { ...q.scores.breakdown, 轉: 10, 財: 10 }; q.factorGaps = q.factorGaps.filter(g => g.factor !== '轉');
  const html = render(p); const a = detailOf(html, 2); const b = detailOf(html, 3); const c = detailOf(html, 1);
  const expect = (block, factor, cls, label, text) => { const m = factorLine(block, factor); assert.ok(m, factor); assert.equal(m[1], cls); assert.equal(m[2], label); assert.equal(m[3], text); };
  expect(a, '轉', 'pending', '待驗（已得半分）', '本項目前仍待驗；既不表示已成立，也不表示已證偽。研究說明：半分待驗。');
  expect(a, '缺', 'pending', '待驗', '本項目前仍待驗；既不表示已成立，也不表示已證偽。研究說明：零分待驗。');
  expect(a, '漲', 'opposing', '反向', '目前證據對本項因子的成立呈反向作用；研究說明：反作用。只指本項，不是對整家公司或股價走勢的結論。');
  expect(a, '財', 'not_applicable', '不適用', '本項目前不適用於此方向；研究說明：不適用原因。不適用不等於公司不好；分數依現行規則顯示。');
  expect(c, '轉', 'outlook', '展望', '本項為展望，尚未以實績完成驗證；研究說明：整櫃新平台交付有展望，新業務利潤尚未拆分。不保證展望實現。');
  expect(c, '財', 'verified', '已驗', '本項依目前採用的證據成立；研究說明尚未提供。不代表未來保證成立。');
  expect(b, '轉', 'partial', '部分', '本項部分成立；研究說明尚未提供。尚未完整成立。');
  expect(b, '財', 'verified', '已驗', '本項依目前採用的證據成立；研究說明尚未提供。不代表未來保證成立。');
  // factorGaps 的 status 優先於分數：0.5 級的 outlook 不會變成「部分」。
  assert.equal(classifyFactor(byId(packet, 1), '轉', rubric).kind, 'outlook');
});

test('驗收3：reason 空字串、缺值、HTML 特殊字元、長文字只轉義不改寫', () => {
  const p = structuredClone(packet); const r = byId(p, 1);
  const long = '長'.repeat(1500) + '尾端保留';
  r.factorGaps[0].reason = ''; delete r.factorGaps[1].reason; r.factorGaps[2].reason = `<script>alert("x")</script>&'甲'。`;
  const q = byId(p, 2); q.factorGaps[0].reason = long; q.factorGaps[1].reason = '   ';
  const html = render(p); const a = detailOf(html, 1); const b = detailOf(html, 2);
  assert.equal(factorLine(a, '轉')[3], '本項為展望，尚未以實績完成驗證；研究說明尚未提供。不保證展望實現。');
  assert.equal(factorLine(a, '缺')[3], '本項目前仍待驗；既不表示已成立，也不表示已證偽。研究說明尚未提供。');
  assert.equal(factorLine(a, '漲')[3], '本項目前仍待驗；既不表示已成立，也不表示已證偽。研究說明：&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;甲&#39;。');
  assert.ok(!html.includes('<script>alert('));
  assert.equal(factorLine(b, '轉')[3], `本項目前仍待驗；既不表示已成立，也不表示已證偽。研究說明：${long}。`);
  assert.equal(factorLine(b, '缺')[3], '本項目前仍待驗；既不表示已成立，也不表示已證偽。研究說明尚未提供。');
});

test('驗收4：卡點雙向——每個顯示卡點都有記錄或條件，每個 seatExclusions 都可見', () => {
  const html = render(packet);
  const p = rubric.seatRule.priority;
  for (const r of packet.directions) {
    const block = detailOf(html, r.directionId);
    if (r.seat === 'priority') { assert.ok(!block.includes('seat-notes')); continue; }
    const expected = [...r.seatExclusions];
    if (r.majorGaps.length > p.maxMajorGaps) expected.push('majorGaps');
    if (r.scores.total < p.minTotal) expected.push('total');
    if (r.valuation.upsidePct === null) expected.push('unvalued');
    else {
      const [n, d] = r.valuation.upsidePct.exact.split('/').map(BigInt); if (n < BigInt(p.minUpsidePct) * d) expected.push('upside');
      if (!r.valuation.comparable) expected.push('comparable');
    }
    if (!expected.length) expected.push('unexplained');
    assert.deepEqual(seatKeys(block), expected, `direction ${r.directionId}`);
    for (const gap of r.majorGaps) assert.ok(block.includes(gap));
    assert.ok(block.includes(SEAT_NOTE_LEAD) && block.includes(SEAT_NOTE_TAIL));
  }
  // 多卡點：兩種 seatExclusions 都顯示，expiry.expired 原文列出。
  const x = structuredClone(packet); const r = byId(x, 3);
  r.seat = 'none'; r.seatExclusions = ['expiredEvidence', 'epsWindowStale']; r.expiry = { expired: ['factors.轉', 'valuation'], epsWindowStale: true };
  r.majorGaps = ['缺Q4事件', '估值空間不足10%'];
  const blk = detailOf(render(x), 3);
  assert.deepEqual(seatKeys(blk), ['expiredEvidence', 'epsWindowStale', 'majorGaps', 'total']);
  assert.match(blk, /<b>證據到期<\/b>：本版部分證據已逾設定有效期：factors\.轉、valuation；需重新核驗，不代表原判斷已被證偽。/);
  assert.match(blk, /<b>估值窗口待更新<\/b>：本版標記 EPS 估值窗口待更新；請先核對獲利期間與資料日期。/);
  assert.match(blk, /本版研究列有重大缺口：缺Q4事件、估值空間不足10%。這是研究證據／判斷的缺口，不直接等於公司重大缺陷。/);
  assert.ok(!blk.includes('研究資料提醒'));
  // 非優先席但沒有任何記錄或未達條件：明說待核對，不編原因。
  const y = structuredClone(packet); const w = byId(y, 3); w.scores.total = 60; w.majorGaps = []; w.seat = 'watch';
  assert.deepEqual(seatKeys(detailOf(render(y), 3)), ['unexplained']);
  assert.match(detailOf(render(y), 3), /本版未提供席位排除說明，待核對。/);
  // epsWindowStale 只有旗標、沒列入 seatExclusions：放研究資料提醒，不當成排除原因。
  const z = structuredClone(packet); byId(z, 2).expiry.epsWindowStale = true;
  const zb = detailOf(render(z), 2); assert.ok(!seatKeys(zb).includes('epsWindowStale'));
  assert.match(zb, /<h4>研究資料提醒<\/h4><ul class="data-reminders"><li data-reminder="epsFlag">/);
  // 待新財報：有／無。
  const f = structuredClone(packet); byId(f, 2).headline = '本業改善，待新財報確認<b>';
  const fb = detailOf(render(f), 2);
  assert.match(fb, /<li data-reminder="newFiling">本版資料註記『待新財報』：本業改善，待新財報確認&lt;b&gt;。<\/li>/);
  assert.ok(!detailOf(render(packet), 2).includes('研究資料提醒'));
});

test('驗收5：總分／空間邊界、負值、null、未估、不可比；優先席不顯示第 3 區但保留因子說明', () => {
  const base = structuredClone(byId(packet, 3)); base.seat = 'watch'; base.majorGaps = [];
  const keys = patch => seatNotes(Object.assign(structuredClone(base), patch(structuredClone(base))), rubric).items.map(i => i.key);
  const withTotal = t => keys(() => ({ scores: { ...base.scores, total: t } }));
  assert.ok(withTotal(49.99).includes('total')); assert.ok(!withTotal(50).includes('total')); assert.ok(!withTotal(50.01).includes('total'));
  const withUp = (exact, display) => keys(r => ({ valuation: { ...r.valuation, upsidePct: { exact, display } }, scores: { ...r.scores, total: 60 } }));
  assert.deepEqual(withUp('999/100', '9.99'), ['upside']); assert.deepEqual(withUp('10/1', '10.00'), ['unexplained']); assert.deepEqual(withUp('1001/100', '10.01'), ['unexplained']);
  assert.deepEqual(withUp('-1/2', '-50.00'), ['upside']);
  const neg = seatNotes({ ...base, scores: { ...base.scores, total: 60 }, valuation: { ...base.valuation, upsidePct: { exact: '-1/2', display: '-50.00' } } }, rubric).items[0].text;
  assert.equal(neg, '依本版估值模型計算的空間為 -50.00%，未達現行 10% 門檻；這是模型差距，不是預期報酬或保證漲幅。');
  // 9.995 顯示會四捨五入成 10.00，仍以原始值判斷為未達。
  assert.deepEqual(withUp('1999/200', '10.00'), ['upside']);
  const nul = keys(r => ({ valuation: { ...r.valuation, upsidePct: null }, scores: { ...r.scores, total: 60 } }));
  assert.deepEqual(nul, ['unvalued']);
  const none = seatNotes(byId(packet, 20), rubric).items.find(i => i.key === 'unvalued');
  assert.equal(none.text, '本版未提供可用估值，不以 0% 計，也不表示便宜或安全。');
  assert.ok(!seatNotes(byId(packet, 20), rubric).items.some(i => i.key === 'comparable'));
  assert.deepEqual(keys(r => ({ valuation: { ...r.valuation, comparable: false }, scores: { ...r.scores, total: 60 } })), ['comparable']);
  // 門檻從 rubric 讀，不寫死。
  assert.ok(seatNotes({ ...base, scores: { ...base.scores, total: 60 } }, { ...rubric, seatRule: { ...rubric.seatRule, priority: { ...rubric.seatRule.priority, minTotal: 61 } } }).items.some(i => i.key === 'total' && i.text.includes('門檻 61')));
  // 優先席：無第 3 區，四因子說明仍在。
  const html = render(packet); const top = detailOf(html, 1);
  assert.equal(byId(packet, 1).seat, 'priority'); assert.equal(seatNotes(byId(packet, 1), rubric), null); assert.equal(seatNotesHtml(byId(packet, 1), rubric), '');
  assert.ok(!top.includes('目前未列優先研究席')); for (const f of NOTE_FACTORS) assert.ok(factorLine(top, f));
});

test('驗收6：PE 前瞻、PE 非標準、PB、未估各一例；缺資料只寫待補，估值分不被隱藏或改值', () => {
  const p = structuredClone(packet); Object.assign(byId(p, 3).valuation, { quality: 'anchored', window: '2026H2-2027H1' });
  const html = render(p);
  const note = id => /<p class="valuation-note" data-valuation-kind="([^"]+)">([\s\S]*?)<\/p>/.exec(detailOf(html, id));
  assert.equal(note(3)[1], 'pe-forward');
  assert.equal(note(3)[2], '<b>本益比｜前瞻參考</b>：未來四季預估 EPS 待補（期間：2026 下半年至 2027 上半年；來源／日期待補）× 前瞻本益比 待補（倍數依據：外部定價；日期待補）。這是估值假設，不是目標價、價格預測或保證報酬。');
  assert.equal(note(2)[1], 'pe-research'); assert.equal(note(2)[2], '<b>本益比｜研究估值（非標準前瞻參考）</b>：期間：近四季；倍數依據：研究假設。');
  assert.equal(note(18)[1], 'pe-research'); assert.match(note(18)[2], /期間：2026 下半年至 2027 上半年情境；倍數依據：研究假設/);
  assert.equal(note(16)[1], 'pb'); assert.equal(note(16)[2], '<b>股價淨值比｜現行同業相對估值</b>：每股淨值 待補（期間：2026-06-30(Tue)；來源待補；是否反推待補）× 同業 PB 待補（同業與日期待補）。不是前瞻 EPS 參考，也不是目標價。');
  assert.equal(note(20)[1], 'unvalued'); assert.equal(note(20)[2], '本版未提供可用估值；原因：研究說明尚未提供。估值分照現行顯示；未估不表示便宜或安全。');
  // 研究假設倍數、近四季或跨窗口都不升格成前瞻參考。
  assert.equal(valuationKind(byId(packet, 1).valuation), 'pe-research');
  assert.equal(valuationKind({ method: 'pe', quality: 'research', window: '2026H2-2027H1' }), 'pe-research');
  assert.equal(valuationKind({ method: 'pe', quality: 'anchored', window: '2026H2-2028H1' }), 'pe-research');
  assert.equal(valuationKind({ method: 'pe', quality: 'anchored', window: '2026H2-2027H1-scenario' }), 'pe-research');
  assert.equal(valuationKind({ method: 'conditional', quality: 'anchored', window: '2026H2-2027H1' }), 'pe-research');
  assert.equal(valuationKind({ method: 'mystery' }), 'missing');
  // 缺資料不補值：前瞻參考句只有期間，沒有任何推算出來的 EPS、倍數或價格。
  assert.ok(!/\d+\.\d+/.test(note(3)[2]));
  // 估值分照現行：每列六分項的估值數字與 packet 相同。
  const html0 = render(packet);
  for (const r of packet.directions) assert.ok(html0.includes(`估值 <span${r.scores.breakdown.valuation < 0 ? ' class="negative"' : ''}>${r.scores.breakdown.valuation}</span>`));
  assert.ok(html0.includes(VALUATION_EXPLAINER));
});

test('驗收7：靜態模板不得出現「潛力」「勝率」或證據可信度百分比', () => {
  const sources = ['./page-v3.mjs', './page-v3-notes.mjs'].map(f => readFileSync(new URL(f, import.meta.url), 'utf8'));
  // 唯一例外是規格指定的否定句（「格數不是勝率、可信度」）。
  for (const src of sources) {
    const text = src.replace(SUMMARY_DISCLAIMER, '');
    assert.ok(!/潛力|勝率/.test(text)); assert.ok(!/可信度[^。'`]*\d+(?:\.\d+)?\s*[%％]|\d+(?:\.\d+)?\s*[%％][^。'`]*可信度/.test(text));
  }
  const html = render(packet).replace(SUMMARY_DISCLAIMER, '').replaceAll(rubric.interpretation.replace(/（IMAP-R\d+）/g, ''), '').replaceAll(rubric.interpretation, '');
  assert.ok(!/潛力|勝率/.test(html));
});

test('驗收8：packet bytes、分數、席位不變，只改頁面 HTML', () => {
  const p = JSON.parse(packetBytes); const before = canonicalJson(p);
  const html = render(p);
  assert.equal(canonicalJson(p), before); assert.equal(canonicalJson(p), canonicalJson(packet));
  assert.ok(html.includes(`packet ${sha256(before).slice(0, 12)}`));
  for (const r of p.directions) assert.ok(detailOf(html, r.directionId));
  assert.deepEqual(p.directions.map(r => [r.scores, r.seat]), packet.directions.map(r => [r.scores, r.seat]));
  assert.equal(render(p), html);
});
