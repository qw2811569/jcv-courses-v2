
(function (global) {
  'use strict';


  const INK   = '#1C1C1A';   // 墨：主数据、标题、强调
  const PAPER = '#F0EFEB';   // 纸：页面底色 = 浅卡底色（卡片无边框，靠留白分卡）
  const MUTED = '#8F8E88';   // 次级文字、副标题
  const FAINT = '#C6C5BF';   // 来源行、辅助刻度
  const GRID  = '#DEDDD6';   // 网格线、发丝线

  const L   = ['#1C1C1A', '#4A4944', '#6A6963', '#8F8E88', '#B0AFA9', '#C6C5BF', '#D8D7D1'];

  const LAD = ['#1C1C1A', '#4A4944', '#8F8E88', '#B0AFA9', '#D8D7D1'];

  const DARK = {
    bg: '#1C1C1A',
    ink: '#F0EFEB',          // 暗卡上的主数据色
    muted: '#8F8E88',
    faint: '#55554F',        // 暗卡来源行
    grid: '#2E2D29',         // 暗卡网格 / 发丝线
    gridSoft: '#2A2925',
    ladder: ['#F0EFEB', '#DCDAD2', '#C9C7BD', '#B3B0A4', '#8F8E88', '#6A6963', '#4A4944'],
  };


  const FONT = {
    family: 'Inter',

    link: '',
    title:    { size: 16.5, weight: 700, spacing: '-.02em' },  // 卡内 h2
    titleBig: { size: 19,   weight: 700, spacing: '-.02em' },  // 独立大图 h2
    sub:      { size: 11.5, weight: 400 },                     // 副标题（图例说明写在这里）
    src:      { size: 9.5,  weight: 500, spacing: '.08em' },   // 来源行，全大写
    value:    { weight: 800 },                                 // 图内数值一律 800
    axis:     { size: 9.5,  weight: 600 },                     // 轴标签

    minHalf: 6.5, minWide: 5.5,
  };


  const SHAPE = {
    cardRadius: 24,          // 卡片圆角
    cardPad: '28px 28px 20px',
    barRadius: 99,           // 柱端胶囊圆角（竖柱只圆上端，横柱只圆外端）
    tooltipRadius: 12,
  };


  const MOTION = {
    enter: 900,              // 常规入场 ms
    enterSlow: 1200,         // 大元素 / 关系图
    easing: 'quarticOut',
    staggerDot: 12,          // 点阵逐个延迟 ms（8–15 区间）
    staggerBar: 100,         // 条形逐根延迟 ms（80–130 区间）

    css: `
  .pop{transform-box:fill-box;transform-origin:center;animation:pop .5s cubic-bezier(.2,.7,.3,1.3) both}
  @keyframes pop{from{transform:scale(0)}to{transform:none}}
  .fade{animation:fade .9s ease both}
  @keyframes fade{from{opacity:0}}
  .draw{stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1s cubic-bezier(.4,0,.2,1) both}
  @keyframes draw{to{stroke-dashoffset:0}}
  @media (prefers-reduced-motion:reduce){
    .pop,.fade{animation:none}
    .draw{animation:none;stroke-dasharray:none;stroke-dashoffset:0}
  }`,
  };


  const tipLight = { backgroundColor: INK, borderWidth: 0, padding: [10, 14],
    textStyle: { color: PAPER, fontFamily: 'Inter', fontSize: 12 } };
  const tipDark  = { backgroundColor: PAPER, borderWidth: 0, padding: [10, 14],
    textStyle: { color: INK, fontFamily: 'Inter', fontSize: 12 } };


  const rnd = (i, k) => Math.abs(((i * 73856093) ^ (k * 19349663)) % 1000) / 1000;


  const D2R = Math.PI / 180;
  const pol = (cx, cy, r, deg) => [cx + r * Math.cos(deg * D2R), cy + r * Math.sin(deg * D2R)];

  const sect = (cx, cy, r0, r1, a0, a1) => {
    const big = a1 - a0 > 180 ? 1 : 0;
    const [xa, ya] = pol(cx, cy, r1, a0), [xb, yb] = pol(cx, cy, r1, a1);
    const [xc, yc] = pol(cx, cy, r0, a1), [xd, yd] = pol(cx, cy, r0, a0);
    return `M${xa} ${ya} A${r1} ${r1} 0 ${big} 1 ${xb} ${yb} L${xc} ${yc} A${r0} ${r0} 0 ${big} 0 ${xd} ${yd} Z`;
  };

  const blob = (x, y, r, seed) => {
    const n = Math.max(14, Math.round(r * 1.6)), pts = [];
    for (let t = 0; t < n; t++) {
      const a = t / n * Math.PI * 2;
      const w = 1 + .055 * Math.sin(a * 2 + seed * 7) + .04 * Math.sin(a * 3 + seed * 13)
              + (rnd(seed + t, 3) - .5) * .03;
      pts.push([x + Math.cos(a) * r * w, y + Math.sin(a) * r * w]);
    }
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let t = 0; t < n; t++) {
      const p = pts[t], q = pts[(t + 1) % n];
      d += ` Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${((p[0]+q[0])/2).toFixed(1)} ${((p[1]+q[1])/2).toFixed(1)}`;
    }
    return d + ' Z';
  };


  const NS = 'http://www.w3.org/2000/svg';
  const el  = (p, t, a) => { const n = document.createElementNS(NS, t);
    for (const k in a) n.setAttribute(k, a[k]); p.appendChild(n); return n; };
  const txt = (p, a, s) => { const n = el(p, 'text', a); n.textContent = s; return n; };
  const tip = (n, s) => { const t = document.createElementNS(NS, 'title');
    t.textContent = s; n.appendChild(t); };


  const timers = {};
  const keep = (id, t) => { (timers[id] = timers[id] || []).push(t); };
  const obsReveal = (id, fn) => {
    const n = document.getElementById(id);
    const go = () => {
      (timers[id] || []).forEach(clearInterval); timers[id] = [];
      if (n.tagName === 'svg' || n.tagName === 'SVG') n.innerHTML = '';
      fn(n);
    };
    const io = new IntersectionObserver(es => {
      if (es[0].isIntersecting) { go(); io.disconnect(); }
    }, { threshold: .3 });
    io.observe(n);
    n.style.cursor = 'pointer';
    n.addEventListener('click', go);
  };

  const eReveal = (id, opt) => obsReveal(id, elDom => {
    const g = echarts.getInstanceByDom(elDom) || echarts.init(elDom);
    g.clear(); g.setOption(opt);
  });


  const CARD_CSS = `
  :root{--bg:${PAPER};--dark:${DARK.bg};--ink:${INK};--muted:${MUTED};--faint:${FAINT};--grid:${GRID}}
  *{margin:0;padding:0;box-sizing:border-box}
  body{background:var(--bg);font-family:'Inter',sans-serif;color:var(--ink);padding:40px;-webkit-font-smoothing:antialiased}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:22px;max-width:1400px;margin:0 auto}
  .card{background:var(--bg);border-radius:${SHAPE.cardRadius}px;padding:${SHAPE.cardPad}}
  .card.dark{background:var(--dark);color:${PAPER}}
  .card.dark .sub{color:${MUTED}}
  .card.dark .src{color:${DARK.faint}}
  .card.wide{grid-column:1/-1}
  h2{font-weight:${FONT.title.weight};font-size:${FONT.title.size}px;letter-spacing:${FONT.title.spacing};margin-bottom:3px}
  .sub{font-size:${FONT.sub.size}px;color:var(--muted);margin-bottom:14px}
  .src{font-size:${FONT.src.size}px;color:var(--faint);margin-top:10px;letter-spacing:${FONT.src.spacing};font-weight:${FONT.src.weight}}
  .ch{height:320px}
  svg text{font-family:'Inter',sans-serif}` + MOTION.css;

  global.MONO = { INK, PAPER, MUTED, FAINT, GRID, L, LAD, DARK,
    FONT, SHAPE, MOTION, tipLight, tipDark,
    rnd, pol, sect, blob, el, txt, tip, obsReveal, eReveal, keep, CARD_CSS };
})(typeof window !== 'undefined' ? window : globalThis);

