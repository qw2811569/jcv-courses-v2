import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const dir=path.dirname(fileURLToPath(import.meta.url));
const source=path.join(dir,'..','分享教材','classroom-929-route.html');
const target=path.join(dir,'deck.html');
let html=fs.readFileSync(source,'utf8');
const marker="document.getElementById('page-number').textContent=(current+1)+' / '+slides.length;";
for(const required of ['<head>','</body>','class="slide-controls"',marker,'show(0,false);})();</script>']){
  if(!html.includes(required))throw Error(`簡報接點已變動：${required}`);
}
function replaceOnce(before,after){
  const parts=html.split(before);
  if(parts.length!==2)throw Error(`簡報接點數量不符：${before}`);
  html=parts.join(after);
}
replaceOnce('<head>','<head><base href="/invest-class/materials/">');
replaceOnce(marker,`${marker}window.dispatchEvent(new CustomEvent('presenter-slide',{detail:{slide:current+1}}));`);
replaceOnce('show(0,false);})();</script>','window.presenterShow=show;show(0,false);})();</script>');
const client=fs.readFileSync(path.join(dir,'deck-client.js'),'utf8');
replaceOnce('</body>',`<script type="module">${client}</script></body>`);
fs.writeFileSync(target,html);
console.log(`講者簡報：${target}`);
