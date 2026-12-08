"""漢唐集成 2404 同窗（2026H2–2027H1）模型 — R79 修正版。

本版是對 R78 的修正，逐條回應 `.tmp/course-r79/claude-hantang-challenge.md`。
**最重要的改變是措辭與地位，不是算式**：R78 把「歷史營收 ÷ 期初未認列餘額」稱為
「消耗率」並宣稱「不用猜成長率、全為實績、不外推」。**那是過度宣稱**（見 RATIO_HONESTY）。

跑法：python3 r79-hantang-model.py
**單一事實來源**：所有對外文件的數字都應引用本腳本輸出的 02-hantang-model.json，不得各自抄寫。
"""
from decimal import Decimal as D, getcontext
import json, hashlib, io, os, datetime
getcontext().prec = 28
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(HERE, 'raw')
K = lambda s: D(s)
sha = lambda p: hashlib.sha256(open(os.path.join(RAW, p), 'rb').read()).hexdigest() if os.path.exists(os.path.join(RAW, p)) else None

MODEL_VERSION = 'R79'

# ── 官方合約揭露 ────────────────────────────────────────────────────────────
# total/billed：合併財報附註九(四)「承包之契約總價」與「已依約收取或計價款」
# ca/cl：附註六「合約餘額」的合約資產-建造工程 / 合約負債-建造工程
CONTRACT = {
 '2024-12-31': {'total': K('304414702'), 'billed': K('229605274'), 'ca': K('4885744'),  'cl': K('20209851')},
 '2025-06-30': {'total': K('391411281'), 'billed': K('252761473'), 'ca': K('7449759'),  'cl': K('37234754')},
 '2025-12-31': {'total': K('376913401'), 'billed': K('249557558'), 'ca': K('9071755'),  'cl': K('45433322')},
 '2026-06-30': {'total': K('445874673'), 'billed': K('301664047'), 'ca': K('8582003'),  'cl': K('57472753')},
}
for v in CONTRACT.values():
    v['unbilled'] = v['total'] - v['billed']
    v['unrecognised'] = v['unbilled'] + v['cl'] - v['ca']

PRESENTATION = {'2024-07-31': K('64563572'), '2025-05-31': K('132266447'), '2026-05-31': K('193937271')}

P = {
 '2025H1': {'rev': K('26302707'), 'op': K('4933565'),  'parent': K('3387426')},
 '2025H2': {'rev': K('39790486'), 'op': K('6054219'),  'parent': K('5681967')},
 'FY2025': {'rev': K('66093193'), 'op': K('10987784'), 'parent': K('9069393')},
 '2026Q1': {'rev': K('20288456'), 'op': K('3970281'),  'parent': K('3081118')},
 '2026Q2': {'rev': K('26080492'), 'op': K('5205062'),  'parent': K('3762689')},
 '2026H1': {'rev': K('46368948'), 'op': K('9175343'),  'parent': K('6843807')},
}
QTR = {'2025Q1': (K('11517514'), K('2193274')), '2025Q2': (K('14785193'), K('2740291')),
       '2025Q3': (K('19235015'), K('3201218')), '2025Q4': (K('20555471'), K('2853001')),
       '2026Q1': (K('20288456'), K('3970281')), '2026Q2': (K('26080492'), K('5205062'))}
QM = {k: v[1] / v[0] for k, v in QTR.items()}

ISSUED = K('190586698')
PRICE_0916 = K('1035')   # rubric valuation.basis 與 direction-score-inputs.price_date 皆為 2026-09-16
PRICE_0918 = K('1125')   # 對照，不用於計分

out = {'model_version': MODEL_VERSION, 'as_of': '2026-09-20', 'window': '2026H2–2027H1',
 'supersedes': 'R78（保留於 2026-09-20-R78/research/hantang，未覆寫）',
 'stock': {'code': '2404', 'name': '漢唐集成', 'market': 'TWSE 上市',
   'framing': '半導體廠務／無塵室系統工程，**半導體資本支出的受惠者**；終端需求與 AI 資本支出同源。'}}

