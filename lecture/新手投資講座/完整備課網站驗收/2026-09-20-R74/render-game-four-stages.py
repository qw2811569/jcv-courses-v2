#!/usr/bin/python3
from __future__ import annotations
import hashlib, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE=Path(__file__).resolve().parent
COURSE_ROOT=HERE.parents[1]
OHLC=COURSE_ROOT/'assets/market-charts/daily-ohlc.json'
NEWS=HERE/'raw/cnyes-6453375.html'
OUT=HERE/'game-four-stages.png'
EVIDENCE=HERE/'game-four-stages-evidence.json'
W,H=1800,1000
L,R=110,1740
TOP,PBOT=180,700
VTOP,VBOT=735,845
PAPER='#f5f0e6'; INK='#292721'; RED='#b64b35'; GREEN='#3b6b61'; GRID='#ded5c7'; GRAY='#786f63'; BLUE='#42647a'
FONT=Path('/System/Library/Fonts/STHeiti Light.ttc')
BOLD=Path('/System/Library/Fonts/STHeiti Medium.ttc')
STAGES=[
 ('低檔整理｜吸籌觀察','2026-03-23','2026-04-22','#e9dfce'),
 ('跌破收回｜測試觀察','2026-04-23','2026-05-04','#e5e1d2'),
 ('突破上漲','2026-05-05','2026-06-01','#ead6ce'),
 ('高檔換手｜派籌觀察','2026-06-02','2026-06-10','#dce5df'),
]
KEY_DATES=['2026-03-30','2026-04-24','2026-04-27','2026-05-11','2026-06-01','2026-06-10']

