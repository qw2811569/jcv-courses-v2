"""Deterministic, offline legacy-929 migration. Never extract numbers from prose."""
import copy
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse
from decimal import Decimal

ROOT = Path(__file__).resolve().parents[2]
IMAP = ROOT / 'lecture/新手投資講座/industry-map'
Q = 'q4-selection-20260917/'
OUT = ROOT / 'migration/industry-map'

def read(path):
    return json.loads(path.read_text(), parse_float=Decimal)

def dump(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, default=lambda v: float(v)) + '\n')

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def source_file(path):
    for area in ['research', 'archive']:
        f = IMAP / area / 'legacy-929' / path
        if f.exists():
            return f
    raise FileNotFoundError(path)

def pointer(value, keys):
    for k in keys:
        value = value[k]
    return value

provenance = []
manual = []

def value(code, field, path, keys):
    f = source_file(Q + path)
    v = pointer(read(f), keys)
    if not isinstance(v, (int, Decimal)) or isinstance(v, bool):
        raise TypeError((code, field, v))
    decimal = format(v, 'f') if isinstance(v, Decimal) else str(v)
    provenance.append({'code': code, 'field': field, 'sourceFile': str(f.relative_to(ROOT)),
                       'jsonPath': '/' + '/'.join(str(k) for k in keys),
                       'sourceSha256': sha(f), 'originalValue': v, 'decimalValue': decimal})
    return decimal

def sources(strings):
    return [{'label': urlparse(s).netloc, 'url': s} if s.startswith('https://')
            else {'label': Path(s).name, 'internalRef': s} for s in dict.fromkeys(strings)]

assembled_path = IMAP / 'test/fixtures/legacy-929-assembled-input.json'
assembled = read(assembled_path)
reprice_path = Q + 'proof-extension/r72-fixed-model-reprice-20260918.json'
reprice = read(source_file(reprice_path))
assert reprice['reprice_date'] == '2026-09-18(Fri)'
price_rows = {m['code']: (i, m) for i, m in enumerate(reprice['models'])}
prices = {}
price_provenance = []
for d in assembled['directions']:
    code = d['representative']['code']
    i, m = price_rows[code]
    assert m['new_price_date'] == '2026-09-18(Fri)'
    prices[code] = value(code, 'close', 'proof-extension/r72-fixed-model-reprice-20260918.json', ['models', i, 'new_price'])
    price_provenance.append({'code': code, 'date': m['new_price_date'], 'price': prices[code],
                             'sourceFile': str(source_file(reprice_path).relative_to(ROOT)),
                             'jsonPath': f'/models/{i}/new_price', 'evidence': m['price_evidence']['new_primary']})
peer_path = 'proof-extension/r103-financial-pb/twse-20260918-live.json'
peer = read(source_file(Q + peer_path))
assert peer['date'] == '20260918'
peer_index = next(i for i, row in enumerate(peer['data']) if row[0] == '2882')
prices['2882'] = peer['data'][peer_index][peer['fields'].index('收盤價')].replace(',', '')
price_provenance.append({'code': '2882', 'date': '2026-09-18(Fri)', 'price': prices['2882'],
                         'sourceFile': str(source_file(Q + peer_path).relative_to(ROOT)),
                         'sourceSha256': sha(source_file(Q + peer_path)), 'jsonPath': f'/data/{peer_index}/2'})

