"""藥華藥 6446 同窗（2026H2–2027H1）可重算模型 — R76b 修訂版。

本版相對前一版的三項修正（全部是前一版的錯）：
 1. 前推 EPS 的分母改用**最新已發行股數 422,434,636 股**。
    前一版誤用 2026H1 的「基本加權平均股數 412,448 仟股」——那是**已發生期間**的加權
    平均，只能用來重現已公布的 H1 EPS，不能拿來除未來的獲利。
 2. 潛在稀釋另立情境，不混進 base。
 3. 外部倍數（中信投顧 40x）明確標記為**2027 會計年度**的倍數；本窗口是
    2026H2–2027H1，兩者不是同一段獲利。**跨窗的扣分走 rubric 自己的證據扣分**
    （multipleQuality=research，researchDeduction 4），不自創折現率。
 4. 評分一律採 base 情境，不以 bull 或市場共識代替。

跑法：python3 r76-pec-model.py
"""
from decimal import Decimal as D, getcontext
import json, hashlib, io, os, datetime
getcontext().prec = 28
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw')
sha = lambda p: hashlib.sha256(open(os.path.join(RAW, p), 'rb').read()).hexdigest()

# ── 官方實績（仟元）──────────────────────────────────────────────────────────
A = {
 'h1_2026_revenue':   (D('11976809'), 'mops-6446-2026Q2.big5.html', 'ifrs-full:Revenue / From20260101To20260630'),
 'h1_2026_operating': (D('5242490'),  'mops-6446-2026Q2.big5.html', 'ProfitLossFromOperatingActivities / From20260101To20260630'),
 'h1_2026_parent':    (D('4679591'),  'mops-6446-2026Q2.big5.html', 'ProfitLossAttributableToOwnersOfParent / From20260101To20260630'),
 'q2_2026_revenue':   (D('6855431'),  'mops-6446-2026Q2.big5.html', 'Revenue / From20260401To20260630'),
 'q2_2026_operating': (D('3155413'),  'mops-6446-2026Q2.big5.html', 'ProfitLossFromOperatingActivities / From20260401To20260630'),
 'h1_2025_revenue':   (D('6859767'),  'mops-6446-2026Q2.big5.html', 'Revenue / From20250101To20250630'),
 'fy2025_revenue':    (D('15634777'), 'mops-6446-2025Q4.big5.html', 'Revenue / From20250101To20251231'),
 'jul2026_revenue':   (D('2507284'),  'twse-monthly-revenue.json',  '11508 筆「上月營收」'),
 'aug2026_revenue':   (D('2617220'),  'twse-monthly-revenue.json',  '11508 筆「當月營收」'),
 'ytd_aug2026':       (D('17101313'), 'twse-monthly-revenue.json',  '11508 筆「當月累計營收」'),
}
v = lambda k: A[k][0]

# ── 股數：三種，用途不同，不可互換 ──────────────────────────────────────────
SHARES = {
 'h1_basic_weighted_avg': {
   'shares': D('412448') * 1000,
   'use': '只用來重現已公布的 2026H1 EPS 11.35，**不得用於前推**',
   'src': 'pec-6446-2026Q2-official.pdf p40「基本每股盈餘之普通股加權平均股數(千股)」115.1.1~115.6.30 欄；'
          '視覺核對圖 pec-6446-p40-eps-note.png'},
 'latest_issued': {
   'shares': D('422434636'),
   'use': '**本模型前推 EPS 的分母（base 與 bull 共用）**',
   'src': 'TWSE OpenAPI t187ap03_L（twse-company-basics-listed.json，出表日期 1150919）：'
          '實收資本額 4,224,346,360 元 ÷ 每股面額 10 元 = 422,434,636 股；私募股數 0、特別股 0'},
 'fully_diluted': {
   'shares': D('422434636') + D('676') * 1000,
   'use': '潛在稀釋情境專用，**不併入 base**',
   'src': '最新已發行股數 + 官方 PDF p40 的 2026H1 稀釋項（員工認股權 387 + 員工酬勞 252 + '
          '限制員工權利新股 37 = 676 仟股）。此為以 H1 稀釋規模平移到最新股數的試算，非官方前推值'},
}
ISSUED = SHARES['latest_issued']['shares']
H1_WAVG = SHARES['h1_basic_weighted_avg']['shares']
DILUTED = SHARES['fully_diluted']['shares']

