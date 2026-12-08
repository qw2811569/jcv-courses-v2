"""漢唐集成 2404 同窗（2026H2–2027H1）模型 — 以「已簽約未計價餘額」為主軸。

與藥華藥那支最大的不同：**這裡不猜成長率。**
漢唐是工程公司，財報附註九(四)逐期揭露「承包之契約總價」與「已依約收取或計價款」，
兩者相減就是**已簽約但尚未計價的餘額**。營收來自這個餘額的消耗，所以模型的核心輸入
是「餘額有多少」與「消耗多快」，兩者都是**可從官方原件逐期重算的實績**。

跑法：python3 r78-hantang-model.py
"""
from decimal import Decimal as D, getcontext
import json, hashlib, io, os, datetime
getcontext().prec = 28
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(HERE, 'raw')
sha = lambda p: hashlib.sha256(open(os.path.join(RAW, p), 'rb').read()).hexdigest()
K = lambda s: D(s)

# ── 附註九(四)：承包之契約總價 vs 已依約收取或計價款（仟元）──────────────────
# 出處：2026Q2 合併財報 PDF 第38頁、2025年報 PDF 第61頁，逐字見 01-backlog-extract.md
# total/billed 來自附註九(四)；contract_asset/liability 來自附註六「合約餘額」（建造工程）。
CONTRACT = {
 '2024-12-31': {'total': K('304414702'), 'billed': K('229605274'), 'ca': K('4885744'),  'cl': K('20209851'),
   'src': 'hantang-2404-2025Q4-official.pdf p61（附註九(四)，列113年比較數）＋ p48（附註六 合約餘額）'},
 '2025-06-30': {'total': K('391411281'), 'billed': K('252761473'), 'ca': K('7449759'),  'cl': K('37234754'),
   'src': 'hantang-2404-2026Q2-official.pdf p38 ＋ p27'},
 '2025-12-31': {'total': K('376913401'), 'billed': K('249557558'), 'ca': K('9071755'),  'cl': K('45433322'),
   'src': 'hantang-2404-2025Q4-official.pdf p61/p48 ＋ 2026Q2 p38/p27（兩份一致）'},
 '2026-06-30': {'total': K('445874673'), 'billed': K('301664047'), 'ca': K('8582003'),  'cl': K('57472753'),
   'src': 'hantang-2404-2026Q2-official.pdf p38 ＋ p27'},
}
# 修正（R78b）：營收消耗的是「已簽約**未認列**」，不是「未**計價**」。
# 兩者差的正是「已計價但尚未認列」（合約負債）減去「已認列但尚未計價」（合約資產）。
for k, v in CONTRACT.items():
    v['unbilled'] = v['total'] - v['billed']
    v['unrecognised'] = v['unbilled'] + v['cl'] - v['ca']

# 公司法說會簡報 p.19 自己揭露的「已簽約未認列之金額」——獨立來源，用來對帳
PRESENTATION = {
 '2024-07-31': K('64563572'), '2025-05-31': K('132266447'), '2026-05-31': K('193937271')}

# ── 損益實績（仟元）──────────────────────────────────────────────────────────
P = {
 '2025H1': {'rev': K('26302707'), 'op': K('4933565'),  'parent': K('3387426'), 'eps': K('17.96')},
 '2025H2': {'rev': K('39790486'), 'op': K('6054219'),  'parent': K('5681967'), 'eps': None},   # ＝FY2025 − 2025H1
 'FY2025': {'rev': K('66093193'), 'op': K('10987784'), 'parent': K('9069393'), 'eps': K('48.08')},
 '2026Q1': {'rev': K('20288456'), 'op': K('3970281'),  'parent': K('3081118'), 'eps': K('16.31')},
 '2026Q2': {'rev': K('26080492'), 'op': K('5205062'),  'parent': K('3762689'), 'eps': K('19.92')},
 '2026H1': {'rev': K('46368948'), 'op': K('9175343'),  'parent': K('6843807'), 'eps': K('36.23')},
}
ISSUED = K('190586698')      # 實收資本額 1,905,866,980 ÷ 面額 10；私募0、特別股0
PRICE_0916 = K('1035')       # rubric 計分基準日
PRICE_0918 = K('1125')       # 對照

