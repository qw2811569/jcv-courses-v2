# coding: utf-8
"""Frozen convenience-event study; official closes and ex-right reference adjustment."""
import json,datetime as dt,calendar,statistics,urllib.request,hashlib,time,re,sys
from pathlib import Path
B=Path(__file__).resolve().parent; R=B/'event-raw';R.mkdir(exist_ok=True)
ASOF=dt.date(2026,9,18)
EDITION='-929' if '--929' in sys.argv else ''
INPUT=B/f'events-input{EDITION}.json'
RESULT_JSON=B/f'event-study-results{EDITION}.json'
RESULT_MD=B/f'event-study-results{EDITION}.md'
def date(s):return dt.date.fromisoformat(s)
def label(d):return d.strftime('%Y-%m-%d(%a)')
def fetch(url,name):
 p=R/name
 if not p.exists():
  for attempt in range(3):
   try:
    data=urllib.request.urlopen(url,timeout=35).read(); j=json.loads(data);p.write_bytes(data);break
   except Exception:
    if attempt==2:raise
    time.sleep(2)
 data=p.read_bytes();return json.loads(data),{'url':url,'path':str(p.relative_to(B)),'sha256':hashlib.sha256(data).hexdigest()}
def roc(s):
 a=list(map(int,re.findall(r'\d+',s)));return dt.date(a[0]+1911 if a[0]<1911 else a[0],a[1],a[2])
def number(s):return float(str(s).replace(',',''))
def add3(d):
 m=d.month+3;y=d.year+(m-1)//12;m=(m-1)%12+1
 return dt.date(y,m,min(d.day,calendar.monthrange(y,m)[1]))
ex,exsource=fetch('https://www.twse.com.tw/exchangeReport/TWT49U?response=json&startDate=20260101&endDate=20260918','TWSE-exrights-20260101-20260918.json')
assert ex['stat']=='OK' and '115年01月01日' in ex['title'] and '115年09月18日' in ex['title'],ex.get('title')
exrows={}
for x in ex['data']:
 exrows.setdefault(x[1],[]).append({'date':roc(x[0]).isoformat(),'prior_close':number(x[3]),'reference':number(x[4]),'type':x[6]})
