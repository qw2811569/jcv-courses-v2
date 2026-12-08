import test from 'node:test';
import assert from 'node:assert/strict';
import {replayMutation} from './replay-mutation.mjs';
test('failed replay input still disconnects its observer without reading a successful redraw',async()=>{
 let calls=0,read=false,clean=false;const chart={evaluate:async fn=>{calls++;if(String(fn).includes('takeRecords'))read=true;if(String(fn).includes('?.delete'))clean=true;}};
 await assert.rejects(replayMutation(chart,async()=>{throw Error('input unavailable');}),/input unavailable/);assert.equal(calls,2);assert.equal(read,false);assert.equal(clean,true);
});
test('failed replay mutation readback still disconnects the observer',async()=>{
 let clean=false;const chart={evaluate:async fn=>{if(String(fn).includes('takeRecords'))throw Error('readback unavailable');if(String(fn).includes('?.delete'))clean=true;}};
 await assert.rejects(replayMutation(chart,async()=>{}),/readback unavailable/);assert.equal(clean,true);
});
test('replay cleanup failure cannot be reported as successful redraw',async()=>{
 const chart={evaluate:async fn=>{if(String(fn).includes('?.delete'))throw Error('cleanup unavailable');return true;}};
 await assert.rejects(replayMutation(chart,async()=>{}),/cleanup unavailable/);
});
