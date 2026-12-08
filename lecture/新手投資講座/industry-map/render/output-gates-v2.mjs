import { scanPublicBytes } from './output-gates.mjs';
import { requireGate } from '../lib/core-data.mjs';
export const PAGE_V2_FILES = ['index.html', 'packet.json', 'release.json', 'data/stocks.json', 'status.json', 'assets/fonts/InterVariable.woff2', 'assets/fonts/OFL.txt'];
export const PAGE_V2_RELEASE_FILES = PAGE_V2_FILES.filter(name => name !== 'status.json');
export function scanPageV2Bytes(files, options = {}) {
  const gates = scanPublicBytes(files, { ...options, allowedFiles: options.allowedFiles ?? PAGE_V2_FILES });
  const html = String(files['index.html']);
  requireGate(!/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|@import\b)/i.test(html), 'G-REND-03', 'external asset dependency');
  requireGate(/connect-src 'self'/.test(html), 'G-REND-03', 'missing same-origin CSP');
  for (const match of html.matchAll(/(?:url\(\s*["']?([^\s"')]+)|<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)=["']([^"']+))/gi)) {
    const path = match[1] ?? match[2];
    requireGate(Object.hasOwn(files, path), 'G-REND-03', 'asset outside served manifest');
  }
  requireGate(Buffer.from(files['assets/fonts/InterVariable.woff2']).subarray(0, 4).toString() === 'wOF2' && String(files['assets/fonts/OFL.txt']).includes('SIL OPEN FONT LICENSE Version 1.1'), 'G-PROV-01', 'font/license invalid');
  return gates;
}