out = {'model_version': 'R78a', 'as_of': '2026-09-20', 'window': '2026H2–2027H1',
 'stock': {'code': '2404', 'name': '漢唐集成', 'market': 'TWSE 上市',
   'framing': '半導體廠務／無塵室系統工程，**半導體資本支出的受惠者**，不是「非 AI」方向。'
              '它的終端需求就是晶圓廠擴建，與 AI 資本支出同源，只是位置在廠房這一段。'},
 'why_no_growth_rate': '本模型不設成長率。營收來自已簽約合約的消耗，'
   '輸入是「期初未計價餘額」與「半年消耗率」，兩者都由官方附註逐期重算。'}

# ── 1. 餘額與消耗率（全部實績，可逐期重算）──────────────────────────────────
rows = []
for period, opening, rev in (('2025H1', '2024-12-31', P['2025H1']['rev']),
                             ('2025H2', '2025-06-30', P['2025H2']['rev']),
                             ('2026H1', '2025-12-31', P['2026H1']['rev'])):
    un = CONTRACT[opening]['unrecognised']; ub = CONTRACT[opening]['unbilled']
    rows.append({'period': period, 'opening_date': opening,
      'opening_unrecognised_k': str(un), 'opening_unbilled_k_WRONG_BASE': str(ub),
      'revenue_k': str(rev),
      'consumption_rate': str((rev / un).quantize(D('0.000001'))),
      'consumption_rate_on_wrong_base': str((rev / ub).quantize(D('0.000001')))})
RATES = [D(r['consumption_rate']) for r in rows]
out['contract_backlog'] = {
 'definition': '未計價餘額 ＝ 承包之契約總價 − 已依約收取或計價款。'
   '**這不是 IFRS 15 的「尚未滿足履約義務」揭露**，漢唐沒有做那一項；'
   '它是附註九(四)兩個數字相減，代表「已簽約、但尚未向客戶計價」的部分。',
 'caveat': '「計價」與「認列收入」不是同一件事：計價是向客戶請款的進度，'
   '收入認列是完工比例。兩者在同一期間內不必然相等（見下方 billing_vs_revenue）。',
 'observations': {k: {'total_k': str(v['total']), 'billed_k': str(v['billed']),
   'unbilled_k': str(v['unbilled']), 'contract_asset_k': str(v['ca']), 'contract_liability_k': str(v['cl']),
   'unrecognised_k': str(v['unrecognised']), 'source': v['src']} for k, v in CONTRACT.items()},
 'presentation_disclosure': {k: str(v) for k, v in PRESENTATION.items()},
 'presentation_source': '公司法說會簡報 p.19「截至○年○月已簽約未認列之金額」；'
   'MOPS 240420260611M001.pdf／240420250619M001.pdf／240420240820M001.pdf，官網版同文',
 'cross_check': {
   'derived_2026_06_30': str(CONTRACT['2026-06-30']['unrecognised']),
   'presentation_2026_05_31': str(PRESENTATION['2026-05-31']),
   'delta_pct': str(((CONTRACT['2026-06-30']['unrecognised'] / PRESENTATION['2026-05-31'] - 1) * 100).quantize(D('0.01'))),
   'why_this_matters': '兩個**完全獨立**的揭露（法說簡報 vs 財報附註九(四)＋附註六合約餘額）相隔一個月，'
     '差 −0.43%。這是真正的交叉驗證——不像我在藥華藥那輪把「兩個都內含不成長假設的算法接近」誤稱為互相印證。'},
 'presentation_english_label_is_wrong': '簡報第三列中文寫「已簽約未認列之金額」，英文卻印 '
   '"Accumulated Account Receivable"（累計應收帳款）。同期財報應收帳款只有 20,297,545 仟元，差近十倍。'
   '2024／2025／2026 三份簡報同樣錯譯。**以中文原文為準。**',
 'latest_unrecognised_k': str(CONTRACT['2026-06-30']['unrecognised']),
 'latest_unbilled_k': str(CONTRACT['2026-06-30']['unbilled']),
 'yoy_change_pct_unrecognised': str(((CONTRACT['2026-06-30']['unrecognised'] / CONTRACT['2025-06-30']['unrecognised'] - 1) * 100).quantize(D('0.01'))),
 'yoy_change_pct_unbilled': str(((CONTRACT['2026-06-30']['unbilled'] / CONTRACT['2025-06-30']['unbilled'] - 1) * 100).quantize(D('0.01'))),
}
out['consumption_rate'] = {
 'formula': '該半年營收 ÷ 期初未計價餘額',
 'observed': rows,
 'min': str(min(RATES)), 'max': str(max(RATES)),
 'mean': str((sum(RATES) / len(RATES)).quantize(D('0.000001'))),
 'base_correction': 'R78a 用「未計價餘額」當分母是錯的：營收消耗的是「已簽約未認列」。'
   '舊分母漏掉合約負債那一塊，導致消耗率**系統性高估**（舊 28.70–36.41% → 正確 23.62–29.18%）。',
 'note': '三個觀測期落在 %s–%s，**這是實績區間，不是我設的假設**。' %
   (str((min(RATES)*100).quantize(D('0.01')))+'%', str((max(RATES)*100).quantize(D('0.01')))+'%')}

