# coding: utf-8
"""Independent raw-file verification; never imports the study builder."""
from pathlib import Path
from decimal import Decimal
from datetime import date
import calendar,json,hashlib,statistics,re,sys
B=Path(__file__).resolve().parent
EDITION='-929' if '--929' in sys.argv else ''
INPUT=B/f'events-input{EDITION}.json'
RESULT=B/f'event-study-results{EDITION}.json'
inputs=json.loads(INPUT.read_text())
output=json.loads(RESULT.read_text())
def dec(x):return Decimal(str(x).replace(',',''))
def roc(x):
 bits=[int(n) for n in re.findall(r'\d+',x)]
 return date(bits[0]+1911,bits[1],bits[2])
def close(a,b):assert abs(float(a)-float(b))<1e-7,(a,b)
corporate=json.loads((B/'event-raw/TWSE-exrights-20260101-20260918.json').read_text())['data']
checks=[];values={x:[] for x in ['轉','缺','漲','財']}
benchmark={};benchmark_raw_rows=0
if EDITION:
 for source in output['benchmark_sources']:
  path=B/source['path'];raw_bytes=path.read_bytes()
  assert hashlib.sha256(raw_bytes).hexdigest()==source['sha256']
  raw=json.loads(raw_bytes);assert raw['stat']=='OK' and '發行量加權股價報酬指數' in raw['title']
  stem=path.stem.rsplit('-',1)[-1];assert len(stem)==6 and stem.isdigit()
  assert f'{int(stem[:4])-1911}年{stem[4:]}月' in raw['title']
  for row in raw['data']:
   day=roc(row[0]);assert day.strftime('%Y%m')==stem
   assert day not in benchmark,('duplicate benchmark day',day)
   value=dec(row[1]);assert value>0
   benchmark[day]=value;benchmark_raw_rows+=1
 assert benchmark and benchmark_raw_rows==len(benchmark)
 assert output['corporate_action_source']['sha256']==hashlib.sha256((B/output['corporate_action_source']['path']).read_bytes()).hexdigest()