const INK='#081F5C',PAPER='#F7F2EB',MUTED='rgba(8,31,92,.72)',GRID='rgba(8,31,92,.16)';
const {tip,rnd,pol,sect,keep}=MONO;const D2R=Math.PI/180;
// Font sizes are SVG units; compensate using the actual screen transform.
const fitText=n=>{const m=n.getScreenCTM();if(!m)return;const scale=Math.hypot(m.c,m.d);if(!scale)return;const base=Number(n.dataset.baseFontSize);n.style.fontSize=Math.max(base,(n.closest('#G2')?11.1:10.1)/scale)+'px';};
const txt=(p,a,s)=>{const n=MONO.txt(p,{...a,'font-size':Math.max(10,a['font-size']||10),fill:!p.closest('.dark')&&['#BAD6EB','#7096D1'].includes(a.fill)?'#334EAC':a.fill},s);n.dataset.baseFontSize=n.getAttribute('font-size');fitText(n);return n;};
const el=(p,t,a)=>{a={...a};if(a['stroke-width'])a['stroke-width']*=1.8;if(a.opacity!==undefined&&!p.closest('#E1'))a.opacity=Math.max(.85,a.opacity);return MONO.el(p,t,a)};
const failed=n=>{const holder=n?.closest('.chart-body');if(holder)holder.innerHTML='<p class="chart-error" role="alert">圖表無法顯示，數字請見本圖文字表</p>';};
let pinned=null;
const replays=new Map();
const obsReveal=(id,fn)=>{
 const n=document.getElementById(id);if(!n)return;
 const go=()=>{try{(MONO.timers?.[id]||[]).forEach(clearInterval);if(n.tagName.toLowerCase()==='svg')n.replaceChildren();fn(n);}catch{failed(n);}};
 replays.set(id,go);
 const button=document.querySelector('[data-chart="'+id+'"]');button?.addEventListener('click',go);
 try{if(typeof IntersectionObserver==='function'){const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){go();io.disconnect();}},{threshold:.3});io.observe(n);}else go();}catch{go();}
};
const shortName=(name,n=3)=>[...name].length>n?[...name].slice(0,n).join('')+'…':name;
const pick=(n,id,text)=>{n.setAttribute('role','button');n.setAttribute('tabindex','0');n.setAttribute('aria-label',text);tip(n,text);const show=()=>{document.getElementById(id+'-readout').textContent=text;};n.addEventListener('click',show);n.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}});};
const tipLight={...MONO.tipLight,backgroundColor:INK,textStyle:{...MONO.tipLight.textStyle,color:PAPER}};