def f(n,bold=False): return ImageFont.truetype(str(BOLD if bold else FONT),n)
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 data=json.loads(OHLC.read_text())
 stock=next(x for x in data['stocks'] if x['symbol']=='3481')
 rows=[x for x in stock['rows'] if '2026-03-23'<=x['date']<='2026-06-10']
 assert rows[0]['date']=='2026-03-23' and rows[-1]['date']=='2026-06-10'
 by={x['date']:x for x in rows}
 expected={
  '2026-03-30':(23.65,24.60),'2026-04-24':(23.00,23.40),
  '2026-04-27':(22.95,24.30),'2026-05-11':(31.05,32.30),
  '2026-06-01':(53.70,56.10),'2026-06-10':(44.30,44.30)}
 for dt,(low,close) in expected.items():
  assert by[dt]['low']==low and by[dt]['close']==close,(dt,by[dt])
 news=NEWS.read_text()
 for token in ['2026-05-11 15:55','15:55:46','1,629,503','0.20','群創:群創光電2026年第一季財務報告']:
  assert token in news,token
 im=Image.new('RGB',(W,H),PAPER); d=ImageDraw.Draw(im)
 d.text((L,24),'群創 3481｜四階段看價格、量與消息',font=f(54,True),fill=INK)
 d.text((L,92),'2026-03-23(Mon)–2026-06-10(Wed)｜TWSE 真實未還原日線',font=f(31),fill=GRAY)
 step=(R-L)/len(rows); x=lambda i:L+(i+.5)*step; idx={r['date']:i for i,r in enumerate(rows)}
 lo=min(r['low'] for r in rows); hi=max(r['high'] for r in rows); pad=(hi-lo)*.06; lo-=pad;hi+=pad
 y=lambda v:PBOT-(v-lo)/(hi-lo)*(PBOT-TOP)
 # stage bands and precise labels
 for title,a,z,color in STAGES:
  xa=x(idx[a])-step/2; xz=x(idx[z])+step/2
  d.rectangle((xa,TOP,xz,VBOT),fill=color)
  d.line((xa,TOP,xa,VBOT),fill='#b8afa2',width=2)
  label=title.replace('｜','｜\n')
  d.multiline_text((xa+8,TOP+8),label,font=f(28,True),fill=INK,spacing=2)
 d.line((R,TOP,R,VBOT),fill='#b8afa2',width=2)
 # grid and scale
 for k in range(6):
  val=lo+(hi-lo)*k/5; yy=y(val)
  d.line((L,yy,R,yy),fill=GRID,width=1)
  d.text((18,yy-16),f'{val:.1f}',font=f(28),fill=INK)
 d.text((24,PBOT+4),'元',font=f(27),fill=INK)
 vmax=max(r['volume'] for r in rows)
 for i,r in enumerate(rows):
  xx=x(i); color=RED if r['close']>=r['open'] else GREEN; half=max(3,step*.29)
  d.line((xx,y(r['high']),xx,y(r['low'])),fill=color,width=2)
  a,b=sorted((y(r['open']),y(r['close']))); d.rectangle((xx-half,a,xx+half,max(a+2,b)),fill=color)
  vy=VBOT-r['volume']/vmax*(VBOT-VTOP); d.rectangle((xx-half,vy,xx+half,VBOT),fill=color)
 d.text((18,VTOP+28),'量',font=f(27),fill=INK)
 # support line and key factual annotations
 sy=y(23.65)
 d.line((x(idx['2026-03-23']),sy,x(idx['2026-04-30']),sy),fill=BLUE,width=3)
 d.text((L+24,430),'2026-03-30(Mon) 低23.65｜支撐觀察',font=f(24,True),fill=BLUE)
 d.line((L+265,468,x(idx['2026-03-30']),sy),fill=BLUE,width=2)
 # 4/24 跌破、4/27 收回放在同一張事實卡，避免把兩根K線切成兩個故事。
 for dt in ['2026-04-24','2026-04-27','2026-06-10']:
  r=by[dt];xx=x(idx[dt]);yy=y(r['low']);d.ellipse((xx-8,yy-8,xx+8,yy+8),fill=BLUE)
 bx,byy,bw,bh=560,500,410,112
 d.rounded_rectangle((bx,byy,bx+bw,byy+bh),radius=9,fill='#fffaf1',outline=BLUE,width=2)
 d.multiline_text((bx+12,byy+9),'2026-04-24(Fri) 低23.00｜收23.40\n2026-04-27(Mon) 低22.95｜收24.30 收回',font=f(21,True),fill=BLUE,spacing=5)
 for dt,anchor in [('2026-04-24',bx+bw-125),('2026-04-27',bx+bw-35)]:
  xx=x(idx[dt]);yy=y(by[dt]['low']);d.line((xx,yy,anchor,byy+bh),fill=BLUE,width=2)
 xx=x(idx['2026-06-10']);yy=y(by['2026-06-10']['low'])
 d.multiline_text((R-225,yy+18),'2026-06-10(Wed)\n收44.30',font=f(21,True),fill=BLUE,spacing=2)
 # Q1 release after close: factual marker, no causal claim
 dt='2026-05-11';xx=x(idx[dt]); news_y=y(by[dt]['high'])
 # 新聞框放在低檔區上方空白，引線連回5/11；不遮住後段上漲K線。
 box=(L+380,300,L+930,410)
 d.rounded_rectangle(box,radius=10,fill='#fffaf1',outline=INK,width=2)
 d.multiline_text((box[0]+14,box[1]+10),'2026-05-11(Mon) 15:55 盤後\nQ1 EPS 0.20｜歸母淨利16.30億元',font=f(25,True),fill=INK,spacing=5)
 d.line((box[2],box[3]-18,xx,news_y-12),fill=INK,width=2)
 d.polygon(((xx,news_y-2),(xx-7,news_y-15),(xx+7,news_y-15)),fill=INK)
 # bottom dates: full date plus weekday
 for n,dt in enumerate(['2026-03-23','2026-04-23','2026-05-05','2026-06-02','2026-06-10']):
  label=by[dt]['date_label']; xx=x(idx[dt]); bb=d.textbbox((0,0),label,font=f(19));tw=bb[2]-bb[0]
  # 右側兩個短階段邊界分列顯示，仍保留完整西元年與星期。
  yy=854 + (30 if dt in ['2026-04-23','2026-06-10'] else 0)
  d.text((max(L,min(xx-tw/2,R-tw)),yy),label,font=f(19),fill=GRAY)
 d.text((L,912),'吸籌、測試與派籌，再核對分點持股。',font=f(35,True),fill=INK)
 d.text((L,958),'價格／量：TWSE STOCK_DAY；財報公告：鉅亨轉載公司公告（2026-05-11 15:55）',font=f(20),fill=GRAY)
 im.save(OUT,optimize=True)
 evidence={
  'asset':OUT.name,'asset_sha256':sha(OUT),'asset_bytes':OUT.stat().st_size,'canvas':[W,H],
  'company':{'code':'3481','name':'群創'},'window':[rows[0]['date_label'],rows[-1]['date_label']],
  'candles':len(rows),'adjusted':False,
  'ohlc_input':{'path':str(OHLC.relative_to(COURSE_ROOT)),'sha256':sha(OHLC),'source':'TWSE STOCK_DAY official exchange','source_rows':stock['sources'][:4]},
  'stages':[{'label':a,'start':by[b]['date_label'],'end':by[c]['date_label']} for a,b,c,_ in STAGES],
  'key_rows':[{k:r[k] for k in ['date','date_label','open','high','low','close','volume','traded_value']} for r in (by[x] for x in KEY_DATES)],
  'news':{'title':'群創:群創光電2026年第一季財務報告','url':'https://news.cnyes.com/news/print/6453375','published_at':'2026-05-11(Mon) 15:55','company_code':'3481','period':'2026-01-01–2026-03-31','attributable_net_income_thousand_twd':1629503,'attributable_net_income_twd':1629503000,'attributable_net_income_hundred_million_twd':16.29503,'basic_eps_twd':0.20,'raw_path':str(NEWS.relative_to(COURSE_ROOT)),'raw_sha256':sha(NEWS)},
  'interpretation_boundary':'四階段是價格與量的教學觀察；吸籌、測試、派籌須再用分點持股核對。',
  'renderer':{'path':str(Path(__file__).relative_to(COURSE_ROOT)),'sha256':sha(Path(__file__))}
 }
 EVIDENCE.write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({'asset':str(OUT),'sha256':evidence['asset_sha256'],'bytes':evidence['asset_bytes'],'candles':len(rows),'evidence':str(EVIDENCE)},ensure_ascii=False))
if __name__=='__main__': main()
