#!/usr/bin/env python3
"""Compact 1600x800 candles; --verify-again proves independent-process bytes."""
import argparse, hashlib, json, platform, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import PIL

HERE=Path(__file__).resolve().parent
DEFAULT_COURSE=HERE.parents[1] if HERE.name=='factor-event-study' else HERE.parents[2]/'docs/self-media/lecture/新手投資講座'
FONT=Path('/System/Library/Fonts/STHeiti Light.ttc')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()

def render_images(data,out,course):
    for s in data['sources']: assert sha(course/s['path'])==s['sha256'],'Input changed: '+s['path']
    f=lambda n:ImageFont.truetype(str(FONT),n)
    red,green,ink,paper='#b64b35','#3b6b61','#292721','#f5f0e6'; files=[]
    for item in data['charts']:
        e,rows=item['event'],item['rows']; im=Image.new('RGB',(1600,800),paper); d=ImageDraw.Draw(im)
        L,R,T,B=160,1490,220,570; low,high=min(r['low'] for r in rows),max(r['high'] for r in rows); pad=max((high-low)*.12,1); low-=pad; high+=pad
        y=lambda v:B-(v-low)/(high-low)*(B-T); step=(R-L)/len(rows); x=lambda i:L+(i+.5)*step; lookup={r['date']:i for i,r in enumerate(rows)}
        if item['extended_for_owner_trades']:
            edge=x(lookup[item['statistics_end']])+step/2; d.rectangle((edge,T,R,700),fill='#e6e1d6')
        for k in range(5):
            v=low+(high-low)*k/4; yy=y(v); d.line((L,yy,R,yy),fill='#dcd4c5',width=1); d.text((15,yy-21),f'{v:.1f}',font=f(40),fill=ink)
        vmax=max(r['volume'] for r in rows); half=max(2,step*.29)
        for i,r in enumerate(rows):
            xx=x(i); color=red if r['close']>=r['open'] else green; d.line((xx,y(r['high']),xx,y(r['low'])),fill=color,width=2); a,b=sorted((y(r['open']),y(r['close']))); d.rectangle((xx-half,a,xx+half,max(b,a+2)),fill=color); d.rectangle((xx-half,700-r['volume']/vmax*95,xx+half,700),fill=color)
        d.text((20,100),'元',font=f(40),fill=ink); d.text((20,702),'量',font=f(40),fill=ink)
        for i in [0, round((len(rows)-1)/2), len(rows)-1]: d.text((max(L-30,min(x(i)-145,R-250)),725),rows[i]['date_label'],font=f(40),fill=ink)
        newsdate=next(r['date'] for r in rows if r['date']>=e['date']); marks=[{'date':newsdate,'label':'新聞公布'}]+item['trades']
        for j,m in enumerate(marks):
            i=lookup[m['date']]; xx=x(i); label=rows[i]['date_label']+' '+m['label']; mf=f(40); width=d.textbbox((0,0),label,font=mf)[2]+24; bx=max(35,min(xx-width/2,1565-width)); by=12+j*40
            d.rectangle((bx,by,bx+width,by+38),fill=paper,outline=red,width=1); d.text((bx+12,by+1),label,font=mf,fill=red); yy=y(rows[i]['high']); d.line((xx,by+38,xx,yy-10),fill=red,width=2); d.polygon([(xx,yy-2),(xx-6,yy-15),(xx+6,yy-15)],fill=red)
        end=item['statistics_end']; xx=x(lookup[end]); d.line((xx,570,xx,610),fill=ink,width=2); label='統計截止 '+rows[lookup[end]]['date_label']; lw=d.textbbox((0,0),label,font=f(40))[2]; d.text((max(L,min(xx-lw/2,R-lw)),570),label,font=f(40),fill=ink)
        dest=out/('events-candles-'+e['id'].lower()+'.png'); im.save(dest,optimize=True); files.append({'asset':dest.name,'event_id':e['id'],'symbol':e['symbol'],'sha256':sha(dest),'bytes':dest.stat().st_size,'candles':len(rows),'statistics_end':end,'display_end':item['display_end'],'owner_marks':item['trades']})
    return files

def main():
    p=argparse.ArgumentParser(); p.add_argument('--out',type=Path); p.add_argument('--manifest',type=Path); p.add_argument('--data',type=Path); p.add_argument('--course-root',type=Path,default=DEFAULT_COURSE); p.add_argument('--verify-again',action='store_true'); a=p.parse_args(); out=a.out or Path(tempfile.mkdtemp(prefix='event-candles-')); out.mkdir(parents=True,exist_ok=True); source=a.data or HERE/'event-candles-data.json'; data=json.loads(source.read_text()); files=render_images(data,out,a.course_root); reproducible=False; verification=None
    if a.verify_again:
        with tempfile.TemporaryDirectory(prefix='event-candles-verify-') as t:
            second_out=Path(t)/'png'; cmd=[sys.executable,str(Path(__file__).resolve()),'--data',str(source.resolve()),'--course-root',str(a.course_root.resolve()),'--out',str(second_out)]; subprocess.run(cmd,check=True,stdout=subprocess.PIPE,text=True); first={x['asset']:x['sha256'] for x in files}; second={x.name:sha(x) for x in second_out.glob('*.png')}; assert first==second,{'first':first,'second':second}; reproducible=True; verification={'mode':'independent-subprocess','files':len(second),'sha_match':True}
    manifest={'renderer':{'path':Path(__file__).name,'sha256':sha(Path(__file__))},'data':{'path':source.name,'source_path':str(source),'sha256':sha(source)},'font':{'path':str(FONT),'sha256':sha(FONT)},'environment':{'python':platform.python_version(),'pillow':PIL.__version__},'canvas':{'width':1600,'height':800},'byte_reproducible':reproducible,'files':files,'verification':verification,'proof':'Independent subprocess verification is only claimed when --verify-again completes and every compact PNG hash matches.'}
    if a.manifest:a.manifest.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(manifest,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
