import {settle} from './checks.mjs';
import {boundedTask} from './workers.mjs';
export async function nearPointClick(page,node,expected) {
 let cancelled=false,installed=false,failure;const check=()=>{if(cancelled)throw Error('near-point click cancelled');};
 try{return await boundedTask(async()=>{
  await node.evaluate(n=>n.scrollIntoView({block:'center'}));check();await settle(page);check();
  installed=true;const point=await node.evaluate(n=>{
   const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,target=document.elementFromPoint(x,y)?.closest('[data-point-names]');
   if(!(x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&target?.closest('#B1')))throw Error('near-point center is not a visible plot hit');
   const readout=document.getElementById('B1-readout'),state={trusted:false,written:false};
   const observer=new MutationObserver(records=>{if(state.trusted&&records.length)state.written=true;}),listener=e=>{observer.takeRecords();state.written=false;state.trusted=e.isTrusted&&!!e.target.closest('[data-point-names]')?.closest('#B1');};
   observer.observe(readout,{childList:true,characterData:true,subtree:true});state.listener=listener;state.observer=observer;globalThis.__imapNearInput=state;document.addEventListener('click',listener,{once:true,capture:true});return {x,y};
  });check();const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);check();
  if(touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);check();
  const result=await page.evaluate(()=>({trusted:globalThis.__imapNearInput?.trusted===true,written:globalThis.__imapNearInput?.written===true,actual:document.getElementById('B1-readout').textContent}));check();
  return {...result,pass:result.trusted&&result.written&&expected.every(text=>result.actual.includes(text))};
 },3000,'near-point input and readout');}
 catch(error){cancelled=true;failure=error;throw error;}
 finally{
  // Cleanup has its own short bound; it does not cancel already-dispatched browser commands.
  try{if(installed)await boundedTask(()=>page.evaluate(()=>{const state=globalThis.__imapNearInput;if(state){document.removeEventListener('click',state.listener,true);state.observer.disconnect();}delete globalThis.__imapNearInput;}),500,'near-point listener cleanup');}catch(cleanup){if(failure)throw Error(failure.message+'; cleanup: '+cleanup.message,{cause:new AggregateError([failure,cleanup])});throw cleanup;}
 }
}