(()=>{try{
const P=DATA.scatter;
obsReveal('B1-chart',s=>{
  const X0=48,X1=368,base=258,mapX=p=>X0+(p-DATA.scoreMin)/(DATA.scoreMax-DATA.scoreMin)*(X1-X0),mapY=v=>base-(v-DATA.upsideMin)/(DATA.upsideMax-DATA.upsideMin)*216;

  for(let g=0;g<=20;g++){
    const x=X0+g/20*(X1-X0);
    el(s,'line',{x1:x,y1:base,x2:x,y2:base-(g%5===0?7:4),stroke:'rgba(8,31,92,.24)','stroke-width':.6,
      class:'fade',style:`animation-delay:${g*.01}s`});
  }
  el(s,'line',{x1:X0-6,y1:base,x2:X1+6,y2:base,stroke:GRID,'stroke-width':.8,class:'fade'});
  txt(s,{x:X0,y:base+16,'font-size':7,'font-weight':600,fill:'#7096D1',class:'fade'},DATA.scoreMin+' 分');
  txt(s,{x:X1,y:base+16,'font-size':7,'font-weight':600,fill:'#7096D1','text-anchor':'end',
    class:'fade'},DATA.scoreMax+' 分');
  DATA.upsideTicks.forEach(v=>{el(s,'line',{x1:X0,y1:mapY(v),x2:X1,y2:mapY(v),stroke:GRID,'stroke-width':.6,'stroke-dasharray':v===0?'3 3':'1 5'});txt(s,{x:X0-6,y:mapY(v)+3,'font-size':7,fill:INK,'text-anchor':'end'},v+'%')});
  [[mapX(50),42,mapX(50),base],[X0,mapY(10),X1,mapY(10)]].forEach(([x1,y1,x2,y2])=>el(s,'line',{x1,y1,x2,y2,stroke:INK,'stroke-width':1,'stroke-dasharray':'3 4'}));
  txt(s,{x:mapX(50)+7,y:mapY(DATA.upsideMax)-10,'font-size':11,fill:INK},'優先區');
  if(!P.length){txt(s,{x:200,y:150,'font-size':14,fill:INK,'text-anchor':'middle'},'本版沒有可用估值空間');return;}
  const best=P.reduce((a,b)=>b[2]>a[2]?b:a),worst=P.reduce((a,b)=>b[2]<a[2]?b:a);
  const scale=Math.hypot(s.getScreenCTM().c,s.getScreenCTM().d),hitRadius=Math.max(14,12.5/scale);
  const point=g=>new DOMPoint(mapX(g.total),mapY(g.upside)).matrixTransform(s.getScreenCTM());
  const readGroup=g=>{const a=point(g),near=DATA.scatterGroups.filter(h=>{const b=point(h);return Math.hypot(a.x-b.x,a.y-b.y)<2;});return near.length>1?near.map(h=>h.names.join('、')+`（總分 ${h.total} 分，估值空間 ${h.upside}%）`).join('；')+` · ${DATE_LABEL}`:g.names.join('、')+` · ${DATE_LABEL} · 總分 ${g.total} 分 · 估值空間 ${g.upside}%`;};
  DATA.scatterGroups.forEach(({names,total:px,upside:sat,key},i)=>{
    const x=mapX(px),y=mapY(sat),hero=key!==null;
    el(s,'line',{x1:x,y1:base,x2:x,y2:y,stroke:'#BAD6EB','stroke-width':.55,opacity:.6,class:'fade'});
    const dot=el(s,'circle',{cx:x,cy:y,r:hero?Math.max(9,8/scale):2.6,fill:sat<0?PAPER:(hero?INK:'#334EAC'),stroke:INK,'stroke-width':sat<0?1.2:0,class:'pop'});
    const readout=readGroup(DATA.scatterGroups[i]);
    tip(dot,readout);
    if(hero){const label=txt(s,{x,y,'font-size':10,'font-weight':700,'text-anchor':'middle','dominant-baseline':'central',fill:sat<0?INK:PAPER},key);label.dataset.scatterKey=String(key);}
    const hit=el(s,'circle',{cx:x,cy:y,r:hitRadius,fill:'transparent','data-point-names':JSON.stringify(names)});pick(hit,'B1',readout);
  });
  s.onclick=e=>{if(!e.detail)return;const m=s.getScreenCTM().inverse(),q=new DOMPoint(e.clientX,e.clientY).matrixTransform(m);const groups=DATA.scatterGroups.map(g=>({...g,distance:Math.hypot(q.x-mapX(g.total),q.y-mapY(g.upside))})).sort((a,b)=>a.distance-b.distance);const g=groups[0];if(g?.distance<=hitRadius)document.getElementById('B1-readout').textContent=readGroup(g);};
  document.querySelectorAll('#B1 [data-scatter-name]').forEach(button=>{button.onclick=()=>{const group=DATA.scatterGroups.find(g=>g.names.includes(button.dataset.scatterName));document.getElementById('B1-readout').textContent=button.dataset.scatterName+` · ${DATE_LABEL} · 總分 ${group.total} 分 · 估值空間 ${group.upside}%`;};});
});
}catch{failed(document.getElementById('B1-chart'));}
})();