# 兩個官方收盤都保留。rubric 的 valuation.basis 明定「2026-09-16(Wed) price」，
# direction-score-inputs.json 的 price_date 也是 2026-09-16，所以**計分一律用 9/16**；
# 9/18 只作為「換一天買價會怎樣」的對照，不得塞進 9/16 的統一排名。
PRICE_0916 = D('1205')   # twse-stockday-6446-202609.json 115/09/16 收盤（rubric 計分基準）
PRICE_0918 = D('1180')   # 同檔 115/09/18 收盤（對照，非計分基準）

out = {'model_version': 'R76b', 'as_of': '2026-09-20',
       'stock': {'code': '6446', 'name': '藥華藥', 'market': 'TWSE 上市',
                 'source': 'twse-company-basics-listed.json 出表日期 1150919'},
       'window': '2026H2–2027H1'}

# ── 自檢 1：用 H1 加權平均必須重現官方 EPS ──────────────────────────────────
eps_h1 = v('h1_2026_parent') * 1000 / H1_WAVG
# ── 自檢 2：同一筆獲利改用最新發行股數，EPS 必然變小，量出差距 ───────────────
eps_h1_on_issued = v('h1_2026_parent') * 1000 / ISSUED
out['share_count_discipline'] = {
 'shares': {k: {'shares': str(s['shares']), 'use': s['use'], 'source': s['src']} for k, s in SHARES.items()},
 'check_h1_eps_reproduced': {'recomputed': str(eps_h1.quantize(D('0.0001'))), 'official': '11.35',
   'passes': abs(eps_h1 - D('11.35')) < D('0.005')},
 'same_profit_on_issued_shares': {'eps': str(eps_h1_on_issued.quantize(D('0.0001'))),
   'delta_vs_official_pct': str(((eps_h1_on_issued / eps_h1 - 1) * 100).quantize(D('0.01'))),
   'why_it_matters': '同一筆 H1 獲利，分母由 412,448 仟股換成 422,434,636 股，EPS 低 2.36%。'
                     '前一版模型用了前者做前推，等於把已發生期間的加權平均當成未來的股數，'
                     '**系統性高估前推 EPS 約 2.4%**。本版改正。'},
}

# ── 實績比率 ────────────────────────────────────────────────────────────────
q1_rev = v('h1_2026_revenue') - v('q2_2026_revenue')
q1_op  = v('h1_2026_operating') - v('q2_2026_operating')
h2_2025_rev = v('fy2025_revenue') - v('h1_2025_revenue')
jul_aug = v('jul2026_revenue') + v('aug2026_revenue')
R = {
 'q1_2026_op_margin': q1_op / q1_rev,
 'q2_2026_op_margin': v('q2_2026_operating') / v('q2_2026_revenue'),
 'h1_2026_op_margin': v('h1_2026_operating') / v('h1_2026_revenue'),
 'parent_over_operating': v('h1_2026_parent') / v('h1_2026_operating'),
 'h2_over_h1_2025': h2_2025_rev / v('h1_2025_revenue'),
 'h1_2026_yoy': v('h1_2026_revenue') / v('h1_2025_revenue') - 1,
}
out['actual_ratios'] = {k: str(x.quantize(D('0.00000001'))) for k, x in R.items()}
out['actual_inputs'] = {k: {'thousand_twd': str(val), 'file': f, 'field': fld} for k, (val, f, fld) in A.items()}
out['cross_check_monthly_vs_statement'] = {
 'ytd_aug_minus_h1': str(v('ytd_aug2026') - v('h1_2026_revenue')), 'jul_plus_aug': str(jul_aug),
 'agrees': (v('ytd_aug2026') - v('h1_2026_revenue')) == jul_aug}

# ── 2026H2 營收：兩法取平均 ─────────────────────────────────────────────────
h2_season  = v('h1_2026_revenue') * R['h2_over_h1_2025']
h2_runrate = jul_aug / 2 * 6
H2_BASE = (h2_season + h2_runrate) / 2
out['h2_2026_revenue'] = {
 'method_a_seasonal': str(h2_season.quantize(D('1'))),
 'method_b_runrate': str(h2_runrate.quantize(D('1'))),
 'spread_pct': str(((h2_runrate / h2_season - 1) * 100).quantize(D('0.01'))),
 'used': str(H2_BASE.quantize(D('1')))}

