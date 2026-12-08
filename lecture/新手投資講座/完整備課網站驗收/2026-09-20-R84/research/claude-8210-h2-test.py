#!/usr/bin/env python3
"""勤誠 8210：檢驗「2026H2 EPS = 1.5 × H1」這個條件假設。

這支腳本不改任何 base 與倍數：19 倍、外部 FY2027 EPS 65.69、H1 2027 = FY2027 × 0.5
全部照 original-candidate-bridge-20260918.json 原樣沿用。唯一被替換的是
`h2_2026_vs_h1_multiplier` —— 原檔把它當可調參數列了 1.0/1.25/1.5/2.0 四格，
本腳本用已公布的 7、8 月實績去問：這四格裡哪一格還活著。

輸入（皆為本地凍結原件，不連網）：
  raw/8210-TaiwanStockMonthRevenue.json        FinMind TaiwanStockMonthRevenue
  raw/8210-TaiwanStockFinancialStatements.json FinMind TaiwanStockFinancialStatements
輸出：claude-8210-h2-test.json
"""
import json, hashlib, pathlib

HERE = pathlib.Path(__file__).resolve().parent
PRICE_0916 = 883.0          # 9/16 收盤，與 conditional-candidate-basket 同口徑
PE = 19                     # 原檔倍數，未改
H1_2027_EPS = 32.845        # 外部 FY2027 EPS 65.69 × 0.5，原檔假設，未改

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()

mr_p = HERE / 'raw' / '8210-TaiwanStockMonthRevenue.json'
fs_p = HERE / 'raw' / '8210-TaiwanStockFinancialStatements.json'
mr = json.loads(mr_p.read_text(encoding='utf-8'))['data']
fs = json.loads(fs_p.read_text(encoding='utf-8'))['data']

R = {(r['revenue_year'], r['revenue_month']): r['revenue'] for r in mr}
q = lambda d: {r['type']: r['value'] for r in fs if r['date'] == d}
q1, q2 = q('2026-03-31'), q('2026-06-30')
add = lambda k: q1[k] + q2[k]

h1_rev_monthly = sum(R[(2026, m)] for m in range(1, 7))
h1_rev_quarterly = add('Revenue')
assert h1_rev_monthly == h1_rev_quarterly, '月營收與季報營收不符，先查資料再往下算'

h1_eps = q1['EPS'] + q2['EPS']
h1_att = add('EquityAttributableToOwnersOfParent')
shares = h1_att / h1_eps                     # 股數，由歸母淨利 ÷ EPS 反推
h1_gm  = add('GrossProfit') / h1_rev_quarterly
h1_om  = add('OperatingIncome') / h1_rev_quarterly
h1_nm  = h1_att / h1_rev_quarterly
tax_rate = add('TAX') / add('PreTaxIncome')

jul, aug = R[(2026, 7)], R[(2026, 8)]
run_rate = (jul + aug) / 2
record_month = max(R.values())          # 僅為「本檔資料期間內」最高，不是公司史上最高
data_period = (min(R), max(R))
h2_if_runrate = jul + aug + 4 * run_rate     # 9-12 月延續 7-8 月均

# 路線 A：營收自己長到 1.5 倍
need_h2_rev = h1_rev_quarterly * 1.5
need_sep_dec = need_h2_rev - jul - aug
# 路線 B：營收照實際 run-rate，靠利潤率
need_h2_eps = h1_eps * 1.5
need_h2_att = need_h2_eps * shares
need_margin = need_h2_att / h2_if_runrate
need_pretax_margin = need_margin / (1 - tax_rate)

# 實績 run-rate 下這條 bridge 落在哪（定利潤率）
ratio = h2_if_runrate / h1_rev_quarterly
fwd_eps = h1_eps * ratio + H1_2027_EPS
value = fwd_eps * PE