(()=>{try{
const CAUSE=DATA.top.map(r=>r.name);
const COUNT=DATA.top.map(r=>r.total);
obsReveal('C1-chart',s=>{
  const x=i=>32+i*336/Math.max(1,COUNT.length-1),base=235;
  const lo=Math.min(0,...COUNT),hi=Math.max(1,...COUNT),unit=190/(hi-lo);
  const yOf=v=>235-(v-lo)*unit;
  el(s,'line',{x1:20,y1:yOf(0),x2:380,y2:yOf(0),stroke:'#BAD6EB','stroke-width':1,'stroke-dasharray':'2 4',class:'fade'});
  CAUSE.forEach((name,i)=>{
    const n=COUNT[i],bx=x(i);
    for(let k=1;k<=Math.abs(n);k++)el(s,'circle',{cx:bx,cy:yOf(Math.sign(n)*k),r:k===Math.abs(n)?3:1,fill:n<0?'none':PAPER,stroke:PAPER,'stroke-width':n<0?.65:0,class:'pop',style:`animation-delay:${i*.05+k*.015}s`});
    if(n===0)el(s,'line',{x1:bx-5,y1:yOf(0),x2:bx+5,y2:yOf(0),stroke:PAPER,'stroke-width':1.4,class:'fade','data-zero':'true'});
    const minHit=Math.max(40,25/Math.hypot(s.getScreenCTM().c,s.getScreenCTM().d));
    const hit=el(s,'rect',{x:bx-minHit/2,y:Math.min(yOf(0),yOf(n))-minHit/2,width:minHit,height:Math.max(minHit,Math.abs(yOf(n)-yOf(0))+minHit),fill:'transparent'});
    pick(hit,'C1',`${name} · ${DATE_LABEL} · 淨總分 ${n}（含估值扣分）`);
    txt(s,{x:bx,y:yOf(n)+(n<0?20:-12),'font-size':10,'font-weight':700,fill:PAPER,'text-anchor':'middle',class:'fade'},n);
    const label=txt(s,{x:bx,y:290+(i%2)*42,'font-size':11,fill:'#BAD6EB','text-anchor':'middle',class:'fade'},Array.from(name).reduce((n,c)=>n+(/[^\x00-\x7f]/.test(c)?1:.5),0)<=4?name:shortName(name,3));
    label.dataset.pointName=name;tip(label,`${name} · ${DATE_LABEL} · 淨總分 ${n}（含估值扣分）`);
  });
});
}catch{failed(document.getElementById('C1-chart'));}
})();