# Explicit paths follow the adopted model, never a sensitivity headline.
models = {
 '3231': ('wistron-forward-model.json', ['results','base','forward_eps_plus_cb_employee_no_interest_addback'], ['results','base','pe']),
 '2345': ('proof-extension/challengers-models.json', ['companies','2345','base','common_window_EPS'], ['companies','2345','base','pe']),
 '3017': ('cooling-common-window.json', ['results','base','forward_eps'], ['results','base','pe']),
 '2344': ('proof-extension/latest-comparison.json', ['comparable_models',1,'current_base','forward_eps'], ['comparable_models',1,'pe']),
 '6213': ('iteq-common-window.json', ['scenarios','base','forward_eps'], ['scenarios','base','pe']),
 '6442': ('optical-common-window.json', ['cases','base','proforma_eps'], ['cases','base','selected_sensitivity_pe']),
 '3661': ('proof-extension/r18-unmodeled-directions-20260918.json', ['models',3,'eps'], None),
 '6781': ('proof-extension/challengers-models.json', ['companies','6781','base','common_window_EPS'], ['companies','6781','base','pe']),
 '1560': ('proof-extension/challengers-models.json', ['companies','1560','base','common_window_EPS'], ['companies','1560','base','pe']),
 '2330': ('proof-extension/r18-unmodeled-directions-20260918.json', ['models',6,'eps'], ['models',6,'multiple']),
 '3037': ('proof-extension/r18-unmodeled-directions-20260918.json', ['models',7,'eps'], ['models',7,'multiple']),
 '1519': ('proof-extension/r18-unmodeled-directions-20260918.json', ['models',8,'eps'], ['models',8,'multiple']),
 '2404': ('proof-extension/latest-comparison.json', ['comparable_models',6,'forward_eps'], ['comparable_models',6,'pe']),
 '2327': ('proof-extension/r82-yageo-zerone-contract.json', ['companies',0,'cases','base','forward_eps'], ['companies',0,'cases','base','pe']),
 '6446': ('proof-extension/pec-common-window.json', ['results','base','forward_eps'], ['results','base','pe']),
 '3029': ('proof-extension/r82-yageo-zerone-contract.json', ['companies',1,'cases','base','forward_eps'], ['companies',1,'cases','base','pe']),
 '6782': ('proof-extension/r115-visco-policy-audit/verified-inputs.json', ['conditional_four_quarter_eps'], ['research_pe']),
 '1303': ('proof-extension/r113-nanya-valuation-decision/proposal.json', ['scenarios',2,'eps'], ['proposed_research_multiple']),
}
bundle = {'schema': 'imap.judgment/v2', 'bundleId': '2026-10-08-legacy929',
          'rubricVersion': '2026-09-27-legacy929',
          'basedOn': {'kind': 'legacy-929-assembled', 'path': str(assembled_path.relative_to(ROOT)), 'sha256': sha(assembled_path)},
          'directions': []}
for d in assembled['directions']:
    code = d['representative']['code']; old = d['valuation']
    row = {k: copy.deepcopy(d[k]) for k in ['id','direction','representative']}
    row.update(members=[code], status='scored' if code in ['6213','1303'] else 'provisional' if code == '3231' else 'initial')
    row['factors'] = {}
    for key, factor in d['factors'].items():
        f = {k: copy.deepcopy(factor[k]) for k in ['level','gapStatus','reason'] if k in factor}
        if not f['reason']:
            f['reason'] = '缺少可核驗的代表股證據'
            manual.append({'direction': row['direction'], 'code': code, 'field': f'factors.{key}.reason', 'reason': '原理由空字串；依遷移規則明定替代句，待內容複審', 'candidateValues': [f['reason']]})
        f.update(sources=sources(factor.get('sources',[])), observedAt='2026-09-27' if key == '轉' else '2026-09-29' if key == '漲' and code in ['6213','1303','2327'] else '2026-09-18', validUntil='2026-11-14')
        row['factors'][key] = f
    v = {'method': 'pe', 'comparable': old['comparable'], 'quality': old['multipleQuality'],
         'sources': sources(old.get('sources',[]) + ([old['source']] if old.get('source') else [])),
         'validUntil': '2026-11-14', 'legacyBasis': old['basis']}
    if not old['comparable'] and code not in ['2344','2883','6782','1303']:
        v.update(method='none', comparable=False, quality=None, reason=old['basis'])
    elif code == '2883':
        path='proof-extension/r103-financial-pb/comparison.json'
        v.update(method='pb', bvps={'value':value(code,'valuation.bvps.value',path,['subject','reference_bps']), 'periodEnd':'2026-06-30'},
                 pb={'mode':'peer-same-day','peer':{'code':'2882','name':'國泰金'},'peerBvps':{'value':value(code,'valuation.pb.peerBvps.value',path,['rows',0,'peer_reference_bps']), 'periodEnd':'2026-06-30'}})
    else:
        path, eps_keys, multiple_keys = models[code]
        eps = value(code,'valuation.eps.value',path,eps_keys)
        multiple = value(code,'valuation.multiple.value',path,multiple_keys) if multiple_keys else value(code,'valuation.multiple.value','proof-extension/r72-fixed-model-reprice-20260918.json',['models',price_rows[code][0],'multiple'])
        window = 'normalized' if code == '2330' else 'core-same-window' if code == '3037' else '2026H2-2027H1-scenario' if code in ['2404','2327','6446','3029','6782','1303'] else 'four-quarter'
        v.update(eps={'value':eps,'window':window}, multiple={'value':multiple,'sourceTier':old['multipleSourceTier']})
        if code == '2344': v['eps']['dilution']='fully-diluted'
        # Preserve the exact adopted source and its share/window assumptions for review.
        v['eps']['note'] = '原模型口徑與股數見 p2-value-provenance.json 所列來源；未補推法定稀釋口徑。'
        if code in ['6782','1303']:
            scenario = '2026H2＋2027H1 年度預估換算；2027H1 比例沿用 2026H1 占年度預估比例' if code == '6782' else 'Q3 營收持平情境；中性比較起點，未分配機率'
            v.update(method='conditional',scenario={'name':scenario,'assumptions':[scenario]})
    row['valuation'] = v
    row['catalyst'] = {k:copy.deepcopy(d['catalyst'][k]) for k in ['event','dated','profitLink','reason']}
    row['catalyst'].update(sources=sources(d['catalyst'].get('sources',[])),validUntil='2026-12-31')
    headline = d['headline']; template = headline
    import re
    if old['baseUpsidePct'] is not None:
        # Only the rounded matching upside token is substituted. basis is never parsed.
        target = Decimal(old['baseUpsidePct']).quantize(Decimal('0.01'))
        template = re.sub(r'([+-]?\d+(?:\.\d+)?)%',lambda m:'{upsidePct}' if Decimal(m[1])==target else m[0],headline)
    if re.search(r'\d+(?:\.\d+)?\s*(?:%|元|倍)',template):
        template = headline
        manual.append({'direction':row['direction'],'code':code,'field':'headlineTemplate','reason':'原句仍含非估值空間百分比或其他可能隨價格改變的數字；依規則保留原句，待 Claude 判斷','candidateValues':[headline]})
    elif template == headline:
        manual.append({'direction':row['direction'],'code':code,'field':'headlineTemplate','reason':'原句沒有可機械替換的同空間百分比（多數為固定敘述）；依「換不了」規則保留原句待 Claude 確認','candidateValues':[headline]})
    row.update(headlineTemplate=template,legacy={'headline':headline})
    bundle['directions'].append(row)