# ── 2. 計價 vs 收入：同期間的差 ─────────────────────────────────────────────
h1_billed = CONTRACT['2026-06-30']['billed'] - CONTRACT['2025-12-31']['billed']
h1_new = CONTRACT['2026-06-30']['total'] - CONTRACT['2025-12-31']['total']
out['billing_vs_revenue'] = {
 'h1_2026_new_contracts_k': str(h1_new),
 'h1_2026_billed_k': str(h1_billed),
 'h1_2026_revenue_k': str(P['2026H1']['rev']),
 'revenue_over_billed': str((P['2026H1']['rev'] / h1_billed).quantize(D('0.0001'))),
 'why': '2026H1 計價 %s 仟元 > 認列收入 %s 仟元，差額進到合約負債（Q2 財報 p27 '
        '合約負債-建造工程由 45,433,322 增至 57,472,753 仟元）。'
        '**這代表模型用「營收÷期初餘額」的消耗率是偏保守的**：請款跑在收入前面。'
        % (h1_billed, P['2026H1']['rev'])}

# ── 3. 利潤率與股數口徑 ─────────────────────────────────────────────────────
# 單季序列（由累計數相減，全部來自 MOPS XBRL）。列出來是因為它推翻了我原本的說法：
# 19.79% 不是保守值，是六季區間的**上緣**。
QTR = {
 '2025Q1': (K('11517514'), K('2193274'), K('1989414')),
 '2025Q2': (K('14785193'), K('2740291'), K('1398012')),
 '2025Q3': (K('19235015'), K('3201218'), K('3037570')),
 '2025Q4': (K('20555471'), K('2853001'), K('2644397')),
 '2026Q1': (K('20288456'), K('3970281'), K('3081118')),
 '2026Q2': (K('26080492'), K('5205062'), K('3762689')),
}
QM = {k: v[1] / v[0] for k, v in QTR.items()}
M = {'2026H1_op_margin': P['2026H1']['op'] / P['2026H1']['rev'],
     '2026Q1_op_margin': P['2026Q1']['op'] / P['2026Q1']['rev'],
     '2026Q2_op_margin': P['2026Q2']['op'] / P['2026Q2']['rev'],
     'FY2025_op_margin': P['FY2025']['op'] / P['FY2025']['rev'],
     'sixQ_low_op_margin': min(QM.values()),      # 2025Q4 13.880%
     'sixQ_high_op_margin': max(QM.values()),     # 2026Q2 19.958%
     '2026H1_parent_over_op': P['2026H1']['parent'] / P['2026H1']['op'],
     'FY2025_parent_over_op': P['FY2025']['parent'] / P['FY2025']['op']}
out['margins'] = {k: str(v.quantize(D('0.00000001'))) for k, v in M.items()}
out['quarterly_series'] = {k: {'revenue_k': str(v[0]), 'operating_profit_k': str(v[1]),
   'parent_k': str(v[2]), 'op_margin': str((v[1]/v[0]).quantize(D('0.00000001'))),
   'parent_over_op': str((v[2]/v[1]).quantize(D('0.0001')))} for k, v in QTR.items()}
