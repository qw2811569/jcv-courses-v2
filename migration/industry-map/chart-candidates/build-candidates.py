from pathlib import Path
import json,re,hashlib,html,datetime,collections
ROOT=Path(__file__).resolve().parents[3]
UP=ROOT/'lecture/新手投資講座/industry-map/render/vendor/lieflat'
OUT=ROOT/'migration/industry-map/chart-candidates'; OUT.mkdir(parents=True,exist_ok=True)
VENDOR=ROOT/'lecture/新手投資講座/industry-map/render/vendor/lieflat'
COMMIT='eace082a317b696c5570c25826a53a7fa113e984'
files=['SKILL.md','catalog.md','mono-tokens.js','color-presets.js','templates/lupi-gallery.html','templates/basics-gallery.html','templates/glance-gallery.html','templates/reports/report-09.zh.html']
manifest={}
for name in files:
 src=UP/name if (UP/name).exists() else UP/Path(name).name; dest=VENDOR/name
 # Existing vendor uses both flattened gallery names and upstream hierarchy.
 existing=VENDOR/src.name
 if existing.exists():
  if existing.read_bytes()!=src.read_bytes():raise ValueError('Existing upstream file differs: '+str(existing))
  dest=existing
 elif dest.exists():
  if dest.read_bytes()!=src.read_bytes():raise ValueError('Existing upstream file differs: '+str(dest))
 else:
  dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(src.read_bytes())
 manifest[name]={'path':str(dest.relative_to(ROOT)),'sha256':hashlib.sha256(src.read_bytes()).hexdigest()}
(VENDOR/'chart-candidates-source.json').write_text(json.dumps({'commit':COMMIT,'files':manifest},ensure_ascii=False,indent=2)+'\n')
BASE=ROOT/'migration/industry-map/v2-release/full'
packet=json.loads((BASE/'packet.json').read_text());date=packet['marketTradeDate']
label=datetime.date.fromisoformat(date).strftime('%Y-%m-%d(%a)')
if date!='2026-10-08' or packet['marketTradeDateLabel']!=label:raise ValueError('Date mismatch')
dirs=sorted(packet['directions'],key=lambda d:(-d['scores']['total'],d['scores']['rank'],d['directionId']))
if len(dirs)!=20 or any(d['close']['date']!=date for d in dirs):raise ValueError('Direction/date contract')
for d in dirs:
 if sum(d['scores']['breakdown'].values())!=d['scores']['total']:raise ValueError('Score sum')
hero=next(d for d in dirs if d['representative']['code']=='3231');top=dirs[:8]
seats=collections.Counter(d['seat'] for d in dirs)
if sorted(seats.values())!=[1,2,17]:raise ValueError('Seat counts')
# Reuse rendered summary values from release HTML: no new grouping or return computation.
page=(BASE/'index.html').read_text()
heat_svg=next(s for s in re.findall(r'<svg.*?</svg>',page,re.S) if '<title>哪些產業這段時間最熱</title>' in s)
heat_map={}
for name,w,v in re.findall(r'<title>([^<]+?) · (5|20|60) 日 · (-?\d+(?:\.\d+)?)%</title>',heat_svg):
 heat_map.setdefault(html.unescape(name),{})[w]=float(v)