# ── 對詰 #2／#3：措辭與地位的修正 ───────────────────────────────────────────
RATIO = []
for period, opening, rev in (('2025H1', '2024-12-31', P['2025H1']['rev']),
                             ('2025H2', '2025-06-30', P['2025H2']['rev']),
                             ('2026H1', '2025-12-31', P['2026H1']['rev'])):
    c0 = CONTRACT[opening]
    # #3：兩期契約總價差額**不是**新簽約，只能叫「契約總額淨增加」
    nxt = {'2024-12-31': '2025-06-30', '2025-06-30': '2025-12-31', '2025-12-31': '2026-06-30'}[opening]
    net_add = CONTRACT[nxt]['total'] - c0['total']
    RATIO.append({'period': period, 'opening_date': opening,
      'opening_unrecognised_k': str(c0['unrecognised']), 'revenue_k': str(rev),
      'ratio': str((rev / c0['unrecognised']).quantize(D('0.000001'))),
      'contract_total_net_change_k': str(net_add)})
RATES = [D(r['ratio']) for r in RATIO]

out['ratio_definition'] = {
 'name': '**歷史營收 ÷ 期初「已簽約未認列」餘額**',
 'formerly_called': 'R78 稱它「消耗率」，並說「不用猜成長率」「全為實績、不外推」。**本版撤回那個說法。**',
 'why_retracted': '總營收可能包含**當期新簽約合約的當期認列**。我無法從任何官方揭露把分子追溯到期初那批合約，'
   '所以這個比率是「期初合約真實消耗速度」的**上界**，不是它本身。',
 'observation_consistent_with_the_challenge': {
   'observation': '比率與當期契約總額淨增加**同向**：淨增加 +870 億的 2025H1 比率最高 29.18%；'
     '淨增加 **−145 億**的 2025H2 比率最低 23.62%；淨增加 +690 億的 2026H1 居中 28.32%。',
   'what_it_can_support': '三個觀測點與「當期新約也貢獻當期營收」**相容**。',
   'what_it_cannot_support': 'R79 最終審 #1 成立，**本版撤回「有資料支持質疑」的講法**，理由有二：'
     '(a) n=3，三個點的同向不足以建立相關性，更不足以量化污染程度；'
     '(b) 我拿來當相關變數的「契約總額淨增加」，**我自己在 #3 已經承認它不等於新簽約**'
     '（它含完工移出、變更、取消、匯率與合併範圍重編）。用一個我已聲明不等於 X 的量'
     '去證明「X 造成多少污染」，前後矛盾。',
   'status': '**降級為觀察，不作為證據。**質疑成立的真正理由是下面那條結構性的：'
     '財報沒有把營收分子追溯到期初合約的揭露，所以比率是上界，'
     '這**不需要**這三個觀測點就成立。'},
 'consequence': '**R79 最終審 #2 部分成立，我部分反駁，條件講清楚：**\n'
   '(1) **反駁的部分（算術上仍然成立）**：令 R ＝ 當期總營收、O ＝ 期初已簽約未認列、'
   'R ＝ R_舊（來自期初那批）＋ R_新（當期簽當期認）。則 R_舊/O ＝ R/O − R_新/O ≤ R/O。'
   '所以 **R/O 確實是期初那批合約消耗速度的上界**，這句我維持，它是恆等式不是推測。\n'
   '(2) **接受的部分**：「前推必然高估」是**過度宣稱**。前推 r × O₂ 估的是「未來總營收」，'
   '而未來總營收同樣含未來新約的認列；歷史 r 也是在有新約的世界量出來的，這是同口徑。'
   '未來簽約步調若與歷史相當，方向**不確定**；只有在「未來完全沒有新約」的世界，前推才必然高估。\n'
   '(3) **因此 R78「情境 A 是保守的」仍然不成立**，但理由要換成更窄的一句：'
   '情境 A 假設未來無新約，卻用一個**內含新約認列**的比率去推，兩個假設不同口徑。'
   '在情境 A 自己的世界裡，正確的比率是 R_舊/O，它 ≤ r，所以情境 A 內部確實高估。'
   '換句話說：**「高估」這個結論只在情境 A 裡站得住，不能推廣成無條件命題。**',
 'forward_use_is_extrapolation': True,
 'observations': RATIO,
 'range': [str(min(RATES)), str(max(RATES))]}

