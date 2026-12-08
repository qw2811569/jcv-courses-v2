import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import crypto from 'node:crypto';import {pathToFileURL} from 'node:url';
const source='docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r94-operating-inputs';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'r94-negative-'));fs.cpSync(source,temp,{recursive:true});
const read=n=>JSON.parse(fs.readFileSync(path.join(temp,n)));const write=(n,v)=>fs.writeFileSync(path.join(temp,n),JSON.stringify(v));const hash=n=>crypto.createHash('sha256').update(fs.readFileSync(path.join(temp,n))).digest('hex');
const {renderOperatingComparison}=await import(pathToFileURL(path.join(temp,'coverage-view.mjs')));
renderOperatingComparison();let a=read('coverage-approval.json');a.status='PENDING';write('coverage-approval.json',a);
try{renderOperatingComparison();throw Error('bad status allowed')}catch(e){if(e.message!=='R94 approval missing')throw e;}
a.status='APPROVED_FOR_OBSERVER_OPERATING_COMPARISON';write('coverage-approval.json',a);
let d=read('8046/inputs.json');d.periods['2026Q2'].nonoperating=-1;write('8046/inputs.json',d);
try{renderOperatingComparison();throw Error('drift allowed')}catch(e){if(!e.message.startsWith('R94 reviewed file changed:'))throw e;}
const q=d.periods['2026Q2'];q.pretax=q.operating_profit-1;q.net_income=q.pretax-q.tax;write('8046/inputs.json',d);
let v=read('verification.json');v.files['8046/inputs.json']=hash('8046/inputs.json');write('verification.json',v);
a.files['8046/inputs.json']=hash('8046/inputs.json');a.files['verification.json']=hash('verification.json');write('coverage-approval.json',a);
try{renderOperatingComparison();throw Error('negative chart allowed')}catch(e){if(!e.message.startsWith('R94 stacked chart requires positive'))throw e;}
fs.rmSync(temp,{recursive:true});console.log('PASS: pending approval, changed input and negative stacked component all rejected in isolated copies');