# ── 三情境。base 是本模型的正式值，score 只能用 base ─────────────────────────
SCEN = {
 'bear': {'g': D('0.15'), 'margin_key': 'q1_2026_op_margin',
          'why': '2027H1 年增 15%、營益率取已實現的下緣（Q1 40.752%）'},
 'base': {'g': D('0.30'), 'margin_key': 'h1_2026_op_margin',
          'why': '2027H1 年增 30%、營益率取已實現的 H1 平均（43.772%）。**本模型的正式值**'},
 'bull': {'g': D('0.45'), 'margin_key': 'q2_2026_op_margin',
          'why': '2027H1 年增 45%、營益率取已實現的上緣（Q2 46.028%）'},
}
def build(shares):
    rows = {}
    for name, s in SCEN.items():
        h1_27 = v('h1_2026_revenue') * (1 + s['g'])
        rev = H2_BASE + h1_27
        op = rev * R[s['margin_key']]
        parent = op * R['parent_over_operating']
        eps = parent * 1000 / shares
        # EPS 全精度留在 eps_full，顯示才取 2 位；所有價格計算一律用全精度，
        # 不拿顯示用的 28.60 回頭再乘倍數（那會把捨入誤差帶進目標價）。
        rows[name] = {'growth_2027h1_yoy': str(s['g']), 'op_margin': str(R[s['margin_key']].quantize(D('0.00000001'))),
          'window_revenue_k': str(rev.quantize(D('1'))), 'operating_profit_k': str(op.quantize(D('1'))),
          'parent_profit_k': str(parent.quantize(D('1'))),
          'eps_full_precision': str(eps), 'eps': str(eps.quantize(D('0.01'))),
          'implied_pe_0916': str((PRICE_0916 / eps).quantize(D('0.01'))),
          'implied_pe_0918': str((PRICE_0918 / eps).quantize(D('0.01'))), 'why': s['why']}
    return rows
out['scenarios_on_issued_shares'] = build(ISSUED)
out['scenarios_on_fully_diluted'] = {k: {'eps': vv['eps'], 'eps_full_precision': vv['eps_full_precision'],
                                         'implied_pe_0916': vv['implied_pe_0916']}
                                     for k, vv in build(DILUTED).items()}
out['dilution_note'] = ('稀釋情境只換分母（+676 仟股，+0.16%），EPS 隨之低約 0.16%。'
  '這個規模不改變任何評分結論，但必須另列，不能併進 base 當成同一件事。')

# ── 市場共識（獨立來源，不是我的模型）────────────────────────────────────────
C26, C27, H1_ACT = D('25.68'), D('40.45'), D('11.35')
cons_window = (C26 - H1_ACT) + C27 / 2
out['consensus_reference'] = {
 'status': '**外部參考，不是本模型的情境，不得用來替代 base 計分**',
 'source': 'FactSet 調查，鉅亨網 2026-09-11（n=10 位分析師）',
 'url': 'https://news.cnyes.com/news/id/6604899', 'file': 'raw/multiple-cnyes-factset-2026-09-11.html',
 '2026E_eps_median': str(C26), '2027E_eps_median': str(C27),
 'implied_window_eps': str(cons_window.quantize(D('0.01'))),
 'formula': '(2026E EPS − 2026H1 實際 11.35) + 2027E EPS ÷ 2',
 'caveat': '共識的每股數字用的是各家自己的股數假設，與本模型的 422,434,636 股不必然相同；'
           '拿來與本模型 EPS 並列只能當量級對照，不能逐元相比。'}

# ── 倍數：跨獲利窗口 → 走 rubric 自己的證據扣分，不自創折現率 ──────────────
MULT = D('40')
out['multiple_anchor'] = {
 'multiple': '40',
 'anchor_earnings_period': '**2027 會計年度（全年）**，不是本模型的 2026H2–2027H1',
 'source': '中信投顧，2026-08-14', 'url': 'https://newtalk.tw/news/view/2026-08-14/1053395',
 'file': 'raw/multiple-newtalk-ctbc-2026-08-14.html',
 'verbatim': '給予本益比40倍，以2027年預估EPS計算，目標價調升至1775元，維持「買進」評等。',
 'implied_2027fy_eps': '44.38（＝1775÷40。**我的算術，不是該機構原文陳述**）',
 'quality_classification': {
   'assigned': 'research',
   'rubric_definitions': {'anchored': '具名同窗口外部定價倍數', 'research': '研究定價或自行選用同業倍數'},
   'why_not_anchored': '它是具名的，但**不是同窗口**——它綁的是 2027 會計年度全年，本模型的窗口是 '
     '2026H2–2027H1。rubric 的 anchored 要「具名**同窗口**」，兩個條件要同時成立。'
     '所以本案屬於「自行選用」，歸 research。',
   'penalty_mechanism': 'rubric 的 valuation.researchDeduction = 4 分。**跨窗的扣分就走這一條**，'
     '不另外自創折現率。前一版我用「年化 8%、折半年 → 38.46 倍」當 base，那是我發明的第二道罰則，'
     '既無原件支持、也與 rubric 已有的機制重複。**已移除。**'},
 'usage_rule': '本模型一律用原始 40 倍計算目標價；扣分發生在估值計分那一步（research −4），不動倍數本身。',
 'not_a_same_window_official_forecast': '中信投顧沒有對 2026H2–2027H1 這個窗口做過預測。'
   '本模型只借用它的倍數，獲利基礎是我自己算的。不得表述為「券商預估本窗口 EPS」。'}