out['contract_note'] = {
 'unrecognised_formula': '已簽約未認列 ＝（承包契約總價 − 已收取或計價款）＋ 合約負債-建造工程 − 合約資產-建造工程',
 'net_change_naming': '#3 已採納：兩期「承包之契約總價」差額改稱 **契約總額淨增加**，'
   '**不得稱新簽約**。財報沒有揭露 gross 新增；淨額可能含完工移出、變更設計、取消、匯率與合併範圍重編。'
   '**2025H2 該淨額為 −14,497,880 仟元（負值），本身就是「不等於新簽約」的直接證據。**',
 'observations': {k: {'total_k': str(v['total']), 'billed_k': str(v['billed']),
   'contract_asset_k': str(v['ca']), 'contract_liability_k': str(v['cl']),
   'unbilled_k': str(v['unbilled']), 'unrecognised_k': str(v['unrecognised'])} for k, v in CONTRACT.items()},
 'source': '2026Q2 合併財報 p38（附註九(四)）＋ p27（附註六）；2025 年報 p61 ＋ p48。'
           '2025-12-31 的數字在兩份報告一致。'}

# ── 對詰 #4：降級為相容性檢查 ───────────────────────────────────────────────
derived = CONTRACT['2026-06-30']['unrecognised']
out['presentation_compatibility_check'] = {
 'status': '**相容性檢查（compatibility check），不是獨立交叉驗證**',
 'retracted': 'R78 稱它「兩個完全獨立的揭露……真正的交叉驗證」。**撤回。**',
 'why': '#4 成立：(a) 兩者**同一家公司**編製，不是獨立來源；(b) 截止日不同（5/31 vs 6/30）；'
   '(c) 相近只能說「我的推導口徑與公司自述不衝突」，**不能證明推導口徑完全正確**。',
 'derived_2026_06_30_k': str(derived),
 'presentation_2026_05_31_k': str(PRESENTATION['2026-05-31']),
 'delta_pct': str(((derived / PRESENTATION['2026-05-31'] - 1) * 100).quantize(D('0.01'))),
 'presentation_source': '公司法說會簡報 p.19「截至○年○月已簽約未認列之金額」（MOPS 240420260611M001.pdf 等三份）',
 'presentation_english_label_is_wrong': '同列英文印 "Accumulated Account Receivable"（累計應收帳款），'
   '與中文不符；同期財報應收帳款僅 20,297,545 仟元。三份簡報同樣錯譯，**以中文為準**。'}

# ── 利潤率與股數 ────────────────────────────────────────────────────────────
M = {'2026H1_op_margin': P['2026H1']['op'] / P['2026H1']['rev'],
     'sixQ_low_op_margin': min(QM.values()), 'sixQ_high_op_margin': max(QM.values()),
     '2026H1_parent_over_op': P['2026H1']['parent'] / P['2026H1']['op']}
out['margins'] = {k: str(v.quantize(D('0.00000001'))) for k, v in M.items()}
out['margin_honesty'] = {
 'six_quarter_range': str((min(QM.values())*100).quantize(D('0.001'))) + '% - '
   + str((max(QM.values())*100).quantize(D('0.001'))) + '%（低點 2025Q4，高點 2026Q2）',
 'note': '2026H1 的 19.788% 位於六季區間**上緣**，不是中位——「已實現」不等於「保守」。',
 'parent_over_op': '六季 51.02%-94.89% 劇烈波動，未拆解原因；模型採 2026H1 的 '
   + str((M['2026H1_parent_over_op']*100).quantize(D('0.01'))) + '%（區間偏低）。'}