(()=>{try{
const D=DATA.waterfall;
obsReveal('D1-chart',s=>{
  const x0=i=>35+i*55,HW=11;
  let lv=0;const rows=[];
  D.forEach(([name,v])=>{rows.push([name,v,Math.min(lv,lv+v),Math.max(lv,lv+v),lv+v]);lv+=v});
  rows.push(['總分',lv,Math.min(0,lv),Math.max(0,lv),lv]);
  const lo=Math.min(0,...DATA.waterfallLevels),hi=Math.max(1,...DATA.waterfallLevels),step=185/(hi-lo),yOf=k=>245-(k-lo)*step;
  rows.forEach(([name,v,from,to,cumulative],i)=>{
    const x=x0(i),neg=v<0;
    for(let k=0;k<Math.abs(to-from);k++){
      const y=yOf(from+k),w=HW-1.2+rnd(k+1,i+2)*2.4;
      el(s,'line',{x1:x-w,y1:y,x2:x+w,y2:y,stroke:neg?'#7096D1':INK,'stroke-width':1,'stroke-dasharray':neg?'2.5 2.5':'none',class:'fade',style:`animation-delay:${i*.12+k*.014}s`});
    }
    if(v===0)el(s,'line',{x1:x-5,y1:yOf(from),x2:x+5,y2:yOf(from),stroke:INK,'stroke-width':1,'data-zero-step':i});
    if(i<5)el(s,'line',{x1:x+HW+2,y1:yOf(cumulative),x2:x0(i+1)-HW-2,y2:yOf(cumulative),stroke:'#7096D1','stroke-width':.7,'stroke-dasharray':'2 3',class:'fade'});
    const value=txt(s,{x,y:v<0?yOf(from)+15:yOf(to)-14,'font-size':10,'font-weight':800,fill:INK,'text-anchor':'middle',class:'fade'},v);
    const box=value.getBBox(),zero=yOf(0);if(box.y<zero+2&&box.y+box.height>zero-2)value.setAttribute('y',Number(value.getAttribute('y'))-(box.height+8));
    txt(s,{x,y:290+(i%2)*22,'font-size':10,fill:MUTED,'text-anchor':'middle',class:'fade'},name);
    const minHit=Math.max(40,25/Math.hypot(s.getScreenCTM().c,s.getScreenCTM().d));
    const hit=el(s,'rect',{x:x-minHit/2,y:yOf(to)-minHit/2,width:minHit,height:Math.max(minHit,yOf(from)-yOf(to)+minHit),fill:'transparent','data-total':i===6});
    pick(hit,'D1',`${name} · ${DATE_LABEL} · ${v} 分 · 累計 ${cumulative} 分`);
  });
  el(s,'line',{x1:20,y1:yOf(0),x2:380,y2:yOf(0),stroke:GRID,'stroke-width':.8,class:'fade','pointer-events':'none'});
});
}catch{failed(document.getElementById('D1-chart'));}
})();




