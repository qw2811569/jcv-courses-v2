import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { parse } from 'parse5';
import { gzipSync, gunzipSync } from 'node:zlib';
import { validatePacket } from '../lib/packet-validation.mjs';
import { requireGate } from '../lib/core-data.mjs';
const allowed = ['index.html', 'data/stocks.json', 'packet.json', 'release.json'];
const forbidden = /(?:\/home\/|\/Users\/|\/etc\/|lecture\/|research\/|archive\/|legacy-929|課堂主稿\.json|notes-private|HOST_TOKEN|PRESENTER_INVITE|FINMIND_TOKEN|奎叔完整備課|私人備課|\.env(?:\.local)?)/i;
export function scanPublicBytes(files, { canaries = [], privateNames = [], allowedFiles = allowed } = {}) {
  requireGate(Object.keys(files).sort().join('|') === [...allowedFiles].sort().join('|'), 'G-PROV-01', 'unexpected served files');
  for (const bytes of Object.values(files)) {
    const raw = Buffer.from(bytes); const decoded = raw[0] === 31 && raw[1] === 139 ? gunzipSync(raw) : raw;
    const text = decoded.toString('utf8');
    const normalized = text.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replaceAll('\\/', '/');
    requireGate(!forbidden.test(normalized) && privateNames.every(n => !n || !normalized.includes(n)) && canaries.every(c => !c || (!text.includes(c) && !text.includes(JSON.stringify(c).slice(1, -1)) && !normalized.includes(c))), 'G-REND-02', 'private bytes detected');
  }
  requireGate(Buffer.byteLength(files['index.html']) <= 400000 && gzipSync(files['data/stocks.json']).length <= 600000, 'G-REND-04', 'payload exceeds size budget');
  const packet = JSON.parse(String(files['packet.json'])); validatePacket(packet);
  const secretParam = /(^|[_.-])(token|access_?token|api_?key|key|secret|sig|signature|auth|session|password|pwd)($|[_.-])/i;
  const checkUrl = url => {
    let parsed; try { parsed = new URL(url); } catch { requireGate(false, 'G-REND-03', 'invalid public URL'); }
    requireGate(parsed.protocol === 'https:' && !parsed.username && !parsed.password && [...parsed.searchParams.keys()].every(k => !secretParam.test(k)), 'G-REND-03', 'unsafe external link');
  };
  for (const row of packet.directions) for (const source of row.sources) checkUrl(source.url);
  const errors = []; const tree = parse(String(files['index.html']), { onParseError: e => errors.push(e) });
  const walk = node => {
    for (const attr of node.attrs ?? []) if (['href', 'src', 'action'].includes(attr.name)) {
      // Candidate has no external assets. Only parsed https external links.
      requireGate(!attr.value.startsWith('//') && !/^(javascript|data):/i.test(attr.value), 'G-REND-03', 'unsafe link');
      if (/^[a-z][a-z0-9+.-]*:/i.test(attr.value)) checkUrl(attr.value);
    }
    for (const child of node.childNodes ?? []) walk(child);
  }; walk(tree);
  requireGate(errors.length === 0, 'G-REND-01', 'HTML parse error');
  return ['G-REND-02', 'G-REND-03', 'G-REND-04', 'G-PROV-01'];
}
export async function browserGate(files) {
  const server = createServer((req, res) => {
    const key = req.url === '/' ? 'index.html' : req.url.slice(1);
    const bytes = files[key]; res.writeHead(bytes ? 200 : 404, { 'Content-Type': key.endsWith('.html') ? 'text/html; charset=utf-8' : key.endsWith('.woff2') ? 'font/woff2' : key.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/json' }); res.end(bytes ?? '{}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
    const page = await browser.newPage(); const errors = []; page.on('pageerror', error => errors.push(error));
    for (const width of [1280, 390, 375]) {
      await page.setViewportSize({ width, height: 900 }); await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' });
      requireGate(errors.length === 0 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'G-REND-01', 'JS error or horizontal overflow');
    }
    return ['G-REND-01'];
  } finally { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
