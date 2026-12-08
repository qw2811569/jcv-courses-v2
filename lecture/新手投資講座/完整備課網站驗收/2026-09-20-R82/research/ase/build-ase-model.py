#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""3711 ASE 四季研究估算。獨立於 R81/canonical；只讀已凍結原件。
單位：營收/營業利益為 NT$ million，EPS 為 NT$，股數為 shares。
"""
from __future__ import annotations
import argparse, hashlib, json
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[7]  # /Users/.../app/test
Q = REPO / 'docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917'
INPUT = Q / 'proof-extension/ase-primary-inputs-20260919.json'
PRESENTATION = Q / 'proof-extension/3711/2026Q2-presentation.pdf'
FINANCIAL = Q / 'proof-extension/3711/2026Q2-financial.pdf'
PRICE = Q / 'proof-extension/raw/twse-20260916.json'
BASICS = Q / 'proof-extension/raw/r73-twse-company-basics-listed-20260918.json'
OUT = HERE / 'ase-model-output.json'
MANIFEST = HERE / 'source-manifest.json'
RAW = HERE / 'raw'
MANIFEST_SHA256 = '3ecad22e85e7817c592c37ffbf0a7450a41b516f86bd1fde45baf0b42ef17d9a'

SCENARIOS = [
    ('guide-low', '保守', 0.115, 0.21),
    ('guide-mid', '基準', 0.120, 0.215),
    ('guide-high', '樂觀', 0.125, 0.22),
]
# Q3 separate-segment guidance; Q4 onward are research assumptions, not company guidance.
ASSUMPTIONS = {
    'atm_growth_qoq': {'Q3/26': [0.11, 0.12, 0.13], 'Q4/26': [-0.025, 0.03, 0.094], 'Q1/27': [0.0, 0.025, 0.05], 'Q2/27': [0.068, 0.095, 0.122]},
    'ems_growth_qoq': {'Q3/26': [0.40, 0.40, 0.40], 'Q4/26': [-0.05, 0.002, 0.05], 'Q1/27': [-0.15, -0.105, -0.05], 'Q2/27': [0.0, 0.066, 0.10]},
    'atm_gross_margin': {'Q3/26': [0.28, 0.285, 0.29], 'rest': [0.273, 0.285, 0.295]},
    'atm_opex_ratio': [0.119, 0.1166, 0.113],
    'ems_opm': {'Q3/26': [0.032, 0.033, 0.034], 'rest': [0.024, 0.030, 0.034]},
    'nonoperating_ntd_thousand': [-1436455, 76605, 4495884],
    'tax_rate': [0.18, 0.1624, 0.15],
    'nci_rate': 0.0214,
    'subsidiary_eps_adjustment_ntd_thousand': [350000, 280880, 210000],
    'q4_q2_2027_bridge_ratio': 'Q3 bridge OI / (ATM OI + EMS OI), held as explicit research assumption',
}
ASSUMPTION_PROVENANCE = {
    'atm_opex_ratio': 'Q2 actual (34,491−19,782)/126,148=11.66%; low/high are explicit research sensitivities.',
    'nonoperating_ntd_thousand': 'Official Q2 statement note 25. Low=recurring items only; mid=recurring plus 2026H1 quarterly-average equity-method income; high=recurring plus Q2 equity-method and Q2 market-linked items. Applied per quarter as a sensitivity, not guidance.',
    'tax_rate': 'Mid=official 2026Q2 4,172/25,700=16.24%; 18%/15% are research sensitivities.',
    'nci_rate': 'Official 2026Q2 NCI 460/(21,068+460)=2.14%, held fixed as a research assumption.',
    'subsidiary_eps_adjustment_ntd_thousand': 'Mid=official 2026Q2 diluted-EPS note 27 adjustment 280,880; 350,000/210,000 are research sensitivities and are repeated quarterly, not company guidance.',
    'bridge': 'Q3 residual is forced by official consolidated OPM after separately estimated ATM/EMS OI; later quarters hold its ratio to segment OI. Q2 actual bridge was -217m, so zero and fixed-Q2-bridge EPS sensitivities are also reported.',
}
QUARTERS = ['Q3/26', 'Q4/26', 'Q1/27', 'Q2/27']

def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for b in iter(lambda: f.read(1024 * 1024), b''):
            h.update(b)
    return h.hexdigest()

def load_basics():
    if not BASICS.exists():
        return None
    rows = json.loads(BASICS.read_text())
    for row in rows:
        if str(row.get('SecuritiesCompanyCode') or row.get('公司代號')) == '3711':
            return {'date': row.get('Date') or row.get('出表日期'), 'issued_shares': int(row['已發行普通股數或TDR原股發行股數']), 'source': str(BASICS), 'sha256': sha(BASICS)}
    return None

def fixed_manifest():
    if sha(MANIFEST) != MANIFEST_SHA256:
        raise ValueError('SOURCE_MANIFEST_HASH_MISMATCH')
    manifest = json.loads(MANIFEST.read_text())
    if manifest.get('schema') != 'r82-ase-source-manifest/1':
        raise ValueError('SOURCE_MANIFEST_SCHEMA_MISMATCH')
    return manifest

def make_peers():
    names = {'8131':'福懋科','2441':'超豐電子','6271':'同欣電','6239':'力成','8150':'南茂','3264':'欣銓','2449':'京元電子','3711':'日月光投控','6147':'頎邦'}
    title_tokens = {**names, '2441':'超豐'}
    rows = []
    for code in ['8131','2441','6271','6239','8150','2449','3711']:
        data = json.loads((RAW / f'twse-bwibbu-{code}-202609.json').read_text())
        if data.get('date') != '20260916' or title_tokens[code] not in data.get('title',''):
            raise ValueError(f'PE_CODE_OR_RESPONSE_DATE_MISMATCH {code}')
        di, pi = data['fields'].index('日期'), data['fields'].index('本益比')
        matches = [row for row in data['data'] if row[di] == '115年09月16日']
        if len(matches) != 1: raise ValueError(f'PE_DATE_ROW_MISMATCH {code}')
        rows.append({'code':code,'name':names[code],'pe':float(matches[0][pi]),'market':'TWSE','date':'2026-09-16(Wed)','field':'本益比'})
    otc = json.loads((RAW / 'tpex-pe-20260916.json').read_text())
    table = otc['tables'][0]
    if table.get('date') != '115/09/16': raise ValueError('TPEX_PE_DATE_MISMATCH')
    for code in ['3264','6147']:
        matches = [row for row in table['data'] if row[0] == code]
        if len(matches) != 1: raise ValueError(f'TPEX_PE_CODE_MISMATCH {code}')
        rows.append({'code':code,'name':names[code],'pe':float(matches[0][2]),'market':'TPEx','date':'2026-09-16(Wed)','field':'本益比'})
    return rows

def validate_price_and_basics(primary, basics):
    price = json.loads(PRICE.read_text())
    if price.get('date') != '20260916' or price.get('stat') != 'OK': raise ValueError('PRICE_DATE_OR_STAT_MISMATCH')
    found = []
    for table in price.get('tables', []):
        fields = table.get('fields', [])
        if '證券代號' not in fields or '收盤價' not in fields: continue
        ci, pi = fields.index('證券代號'), fields.index('收盤價')
        found += [row for row in table.get('data', []) if row[ci] == '3711' and float(row[pi].replace(',','')) == 605.0]
    if len(found) != 1: raise ValueError('PRICE_CODE_OR_CLOSE_MISMATCH')
    if primary['price_source']['sha256'] != sha(PRICE): raise ValueError('PRIMARY_PRICE_HASH_MISMATCH')
    if basics is None or basics['date'] != '1150918' or basics['issued_shares'] != 4470572282: raise ValueError('BASICS_DATE_CODE_OR_SHARES_MISMATCH')

def build():
    primary = json.loads(INPUT.read_text())
    manifest = fixed_manifest()
    q2 = primary['q2']
    atm0, ems0, con0 = q2['atm_revenue'], q2['ems_revenue'], q2['revenue']
    atm_oi0, ems_oi0 = 19782, 1569  # official presentation p7/p11, checked in frozen source text
    # Q2 pre-elimination segment total exceeds consolidated by 217; keep it visible as bridge.
    q2_bridge = q2['operating_income'] - atm_oi0 - ems_oi0
    basics = load_basics()
    validate_price_and_basics(primary, basics)
    diluted = q2['diluted_weighted_shares']
    basic = q2['basic_weighted_shares']
    cb_add = primary['subsequent_cb']['full_conversion_additional_shares_initial_terms']
    share_bases = {
        'basic_weighted_q2': basic,
        'diluted_weighted_q2': diluted,
        'issued_shares_current_2026-09-18': basics['issued_shares'] if basics else None,
        'diluted_q2_plus_initial_cb_full_conversion_sensitivity': diluted + cb_add,
    }
    scenarios = {}
    for i, (key, zh, q3_opm, q3_rev_growth) in enumerate(SCENARIOS):
        atm, ems = atm0, ems0
        rows = []
        q3_bridge_ratio = None
        for qi, quarter in enumerate(QUARTERS):
            atm *= 1 + ASSUMPTIONS['atm_growth_qoq'][quarter][i]
            ems *= 1 + ASSUMPTIONS['ems_growth_qoq'][quarter][i]
            atm_gm = ASSUMPTIONS['atm_gross_margin']['Q3/26'][i] if quarter == 'Q3/26' else ASSUMPTIONS['atm_gross_margin']['rest'][i]
            ems_opm = ASSUMPTIONS['ems_opm']['Q3/26'][i] if quarter == 'Q3/26' else ASSUMPTIONS['ems_opm']['rest'][i]
            atm_oi = atm * (atm_gm - ASSUMPTIONS['atm_opex_ratio'][i])
            ems_oi = ems * ems_opm
            segment_sum = atm_oi + ems_oi
            if quarter == 'Q3/26':
                con = con0 * (1 + q3_rev_growth)  # official consolidated revenue guidance anchor
                target_oi = con * q3_opm
                bridge = target_oi - segment_sum
                q3_bridge_ratio = bridge / segment_sum
                bridge_reason = '由官方 Q3 合併營益率下限/中值/上限減去 ATM+EMS 分部營益，明列為合併橋接假設；非分部實際值。'
                consolidated_gm = primary['q3_guidance']['consolidated_gross_margin_pct'][0] / 100 + i * 0.005
                consolidated_gp = con * consolidated_gm
                atm_gp = atm * atm_gm
                gross_profit_bridge = consolidated_gp - atm_gp
            else:
                con = (atm + ems) * (1 - ((atm0 + ems0 - con0) / (atm0 + ems0)))
                bridge = segment_sum * q3_bridge_ratio
                bridge_reason = '沿用各情境 Q3 橋接利益率作研究假設，非公司後續指引。'
                consolidated_gm = consolidated_gp = atm_gp = gross_profit_bridge = None
            oi = segment_sum + bridge
            nonop = ASSUMPTIONS['nonoperating_ntd_thousand'][i] / 1000
            pbt = oi + nonop
            attributable = pbt * (1 - ASSUMPTIONS['tax_rate'][i]) * (1 - ASSUMPTIONS['nci_rate'])
            eps_diluted = (attributable - ASSUMPTIONS['subsidiary_eps_adjustment_ntd_thousand'][i] / 1000) * 1_000_000 / diluted
            rows.append({'quarter': quarter, 'atm_revenue': round(atm, 3), 'ems_revenue': round(ems, 3), 'consolidated_revenue': round(con, 3), 'atm_operating_income': round(atm_oi, 3), 'ems_operating_income': round(ems_oi, 3), 'consolidated_operating_income': round(oi, 3), 'consolidated_opm_pct': round(oi / con * 100, 4), 'bridge_operating_income': round(bridge, 3), 'bridge_reason': bridge_reason, 'q3_consolidated_gm_target_pct': round(consolidated_gm * 100, 4) if consolidated_gm is not None else None, 'q3_consolidated_gross_profit': round(consolidated_gp, 3) if consolidated_gp is not None else None, 'q3_atm_segment_gross_profit': round(atm_gp, 3) if atm_gp is not None else None, 'q3_gross_profit_residual_after_atm': round(gross_profit_bridge, 3) if gross_profit_bridge is not None else None, 'q3_gross_profit_residual_note': '合併毛利指引減ATM單獨表毛利之混合口徑殘差；涵蓋EMS、其他與沖銷，不宣稱為EMS毛利。' if quarter == 'Q3/26' else None, 'nonoperating_income': round(nonop, 3), 'attributable_income': round(attributable, 3), 'eps_diluted_q2_share_basis': round(eps_diluted, 4)})
        total_eps = sum(r['eps_diluted_q2_share_basis'] for r in rows)
        tax = ASSUMPTIONS['tax_rate'][i]
        nci = ASSUMPTIONS['nci_rate']
        shares_d = diluted
        modeled_bridge = sum(r['bridge_operating_income'] for r in rows)
        q2_fixed_bridge = q2_bridge * len(rows)
        modeled_eps = total_eps
        zero_bridge_eps = modeled_eps - modeled_bridge * (1-tax) * (1-nci) * 1_000_000 / shares_d
        q2_bridge_eps = zero_bridge_eps + q2_fixed_bridge * (1-tax) * (1-nci) * 1_000_000 / shares_d
        scenarios[key] = {'label': zh, 'q3_consolidated_opm_target_pct': q3_opm * 100, 'q3_consolidated_revenue_growth_pct': q3_rev_growth * 100, 'q3_bridge_ratio_pct': round(q3_bridge_ratio * 100, 4), 'rows': rows, 'four_quarter_eps_diluted_q2_share_basis': round(total_eps, 4), 'market_implied_pe_at_605': round(605 / total_eps, 3), 'bridge_sensitivity': {'modeled_bridge_total_ntd_million': round(modeled_bridge,3), 'modeled_bridge_eps': round(modeled_eps,4), 'zero_bridge_eps': round(zero_bridge_eps,4), 'fixed_q2_minus217m_each_quarter_eps': round(q2_bridge_eps,4), 'note':'Q2 actual bridge is -217m; alternatives isolate the effect of carrying the Q3 OPM residual into Q4–2027Q2.'}}
    peers = make_peers()
    peer_values = sorted(x['pe'] for x in peers if x['code'] != '3711')
    median = (peer_values[len(peer_values)//2 - 1] + peer_values[len(peer_values)//2]) / 2 if len(peer_values) % 2 == 0 else peer_values[len(peer_values)//2]
    out = {
      'model': '3711 ASE four-quarter independent research estimate', 'model_version': 'R82-ase-v1', 'as_of': '2026-09-20(Sun)', 'comparison_date': primary['comparison_date'], 'forecast_window': primary['forecast_window'],
      'scope': '授權研究估算，不是公司預測；不改 R81/canonical；Q3 guidance 是公司預測，Q4–2027H1 為研究假設。',
      'sources': manifest['files'], 'source_manifest': {'path': str(MANIFEST.relative_to(REPO)), 'schema': manifest['schema'], 'frozen_at': manifest['frozen_at'], 'sha256': sha(MANIFEST)}, 'source_hashes_from_primary_input': {k:v.get('sha256') for k,v in [('presentation',primary['presentation_source']),('financial',primary['reviewed_financial_source']),('cb_terms',primary['subsequent_cb']['terms_original']),('price',primary['price_source'])]},
      'official_q2': {'consolidated_revenue': con0, 'consolidated_operating_income': q2['operating_income'], 'atm_revenue_before_elimination': atm0, 'ems_revenue_before_elimination': ems0, 'atm_operating_income': atm_oi0, 'ems_operating_income': ems_oi0, 'q2_segment_bridge_operating_income': q2_bridge, 'note': 'ATM/EMS 分部營收與營益用合併前分部表；合併營收/營益用合併表。'},
      'official_q3_guidance': primary['q3_guidance'], 'assumptions': ASSUMPTIONS, 'assumption_provenance': ASSUMPTION_PROVENANCE,
      'scenarios': scenarios,
      'shares': {'bases': share_bases, 'issued_shares_note': '現行已發行普通股來自 2026-09-18(Fri) official company-basics snapshot；weighted shares 是 Q2 EPS 分母，不能互相替代。', 'cb_note': 'CB 原始SGX Offering Memorandum已封存並釘hash；數字仍只是初始條款全轉敏感度，不代表已轉換股數，也不作正式 IAS 33 未來 EPS 分母。', 'eps_sensitivity': {key: {'basic_weighted_q2': round(sum((r['attributable_income'] - ASSUMPTIONS['subsidiary_eps_adjustment_ntd_thousand'][i] / 1000) * 1_000_000 for r in scenarios[key]['rows']) / basic, 4), 'diluted_weighted_q2': scenarios[key]['four_quarter_eps_diluted_q2_share_basis'], 'diluted_plus_cb_initial_full_conversion': round(scenarios[key]['four_quarter_eps_diluted_q2_share_basis'] * diluted / (diluted + cb_add), 4)} for i,(key,_,_,_) in enumerate(SCENARIOS)}},
      'peer_comparison_same_day': {'date': '2026-09-16(Wed)', 'basis': 'TWSE逐檔BWIBBU與TPEx peQryDate官方原件；全部取9/16日期列。', 'rows': peers, 'peer_median_ex_3711': median, '3711_pe_in_table': next(x['pe'] for x in peers if x['code']=='3711'), 'selection': '未選定前瞻倍數；只報 EPS 與 605 元市場隱含倍數，不由40%門檻倒推。'},
      'reproducibility': {'script': str(Path(__file__).relative_to(REPO)), 'command': 'python3 build-ase-model.py --verify', 'verification': '每次執行重新讀 primary input，核對存在的來源檔 SHA-256；輸出 JSON 為 deterministic sorted-key JSON。'},
    }
    return out

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--verify', action='store_true'); ap.add_argument('--out', type=Path, default=OUT); args = ap.parse_args()
    data = build()
    if args.verify:
        expected_eps = {'guide-low':16.4357, 'guide-mid':20.9316, 'guide-high':27.7568}
        for key, expected_value in expected_eps.items():
            if data['scenarios'][key]['four_quarter_eps_diluted_q2_share_basis'] != expected_value:
                raise SystemExit(f'FORMULA_OUTPUT_MISMATCH {key}')
        for item in data['sources']:
            p = REPO / item['path']
            if not p.exists() or p.stat().st_size != item['bytes'] or sha(p) != item['sha256']:
                raise SystemExit(f'SOURCE_HASH_MISMATCH {p}')
        primary = json.loads(INPUT.read_text())
        expected = {
            'q2_presentation': primary['presentation_source']['sha256'],
            'q2_financial': primary['reviewed_financial_source']['sha256'],
            'price_20260916': primary['price_source']['sha256'],
            'cb_terms': primary['subsequent_cb']['terms_original']['sha256'],
        }
        pinned = {item['id']: item['sha256'] for item in data['sources']}
        for key, value in expected.items():
            if pinned.get(key) != value: raise SystemExit(f'PRIMARY_PIN_MISMATCH {key}')
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + '\n')
    print(json.dumps({'output': str(args.out), 'scenarios': {k: {'eps': v['four_quarter_eps_diluted_q2_share_basis'], 'implied_pe_at_605': v['market_implied_pe_at_605'], 'q3_opm': v['rows'][0]['consolidated_opm_pct']} for k,v in data['scenarios'].items()}}, ensure_ascii=False, indent=2))
if __name__ == '__main__': main()