out['share_count'] = {'forward_denominator': str(ISSUED),
 'source': 'TWSE t187ap03_L 出表 1150919：實收資本額 1,905,866,980 ÷ 面額 10；私募 0、特別股 0',
 'derived_not_read': '**190,586,698 股是我推導的，不是讀到的**：'
   't187ap03_L 這筆沒有「已發行普通股數」欄位，我用 實收資本額 1,905,866,980 ÷ 面額 10 算出來。',
 'rule': '前推用最新已發行股數，不用加權平均',
 'validity_at_price_date': {
   'challenge': 'R79 最終審 #5 成立：出表日 **1150919（9/19）**，'
     '但計分價格日是 **9/16**，我原本只靠 9/19 快照就用它，等於假設中間沒變。',
   'what_i_checked_after_the_challenge': [
     '(a) **前夾點**：2026Q2 合併財報（2026-08-12 出具）資產負債表「普通股股本／股本合計」，'
       '2026-06-30 與 2025-12-31 **兩欄都是 1,905,867 仟元**，與 9/19 快照的 1,905,866,980 元'
       '（四捨五入至仟元即 1,905,867）**相同**。',
     '(b) **期間掃描**：MOPS t05st01 重大訊息 115/01–115/09 共 14 筆，'
       '逐筆檢查無「增資／減資／註銷／轉換／庫藏／發行新股／變更登記」字樣；'
       '**115/09 整月為「資料庫中查無需求資料」（零筆）**，9/16 前後無任何重訊。',
     '(c) **後夾點**：2026Q2 財報附註「重大之期後事項」載明「無」。'],
   'conclusion': '2025-12-31、2026-06-30、2026-09-19 三個時點股本數值相同，'
     '且區間內查無資本額變動公告，**9/16 落在這個夾區內**。',
   'residual_gap_i_am_not_hiding': '這是**夾擠 + negative evidence**，不是 9/16 當日的直接快照。'
     '我沒有取得 9/16 當日的 t187ap03_L；而且並非所有股數變動都必然走重訊'
     '（例如可轉債轉換、限制員工權利新股既得／註銷，可能只反映在月報或變更登記）。'
     '若要把這條升級成直接證據，需要 9/16 或更早的 t187ap03_L 歷史快照，'
     '或 115 年 9 月的「股權分散表／庫藏股月報」。**目前狀態：高度可信但未直證。**',
   'sensitivity': '即使股數有 ±1% 誤差，EPS 與目標價同比例反向變動 ∓1%，'
     'base 上檔 11.31% 會落在約 10.2%–12.4%，**不跨越 10% 的估值級距邊界**；'
     '但若股數被低估超過 **1.2%**，上檔會掉到 10% 以下，估值分由 4 掉到 0，'
     '並觸發重大缺口「估值空間不足10%」。**所以這條不是無關緊要的細節。**'}}

# ── 情境 ────────────────────────────────────────────────────────────────────
UB0 = CONTRACT['2026-06-30']['unrecognised']
def window(rate, mode):
    h2 = UB0 * rate
    h1 = (UB0 - h2) * rate if mode == 'runoff' else UB0 * rate
    return h2 + h1
SC = []
for mode, mlabel in (('runoff', 'A 僅消耗期初餘額（不加新約）'), ('flat', 'B 餘額持平（新約補足消耗）')):
    for rlabel, rate in (('低 %s%%' % str((min(RATES)*100).quantize(D('0.01'))), min(RATES)),
                         ('中 %s%%' % str(((sum(RATES)/3)*100).quantize(D('0.01'))), sum(RATES)/3),
                         ('高 %s%%' % str((max(RATES)*100).quantize(D('0.01'))), max(RATES))):
        for mk in ('sixQ_low_op_margin', '2026H1_op_margin', 'sixQ_high_op_margin'):
            rev = window(rate, mode)
            eps = rev * M[mk] * M['2026H1_parent_over_op'] * 1000 / ISSUED
            SC.append({'mode': mlabel, 'ratio': rlabel, 'margin_basis': mk,
              'window_rev_k': str(rev.quantize(D('1'))), 'eps_full': str(eps),
              'eps': str(eps.quantize(D('0.01'))),
              'implied_pe_0916': str((PRICE_0916 / eps).quantize(D('0.01')))})
out['scenarios'] = SC
EPS_ALL = sorted({D(s['eps']) for s in SC})
out['eps_range'] = [str(EPS_ALL[0]), str(EPS_ALL[-1])]
out['implied_pe_range_0916'] = [str((PRICE_0916/EPS_ALL[-1]).quantize(D('0.01'))),
                                str((PRICE_0916/EPS_ALL[0]).quantize(D('0.01')))]

# ── 對詰 #7：同業倍數。規則先定、再套，基準日統一 9/16 ──────────────────────
PEERS_0916 = {'6139 亞翔': D('14.24'), '2404 漢唐': D('15.61'), '6667 信紘科': D('16.17'),
              '6691 洋基工程': D('18.49'), '5536 聖暉*': D('20.96'), '6196 帆宣': D('23.60'),
              '7703 銳澤': D('26.58')}
PEERS_0918 = {'6139 亞翔': D('14.77'), '2404 漢唐': D('16.97'), '6667 信紘科': D('17.91'),
              '6691 洋基工程': D('19.44'), '5536 聖暉*': D('22.19'), '6196 帆宣': D('24.46'),
              '7703 銳澤': D('27.25')}