(()=>{try{
const DIMS=[["轉",0,20],["缺",0,20],["漲",0,20],["財",0,20],["估值",-20,20],["催化",0,20]];
const P=DATA.parallel;
obsReveal('E1-chart',s=>{
  const AX=[35,101,167,233,299,365],TOP=65,BOT=164;
  const mapY=(di,v)=>{const [,lo,hi]=DIMS[di];return BOT-(v-lo)/(hi-lo)*(BOT-TOP)};

  const score=p=>p.slice(1).reduce((a,b)=>a+b,0);
  const maxScore=Math.max(...P.map(score));const firstCount=P.filter(p=>score(p)===maxScore).length;
  DIMS.forEach(([name,lo,hi],di)=>{
    el(s,'line',{x1:AX[di],y1:TOP-8,x2:AX[di],y2:BOT+8,stroke:'#BAD6EB','stroke-width':1,
      class:'fade',style:`animation-delay:${di*.06}s`});
    [[TOP-8],[BOT+8]].forEach(([yy])=>
      el(s,'line',{x1:AX[di]-4,y1:yy,x2:AX[di]+4,y2:yy,stroke:'#BAD6EB','stroke-width':1,
        class:'fade',style:`animation-delay:${di*.06}s`}));
    txt(s,{x:AX[di],y:TOP-40,'font-size':7,'font-weight':800,fill:'#334EAC','text-anchor':'middle',
      'letter-spacing':'.08em',class:'fade',style:`animation-delay:${di*.06}s`},name);
    txt(s,{x:AX[di],y:TOP-13,'text-anchor':'middle','font-size':6.5,'font-weight':600,fill:'#7096D1',
      class:'fade',style:`animation-delay:${.1+di*.06}s`},hi);
    txt(s,{x:AX[di],y:BOT+19,'text-anchor':'middle','font-size':6.5,'font-weight':600,fill:'#7096D1',
      class:'fade',style:`animation-delay:${.1+di*.06}s`},lo);
  });
  [...P.filter(p=>score(p)!==maxScore),...P.filter(p=>score(p)===maxScore)].forEach((p,i)=>{
    const isHero=score(p)===maxScore;
    const ys=DIMS.map((_,di)=>mapY(di,p[di+1]));
    let d=`M${AX[0]} ${ys[0].toFixed(1)}`;
    for(let k=0;k<DIMS.length-1;k++){
      const mx=(AX[k]+AX[k+1])/2;
      d+=` C${mx} ${ys[k].toFixed(1)} ${mx} ${ys[k+1].toFixed(1)} ${AX[k+1]} ${ys[k+1].toFixed(1)}`;
    }
    const group=el(s,'g',{'data-direction':p[0],'data-hero':isHero});
    const ln=el(group,'path',{d,fill:'none',
      stroke:isHero?INK:'#7096D1','stroke-width':isHero?2:.65,
      opacity:isHero?1:.25,pathLength:1,
      class:'draw',style:`animation-delay:${.2+i*.05}s;animation-duration:.8s`});
    ln.dataset.direction=p[0];ln.dataset.hero=String(isHero);
    tip(ln,`${p[0]} · ${DATE_LABEL} · `+DIMS.map(([n],j)=>n+' '+p[j+1]).join(' · '));
    ys.forEach((y,di)=>el(group,'circle',{cx:AX[di],cy:y,r:isHero?3:1.4,
      fill:p[di+1]<0?PAPER:(isHero?INK:'#7096D1'),stroke:INK,'stroke-width':p[di+1]<0?1:0,opacity:isHero?1:.7,
      class:'pop',style:`animation-delay:${.3+i*.05+di*.04}s`}));
    const label=txt(group,{x:200,y:214,'font-size':11,fill:INK,'text-anchor':'middle',visibility:'hidden'},shortName(p[0],14));
    label.dataset.directionLabel='true';
    const hit=el(group,'path',{d,fill:'none',stroke:'transparent','stroke-width':12,'stroke-linejoin':'round','stroke-linecap':'round','stroke-miterlimit':1,tabindex:0,role:'button','aria-label':p[0]+(isHero?(firstCount>1?' · 並列第一':' · 第一'):'')});
    hit.classList.add('direction-hit');
    hit.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectDirection(p[0]);}});

  });
  txt(s,{x:200,y:302,'font-size':7,'font-weight':600,fill:'#BAD6EB','text-anchor':'middle',
    'letter-spacing':'.12em',class:'fade',style:'animation-delay:1.2s'},
    '');
  focusDirection(pinned);
});
}catch{failed(document.getElementById('E1-chart'));}
})();