out['margin_honesty'] = {
 'six_quarter_op_margin_range': '%s%% – %s%%' % (str((min(QM.values())*100).quantize(D('0.001'))),
                                                  str((max(QM.values())*100).quantize(D('0.001')))),
 'what_I_got_wrong_first': '我第一版只用 2026H1 的 19.788% 與 Q2 的 19.958%，並稱之為「已實現值、不外推」。'
   '**那個說法誤導**：19.79% 是六季區間的上緣，2025Q4 只有 13.880%。'
   '「已實現」不等於「保守」——用區間頂端當中間值，等於偷偷樂觀。',
 'fix': '情境改成三檔營益率：六季低 13.880%（2025Q4）／2026H1 實績 19.788%／六季高 19.958%（2026Q2）。',
 'parent_over_op_range': '六季 %s%% – %s%%，波動極大（2025Q2 僅 51.02%%、2025Q3 達 94.89%%）；'
   '我沒有拆出原因，模型一律採 2026H1 的 %s%%，位於區間偏低處。' % (
   str((min(v[2]/v[1] for v in QTR.values())*100).quantize(D('0.01'))),
   str((max(v[2]/v[1] for v in QTR.values())*100).quantize(D('0.01'))),
   str((M['2026H1_parent_over_op']*100).quantize(D('0.01'))))}
out['margin_caveat'] = ('歸母÷營益 由 FY2025 的 %s 降到 2026H1 的 %s，**差 %s 個百分點**。'
 '我沒有拆出原因（可能是稅率、業外或非控制權益），所以模型一律採較低、較近期的 2026H1 值。'
 % (str((M['FY2025_parent_over_op']*100).quantize(D('0.01'))),
    str((M['2026H1_parent_over_op']*100).quantize(D('0.01'))),
    str(((M['FY2025_parent_over_op']-M['2026H1_parent_over_op'])*100).quantize(D('0.01')))))
out['share_count'] = {'forward_denominator': str(ISSUED),
 'source': 'TWSE OpenAPI t187ap03_L 出表日期 1150919：實收資本額 1,905,866,980 ÷ 面額 10 元；私募 0、特別股 0',
 'rule': '前推一律用最新已發行股數，不用加權平均（R76 的教訓）',
 'h1_eps_check': None}
eps_chk = P['2026H1']['parent'] * 1000 / ISSUED
out['share_count']['h1_eps_check'] = {
 'recomputed_on_issued': str(eps_chk.quantize(D('0.0001'))), 'official_h1_eps': '36.23',
 'delta_pct': str(((eps_chk / P['2026H1']['eps'] - 1) * 100).quantize(D('0.01'))),
 'note': '官方 EPS 用的是加權平均股數，與最新已發行股數不同，所以這裡不會完全相等；'
         '列出來是為了讓差距可見，不是自檢通過條件。'}

# ── 4. 兩個情境（都不含「新接訂單成長」的假設）──────────────────────────────
UB0 = CONTRACT['2026-06-30']['unrecognised']
def window(rate, mode):
    h2 = UB0 * rate
    if mode == 'runoff':          # 只吃現有合約，期末餘額扣掉已認列的部分
        ub1 = UB0 - h2
        h1_27 = ub1 * rate
    else:                          # 餘額持平：新接訂單剛好補足消耗
        h1_27 = UB0 * rate
    rev = h2 + h1_27
    return h2, h1_27, rev
scen = []
for mode, label in (('runoff', 'A 純消耗（假設 2026H2 完全沒有新接訂單）'),
                    ('flat',   'B 餘額持平（新接訂單剛好補足消耗）')):
    _r = {'min': min(RATES), 'mean': sum(RATES)/len(RATES), 'max': max(RATES)}
    for rname, rate in ((f'min {_r["min"]*100:.2f}%', _r['min']),
                        (f'mean {_r["mean"]*100:.2f}%', _r['mean']),
                        (f'max {_r["max"]*100:.2f}%', _r['max'])):
        h2, h127, rev = window(rate, mode)
        for mkey in ('sixQ_low_op_margin', '2026H1_op_margin', 'sixQ_high_op_margin'):
            op = rev * M[mkey]; parent = op * M['2026H1_parent_over_op']
            eps = parent * 1000 / ISSUED
            scen.append({'mode': label, 'rate': rname, 'margin_basis': mkey,
              'h2_2026_rev_k': str(h2.quantize(D('1'))), 'h1_2027_rev_k': str(h127.quantize(D('1'))),
              'window_rev_k': str(rev.quantize(D('1'))),
              'eps_full': str(eps), 'eps': str(eps.quantize(D('0.01'))),
              'implied_pe_0916': str((PRICE_0916 / eps).quantize(D('0.01')))})
