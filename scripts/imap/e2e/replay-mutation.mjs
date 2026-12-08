import {boundedTask} from './workers.mjs';
export async function replayMutation(chart,click) {
 let installed=false,failure;
 try{
  installed=true;await chart.evaluate(n=>{
   window.__imapReplayBefore??=new WeakMap();window.__imapReplayBefore.get(n)?.disconnect();
   const records=[],observer=new MutationObserver(xs=>records.push(...xs));observer.records=records;
   observer.observe(n,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class']});window.__imapReplayBefore.set(n,observer);
  });
  await click();
  return await chart.evaluate(n=>{const observer=window.__imapReplayBefore.get(n);return observer.records.length+observer.takeRecords().length>0;});
 }catch(error){failure=error;throw error;}finally{
  try{if(installed)await boundedTask(()=>chart.evaluate(n=>{const observer=window.__imapReplayBefore?.get(n);observer?.disconnect();window.__imapReplayBefore?.delete(n);}),500,'replay observer cleanup');}catch(cleanup){if(failure)throw Error(failure.message+'; cleanup: '+cleanup.message,{cause:new AggregateError([failure,cleanup])});throw cleanup;}
 }
}
