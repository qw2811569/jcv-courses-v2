#!/usr/bin/env node
// Reuse the accepted matrix policy before serial browser-bearing verification phases.
import { readFile, statfs } from 'node:fs/promises';
import { availableParallelism, loadavg } from 'node:os';
import { abortControl, resourceAdmission } from './e2e/workers.mjs';
async function sample() {
 const match=(await readFile('/proc/meminfo','utf8')).match(/^MemAvailable:\s+(\d+) kB$/m);
 if(!match)throw Error('MEMORY_SAMPLE_INVALID');const now=new Date();
 return {availableBytes:Number(match[1])*1024,load:loadavg()[0],cpuCount:availableParallelism(),clockUTC:now.toISOString()+'('+new Intl.DateTimeFormat('en',{weekday:'short',timeZone:'UTC'}).format(now)+')'};
}
try {
 const disk=await statfs('/');if(disk.bavail*disk.bsize<20*1024**3)throw Error('DISK_BELOW_20G');
 const admitted=await resourceAdmission(abortControl(),sample,1,{onWait:s=>console.log('RESOURCE_WAIT '+JSON.stringify(s))});
 console.log('PASS_RESOURCE_ADMISSION '+JSON.stringify(admitted));
} catch(e){console.error(e.message);process.exitCode=2;}