def prices(event,start,end):
 symbol=event['symbol']; market=event['market']; rows={}; sources=[]
 cur=start.replace(day=1)
 while cur<=end:
  stamp=cur.strftime('%Y%m');u=(f'https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date={stamp}01&stockNo={symbol}' if market=='TWSE' else f'https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock?code={symbol}&date={cur.strftime("%Y/%m/%d")}&response=json')
  j,src=fetch(u,f'{market}-{symbol}-{stamp}.json');sources.append(src)
  if market=='TWSE':assert j['stat']=='OK'; data=j['data'];assert symbol in j['title']
  else:
   table=j['tables'][0]; assert symbol in table['subtitle'];data=table['data']
  for x in data:
   d=roc(x[0]);assert (d.year,d.month)==(cur.year,cur.month)
   try:c=number(x[6])
   except ValueError:continue
   if c>0:rows[d]=c
  cur=dt.date(cur.year+cur.month//12,cur.month%12+1,1)
 return rows,sources
inp=json.loads(INPUT.read_text()); results=[];excluded=[]
benchmark_rows={};benchmark_sources={}
if EDITION:
 first=min(date(e['date'])-dt.timedelta(days=15) for e in inp['events'])
 last=max(min(add3(date(e['date'])),ASOF) for e in inp['events'])
 cur=first.replace(day=1)
 while cur<=last:
  stamp=cur.strftime('%Y%m')
  url=f'https://www.twse.com.tw/indicesReport/MFI94U?response=json&date={stamp}01'
  j,src=fetch(url,f'TWSE-MFI94U-{stamp}.json')
  assert j['stat']=='OK' and f'{cur.year-1911}年{cur.month:02d}月' in j['title'],j.get('title')
  assert '發行量加權股價報酬指數' in j['title'],j.get('title')
  for row in j['data']:
   d=roc(row[0]);assert (d.year,d.month)==(cur.year,cur.month)
   assert d not in benchmark_rows,('duplicate benchmark date',d)
   benchmark_rows[d]=number(row[1])
  benchmark_sources[stamp]=src
  cur=dt.date(cur.year+cur.month//12,cur.month%12+1,1)
for e in inp['events']:
 try:
  published=date(e['date']);target=add3(published);end=min(target,ASOF)
  rows,sources=prices(e,published-dt.timedelta(days=15),end)
  before=[d for d in rows if d<published]; assert before,'missing prior close'
  base=max(before);baseline_rule='發布日前最後交易日收盤';baseline_time_status='legacy_or_unverified'
  if EDITION:
   status=e.get('time_status','time_unverified')
   assert status in ('verified','time_unverified'),('invalid time_status',e['id'],status)
   if status=='verified':
    assert e.get('published_at'),('missing published_at',e['id'])
    timestamp=dt.datetime.fromisoformat(e['published_at'])
    assert timestamp.tzinfo is not None and timestamp.utcoffset()==dt.timedelta(hours=8),('published_at must be +08:00',e['id'])
    assert timestamp.date()==published,('published_at date mismatch',e['id'])
    baseline_time_status='verified'
   else:
    assert not e.get('published_at'),('unverified time has published_at',e['id'])
    baseline_time_status='time_unverified'
   assert published in rows,('9/29 observation requires a trading-day disclosure date',e['id'],published)
   base=published
   baseline_rule='統一用消息日期當日收盤；當日盤前／盤中反應不計入，盤後事件也不把消息前當日漲跌計入'
  days=sorted(d for d in rows if base<d<=end);assert days,'missing event window'
  actualend=days[-1]; corporate=[x for x in exrows.get(e['symbol'],[]) if base<date(x['date'])<=actualend] if e['market']=='TWSE' else []
  bydate={date(x['date']):x for x in corporate};prev=rows[base];index=100.;series=[]
  for d in days:
   c=rows[d];action=bydate.get(d)
   if action:
    assert abs(action['prior_close']-prev)<.011,('ex prior mismatch',e['id'],d,action,prev)
    denominator=action['reference'];assert denominator>0
   else:denominator=prev
   jump=c/denominator
   if jump<.78 or jump>1.23:raise ValueError(f'Unresolved corporate action or exceptional change {d}: {jump}; manual review needed')
   index*=jump;series.append({'date':d.isoformat(),'date_label':label(d),'close':c,'raw_change_pct':(c/rows[base]-1)*100,'reference_adjusted_change_pct':index-100});prev=c
  adj=[x['reference_adjusted_change_pct'] for x in series];complete=target<=ASOF
  market_checked=e['market']=='TWSE'
  item={**e,'complete_three_months':complete,'included_in_summary':complete and market_checked,'base_date':label(base),'base_close':rows[base],'target_date':label(target),'end_date':label(actualend),'end_close':rows[actualend],'raw_price_change_pct':series[-1]['raw_change_pct'],'reference_adjusted_change_pct':adj[-1],'highest_close_change_pct':max(adj),'lowest_close_change_pct':min(adj),'highest_close_date':series[adj.index(max(adj))]['date_label'],'lowest_close_date':series[adj.index(min(adj))]['date_label'],'corporate_actions':corporate,'corporate_action_check':'TWSE TWT49U full study-date-range checked' if market_checked else 'TPEx corporate actions not yet verified; excluded summary','price_sources':sources,'series':series}
  if EDITION:
   assert base in benchmark_rows and actualend in benchmark_rows,('missing benchmark endpoint',e['id'],base,actualend)
   benchmark_change=(benchmark_rows[actualend]/benchmark_rows[base]-1)*100
   item.update({'baseline_time_status':baseline_time_status,'baseline_rule':baseline_rule,'benchmark_name':'TWSE 發行量加權股價報酬指數 MFI94U','benchmark_base_date':label(base),'benchmark_base_value':benchmark_rows[base],'benchmark_end_date':label(actualend),'benchmark_end_value':benchmark_rows[actualend],'benchmark_change_pct':benchmark_change,'excess_pp':adj[-1]-benchmark_change,'benchmark_sources':[benchmark_sources[month] for month in sorted({base.strftime('%Y%m'),actualend.strftime('%Y%m')})]})
   assert base==published,('9/29 same-day baseline regression',e['id'])
  results.append(item)
  print(e['id'],e['symbol'],'base',label(base),'end',label(actualend),'raw',round(series[-1]['raw_change_pct'],2),'adjusted',round(adj[-1],2),'actions',corporate,flush=True)
 except Exception as err:excluded.append({'event':e,'reason':str(err)});print('EXCLUDED',e['id'],str(err),flush=True)
if EDITION:assert not excluded and len(results)==len(inp['events']),('9/29 event study must fail closed',excluded)
for x in results:
 x['same_symbol_events']=[y['id'] for y in results if y['id']!=x['id'] and y['symbol']==x['symbol']]
 x['overlapping_same_symbol_events']=[y['id'] for y in results if y['id']!=x['id'] and y['symbol']==x['symbol'] and max(x['base_date'][:10],y['base_date'][:10])<=min(x['end_date'][:10],y['end_date'][:10])]
summary=[]
for f in ['轉','缺','漲','財']:
 cases=[x for x in results if x['factor']==f and x['included_in_summary']]
 vals=[x['reference_adjusted_change_pct'] for x in cases]
 group={'factor':f,'n':len(vals),'up_n':sum(x>0 for x in vals),'median_pct':statistics.median(vals) if vals else None,'min_pct':min(vals) if vals else None,'max_pct':max(vals) if vals else None}
 if EDITION:
  group.update({'median_benchmark_pct':statistics.median(x['benchmark_change_pct'] for x in cases) if cases else None,'median_excess_pp':statistics.median(x['excess_pp'] for x in cases) if cases else None,'beat_benchmark_n':sum(x['excess_pp']>0 for x in cases)})
 summary.append(group)
meta={'as_of':label(ASOF),'input_status':inp.get('status'),'input_sha256':hashlib.sha256(INPUT.read_bytes()).hexdigest(),'sample_design':inp['sample_design'],'selection_note':'按來源可核對之發布日期及主要因素人工便利選樣，非全市場事件母體；事後挑例無法避免選樣偏差。','formula':'raw=(end_close/base_close-1)*100; reference-adjusted chain: index0=100, index_t=index_(t-1)*close_t/(official_ex_reference_t if exday else prior_close); change=index-100','interpretation':'除權息參考價調整的價格指數，非精確含息再投資總報酬；最高／最低採每日收盤指數，非盤中高低或可實現交易績效。','baseline_note':'基準為發布日前最後交易日。這是衡量發布前後變化，不表示投資人能在知道新聞後以基準價買進。','endpoint_note':'發布日加3個日曆月，遇非交易日取之前最後交易日。未滿3月另列、不進完整樣本統計。','overlap_note':'同股、重疊窗口與因素交疊保留標記，不能當獨立交易；無對照組，不解釋為因素造成漲幅或強弱排序證明。','corporate_action_source':exsource,'results':results,'excluded':excluded,'factor_summary':summary}
if EDITION:
 meta.update({'baseline_note':'9/29 統一從消息日期當日收盤開始觀察，到三個月期末。盤前／盤中消息的當日反應不計入；盤後消息之前的當日漲跌也不計入。公開時間另行標示是否查證。這不是消息後第一個可買價或投資人可實現的報酬。','benchmark_note':'同期證交所 MFI94U 發行量加權股價報酬指數，也從相同日期收盤起算；excess_pp＝個股除權息參考價調整變動（%）－大盤報酬指數變動（%），只是描述性差值，非可交易超額報酬。個股鏈結與報酬指數也非完全同口徑。','benchmark_formula':'benchmark_change_pct=(MFI94U[end_date]/MFI94U[base_date]-1)*100; excess_pp=reference_adjusted_change_pct-benchmark_change_pct','benchmark_sources':list(benchmark_sources.values())})
RESULT_JSON.write_text(json.dumps(meta,ensure_ascii=False,indent=2))
def fmt(x):return '—' if x is None else f'{x:+.2f}%'
lines=['# 四因子歷史事件：三個月價格觀察','',meta['sample_design'],'',meta['baseline_note'],meta['endpoint_note'],meta['interpretation'],meta['overlap_note']]
if EDITION:lines+=['',meta['benchmark_note']]
lines+=['','| 因子 | 股票／事件 | 發布日 | 基準日／價 | 終點日／價 | 未還原變動 | 除權息參考調整 | 期間最高／最低收盤變動 |'+(' 同期大盤 | 減大盤 | 公開時間 |' if EDITION else ''),'|---|---|---|---|---|---|---|---|'+('---:|---:|---|' if EDITION else '')]
for x in results:
 line=f"| {x['factor']} | {x['symbol']} {x['name']}：{x['headline']} | {x['date_label']} | {x['base_date']}／{x['base_close']} | {x['end_date']}／{x['end_close']} | {fmt(x['raw_price_change_pct'])} | {fmt(x['reference_adjusted_change_pct'])} | {fmt(x['highest_close_change_pct'])}／{fmt(x['lowest_close_change_pct'])} |"
 if EDITION:line+=f" {fmt(x['benchmark_change_pct'])} | {x['excess_pp']:+.2f}pp | {x['baseline_time_status']} |"
 lines.append(line)
lines+=['','## 完整樣本統計（事件數，不是獨立交易數）','','| 因子 | n | 上漲數 | 中位數 | 最小 | 最大 |'+(' 同期大盤中位數 | 減大盤中位數 | 贏大盤數 |' if EDITION else ''),'|---|---:|---:|---:|---:|---:|'+('---:|---:|---:|' if EDITION else '')]
for x in summary:
 line=f"| {x['factor']} | {x['n']} | {x['up_n']} | {fmt(x['median_pct'])} | {fmt(x['min_pct'])} | {fmt(x['max_pct'])} |"
 if EDITION:line+=f" {fmt(x['median_benchmark_pct'])} | {x['median_excess_pp']:+.2f}pp | {x['beat_benchmark_n']}/{x['n']} |"
 lines.append(line)
lines+=['','## 原件與除權息核對']
for x in results:
 lines+=['',f"- {x['id']} [{x['name']}原件]({x['url']})；{x['known_limit']}",f"  除權息事件：{json.dumps(x['corporate_actions'],ensure_ascii=False)}；完整三月：{x['complete_three_months']}。"]
 if EDITION:lines.append(f"  公開時間狀態：{x['baseline_time_status']}；基準規則：{x['baseline_rule']}；MFI94U 原件：{json.dumps(x['benchmark_sources'],ensure_ascii=False)}。")
lines+=['','## 排除項目',json.dumps(excluded,ensure_ascii=False,indent=2),'','## 重算', f'`python3 build-event-study.py{" --929" if EDITION else ""}`','',meta['formula'],'','所有原始官方行情回應與SHA256見JSON的price_sources；原始檔存event-raw。']
RESULT_MD.write_text('\n'.join(lines)+'\n')
