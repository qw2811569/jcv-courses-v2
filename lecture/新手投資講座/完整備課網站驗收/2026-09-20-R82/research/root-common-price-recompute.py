from pathlib import Path
from decimal import Decimal as D
from datetime import datetime
import hashlib,json
Q=Path('docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension')
OUT=Path('docs/self-media/lecture/新手投資講座/完整備課網站驗收/2026-09-20-R82/research')
models=json.loads((Q/'r73-yageo-zerone-models.json').read_text(),parse_float=D)
raw=json.loads((Q/'raw/twse-20260916.json').read_text());assert raw['date']=='20260916' and raw['stat']=='OK'
prices={}
for t in raw['tables']:
 f=t.get('fields',[])
 if '證券代號' in f and '收盤價' in f:
  for row in t['data']:
   if row[f.index('證券代號')] in ('2327','3029'):prices[row[f.index('證券代號')]]=D(row[f.index('收盤價')].replace(',',''))
assert set(prices)=={'2327','3029'}
rows=[]
for m in models['models']:
 a=m['actuals'];h=a['H1_2026'];shares=D(a['basic_weighted_average_shares']);conv=D(h['net_income_attributable_twd'])/D(h['operating_profit_twd'])
 for case in m['scenarios']:
  g=D(case['g_pct'])/100
  if m['code']=='2327':
   margins={k:D(a[k+'_2026']['operating_profit_twd'])/D(a[k+'_2026']['revenue_twd']) for k in ['Q1','Q2','H1']}
   monthly=a['monthly_2026'];two=D(monthly['jul_twd'])+D(monthly['aug_twd'])
   rev=two+4*(two/2)*(1+g)+D(h['revenue_twd'])*(1+g)
   eps=rev*margins[case['operating_margin_basis']]*conv/shares
  else:
   hist=a['H1_'+case['gross_margin_basis'][:4]]
   gross=D(hist['gross_profit_twd'])/D(hist['revenue_twd'])
   rev=(D(a['H2_2025_revenue_twd'])+D(h['revenue_twd']))*(1+g)
   eps=rev*(gross-D(h['opex_twd'])/D(h['revenue_twd']))*conv/shares
  assert abs(eps-D(case['eps_unrounded']))<D('0.000000001'),(m['code'],case,eps)
 cases=[]
 for x in m['research_valuation']['cases']:
  eps=D(x['eps_unrounded']);pe=D(x['multiple']);target=eps*pe
  issued=D(a['shares_issued_period_end']);issued_eps=eps*shares/issued
  cases.append({'case':x['case'],'eps':str(eps),'research_multiple':str(pe),'target':str(target),'price_20260916':str(prices[m['code']]),'upside_pct':str((target/prices[m['code']]-1)*100),'issued_share_sensitivity_eps':str(issued_eps),'issued_share_sensitivity_upside_pct':str((issued_eps*pe/prices[m['code']]-1)*100)})
 rows.append({'code':m['code'],'name':m['name'],'operating_scenarios_recomputed':len(m['scenarios']),'earnings_window':models['earnings_window'],'price_date':datetime.strptime(raw['date'],'%Y%m%d').strftime('%Y-%m-%d(%a)'),'cases':cases})
source_files=[Q/'r73-yageo-zerone-models.json',Q/'raw/twse-20260916.json']
manifest=json.loads((Q/'raw/r73-yageo-zerone-official-source-manifest.json').read_text())
for x in manifest['files']:
 p=Path(x['path']);assert hashlib.sha256(p.read_bytes()).hexdigest()==x['sha256'];source_files.append(p)
result={'status':'ARITHMETIC_AND_FROZEN_SOURCE_INTEGRITY_VERIFIED','scope':'Independent formula replay, common frozen price day and issued-share sensitivity; not independent validation of forward assumptions or multiple selection.','source_hashes':{str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in source_files},'results':rows}
OUT.mkdir(parents=True,exist_ok=True);(OUT/'root-common-price-recompute.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
for m in rows:
 print(m['code'],m['name'],m['price_date'],'cases',m['operating_scenarios_recomputed'])
 for x in m['cases']:print(x['case'], 'upside',round(D(x['upside_pct']),2),'issued shares upside',round(D(x['issued_share_sensitivity_upside_pct']),2))
