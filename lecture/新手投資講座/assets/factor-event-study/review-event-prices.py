# coding: utf-8
import json,hashlib,sys
from datetime import date
from finmind_research_gate import research_urlopen, ResearchGateStopped
from pathlib import Path
p=Path('.tmp/course-r61-stage');out=p/'event-second-price'
def run(task):
 r,k,date,want=task;u=f'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&data_id={r["symbol"]}&start_date={date}&end_date={date}'
 b=research_urlopen(u,source=__file__,timeout=25).read();raw=json.loads(b);f=out/f'{r["id"]}-{k}.json';f.write_bytes(b)
 rows=[x for x in raw.get('data',[]) if x['date']==date and x['stock_id']==r['symbol']]
 got=rows[0]['close'] if len(rows)==1 else None
 return dict(id=r['id'],symbol=r['symbol'],point=k,date=date,official_close=want,finmind_close=got,matched=got==want,url=u,path=str(f),sha256=hashlib.sha256(b).hexdigest())
def main():
 d=json.loads((p/'event-study-results.json').read_text());out.mkdir(exist_ok=True)
 tasks=[(r,k,r[k+'_date'][:10],r[k+'_close']) for r in d['results'] for k in ['base','end']]
 # Stop on the first rejection; no queued workers continue invoking the gate.
 res=[run(task) for task in tasks]
 (p/'event-price-crosscheck.json').write_text(json.dumps(dict(source='FinMind TaiwanStockPrice, distinct provider but likely same exchange upstream',results=res,matched_count=sum(x['matched'] for x in res),total=len(res)),ensure_ascii=False,indent=2))
 for r in res:print(r['id'],r['point'],date.fromisoformat(r['date']).strftime('%Y-%m-%d(%a)'),r['official_close'],r['finmind_close'],r['matched'])

if __name__ == '__main__':
 try:main()
 except ResearchGateStopped as error:
  print(str(error),file=sys.stderr);sys.exit(error.exit_code)
