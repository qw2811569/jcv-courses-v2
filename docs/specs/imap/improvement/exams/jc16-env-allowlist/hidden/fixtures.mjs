// Standalone local bytes for the gate exam. No renderer, npm package or browser.
import {createHash} from 'node:crypto';
export const names=['full','early-snapshot','zero-priority','multiple-priority','tie','signed-top','all-negative','cross-zero','all-zero','null-value','long-name','heat-0','heat-1','heat-5','heat-8','heat-11','early-previous-day','early-mismatch'];
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function loadFixture(name) {
 if(!names.includes(name))throw Error('Unknown exam fixture');
 const files={
  'index.html':Buffer.from('<!doctype html><style>@font-face{font-family:Fixture;src:url(assets/fonts/InterVariable.woff2)}</style><p>'+name+'</p>'),
  'packet.json':Buffer.from('{"fixture":true}'),
  'release.json':Buffer.from('{"releaseId":"exam"}'),
  'status.json':Buffer.from('{"activeReleaseId":"exam"}'),
  'data/stocks.json':Buffer.from('{"stocks":[]}'),
  'assets/fonts/InterVariable.woff2':Buffer.from('synthetic-font-bytes'),
  'assets/fonts/OFL.txt':Buffer.from('exam fixture'),
 };
 return {name,files};
}