(()=>{try{
const D=DATA.seats;
obsReveal('G2-chart',s=>{
  const cx=200,cy=148,R0=64;
  let k0=0;
  D.forEach(([name,v,shade],si)=>{
    for(let k=0;k<v;k++){
      const idx=k0+k,a=idx*360/DATA.count-90;
      const len=10+rnd(idx+1,si+2)*6;
      const [x1,y1]=pol(cx,cy,R0,a),[x2,y2]=pol(cx,cy,R0+len,a);
      el(s,'line',{'data-tick':idx,x1,y1,x2,y2,stroke:shade,'stroke-width':2,
        class:'fade',style:`animation-delay:${idx*.012}s`});
      if(idx%5===0){
        const [dx,dy]=pol(cx,cy,R0-5,a);
        el(s,'circle',{cx:dx,cy:dy,r:.8,fill:'#7096D1',
          class:'fade',style:`animation-delay:${idx*.012}s`});
      }
    }

    const lab=txt(s,{x:200,y:248+si*32,'font-size':11,fill:INK,'text-anchor':'middle',class:'fade'},`${name} · ${v}`);
    el(s,'line',{x1:112,y1:244+si*32,x2:126,y2:244+si*32,stroke:shade,'stroke-width':2,'data-swatch':true});
    tip(lab,`${name} · ${DATE_LABEL} · ${v} 個方向`);
    k0+=v;
  });
  txt(s,{x:cx,y:cy-2,'font-size':18,'font-weight':800,fill:INK,'text-anchor':'middle',
    class:'fade',style:'animation-delay:.9s'},DATA.count+' 個方向');

});
}catch{failed(document.getElementById('G2-chart'));}
})();