def med(xs):
    s = sorted(xs); n = len(s)
    return s[n//2] if n % 2 else (s[n//2-1] + s[n//2]) / 2
RULE_MULT = med(list(PEERS_0916.values()))          # 含自身、中位數、9/16
ALT_MULT  = med([v for k, v in PEERS_0916.items() if not k.startswith('2404')])
out['multiple_rule'] = {
 'rule_stated_before_computing': True,
 'rule': '同業集合 ＝ TWSE／TPEx 產業別碼 31 且主業為半導體廠務／無塵室工程者，**含漢唐自身**；'
         '基準 ＝ **中位數**；基準日 ＝ **2026-09-16**（與 rubric valuation.basis 一致）。',
 'why_include_self': '排除自身會讓「同業組成」變成可操縱的旋鈕（少收一家就能移動中位數）；含自身可把它釘住。'
                     '中位數對極端值穩健。',
 'this_rule_is_itself_a_research_setting': {
   'challenge': 'R79 最終審 #6 成立。**本版撤回「倍數我不自己挑」這句話。**',
   'why_the_old_wording_was_wrong': '我挑了四件事：(a) 同業集合要收哪幾家；(b) 用中位數而不是平均或加權；'
     '(c) 含不含自身；(d) 基準日取 9/16。**這四個都是我的選擇。**'
     '把選擇寫在計算之前、並公開它，是讓選擇**可被檢驗、可被推翻**，'
     '不等於選擇消失了。「先定規則再算」防的是**倒填**，不是防「有主觀」。',
   'how_much_the_choice_moves_the_answer': '這不是形式問題，選擇直接翻轉結論：'
     '規則值 18.49 → 上檔 +11.31%、估值 4 分；排除自身 19.725 → +18.75%、仍 4 分；'
     '**同業最低 14.24 → 上檔 −14.27%、估值 0 分，並觸發重大缺口「基準估值低於現價」，直接不 eligible**；'
     '同業最高 26.58 → +60.02%、估值 16 分。'
     '**同一個 EPS，換一個同業基準就能讓漢唐從「不合格」跳到「估值滿級」。**',
   'what_this_means_for_the_verdict': '因此這個估值的品質標籤是 **research 而不是 anchored** 是正確的，'
     '而且裁決者應該把「我選的同業規則」本身當成待審項目，'
     '不是只審 EPS。**我是提漢唐的人，不該由我裁決我自己選的基準。**'},
 'peer_set_note': '已剔除家登 3680（產業別碼 24 半導體業、做 EUV pod 載具，非廠務工程）；'
                  '補入洋基 6691 與銳澤 7703（皆 31）。',
 'lookahead_fixed': '#7 成立：R78 用 9/18 的同業 PE 去套 9/16 的股價，是**前視**。'
                    '本版全部改用 9/16 當日官方 PE（TWSE BWIBBU 個股、TPEx peQryDate），9/18 另列對照。',
 'peers_0916': {k: str(v) for k, v in PEERS_0916.items()},
 'peers_0918_for_comparison': {k: str(v) for k, v in PEERS_0918.items()},
 'selected_multiple': str(RULE_MULT),
 'alt_excluding_self': str(ALT_MULT),
 'precedent': 'canonical 有 12 個方向用 tier「內部凍結研究情境倍數」（完全自選），'
              '凱基金 2883 用「研究選用同日國泰金 PB 作比較」（同業法）。'
              '**所以「沒有券商目標價」不是不給估值的理由——那正是 research 品質的定義。**'}

# ── 計分 ────────────────────────────────────────────────────────────────────
def band(up, q='research'):
    s = 0
    for th, pt in [(10, 8), (20, 12), (30, 16), (40, 20)]:
        if up >= th: s = pt
    if s and q == 'research': s -= 4
    return max(s, 0)
# 基準情境：三期觀測中數值最低的比率（2025H2）× H1 營益率 × 情境 A
# 註：不宣稱那一期「污染最少」——無揭露可量化污染程度（見 scoring.base_scenario.why）
BASE = [s for s in SC if s['mode'].startswith('A') and s['ratio'].startswith('低')
        and s['margin_basis'] == '2026H1_op_margin'][0]
BASE_EPS = D(BASE['eps_full'])
tgt = BASE_EPS * RULE_MULT; up16 = (tgt / PRICE_0916 - 1) * 100
FACTOR_CANON = 10   # canonical 現況 轉0 缺0 漲0 財10
out['scoring'] = {
 'base_scenario': {'mode': BASE['mode'], 'ratio': BASE['ratio'], 'margin': BASE['margin_basis'],
   'why': '取三期觀測中**數值最低**的那一期（2025H2，23.62%），搭配 2026H1 實績營益率與情境 A。\n'
          '**R79 最終審 #3 成立：本版撤回「受新約污染最少」的講法。**'
          '我沒有任何揭露能把某一期的污染程度量出來，比率最低也可能來自其他原因'
          '（工程進度、驗收時點、專案組合、當期完工移出）。\n'
          '**改後的誠實理由只有一個**：三個觀測值裡它是最低的，選最低值讓 EPS 落在自選區間的下緣，'
          '這是**一個選擇**，不是一個被證明過的性質。三期全列在 observations，'
          '換成中位或最高會怎樣列在 scenarios 與敏感度表。**這仍是上界比率，不宣稱保守。**',
   'eps_full': BASE['eps_full'], 'eps': BASE['eps']},
 'multiple': str(RULE_MULT), 'multiple_quality': 'research',
 'target_price': str(tgt.quantize(D('0.01'))),
 'price_0916': str(PRICE_0916), 'upside_pct': str(up16.quantize(D('0.01'))),
 'valuation_score': band(up16),
 'factor_score_canonical': FACTOR_CANON,
 'catalyst_score_canonical': 0,
 'total_with_canonical_catalyst': FACTOR_CANON + band(up16),
 'total_if_catalyst_14': FACTOR_CANON + 14 + band(up16),
 'note': '催化分不由我調整（見 08 一致性提案）。這裡兩種都列，供裁決者看差異。'}

# ── #4：eligibility 不是分數門檻。以下由 score-engine.mjs 實跑取得，不是我推論 ──
out['eligibility_facts'] = {
 'retracted_claim': 'R78／R79 前版寫「兩種 catalyst 情況都不足以進 eligible'
   '（合格比較名單最低 42、優先方向 cutoff 54）」。**本版撤回，那句話兩處都錯。**',
 'why_it_was_wrong': 'R79 最終審 #4 成立，而且比措辭問題更嚴重——是事實錯誤。'
   'eligible 在 score-engine.mjs 是**布林條件**不是分數線：'
   '`!majorGaps.length && breakdown.valuation > 0`。'
   '**分數完全不參與 eligible 的判定。**42 只是目前 eligible 名單中分數最低的那一家（奇鋐 3017），'
   '是結果不是條件；54 是 topWithTies 取前三含並列後的實際切點，管的是**優先方向席次**，也不是 eligible。',
 'engine_run': {
   'method': 'node 載入 pipeline/score-engine.mjs，對 canonical direction-score-inputs.json 的 2404 那筆'
     '注入本研究估值（comparable:true, baseUpsidePct:11.31, multipleQuality:"research"），'
     '逐一開關 catalyst 三個欄位後重跑。**未寫回 canonical。**',
   'baseline_eligible': '6213 聯茂 66｜2345 智邦 56｜3231 緯創 54｜6442 光聖 54｜3017 奇鋐 42（5 家）',
   'baseline_priority': '6213｜2345｜3231｜6442（4 席，切點 54）',
   'hantang_rows': [
     {'catalyst': 'event=F dated=F profitLink=F（canonical 現況）', 'catalyst_score': 0,
      'total': 14, 'majorGaps': ['缺Q4事件'], 'eligible': False},
     {'catalyst': 'event=T dated=F profitLink=F', 'catalyst_score': 8,
      'total': 22, 'majorGaps': [], 'eligible': True},
     {'catalyst': 'event=T dated=T profitLink=F', 'catalyst_score': 14,
      'total': 28, 'majorGaps': [], 'eligible': True},
     {'catalyst': 'event=T dated=T profitLink=T', 'catalyst_score': 20,
      'total': 34, 'majorGaps': [], 'eligible': True}]},
 'the_decisive_counterexample': '**漢唐在 22 分就已經 eligible，而 22 < 42。**'
   '這直接反證「42 是門檻」——若 42 是門檻，22 分不可能入選。'
   '真正的分界是 `catalyst.event`：它一為 true，重大缺口「缺Q4事件」消失，'
   '估值 4 分又 > 0，兩個條件同時成立就 eligible，與總分無關。',
 'what_is_still_true': '漢唐在上述**任何**一種 catalyst 組合下都**進不了優先方向**：'
   '最高 34 分，低於目前第四席的 54。這句原本就對，本版保留。',
 'what_i_must_not_do': '上表**不是**我在主張 catalyst 該給幾分。'
   'catalyst 的級別裁決見 03-catalyst-consistency.md，我列選項但不選——'
   '因為選 T1 會讓聯茂掉出 eligible，而我是提漢唐的人。'
   '**我們不為評分好看填滿待驗因子**：canonical 現況 event=false，本研究不要求改它。'}
sens = []
for mlab, m in (('規則值（含自身中位數）', RULE_MULT), ('排除自身中位數', ALT_MULT),
                ('同業最低', min(PEERS_0916.values())), ('同業最高', max(PEERS_0916.values()))):
    for elab, e in (('base', BASE_EPS), ('全域下緣', EPS_ALL[0]), ('全域上緣', EPS_ALL[-1])):
        t = e * m; u = (t / PRICE_0916 - 1) * 100
        sens.append({'multiple_label': mlab, 'multiple': str(m), 'eps_label': elab,
          'eps': str(e.quantize(D('0.01'))), 'target': str(t.quantize(D('0.01'))),
          'upside_pct': str(u.quantize(D('0.01'))), 'valuation_score': band(u)})
out['sensitivity'] = sens
out['source_manifest'] = {f: {'sha256': sha(f), 'bytes': os.path.getsize(os.path.join(RAW, f))}
  for f in sorted(os.listdir(RAW)) if os.path.isfile(os.path.join(RAW, f))}
out['generated_at'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
io.open(os.path.join(HERE, '02-hantang-model.json'), 'w', encoding='utf-8').write(
    json.dumps(out, ensure_ascii=False, indent=1) + '\n')

print(f"=== {MODEL_VERSION}：歷史營收 ÷ 期初已簽約未認列（**上界，非消耗率**）===")
for r in RATIO:
    print(f"  {r['period']}  期初 {D(r['opening_unrecognised_k']):>14,.0f}  營收 {D(r['revenue_k']):>13,.0f}"
          f"  → {D(r['ratio'])*100:6.2f}%   契約總額淨增加 {D(r['contract_total_net_change_k']):>14,.0f}")
print(f"  區間 {min(RATES)*100:.2f}%–{max(RATES)*100:.2f}%")
print("  分子無法追溯到期初那批合約（財報無此揭露）故此比率為上界；三點同向僅供觀察，n=3 不足以量化污染")
print(f"\n=== 同業 PE（9/16，規則先定）===")
for k, v in sorted(PEERS_0916.items(), key=lambda x: x[1]):
    print(f"  {k:<14}{v:>7}" + ('   ← 自身' if k.startswith('2404') else ''))
print(f"  規則值（含自身中位數）= {RULE_MULT}；排除自身 = {ALT_MULT}")
print(f"\n=== 計分（base 情境）===")
print(f"  EPS {BASE['eps']} × {RULE_MULT} = {tgt.quantize(D('0.01'))}，對 9/16 收 {PRICE_0916} 元 {up16.quantize(D('0.01'))}%")
print(f"  估值 {band(up16)} 分（research 已扣 4）；因子 {FACTOR_CANON}")
print(f"  總分：canonical 催化 0 → **{FACTOR_CANON+band(up16)}**（有重大缺口「缺Q4事件」，not eligible）")
print(f"        若 catalyst.event=true：22 / 28 / 34 分皆 **eligible**（引擎實跑）")
print("  eligible 是布林條件 !majorGaps && valuation>0，**與分數無關**；42 是現有名單最低分不是門檻")
print("  任一組合都進不了優先方向（最高 34 < 第四席 54）")
print(f"\n=== 倍數×EPS 敏感度（估值分）===")
print(f"{'倍數':<22}{'base':>18}{'全域下緣':>18}{'全域上緣':>18}")
for mlab in ('規則值（含自身中位數）', '排除自身中位數', '同業最低', '同業最高'):
    row = f"{mlab:<22}"
    for elab in ('base', '全域下緣', '全域上緣'):
        s = [x for x in sens if x['multiple_label'] == mlab and x['eps_label'] == elab][0]
        row += f"{s['upside_pct']+'% ('+str(s['valuation_score'])+')':>18}"
    print(row)
print(f"\nEPS 全域 {EPS_ALL[0]}–{EPS_ALL[-1]}；@9/16 隱含 PE {out['implied_pe_range_0916']}")