# ── 估值與評分：只用 base、全精度 EPS、rubric 基準日 9/16 ────────────────────
def band(up, quality):
    s = 0
    for th, pt in [(10, 8), (20, 12), (30, 16), (40, 20)]:
        if up >= th: s = pt
    if s and quality == 'research': s -= D(RUBRIC_DEDUCTION)
    return max(int(s), 0)
RUBRIC_DEDUCTION = 4
FACTOR, CAT = 30, 14
rows = {}
for name in ('bear', 'base', 'bull'):
    e = D(out['scenarios_on_issued_shares'][name]['eps_full_precision'])   # 全精度，不用顯示值
    tgt = e * MULT
    up16 = (tgt / PRICE_0916 - 1) * 100
    up18 = (tgt / PRICE_0918 - 1) * 100
    rows[name] = {
      'eps_full_precision': str(e), 'eps_display': str(e.quantize(D('0.01'))),
      'multiple': '40', 'target_full_precision': str(tgt), 'target_display': str(tgt.quantize(D('0.01'))),
      'vs_0916_close_1205': {'upside_pct': str(up16.quantize(D('0.01'))),
        'valuation_score_research': band(up16, 'research'), 'is_rubric_basis': True},
      'vs_0918_close_1180': {'upside_pct': str(up18.quantize(D('0.01'))),
        'valuation_score_research': band(up18, 'research'), 'is_rubric_basis': False,
        'note': '對照用。rubric 的 valuation.basis 與 direction-score-inputs.json 的 price_date 都是 '
                '2026-09-16，9/18 不得塞進統一排名。'}}
# 共識僅供對照
C26, C27, H1_ACT = D('25.68'), D('40.45'), D('11.35')
cons_window = (C26 - H1_ACT) + C27 / 2
out['consensus_reference'] = {
 'status': '**外部參考，不是本模型的情境，不得用來替代 base 計分**',
 'source': 'FactSet 調查，鉅亨網 2026-09-11（n=10 位分析師）',
 'url': 'https://news.cnyes.com/news/id/6604899', 'file': 'raw/multiple-cnyes-factset-2026-09-11.html',
 '2026E_eps_median': str(C26), '2027E_eps_median': str(C27),
 'implied_window_eps': str(cons_window.quantize(D('0.01'))),
 'formula': '(2026E EPS − 2026H1 實際 11.35) + 2027E EPS ÷ 2',
 'target_at_40x': str((cons_window * MULT).quantize(D('0.01'))),
 'upside_vs_0916': str(((cons_window * MULT / PRICE_0916 - 1) * 100).quantize(D('0.01'))),
 'upside_vs_0918': str(((cons_window * MULT / PRICE_0918 - 1) * 100).quantize(D('0.01'))),
 'caveat': '共識的每股數字用的是各家自己的股數假設，與本模型的 422,434,636 股不必然相同；'
           '只能當量級對照，不能逐元相比。'}