out['scenarios'] = scen
out['price_basis'] = {'scoring_0916': str(PRICE_0916), 'comparison_0918': str(PRICE_0918),
 'file': 'raw/twse-stockday-2404-202609.json',
 'rule': '計分用 9/16（rubric valuation.basis 與 direction-score-inputs.price_date 皆為 2026-09-16）',
 'volume_note': '9/18 收 1,125 元（單日 +9.22%），成交量 3,305,776 股，是 9/17 的 636,296 股的 5.2 倍。'
                '**量價異常，本模型未解釋原因，也未拿它做任何結論。**'}
out['multiple_slot'] = {'status': 'PENDING',
 'why': '倍數必須有外部具名出處＋日期＋講明哪一年 EPS。取得之前不產生目標價，'
        '也不倒填一個能湊出級距的倍數。'}
out['catalyst_slot'] = {'status': 'PENDING', 'why': 'Q4 具名事件由另一路查證，未到前不填。'}
out['source_manifest'] = {f: {'sha256': sha(f), 'bytes': os.path.getsize(os.path.join(RAW, f))}
  for f in sorted(os.listdir(RAW)) if os.path.isfile(os.path.join(RAW, f))}
out['generated_at'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
io.open(os.path.join(HERE, '02-hantang-model.json'), 'w', encoding='utf-8').write(
    json.dumps(out, ensure_ascii=False, indent=1) + '\n')

print('=== 合約餘額（仟元）===')
for k, v in CONTRACT.items():
    print(f"  {k}  總價 {v['total']:>13,.0f} 已計價 {v['billed']:>13,.0f} 未計價 {v['unbilled']:>13,.0f}"
          f"  合約負債 {v['cl']:>12,.0f} 合約資產 {v['ca']:>11,.0f}  **已簽約未認列 {v['unrecognised']:>13,.0f}**")
print(f"\n  最新（2026-06-30）已簽約未認列 = {UB0:,.0f} 仟元 ＝ {UB0/100000:,.1f} 億元")
print(f"  法說簡報 2026-05-31 揭露 {PRESENTATION['2026-05-31']:,.0f} → 差 "
      f"{(UB0/PRESENTATION['2026-05-31']-1)*100:+.2f}%（兩個獨立來源交叉驗證）")
print('\n=== 消耗率（該半年營收 ÷ 期初未計價餘額）===')
for r in rows:
    print(f"  {r['period']}  期初{r['opening_date']} 已簽約未認列 {D(r['opening_unrecognised_k']):>14,.0f}  "
          f"營收 {D(r['revenue_k']):>13,.0f}  → {D(r['consumption_rate'])*100:.2f}%"
          f"   （舊錯分母算法 {D(r['consumption_rate_on_wrong_base'])*100:.2f}%）")
print(f"  區間 {min(RATES)*100:.2f}% – {max(RATES)*100:.2f}%（實績，非假設）")
print(f"\n=== 計價 vs 收入（2026H1）===\n  新簽約 {h1_new:,.0f}  計價 {h1_billed:,.0f}  營收 {P['2026H1']['rev']:,.0f}"
      f"  營收/計價 {out['billing_vs_revenue']['revenue_over_billed']}")
print(f"\n=== 情境（分母 {ISSUED:,} 股，9/16 收 {PRICE_0916}）===")
print(f"{'情境':<30}{'消耗率':<13}{'營益率':<20}{'窗口營收':>14}{'EPS':>9}{'@1035 PE':>10}")
for s in scen:
    print(f"{s['mode'][:28]:<30}{s['rate']:<13}{s['margin_basis']:<20}"
          f"{D(s['window_rev_k']):>14,.0f}{s['eps']:>9}{s['implied_pe_0916']:>10}")
e=[D(s['eps']) for s in scen]
print(f"\nEPS 區間 {min(e)} – {max(e)}；@1,035 元隱含 PE {(PRICE_0916/max(e)).quantize(D('0.01'))} – {(PRICE_0916/min(e)).quantize(D('0.01'))}")
print(f"\n倍數：{out['multiple_slot']['status']}　催化：{out['catalyst_slot']['status']}")