benchmark_values={x:[] for x in ['轉','缺','漲','財']};excess_values={x:[] for x in ['轉','缺','漲','財']}
for event in inputs['events']:
 eid=event['id'];symbol=event['symbol'];published=date.fromisoformat(event['date'])
 expected_month=(published.month+2)%12+1
 expected_year=published.year+(published.month+2)//12
 expected_end=date(expected_year,expected_month,min(published.day,calendar.monthrange(expected_year,expected_month)[1]))
 prices={}
 for file in (B/'event-raw').glob(f'TWSE-{symbol}-*.json'):
  raw=json.loads(file.read_text());assert symbol in raw['title']
  for row in raw['data']:
   try:prices[roc(row[0])]=dec(row[6])
   except Exception:pass
 baseline=published if EDITION else max(d for d in prices if d<published)
 assert baseline in prices
 end=max(d for d in prices if d<=expected_end)
 samples=[]; actions=[]
 for row in corporate:
  if row[1]==symbol and baseline<roc(row[0])<=end:actions.append((roc(row[0]),dec(row[3]),dec(row[4]),row[6]))
 for d in sorted(x for x in prices if (baseline<x<=end if EDITION else published<=x<=end)):
  ratio=prices[d]/prices[baseline]
  for action_day,old,reference,kind in actions:
   if action_day<=d:ratio*=old/reference
  samples.append((d,(ratio-1)*100))
 expected=dict(samples);actual=next(x for x in output['results'] if x['id']==eid)
 assert actual['base_date'][:10]==baseline.isoformat()
 assert actual['target_date'][:10]==expected_end.isoformat()
 assert actual['end_date'][:10]==end.isoformat()
 close(actual['base_close'],prices[baseline]);close(actual['end_close'],prices[end])
 assert actual['included_in_summary'] and actual['complete_three_months']
 close(actual['raw_price_change_pct'],(prices[end]/prices[baseline]-1)*100)
 close(actual['reference_adjusted_change_pct'],expected[end])
 close(actual['highest_close_change_pct'],max(expected.values()))
 close(actual['lowest_close_change_pct'],min(expected.values()))
 assert actual['highest_close_date'][:10]==max(samples,key=lambda x:x[1])[0].isoformat()
 assert actual['lowest_close_date'][:10]==min(samples,key=lambda x:x[1])[0].isoformat()
 assert len(actual['corporate_actions'])==len(actions)
 assert len(actual['series'])==len(samples)
 assert [row['date'] for row in actual['series']]==[day.isoformat() for day,_ in samples]
 for row in actual['series']:
  day=date.fromisoformat(row['date'])
  close(row['close'],prices[day])
  close(row['raw_change_pct'],(prices[day]/prices[baseline]-1)*100)
  close(row['reference_adjusted_change_pct'],expected[day])
 for source in actual['price_sources']:
  assert hashlib.sha256((B/source['path']).read_bytes()).hexdigest()==source['sha256']
 if EDITION:
  assert all(day in benchmark for day,_ in samples),('benchmark gap in daily series',eid)
  assert actual['baseline_rule']==output['results'][0]['baseline_rule']
  assert actual['benchmark_base_date'][:10]==baseline.isoformat()
  assert actual['benchmark_end_date'][:10]==end.isoformat()
  assert actual['baseline_time_status']==event['time_status']
  base_value=benchmark[baseline];end_value=benchmark[end]
  close(actual['benchmark_base_value'],base_value)
  close(actual['benchmark_end_value'],end_value)
  market_change=(end_value/base_value-1)*100
  excess=expected[end]-market_change
  close(actual['benchmark_change_pct'],market_change)
  close(actual['excess_pp'],excess)
  for source in actual['benchmark_sources']:
   assert hashlib.sha256((B/source['path']).read_bytes()).hexdigest()==source['sha256']
  benchmark_values[event['factor']].append(float(market_change))
  excess_values[event['factor']].append(float(excess))
 values[event['factor']].append(float(expected[end]))
 record={'id':eid,'symbol':symbol,'base_date':baseline.isoformat(),'end_date':end.isoformat(),'dates_and_prices_verified':True,'every_daily_value_verified':len(samples),'corporate_actions_verified':len(actions),'highest_lowest_verified':True,'raw_source_hashes_verified':True}
 if EDITION:record.update({'benchmark_endpoints_verified':True,'excess_pp_verified':True})
 checks.append(record)
for summary in output['factor_summary']:
 v=values[summary['factor']];assert summary['n']==len(v);assert summary['up_n']==sum(x>0 for x in v)
 close(summary['median_pct'],statistics.median(v));close(summary['min_pct'],min(v));close(summary['max_pct'],max(v))
 if EDITION:
  f=summary['factor'];m=benchmark_values[f];e=excess_values[f]
  close(summary['median_benchmark_pct'],statistics.median(m))
  close(summary['median_excess_pp'],statistics.median(e))
  assert summary['beat_benchmark_n']==sum(x>0 for x in e)
receipt={'status':'PASS','method':'Independent Decimal direct ratio × product of official ex-reference adjustments; builder uses daily chain. Reconstructed dates, prices and actions independently from raw JSON.','input_sha256':hashlib.sha256(INPUT.read_bytes()).hexdigest(),'result_sha256':hashlib.sha256(RESULT.read_bytes()).hexdigest(),'checks':checks,'factor_statistics_verified':True,'limitations':'Checks official-price arithmetic and source hashes, not news interpretation, first information arrival, representativeness, trade execution or causality. Independent market data source review is separate.'}
if EDITION:receipt.update({'method':'Independent Decimal direct ratio × product of official ex-reference adjustments, with event-day close baseline; builder uses daily chain. Independently parsed TWSE MFI94U raw daily values and recomputed every event benchmark return and excess percentage-point difference.','benchmark_raw_daily_values_verified':benchmark_raw_rows,'event_daily_benchmark_coverage_verified':sum(x['every_daily_value_verified'] for x in checks),'benchmark_source_hashes_verified':True,'benchmark_statistics_verified':True,'limitations':'Checks official-price and benchmark arithmetic plus source hashes; does not establish independent market data lineage, event causality, first disclosure, trade execution, or representative sampling.'})
(B/f'independent-arithmetic-receipt{EDITION}.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2))
print('PASS',len(checks),'events;',sum(x['every_daily_value_verified'] for x in checks),'daily values independently recomputed')
