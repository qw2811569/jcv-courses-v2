import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});const p=await b.newPage({viewport:{width:1280,height:720}});await p.goto(pathToFileURL(path.resolve('docs/self-media/lecture/新手投資講座/分享教材/classroom.html')).href);
for(const n of [3,5,7,8,12,22,23,33,35,44]){await p.evaluate(n=>{document.querySelectorAll('[data-slide]').forEach((s,i)=>{s.hidden=i!==n-1;s.inert=i!==n-1})},n);await p.screenshot({path:'.tmp/course-r69-phone/page-'+n+'.png'});}await b.close();