out = {
 'stock': '8210 勤誠', 'price_date': '2026-09-16(Wed)', 'price': PRICE_0916,
 'window': '2026H2–2027H1',
 'unchanged_from_canonical': {'pe': PE, 'h1_2027_eps': H1_2027_EPS,
   'source': 'proof-extension/original-candidate-bridge-20260918.json'},
 'inputs': {
   'monthly_revenue_file': {'path': str(mr_p.relative_to(HERE)), 'sha256': sha(mr_p)},
   'financial_statements_file': {'path': str(fs_p.relative_to(HERE)), 'sha256': sha(fs_p)},
   'latest_month_reported': '2026-08 (公布於 2026-09-01)'},
 'h1_2026_actual': {
   'revenue_monthly_sum': h1_rev_monthly, 'revenue_quarterly_sum': h1_rev_quarterly,
   'cross_check_equal': h1_rev_monthly == h1_rev_quarterly,
   'eps': round(h1_eps, 4), 'eps_in_canonical_bridge': 21.83,
   'eps_matches_canonical': abs(h1_eps - 21.83) < 0.005,
   'implied_shares_million': round(shares / 1e6, 3),
   'gross_margin_pct': round(h1_gm * 100, 4), 'operating_margin_pct': round(h1_om * 100, 4),
   'net_attributable_margin_pct': round(h1_nm * 100, 4),
   'effective_tax_rate_pct': round(tax_rate * 100, 4)},
 'h2_2026_reported_so_far': {
   'jul': jul, 'aug': aug, 'two_month_avg': run_rate,
   'vs_h1_monthly_avg': round(run_rate / (h1_rev_quarterly / 6), 4),
   'max_month_in_data_period': record_month,
   'max_month_when': [f'{k[0]}-{k[1]:02d}' for k, v in R.items() if v == record_month],
   'data_period': f'{data_period[0][0]}-{data_period[0][1]:02d} ~ {data_period[1][0]}-{data_period[1][1]:02d}',
   'data_period_months': len(R),
   'data_period_caveat': '本檔 FinMind 月營收僅涵蓋上列期間；不得稱為公司史上最高月'},
 'route_A_revenue_does_the_work': {
   'required_h2_revenue': need_h2_rev,
   'required_sep_to_dec_total': need_sep_dec,
   'required_monthly_avg_sep_to_dec': need_sep_dec / 4,
   'x_vs_jul_aug_run_rate': round(need_sep_dec / 4 / run_rate, 4),
   'x_vs_max_month_in_data_period': round(need_sep_dec / 4 / record_month, 4)},
 'what_would_change_the_verdict': {
   '_note': ('7、8 月持平只證明「現有 run-rate 不足以支撐 1.5×」，不證明 Q4 不會加速。'
             '下表是可改判的量化門檻：H2 營收倍數與所需歸母淨利率的組合，任一組合成立即應重算。'),
   'required_h2_attributable_income': need_h2_att,
   'combinations': [
     {'h2_revenue_vs_h1': m,
      'h2_revenue': h1_rev_quarterly * m,
      'implied_sep_to_dec_monthly_avg': (h1_rev_quarterly * m - jul - aug) / 4,
      'required_net_attributable_margin_pct': round(need_h2_att / (h1_rev_quarterly * m) * 100, 2),
      'x_vs_h1_margin': round((need_h2_att / (h1_rev_quarterly * m)) / h1_nm, 3)}
     for m in (1.0, 1.1, 1.2, 1.3, 1.4, 1.5)],
   'single_trigger_to_watch': {
     'sep_2026_revenue': '9 月營收（約 10/10 公布）',
     'if_sep_equals_max_month_in_period': record_month,
     'then_oct_to_dec_needed_total': need_sep_dec - record_month,
     'then_oct_to_dec_monthly_avg': (need_sep_dec - record_month) / 3,
     'x_vs_max_month_in_data_period': round((need_sep_dec - record_month) / 3 / record_month, 4)}},
 'route_B_margin_does_the_work': {
   'assumed_h2_revenue_at_actual_run_rate': h2_if_runrate,
   'required_net_attributable_margin_pct': round(need_margin * 100, 4),
   'h1_actual_net_attributable_margin_pct': round(h1_nm * 100, 4),
   'x_vs_h1': round(need_margin / h1_nm, 4),
   'exceeds_h1_operating_margin': need_margin > h1_om,
   'implied_required_pretax_margin_pct': round(need_pretax_margin * 100, 4),
   'exceeds_h1_gross_margin': need_pretax_margin > h1_gm},
 'what_reported_data_supports': {
   'h2_over_h1_revenue_ratio': round(ratio, 4),
   'note': '定利潤率假設；H2 EPS = H1 EPS × 營收比',
   'implied_h2_2026_eps': round(h1_eps * ratio, 4),
   'forward_eps': round(fwd_eps, 4),
   'conditional_value': round(value, 2),
   'gap_pct_vs_0916': round((value / PRICE_0916 - 1) * 100, 4),
   'nearest_canonical_row': 'h2_2026_vs_h1_multiplier = 1.0 → +17.65%'},
 'verdict': 'NOT_SUPPORTED_AS_BASE',
 'verdict_basis': ('H2 六個月已公布兩個月且與 H1 月均持平。以目前 run-rate 外推，1.5× 需要 9-12 月月均達 '
                   '資料期間（2023-12~2026-08）最高單月的 1.35 倍連四個月，或在實際營收進度下把歸母淨利率 '
                   '拉到 27.63%（高於自家 H1 營益率 24.82%）。因此現有實績不支持把 1.5× 當基準。'
                   '這不等於 Q4 不會加速——9 月起的實際營收若達 what_would_change_the_verdict 的任一組合，應重算。'),
 'not_changed': ['base（19 倍）', '外部 FY2027 EPS 與 0.5 拆分', '9/16 比較價 883',
                 'canonical 任何檔案（本腳本唯讀）'],
}
(HERE / 'claude-8210-h2-test.json').write_text(
  json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')

B = 1e9
print(f"H1 2026 營收 {h1_rev_quarterly/B:.3f}B（月營收合計與季報一致）  EPS {h1_eps:.2f}（canonical 21.83 {'相符' if out['h1_2026_actual']['eps_matches_canonical'] else '不符'}）")
print(f"7+8 月實際月均 {run_rate/B:.3f}B = H1 月均的 {out['h2_2026_reported_so_far']['vs_h1_monthly_avg']}x")
print(f"路線A：9-12 月需月均 {need_sep_dec/4/B:.3f}B = 實際 run-rate 的 {out['route_A_revenue_does_the_work']['x_vs_jul_aug_run_rate']}x、資料期間最高月的 {out['route_A_revenue_does_the_work']['x_vs_max_month_in_data_period']}x")
print(f"路線B：需歸母淨利率 {need_margin*100:.2f}%（H1 {h1_nm*100:.2f}%）；高於營益率 {h1_om*100:.2f}%? {need_margin>h1_om}；回推稅前率 {need_pretax_margin*100:.2f}% 高於毛利率 {h1_gm*100:.2f}%? {need_pretax_margin>h1_gm}")
print(f"實績支持的是：forward EPS {fwd_eps:.3f} × 19 = {value:.2f} 元 → {out['what_reported_data_supports']['gap_pct_vs_0916']:+.2f}%")
print('verdict:', out['verdict'])
