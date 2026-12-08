#!/usr/bin/env python3
import hashlib, json, re
from html.parser import HTMLParser
from pathlib import Path

HERE=Path(__file__).resolve().parent
RAW=HERE/'raw'/'financial-qoq'
ROOT=HERE.parents[6]
INPUT=ROOT/'docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/direction-score-inputs.json'
CODES=['2345','3017','2344','6213','6442','3661','6781','1560','2330','2404','2327','2883','3029','6782','1303']

class Tables(HTMLParser):
    def __init__(self): super().__init__(); self.incell=False; self.cell=''; self.row=[]; self.rows=[]
    def handle_starttag(self,tag,attrs):
        if tag in ('td','th'): self.incell=True; self.cell=''
        if tag=='tr': self.row=[]
    def handle_data(self,data):
        if self.incell: self.cell+=data
    def handle_endtag(self,tag):
        if tag in ('td','th'): self.incell=False; self.row.append(' '.join(self.cell.split()))
        if tag=='tr' and self.row: self.rows.append(self.row)

def num(s):
    s=s.replace(',','').strip(); neg=s.startswith('(') and s.endswith(')')
    s=s.strip('()'); v=float(s); return -v if neg else v

def row(rows, code):
    for r in rows:
        if r and r[0].strip()==code: return r
    raise ValueError(code)

def parse(path,finance=False):
    b=path.read_bytes(); t=Tables(); t.feed(b.decode('big5','ignore'))
    if finance:
        rev=row(t.rows,'4XXXX'); profit=row(t.rows,'69000'); eps=row(t.rows,'70000')
        return {'net_revenue_thousand_twd':num(rev[2]),'profit_thousand_twd':num(profit[2]),'eps_twd':num(eps[2]),'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b)}
    revenue=row(t.rows,'4000'); op=row(t.rows,'6900'); eps=row(t.rows,'9750')
    return {'revenue_thousand_twd':num(revenue[2]),'operating_profit_thousand_twd':num(op[2]),'operating_margin_pct':num(op[2])/num(revenue[2])*100,'eps_twd':num(eps[2]),'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b)}

d=json.loads(INPUT.read_text()); bycode={x['representative']['code']:x for x in d['directions']}
out=[]
for code in CODES:
    x=bycode[code]; finance=code=='2883'; q1=parse(RAW/f'mops-{code}-2026Q1.big5.html',finance); q2=parse(RAW/f'mops-{code}-2026Q2.big5.html',finance)
    if finance:
        evidence=f"淨收益{q1['net_revenue_thousand_twd']/1e5:.2f}→{q2['net_revenue_thousand_twd']/1e5:.2f}億元；本期淨利{q1['profit_thousand_twd']/1e5:.2f}→{q2['profit_thousand_twd']/1e5:.2f}億元"
        supports=q2['net_revenue_thousand_twd']>q1['net_revenue_thousand_twd'] and q2['profit_thousand_twd']>q1['profit_thousand_twd']
        caveat='金融業依淨收益及本期淨利，不套製造業營益率'
    else:
        evidence=f"營益{q1['operating_profit_thousand_twd']/1e5:.2f}→{q2['operating_profit_thousand_twd']/1e5:.2f}億元；營益率{q1['operating_margin_pct']:.2f}%→{q2['operating_margin_pct']:.2f}%"
        supports=q2['operating_profit_thousand_twd']>q1['operating_profit_thousand_twd']
        caveat='營益率下滑，只有營業利益額改善' if q2['operating_margin_pct']<q1['operating_margin_pct'] else ''
    out.append({'id':x['id'],'code':code,'name':x['representative']['name'],'current_level':x['factors']['財']['level'],'current_reason':x['factors']['財']['reason'],'q1':q1,'q2':q2,'same_basis_improvement':supports,'suggested_level':1 if supports else 0,'suggested_reason':evidence,'caveat':caveat,'sources':[{'period':'2026Q1','period_end':'2026-03-31(Tue)','url':f'https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID={code}&SYEAR=2026&SSEASON=1&REPORT_ID=C','raw_path':str((RAW/f'mops-{code}-2026Q1.big5.html').relative_to(ROOT))},{'period':'2026Q2','period_end':'2026-06-30(Tue)','url':f'https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID={code}&SYEAR=2026&SSEASON=2&REPORT_ID=C','raw_path':str((RAW/f'mops-{code}-2026Q2.big5.html').relative_to(ROOT))}]})
result={'schema_version':'r76-financial-qoq-v1','checked_at':'2026-09-20(Sun)','rubric':'財=1需官方同口徑本業改善；一般公司看單季營業利益並列營益率，金融業看淨收益與獲利','periods':['2026Q1 ended 2026-03-31(Tue)','2026Q2 ended 2026-06-30(Tue)'],'count':len(out),'rows':out,'summary':{'current_levels_refuted':[r['code'] for r in out if r['current_level']!=r['suggested_level']],'reasons_needing_better_basis':['6442','3661','1560','2330','2883','6782']}}
(HERE/'financial-qoq-audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
lines=['# R76｜其餘15家財因子同口徑複核','',f"查證日：{result['checked_at']}。一般公司取官方MOPS 2026Q1／Q2單季欄的營業利益與營益率；凱基金取淨收益與本期淨利。",'', '|代碼／公司|現行|Q1→Q2官方同口徑|建議|備註|','|---|---:|---|---:|---|']
for r in out: lines.append(f"|{r['code']} {r['name']}|{r['current_level']}|{r['suggested_reason']}|{r['suggested_level']}|{r['caveat'] or '—'}|")
lines += ['', '## 結論','', '- 現行輸入在這15家皆為1、沒有0.5；15家現行分數沒有被官方Q1／Q2同口徑數字推翻；全部至少有營業利益額改善，凱基金則為淨收益與本期淨利均改善。', '- 世芯-KY的營業利益額增加，但營益率32.67%降至21.55%；可維持財=1，reason應揭露利潤率下滑，不宜只寫EPS上升。', '- 智邦、AES-KY的現行reason已同時提營益率；奇鋐、華邦、聯茂、漢唐、國巨、零壹、南亞的現行reason與官方同口徑方向一致。', '- 光聖、中砂、台積電、視陽目前主要寫歸母淨利或EPS；分數可維持1，但source reason宜改用本表營業利益／營益率，避免與本輪零分公司的標準不一致。', '- 凱基金現行H1同期新高是YoY口徑；Q1→Q2單季淨收益235.66→384.54億元、本期淨利116.92→167.56億元，仍支持1分。', '', '完整數值、raw SHA、官方端點與可重算欄位見 `research/financial-qoq-audit.json`；重跑：`python3 research/build-financial-qoq-audit.py`。']
(HERE/'financial-qoq-audit.md').write_text('\n'.join(lines)+'\n')