heat=[{'name':n,'cells':c} for n,c in heat_map.items()]
if len(heat)!=12 or any(set(r['cells'])!={'5','20','60'} for r in heat):raise ValueError('Heat dimensions')
# Data is already accepted release material; this task adds no market verification claim.
data={'date':date,'dateLabel':label,'releaseId':packet['releaseId'],'directions':dirs,'heat':heat,'seats':dict(seats)}
(OUT/'data-contract.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
js=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
cards=[];blocks=[];provenance=[]
G={n:((UP/'templates'/n) if (UP/'templates'/n).exists() else UP/n).read_text() for n in ['lupi-gallery.html','basics-gallery.html','glance-gallery.html']}
def orig(g,id,block):
 s=G[g]
 card=next(m[0] for m in re.finditer(r'<div class="card[^"]*">.*?<div class="src">.*?</div>\s*</div>',s,re.S) if re.search(r'\bid="'+id+'"',m[0]))
 title=re.search(r'<h2>(.*?)</h2>',card)[1]
 start=s.index('// ════ '+block);end=s.index('\n})();',start)+len('\n})();')
 code=s[start:end]
 return card,code,title

def patch(code,old,new):
 if old not in code:raise ValueError('Missing patch: '+old[:120])
 return code.replace(old,new)
# Consistent role mapping; all styles derive from one Porcelain set.
colors={'#1C1C1A':'#081F5C','#F0EFEB':'#F7F2EB','#4A4944':'#334EAC','#55554F':'#334EAC','#6A6963':'#334EAC','#8F8E88':'#7096D1','#B0AFA9':'#BAD6EB','#C6C5BF':'#7096D1','#CFCEC7':'rgba(8,31,92,.24)','#DEDDD6':'rgba(8,31,92,.16)','#B3B0A4':'#BAD6EB','#D8D6CE':'#BAD6EB','#E3E2DB':'rgba(8,31,92,.16)','#CDCCC5':'rgba(8,31,92,.16)'}
def colorize(code):
 for old,new in colors.items():code=code.replace(old,new)
 # Porcelain stroke ×1.8, opacity floor .85. Apply when creating SVG attributes.
 return code

def add(cid,num,name,g,id,block,title,sub,note,changes=(),view=None,refusal=None):
 card,code,original_title=orig(g,id,block)
 card=re.sub(r'<span class="badge[^>]*>.*?</span>\s*','',card,flags=re.S)
 card=re.sub(r'<h2>.*?</h2>','<h2>'+html.escape(title)+'</h2>',card,flags=re.S)
 card=re.sub(r'<div class="sub">.*?</div>','<div class="sub">'+html.escape(sub+' · '+label)+'</div>',card,flags=re.S)
 card=re.sub(r'<div class="src">.*?</div>','<div class="src">固定發布包 '+packet['releaseId']+' · '+label+'</div>',card,flags=re.S)
 if refusal:
  card=re.sub(r'<svg.*?</svg>|<div class="ch".*?</div>','<div class="refusal"><b>不硬畫</b><p>'+html.escape(refusal)+'</p></div>',card,flags=re.S)
 else:
  for old,new in changes:code=patch(code,old,new)
  code=code.replace("obsReveal('"+id+"'","obsReveal('"+cid+"-chart'").replace("eReveal('"+id+"'","eReveal('"+cid+"-chart'")
  card=card.replace('id="'+id+'"','id="'+cid+'-chart"')
  if view:card=re.sub(r'viewBox="[^"]*"','viewBox="'+view+'"',card)
  colored=colorize(code)
  if cid=='C1':colored=colored.replace("fill:'#BAD6EB',opacity:.9","fill:'#7096D1',opacity:.9").replace("fill:'#334EAC','text-anchor':'end'","fill:'#BAD6EB','text-anchor':'end'")
  blocks.append(colored)
 card=card.replace('<div class="card','<div id="'+cid+'" data-candidate="'+cid+'" class="card',1)
 marker='候選 '+cid+' · '+num+' '+name+' · 模板 '+g+'／'+original_title
 card=card.replace('>','><p class="candidate-label">'+html.escape(marker)+'</p>',1)
 card=card[:card.rfind('</div>')]+'<p class="aside">'+html.escape(note)+'</p>'+card[card.rfind('</div>'):]
 cards.append((cid,card))
 provenance.append({'id':cid,'number':num,'name':name,'gallery':g,'cardTitle':original_title,'block':block,'status':'refused' if refusal else 'rendered','reason':refusal,'htmlSha256':hashlib.sha256(orig(g,id,block)[0].encode()).hexdigest(),'scriptSha256':hashlib.sha256(orig(g,id,block)[1].encode()).hexdigest(),'adaptations':[o[:100] for o,n in changes]})

thresholds=sorted(hero['valuation']['thresholds'],key=lambda t:float(t['price']['display']))
tnote='收盤 '+hero['close']['value']+' 元；目前估值 '+str(hero['scores']['breakdown']['valuation'])+' 分。'+'；'.join('超過 '+t['price']['display']+' 元 → '+str(t['scoreAbove'])+' 分' for t in thresholds)+'。門檻以 packet exact 值判斷，這裡只列顯示值。'
add('A1','L7','Brand Spectrum','lupi-gallery.html','spectrum','1 · brand spectrum','股價門檻不能冒充雙極量表','原模板：位置介於兩個合法的相反特質之間',tnote,refusal='資料是股價（元）跨八條評分門檻，不是雙極特質與競品位置。沒有兩個合法端點與競品量表；把門檻壓成 0–1 會改變原編碼。')
add('A2','F11','Tick Gauge','basics-gallery.html','gauge','C7 · tick gauge','股價不是完成目標的百分比','原模板：一刻＝目標完成度 1%',tnote,refusal='資料沒有 100% 完成目標，股價可超過最後門檻，估值分也可為負。把股價／合理價當進度會捏造目標與範圍。')

P=[[d['representative']['name'],d['scores']['total'],float(d['valuation']['upsidePct']['display'])] for d in dirs if d['valuation']['upsidePct'] is not None]
add('B1','F8','Plumb Scatter','basics-gallery.html','plumb','C4 · plumb scatter','緯創總分與估值空間都居前','一點＝一方向 · 橫軸總分（分） · 縱軸估值空間（%）','20 個方向：19 點有估值；低軌衛星／昇達科缺估值空間，留在圖外。總分是研究評分，不等同生意已被證實。深藍標上下極值；正估值實心，負估值空心。',[
 (re.search(r'const P=\[.*?;',orig('basics-gallery.html','plumb','C4 · plumb scatter')[1],re.S)[0],'const P='+js(P)+';'),
 ('mapX=p=>X0+p/100*(X1-X0),mapY=v=>base-(v-20)*2.6','mapX=p=>X0+p/60*(X1-X0),mapY=v=>base-(v+60)/110*216'),
 ("'CHEAP'","'0 分'"),("'PREMIUM'","'60 分'"),
 ("fill:hero?INK:'#55554F'","fill:sat<0?PAPER:(hero?INK:'#55554F'),stroke:INK,'stroke-width':sat<0?1.2:0"),
 ('`${name} — price ${px} · satisfaction ${sat}`','`${name} · ${DATE_LABEL} · 總分 ${px} 分 · 估值空間 ${sat}%`'),
 ('`${name} · ${sat}`','`${name} · ${sat}%`'),("'HAPPIER ↑'","'估值空間 % ↑'"),
 ("'EVERY DOT HANGS A PLUMB LINE · READ X AT THE FLOOR'","'每點一方向 · 垂線讀總分 · 空心表示估值空間為負'"),
 ("  const best=P.reduce", "  [-60,-40,-20,0,20,40].forEach(v=>{el(s,'line',{x1:X0,y1:mapY(v),x2:X1,y2:mapY(v),stroke:GRID,'stroke-width':.6,'stroke-dasharray':v===0?'3 3':'1 5'});txt(s,{x:X0-6,y:mapY(v)+3,'font-size':7,fill:INK,'text-anchor':'end'},v+'%')});\n  const best=P.reduce")])

ranknote='總分已含負估值扣分：南亞 47（估值 −12）、聯茂 39（估值 −8）。點／刻／檔皆代表淨總分，不能把它當未扣分的正項合計。完整方向與六分項見下方資料表。'
asc=list(reversed(top));names=[d['representative']['name'] for d in asc];vals=[d['scores']['total'] for d in asc]
add('C1','L2','Dot Cascade','lupi-gallery.html','cascade','4 · dot cascade on dark','緯創以 54 分領先前八名','一點＝1 分 · 前八名由左至右遞增 · 暗卡越亮越突出',ranknote,[
 (re.search(r'const CAUSE=.*?;',orig('lupi-gallery.html','cascade','4 · dot cascade on dark')[1])[0],'const CAUSE='+js(names)+';'),
 (re.search(r'const COUNT=.*?;',orig('lupi-gallery.html','cascade','4 · dot cascade on dark')[1])[0],'const COUNT='+js(vals)+';'),
 ('34+i*22.2','42+i*44'),('x(15)','x(7)'),('Math.ceil(COUNT[i]/2)','COUNT[i]'),('r:2.2','r:.8'),('k*8.8','k*3.2'),('(n-1)*8.8','(n-1)*3.2'),
 ('`${name} — ${COUNT[i]} incidents`','`${name} · ${DATE_LABEL} · 淨總分 ${COUNT[i]}（含估值扣分）`')])

D=[[d['representative']['name'],d['scores']['total']] for d in top]
add('C2','F5','Tick Rows','basics-gallery.html','tickrows','C1 · tick rows','前三名分別是緯創、南亞、奇鋐','一刻＝1 分 · 每五刻一點 · 由高到低',ranknote,[
 (re.search(r'const D=\[.*?;',orig('basics-gallery.html','tickrows','C1 · tick rows')[1],re.S)[0],'const D='+js(D)+';'),
 ('52+i*44','48+i*44'),('PX=6.9','PX=4.25'),('X0+34*PX','X0+54*PX'),('y:308','y:402'),
 ('`${name} — ${v} releases`','`${name} · ${DATE_LABEL} · 淨總分 ${v}（含估值扣分）`'),("'ONE TICK = ONE RELEASE · DOT MARKS EVERY FIFTH'","'一刻＝1 分 · 每五刻一點 · 淨總分已含估值扣分'")],view='0 0 400 420')
add('C3','F1','Rung Bars','basics-gallery.html','rungs','B1 · rung bars','前八名總分仍有明顯落差','一檔＝1 分 · 每五檔一點 · 各柱從零起算',ranknote,[
 (re.search(r'const D=\[.*?;',orig('basics-gallery.html','rungs','B1 · rung bars')[1],re.S)[0],'const D='+js(D)+';'),
 ('56+i*56','40+i*45'),('step=5.6','step=4.1'),('HW=14','HW=11'),
 ('`${name} — $${v}k MRR`','`${name} · ${DATE_LABEL} · 淨總分 ${v}（含估值扣分）`'),("'ONE RUNG = $1K · DOT MARKS EVERY FIFTH'","'一檔＝1 分 · 每五檔一點 · 各柱從零起算'")])

factors=[['轉',10,None],['缺',0,None],['漲',0,None],['財',10,None],['估值',20,None],['催化',14,None]]
wc=orig('basics-gallery.html','fall','C5 · rung waterfall')[1]
# Generalise the source's financial start/end names to six actual additive components.
a=wc.index('  let run=0;');b=wc.index('  const base=252',a)
clean="  let lv=0;const rows=[];\n  D.forEach(([name,v])=>{rows.push([name,v,Math.min(lv,lv+v),Math.max(lv,lv+v)]);lv+=v});\n"
add('D1','F9','Rung Waterfall','basics-gallery.html','fall','C5 · rung waterfall','緯創的 54 分由四個有效分項累加','一檔＝1 分 · 六分項由左至右累加 · 缺與漲都為 0','轉 10＋缺 0＋漲 0＋財 10＋估值 20＋催化 14＝54。零分保留步驟與連接線，不捏造橫檔。',[
 (re.search(r'const D=\[.*?;',wc,re.S)[0],'const D='+js(factors)+';'),('58+i*72','44+i*62'),('step=5.2','step=3.7'),(wc[a:b],clean),
 ("isTotal=name==='GROSS'||name==='NET'","isTotal=false"),('const lvl=isTotal?v:(neg?lo:hi);','const lvl=neg?lo:hi;'),
 ('`${name} — ${neg?\'−\':\'\'}$${Math.abs(v)}k`','`${name} · ${DATE_LABEL} · ${v} 分 · 累計 ${neg?lo:hi} 分`'),
 ("'SOLID RUNGS ADD · DASHED RUNGS TAKE AWAY · ONE RUNG = $1K'","'一檔＝1 分 · 實檔加分、虛檔扣分 · 最終 54 分'")])

keys=['轉','缺','漲','財','valuation','catalyst'];dims=[['轉',0,20],['缺',0,20],['漲',0,20],['財',0,20],['估值',-20,20],['催化',0,20]]
parallel=[[d['direction'],*[d['scores']['breakdown'][k] for k in keys]] for d in dirs]
pc=orig('lupi-gallery.html','parallel','L20 · parallel coordinates')[1]
add('E1','L20','Parallel Coordinates','lupi-gallery.html','parallel','L20 · parallel coordinates','20 個方向的強項不同，估值還會扣分','一線＝一方向 · 六軸各自標上下限（分） · 深藍＝總分第一的 ODM／伺服器','估值軸 −20 至 20；其餘軸 0 至 20。各軸獨立範圍，線的斜率不能當作加分幅度。空心軸點標負估值；hover／點線看完整六項。',[
 (re.search(r'const DIMS=.*?;',pc)[0],'const DIMS='+js(dims)+';'),
 (re.search(r'const P=\[.*?;',pc,re.S)[0],'const P='+js(parallel)+';'),
 ('AX=[64,156,248,340]','AX=[42,102,162,222,282,342]'),
 ('const score=p=>(p[2]-6)/3.6+(p[3]-55)/40+(p[4]+5)/45;','const score=p=>p.slice(1).reduce((a,b)=>a+b,0);'),
 ('const ys=[mapY(0,p[1]),mapY(1,p[2]),mapY(2,p[3]),mapY(3,p[4])];','const ys=DIMS.map((_,di)=>mapY(di,p[di+1]));'),
 ('k<3','k<DIMS.length-1'),('AX[3]+12','AX[5]-10'),('ys[3]+3','ys[5]-12'),("'font-size':9,'font-weight':800,fill:INK","'font-size':9,'font-weight':800,fill:INK,'text-anchor':'end'"),
 ('`$'+ '${p[1]}' + '`','`'+ '${p[1]}'+'`') if False else ('`${p[0]} — $${p[1]} · CSAT ${p[2]} · ${p[3]}% retained · ${p[4]}% growth`','`${p[0]} · ${DATE_LABEL} · `+DIMS.map(([n],j)=>n+\' \'+p[j+1]).join(\' · \')'),
 ("fill:isHero?INK:'#8F8E88',opacity:isHero?1:.7","fill:p[di+1]<0?PAPER:(isHero?INK:'#8F8E88'),stroke:INK,'stroke-width':p[di+1]<0?1:0,opacity:isHero?1:.7"),
 ("'ONE HAIRLINE = ONE PRODUCT · INK = BEST ACROSS THE BOARD'","'一線一方向 · 深藍＝總分第一 · 六軸保留原始分數'")])

heatnote='等權產業群；上市個股對加權、上櫃個股對櫃買，各用自身市場基準。供應商調整後總報酬差（百分點）。12 群為發布包既選的 20 日前六與後六，並非所有產業。'
add('F1','F10','Dot Heat','basics-gallery.html','dotheat','C6 · dot heat','正負超額報酬不能直接當工單量','原模板：點面積＝非負數量（工單）',heatnote,refusal='36 格超額報酬含負值；原程式用 Math.sqrt(t)，沒有負值符號通道。取絕對值再添空心語法會改動所選核心編碼；本候選不硬套。')
add('F2','L4','Arc Matrix','lupi-gallery.html','arcmatrix','3 · arc bubble matrix','產業報酬不能冒充非負帳戶量','原模板：圓面積＝非負數量（帳戶）',heatnote,refusal='原模板是分類×分類的非負量，圓面積不能為負；資料是有正負的百分點。硬刪負數、移動零點或只取絕對值都會失真；保留候選位置供辨識。')
nc=orig('glance-gallery.html','negbar','mono-fancy2 · 2: diverging bar')[1]
add('F3','G10','Diverging Bar','glance-gallery.html','negbar','mono-fancy2 · 2: diverging bar','20 日電器電纜領先，塑膠相對落後','條長＝20 日超額報酬（百分點） · 零線向右為正、向左為負','本人指定的 Glance 對照；F10／L4 的原量契約不適配帶負號的報酬，G10 本來就支援正負分類。'+heatnote,[
 (re.search(r'const D=\[.*?;',nc,re.S)[0],'const D='+js([[r['name'],r['cells']['20']] for r in heat])+';'),
 ("+' accounts'","+' 個百分點 · '+DATE_LABEL"),('left:96,right:52','left:150,right:58'),
 ("itemStyle:{color:v>0?INK:'#B0AFA9'","itemStyle:{color:v>20?INK:v>0?'#334EAC':'#B0AFA9'"),
 ("position:'outside'","position:'right'"),
 ("eReveal('negbar'","eReveal('negbar'")])

sg=[['優先研究',5,'#081F5C'],['條件追蹤',10,'#334EAC'],['暫不列入',85,'#7096D1']]
hc=orig('lupi-gallery.html','hundredfield','14 · hundred field')[1]
add('G1','L14','Hundred Field','lupi-gallery.html','hundredfield','14 · hundred field','20 個方向中，只有 1 個進優先研究','一點＝1 個百分點（0.2 個方向的占比單位） · 5%／10%／85%','這是百分比單位分解，不是 100 個方向、100 人或 100 筆個體。優先 1、追蹤 2、暫不列入 17；群色沿席位優先序由深至淺。',[
 (re.search(r'const SEG=.*?;',hc)[0],'const SEG='+js(sg)+';'),('const POS=[[132,140],[276,116],[186,252],[322,238]];','const POS=[[82,95],[280,95],[205,220]];'),
 ('[[0,1],[0,2],[1,3],[2,3]]','[[0,1],[0,2],[1,2]]'),
 ('`${name} — one of ${v} in 100`','`${name} · ${DATE_LABEL} · ${v}%（${v/5} 個方向）· 一點＝1 個百分點`'),
 ("'ONE DOT = ONE PERSON · 41 + 35 + 12 + 12 = 100'","'一點＝1 個百分點 · 5%＋10%＋85%＝100%'")])
tc=orig('basics-gallery.html','tickdonut','B4 · tick donut')[1]
add('G2','F4','Tick Donut','basics-gallery.html','tickdonut','B4 · tick donut','85% 的方向暫不列入研究席','一刻＝1 個百分點 · 由十二點鐘順時針讀 5%／10%／85%','100 刻＝20 個方向的 100% 占比；優先 1、追蹤 2、暫不列入 17。深至淺為席位優先序，沒有湊出不存在的個體。',[
 (re.search(r'const D=\[.*?;',tc,re.S)[0],'const D='+js(sg)+';'),
 ('`${name} — ${v}% of traffic`','`${name} · ${DATE_LABEL} · ${v}%（${v/5} 個方向）`'),
 ("'TICKS · ONE = 1%'","'刻 · 一刻＝1 個百分點'"),
 ("'TWELVE O’CLOCK IS ZERO · DOT MARKS EVERY TENTH · READS CLOCKWISE'","'十二點鐘起順時針 · 每十刻一點 · 共 20 個方向'")])

# Preserve template CSS and token body; add only layout and one colour role override.
css=re.search(r'<style>(.*?)</style>',G['lupi-gallery.html'],re.S)[1]
for old,new in colors.items():css=css.replace(old,new)
css+='''
@font-face{font-family:Inter;src:url('../v2-release/full/assets/fonts/InterVariable.woff2') format('woff2');font-weight:100 900;font-display:swap}
:root{--bg:#F7F2EB;--ink:#081F5C;--dark:#081F5C;--muted:rgba(8,31,92,.72);--faint:rgba(8,31,92,.60);--grid:rgba(8,31,92,.16)}
body{padding:40px 28px;font-family:Inter,'Noto Sans CJK TC','Microsoft JhengHei',sans-serif;font-variant-numeric:tabular-nums}
.sheet{max-width:1180px;margin:auto}.topbar{display:flex;justify-content:space-between;gap:20px;border-bottom:1px solid var(--ink);padding-bottom:12px;font-size:11px;font-weight:700;letter-spacing:.12em}
.hero{padding:38px 0 32px;display:grid;grid-template-columns:1fr 320px;gap:40px}.hero h1{font-size:44px;line-height:1.25;letter-spacing:-.02em}.hero .dek{font-size:14px;line-height:1.8;color:var(--muted);margin-top:14px}.rail{display:grid;grid-template-columns:1fr 1fr;gap:20px}.kpi{border-top:1px solid var(--ink);padding-top:10px}.kpi b{font-size:30px;display:block}.kpi span{font-size:12px;color:var(--muted)}
nav{display:flex;flex-wrap:wrap;gap:12px;padding:16px 0;border-top:1px dotted var(--muted)}a{color:var(--ink);text-underline-offset:4px}
.group{padding-top:32px;margin-top:24px;border-top:1px solid var(--ink)}.group>h2{font-size:26px;margin-bottom:8px}.group>p{font-size:13px;line-height:1.8;color:var(--muted);margin-bottom:20px}.grid2{max-width:none;align-items:start;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.card{min-width:0;background:rgba(8,31,92,.045)}.candidate-label{font-size:10px;line-height:1.7;letter-spacing:.02em;margin-bottom:12px;color:var(--muted)}.sub{line-height:1.8}.src{color:var(--muted);line-height:1.7;overflow-wrap:anywhere}.aside{font-size:12px;line-height:1.8;margin-top:16px;color:var(--muted)}
.card.dark{color:#F7F2EB}.card.dark .candidate-label,.card.dark .sub,.card.dark .src,.card.dark .aside{color:#BAD6EB}svg{max-height:none;width:100%;height:auto}svg text{font-family:Inter,'Noto Sans CJK TC',sans-serif}.ch{height:400px}.refusal{padding:24px 0;line-height:1.9}.refusal b{font-size:24px}.refusal p{font-size:14px;margin-top:12px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{padding:10px 12px;border-bottom:1px solid var(--grid);text-align:right;white-space:nowrap}th:first-child,td:first-child{text-align:left}.table-scroll{overflow-x:auto}.foot{margin:30px 0;font-size:12px;line-height:1.9;color:var(--muted)}.live-tip{position:fixed;z-index:10;max-width:320px;background:#081F5C;color:#F7F2EB;padding:12px 16px;border-radius:12px;font-size:12px;line-height:1.8;pointer-events:none;display:none}
@media(max-width:700px){body{padding:22px 12px}.hero{grid-template-columns:1fr;gap:24px}.hero h1{font-size:32px}.topbar{flex-direction:column;gap:6px}.grid2{grid-template-columns:minmax(0,1fr)}.card{padding:22px 16px}.group>h2{font-size:23px}.ch{height:440px}}
'''
sections={'A':('A｜先確認股價门檻的編碼','兩個指定模板的契約不合，保留位置與原始門檻清單。'), 'B':('B｜總分與價格放在一起看','總分高，未必有估值空間；缺值保留為缺值。'), 'C':('C｜前八名，同一份資料三種讀法','請用 C1、C2、C3 選擇排名圖。'), 'D':('D｜54 分是怎麼加出來的','每一檔都能對回 packet 的分項。'), 'E':('E｜把二十個方向的六項分数攤開','六軸保留完整原始分數，不重新評分。'), 'F':('F｜產業相對大盤的表現','固定摘要中的前六與後六；5／20／60 個交易日不是單日漲跌。'), 'G':('G｜二十個研究方向的席位','研究優先序，不是買點、投資比例或勝率。')}
body='''<main class="sheet"><header class="topbar"><span>產業地圖 · 圖表候選稿 / PORCELAIN</span><span>固定資料 '''+label+''' · 私人挑選稿</span></header><section class="hero"><div><h1>先選讀得懂的圖，<br>再決定頁面的樣子。</h1><p class="dek">13 個候選位置，使用同一份已定案的發布資料。<br>以候選代號挑選；研究優先序，不是買點。</p></div><aside class="rail"><div class="kpi"><b>20</b><span>研究方向</span></div><div class="kpi"><b>54</b><span>緯創總分</span></div><div class="kpi"><b>1 / 2 / 17</b><span>優先／追蹤／暫不列入</span></div><div class="kpi"><b>12 × 3</b><span>既選產業群 × 報酬視窗</span></div></aside></section><nav>'''+''.join('<a href="#group-'+k+'">'+k+' '+v[0].split('｜')[1]+'</a>' for k,v in sections.items())+'</nav>'
for k,(title,desc) in sections.items():
 body+='<section class="group" id="group-'+k+'"><h2>'+title.replace('门','門').replace('数','數')+'</h2><p>'+desc+'</p><div class="grid2">'+''.join(card for cid,card in cards if cid[0]==k)+'</div></section>'
body+='<section class="group"><h2>資料對照｜每列可回查 '+label+'</h2><div class="table-scroll"><table><thead><tr><th>日期 · 方向／代表股</th><th>總分</th><th>轉</th><th>缺</th><th>漲</th><th>財</th><th>估值</th><th>催化</th><th>估值空間</th></tr></thead><tbody>'
for d in dirs:
 vals=[d['scores']['total']]+[d['scores']['breakdown'][key] for key in keys]+[(d['valuation']['upsidePct'] or {}).get('display','—')]
 body+='<tr><td>'+label+' · '+html.escape(d['direction'])+'／'+d['representative']['name']+'</td>'+''.join('<td>'+str(v)+'</td>' for v in vals)+'</tr>'
body+='</tbody></table></div><h2 style="margin-top:28px">產業摘要原值（百分點）</h2><div class="table-scroll"><table><thead><tr><th>日期 · 產業群</th><th>5 日</th><th>20 日</th><th>60 日</th></tr></thead><tbody>'
for r in heat:body+='<tr><td>'+label+' · '+r['name']+'</td>'+''.join('<td>'+str(r['cells'][w])+'</td>' for w in ['5','20','60'])+'</tr>'
body+='</tbody></table></div></section><footer class="foot">資料：v2-release/full/packet.json 與同目錄 index.html 的全市場摘要。<br>截至 '+label+'；判斷包 '+packet['judgment']['bundleId']+'。數字沿用既有發布包，本候選稿未另取行情或重新驗證研究判斷。<br>只有 F3 需要模板原 CDN 的 ECharts；這份頁面供本機私人預覽，正式版須自站提供依賴。</footer></main><div class="live-tip" role="status"></div>'
helpers='''
const DATE_LABEL=DATA.dateLabel;
const INK='#081F5C',PAPER='#F7F2EB',MUTED='rgba(8,31,92,.72)',GRID='rgba(8,31,92,.16)';
const {tip,rnd,pol,sect,keep}=MONO;const D2R=Math.PI/180;
const txt=(p,a,s)=>MONO.txt(p,{...a,fill:!p.closest('.dark')&&['#BAD6EB','#7096D1'].includes(a.fill)?'#334EAC':a.fill},s);
const el=(p,t,a)=>{a={...a};if(a['stroke-width'])a['stroke-width']*=1.8;if(a.opacity!==undefined)a.opacity=Math.max(.85,a.opacity);return MONO.el(p,t,a)};
const obsReveal=MONO.obsReveal;
const tipLight={...MONO.tipLight,backgroundColor:INK,textStyle:{...MONO.tipLight.textStyle,color:PAPER}};
const eReveal=(id,opt)=>{if(typeof echarts==='undefined'){document.getElementById(id).textContent='ECharts CDN 載入失敗：此卡尚未渲染';return}if(matchMedia('(prefers-reduced-motion:reduce)').matches)opt.animation=false;MONO.eReveal(id,opt)};
'''
extra='''
// Native SVG title preserves source hover; expose the same actual record in a readable tooltip.
const bubble=document.querySelector('.live-tip');
function showRecord(event){const title=event.target.querySelector?.('title');if(!title)return;bubble.textContent=title.textContent;bubble.style.display='block';bubble.style.left=Math.min(event.clientX+12,Math.max(8,innerWidth-330))+'px';bubble.style.top=Math.min(event.clientY+12,innerHeight-120)+'px'}
document.querySelectorAll('.card svg').forEach(svg=>{svg.addEventListener('pointermove',showRecord);svg.addEventListener('pointerleave',()=>bubble.style.display='none');svg.addEventListener('click',showRecord)});
addEventListener('resize',()=>{document.querySelectorAll('.ch').forEach(n=>{if(typeof echarts!=='undefined')echarts.getInstanceByDom(n)?.resize()})});
'''
(OUT/'index.html').write_text('<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>產業地圖｜圖表候選稿</title><script src="https://cdn.jsdelivr.net/npm/echarts@6/dist/echarts.min.js"></script><style>'+css+'</style></head><body>'+body+'<script>'+ (UP/'mono-tokens.js').read_text().replace('</script', '<\\/script')+'\nconst DATA='+js(data)+';\n'+helpers+'\n'+'\n'.join(blocks)+extra+'</script></body></html>\n')
(OUT/'template-provenance.json').write_text(json.dumps({'commit':COMMIT,'baseCommit':'6121ce1c8dd89ad3445e13da305d06fd48296602','sources':{'packet':hashlib.sha256((BASE/'packet.json').read_bytes()).hexdigest(),'summaryPage':hashlib.sha256((BASE/'index.html').read_bytes()).hexdigest()},'candidates':provenance},ensure_ascii=False,indent=2)+'\n')
# Retain generator as a reviewable offline tool: never execute downloaded upstream scripts.
script=Path(__file__).read_text().replace("UP=ROOT/'lecture/新手投資講座/industry-map/render/vendor/lieflat'","UP=VENDOR_PLACEHOLDER")
# Use byte-identical vendored source via a temporary alias resolution at read time on regeneration.
script=Path(__file__).read_text().replace("ROOT=Path(__file__).resolve().parents[3]","ROOT=Path(__file__).resolve().parents[3]").replace("UP=ROOT/'lecture/新手投資講座/industry-map/render/vendor/lieflat'","UP=ROOT/'lecture/新手投資講座/industry-map/render/vendor/lieflat'")
# The retained generator resolves pre-existing flattened source paths with the upstream manifest.
script=script.replace("src=UP/name if (UP/name).exists() else UP/Path(name).name; dest=VENDOR/name","src=UP/name if (UP/name).exists() else UP/Path(name).name; dest=VENDOR/name").replace("((UP/'templates'/n) if (UP/'templates'/n).exists() else UP/n).read_text()","((UP/'templates'/n) if (UP/'templates'/n).exists() else UP/n).read_text()")
(OUT/'build-candidates.py').write_text(script)
print('Built',len(provenance),'positions;',sum(p['status']=='rendered' for p in provenance),'rendered;',label)
print('HEAT ROWS',len(heat),label)