obsReveal('F3-chart',n=>{n.classList.add('revealed');const svg=n.querySelector('svg');if(!svg){if(!DATA.heat.length)return;throw Error();}svg.querySelectorAll('[style]').forEach(p=>{const animation=p.style.animation;if(!animation)return;p.style.animation='none';void p.getBoundingClientRect();p.style.animation=animation;});svg.querySelectorAll('[ecmeta_data_index]').forEach(p=>{const row=DATA.heat[Number(p.getAttribute('ecmeta_data_index'))];if(row&&!p.querySelector('title'))tip(p,row[0]+' · '+row[1]+' 個百分點 · '+displayDate(CONFIG.tradeDate));});});
function focusDirection(name) {
 const svg=document.getElementById('E1-chart');if(!svg)return;
 const max=Math.max(...DATA.parallel.map(p=>p.slice(1).reduce((a,b)=>a+b,0)));
 svg.querySelectorAll('g[data-direction]').forEach(g=>{
  const chosen=g.dataset.direction===name,hero=g.dataset.hero==='true';
  g.style.opacity=!name?(hero?'1':'.25'):(chosen?'1':'.08');
  const line=g.querySelector('path[data-direction]');line.style.opacity='1';line.style.strokeWidth=chosen?'3':'';
  const label=g.querySelector('[data-direction-label]');label.setAttribute('visibility',chosen?'visible':'hidden');
 });
 const row=DATA.parallel.find(p=>p[0]===name);
 document.getElementById('parallel-readout').textContent=row?row.map((v,i)=>i?DATA.factorNames[i-1]+' '+v+' 分':v).join(' · '):'點選線或用下拉選單，看單一方向的六項分數。'+(DATA.parallel.filter(p=>p.slice(1).reduce((a,b)=>a+b,0)===max).length>1?' 深藍為並列第一。':'');
}
function selectDirection(name){pinned=name;document.getElementById('parallel-picker').value=name;focusDirection(name);}
try{
 const svg=document.getElementById('E1-chart');
 svg.addEventListener('click',e=>{const g=e.target.closest('g[data-direction]');if(g)selectDirection(g.dataset.direction);});
 document.getElementById('parallel-picker').addEventListener('change',e=>{pinned=e.target.value||null;focusDirection(pinned);});
}catch{failed(document.getElementById('E1-chart'));}
function fitChartText(){document.querySelectorAll('#A3 svg text,.chart-card svg text').forEach(n=>{try{if(!n.dataset.baseFontSize)n.dataset.baseFontSize=parseFloat(getComputedStyle(n).fontSize);fitText(n);}catch{}});}
try{if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(fitChartText);document.querySelectorAll('#A3 svg,.chart-card svg').forEach(s=>ro.observe(s));}}catch{}
try{document.fonts?.ready?.then(fitChartText).catch(()=>{});}catch{}
fitChartText();
addEventListener('beforeprint',()=>{replays.forEach(go=>go());fitChartText();document.querySelectorAll('#F3-chart').forEach(n=>n.classList.add('revealed'));});
const a3=document.getElementById('A3');const a3Markup=a3?.innerHTML;
const replayA3=()=>{if(!a3)return;try{a3.innerHTML=a3Markup;a3.dataset.replays=String(Number(a3.dataset.replays||0)+1);a3.querySelectorAll('svg line,svg rect,svg circle,svg text').forEach((n,i)=>{n.classList.add('fade');n.style.animationDelay=Math.min(i*.02,.6)+'s';});fitChartText();}catch{const table=document.getElementById('A3-text');if(table)table.classList.add('text-visible');}};
replays.set('A3',replayA3);document.querySelector('[data-chart="A3"]')?.addEventListener('click',replayA3);
