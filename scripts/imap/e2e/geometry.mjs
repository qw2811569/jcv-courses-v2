// Runs in the browser. Measure painted text after font readiness and animation completion.
export function geometry() {
  const round=n=>Math.round(n*100)/100;
  const rect=n=>{const r=n.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
  const visible=n=>{const r=rect(n),s=getComputedStyle(n);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&Number(s.opacity)>0;};
  const text=n=>[...n.childNodes].filter(c=>c.nodeType===Node.TEXT_NODE).map(c=>c.textContent).join('');
  const out=[];
  for(const id of ['A3','B1','C1','D1','E1','F3','G2']) {
    const card=document.getElementById(id),svg=card?.querySelector('svg');
    const texts=[...(svg?.querySelectorAll('text')??[])].filter(n=>n.textContent.trim()&&visible(n));
    const small=texts.flatMap(n=>{const m=n.getScreenCTM(),px=m?parseFloat(getComputedStyle(n).fontSize)*Math.hypot(m.c,m.d):0;return !Number.isFinite(px)||px<10-1e-6?[{text:text(n),px:round(px)}]:[];});
    const overlap=[];
    for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++) {
      const a=rect(texts[i]),b=rect(texts[j]),w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
      if(w>1&&h>1)overlap.push({a:text(texts[i]),b:text(texts[j]),width:round(w),height:round(h)});
    }
    const cr=card?rect(card):null,escaped=[];
    for(const n of svg?.querySelectorAll('text,path,circle,line,rect,polygon,polyline,ellipse')??[]) {
      if(n.closest('defs')||!visible(n)||!cr)continue;
      const r=rect(n);
      if(r.left<cr.left-1||r.right>cr.right+1||r.top<cr.top-1||r.bottom>cr.bottom+1)escaped.push({tag:n.tagName,text:n.textContent.slice(0,80)});
    }
    const sr=svg?rect(svg):null;
    out.push({id,content:!!svg&&!!svg.querySelector('path,circle,line,rect'),fallback:(card?.textContent.includes('未採用估值，無門檻價')||id==='F3'&&card?.textContent.includes('本版沒有可用產業群資料'))??false,
      errors:card?.querySelectorAll('.chart-error[role=alert]').length??0,textCount:texts.length,small,overlap,escaped,
      width:sr?round(sr.width):0,height:sr?round(sr.height):0,ratio:sr?round(sr.height/sr.width):0});
  }
  return {overflow:document.documentElement.scrollWidth>innerWidth+1,charts:out};
}
