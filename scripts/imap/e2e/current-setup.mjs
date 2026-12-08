import { request } from 'playwright';
import { auditClock } from './security.mjs';
import { clockLabel } from './metadata.mjs';

export function validateCurrentSetup(status,clock) {
 let deadline;
 try{deadline=auditClock({explicit:status?.nextExpectedAt??''});}catch{throw Error('INVALID_SETUP: invalid nextExpectedAt');}
 if(!Number.isFinite(+clock)||!(+clock<+deadline))throw Error('INVALID_SETUP: audit clock must precede nextExpectedAt');
 return {status:'CURRENT_SETUP_READY',activeReleaseId:status.activeReleaseId,scope:status.scope,auditClock:clockLabel(clock),nextExpectedAt:clockLabel(deadline)};
}

export async function checkCurrentSetup(url,credentials,clock) {
 let context;
 try{
  context=await request.newContext({ignoreHTTPSErrors:new URL(url).protocol==='https:',httpCredentials:credentials?{...credentials,origin:new URL(url).origin}:undefined,timeout:15000});
  const response=await context.get(new URL('status.json',url).href,{maxRedirects:0,headers:{'Cache-Control':'no-cache'}});
  if(response.status()!==200)throw Error('status readback failed');
  return validateCurrentSetup(await response.json(),clock);
 }catch(error){
  if(error.message.startsWith('INVALID_SETUP:'))throw error;
  throw Error('INVALID_SETUP: current status readback unavailable');
 }finally{await context?.dispose();}
}