out['valuation'] = rows
b = rows['base']
out['scoring_input'] = {
 'rule': '評分採 base 情境、原始 40 倍、**rubric 基準日 2026-09-16 收盤 1,205 元**；'
         '倍數品質歸 research，依 rubric 扣 4 分。不得以 bull 或市場共識代替。',
 'base_eps_full_precision': b['eps_full_precision'], 'base_eps_display': b['eps_display'],
 'multiple': '40（research 品質）', 'target': b['target_display'],
 'price_basis_0916': str(PRICE_0916), 'upside_pct': b['vs_0916_close_1205']['upside_pct'],
 'factor_score': FACTOR, 'factor_detail': '轉=1(20)＋財=1(10)；缺=0、漲=0',
 'catalyst_score': CAT, 'catalyst_detail': 'event 8 ＋ dated 6；profitLink 不給',
 'valuation_score': b['vs_0916_close_1205']['valuation_score_research'],
 'total': FACTOR + CAT + b['vs_0916_close_1205']['valuation_score_research'],
 'robustness': '換成 9/18 收盤 1,180 元，upside 仍為負，估值同樣 0 分，總分不變。'
               '結論不依賴選哪一天的買價。'}
need16 = PRICE_0916 * D('1.4')
out['break_even'] = {
 'price_for_40pct_upside_vs_0916': str(need16),
 'multiple_needed_on_base_eps': str((need16 / D(b['eps_full_precision'])).quantize(D('0.1'))),
 'broker_stated_historical_range': '27–45 倍（法人原文，FTNN／Yahoo 2026-05-17：「40倍本益比（歷史區間27至45倍）」）',
 'comparison': '所需倍數高於該法人自述區間的上緣 45 倍。此處只與**那一份原文所述的區間**相比，'
               '不宣稱這是該股歷史上的絕對最高值。'}
out['source_manifest'] = {f: {'sha256': sha(f), 'bytes': os.path.getsize(os.path.join(RAW, f))}
  for f in sorted(set([a[1] for a in A.values()] + ['pec-6446-2026Q2-official.pdf',
    'twse-stockday-6446-202609.json', 'twse-company-basics-listed.json', 'pec-6446-p40-eps-note.png',
    'multiple-newtalk-ctbc-2026-08-14.html', 'multiple-cnyes-factset-2026-09-11.html']))}
out['generated_at'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
txt = json.dumps(out, ensure_ascii=False, indent=1) + '\n'
io.open(os.path.join(HERE, '02-pec-6446-model.json'), 'w', encoding='utf-8').write(txt)

print(f"H1 EPS 自檢（加權平均）: {out['share_count_discipline']['check_h1_eps_reproduced']['recomputed']} vs 11.35 -> "
      f"{'PASS' if out['share_count_discipline']['check_h1_eps_reproduced']['passes'] else 'FAIL'}")
print(f"同一筆獲利改用最新發行股數: EPS {out['share_count_discipline']['same_profit_on_issued_shares']['eps']}"
      f" ({out['share_count_discipline']['same_profit_on_issued_shares']['delta_vs_official_pct']}%)")
print(f"月營收 vs 季報: {'一致' if out['cross_check_monthly_vs_statement']['agrees'] else '不一致'}")
print(f"\n前推分母 = 最新已發行 {ISSUED:,} 股（稀釋情境 {DILUTED:,}）")
print(f"倍數 = 40x（中信投顧，2027FY 錨，非同窗）→ rubric 品質歸 research，估值扣 4 分\n")
print(f"{'情境':<7}{'EPS(全精度)':>22}{'顯示':>8}{'×40 目標':>14}{'vs 9/16 1205':>15}{'vs 9/18 1180':>15}{'估值分':>7}")
for n in ('bear','base','bull'):
    r=out['valuation'][n]
    print(f"{n:<7}{r['eps_full_precision'][:20]:>22}{r['eps_display']:>8}{r['target_display']:>14}"
          f"{r['vs_0916_close_1205']['upside_pct']:>14}%{r['vs_0918_close_1180']['upside_pct']:>14}%"
          f"{r['vs_0916_close_1205']['valuation_score_research']:>7}")
c=out['consensus_reference']
print(f"{'(共識對照)':<7}{'':>22}{c['implied_window_eps']:>8}{c['target_at_40x']:>14}"
      f"{c['upside_vs_0916']:>14}%{c['upside_vs_0918']:>14}%      —")
si=out['scoring_input']
print(f"\n計分（base・40x・rubric 基準日 9/16 收盤 1,205）：")
print(f"  EPS {si['base_eps_display']} × 40 = {si['target']}，對 1,205 元 {si['upside_pct']}%")
print(f"  因子 {si['factor_score']} ＋ 催化 {si['catalyst_score']} ＋ 估值 {si['valuation_score']} = **{si['total']} 分**")
print(f"  {si['robustness']}")
print(f"  損益兩平：需 {out['break_even']['multiple_needed_on_base_eps']} 倍（該法人自述區間上緣 45 倍）")
