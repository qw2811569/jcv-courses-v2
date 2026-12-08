import {settle} from './checks.mjs';
import {boundedTask} from './workers.mjs';
export class CaptureError extends Error { constructor(cause){super('CAPTURE_TOOL_FAILED: '+cause.message,{cause});this.name='CaptureError';} }
export async function probeSuite(run,onFailure){try{return await run();}catch(error){if(error instanceof CaptureError)throw error;return await onFailure(error);}}
export async function capture(page,{path,selector,scrollSelector,top=false}) {
 const began=performance.now(),remaining=()=>Math.max(1,Math.floor(20000-(performance.now()-began)));
 try {return await boundedTask(async()=>{
 const locator=(selector??scrollSelector)?page.locator(selector??scrollSelector):null;
 if(locator)await locator.evaluate(n=>n.scrollIntoView({block:'center'}));
 if(top)await page.evaluate(()=>scrollTo(0,0));
 await settle(page,{timeoutMs:remaining(),paint:true});
 const fonts=await page.evaluate(()=>({status:document.fonts.status,inter:[...document.fonts].filter(f=>f.family.includes('Inter')).map(f=>f.status)}));
 if(fonts.status!=='loaded'||!fonts.inter.length||fonts.inter.some(s=>s!=='loaded'))throw Error('CAPTURE_FONT_NOT_LOADED');
 const options={path,animations:'allow',timeout:remaining()};
 await (selector?locator.screenshot(options):page.screenshot(options));
 return fonts;
 },20000,'capture synchronization and screenshot');}catch(error){throw new CaptureError(error);}
}