rubric_path = source_file('pipeline/score-rubric.json'); rubric = read(rubric_path)
rubric.update(schema='imap.rubric/v1',version='2026-09-27-legacy929',effectiveFrom='2026-09-27',effectiveTo='2026-12-31',catalystQuarter='2026Q4')
rubric['financialFactor']['periods']={'from':'2026Q1','to':'2026Q2'}
rubric['valuation']['basis']='歷史重現用 2026-09-18(Fri) 收盤；EPS 與倍數沿用已採用模型。'
rubric['turnLevels']={'1':'新引擎已改變營收與本業獲利結構','0.5':'具體新方向但獲利尚未驗證','0':'只有既有業務景氣、訂單或漲價'}
rubric['valuationBands']=rubric['valuation']['bands'];rubric['researchDeduction']=4
rubric['precision']={'arithmetic':'exact-rational','engineConversion':'toEngineUpsidePct','displayRounding':'half-away-from-zero; display only','bands':'lower inclusive; upper exclusive'}
rubric['seatRule']={'priority':{'minTotal':50,'minUpsidePct':10,'comparable':True,'maxMajorGaps':0,'excludeIf':['expiredEvidence','epsWindowStale']},'watch':{'minTotal':40},'else':'暫不列入','ties':'same total same rank; display by id','population':'all directions in the bundle'}
# The old priority text is replaced by the explicitly adopted R119 seat rule.
rubric['priority']='seatRule.priority（R119 絕對門檻）'
rubric['basedOn']={'path':str(rubric_path.relative_to(ROOT)),'sha256':sha(rubric_path),'turnDefinitionSource':str((IMAP/'archive/legacy-929/pipeline/build-observer-929.mjs').relative_to(ROOT))+'#L105'}
dump(IMAP/'research/rubric/2026-09-27-legacy929.json',rubric)
dump(IMAP/'research/judgment/2026-10-08-legacy929.json',bundle)
dump(IMAP/'test/fixtures/legacy-929-prices-0918.json',prices)
dump(OUT/'p2-value-provenance.json',{'schema':'imap.p2-value-provenance/v1','values':[v for v in provenance if v['field']!='close'],'prices':price_provenance})
dump(OUT/'p2-manual-items.json',{'schema':'imap.p2-manual-items/v1','items':manual})
print(f'20 directions; {len(manual)} manual items; prices 2026-09-18(Fri)')
