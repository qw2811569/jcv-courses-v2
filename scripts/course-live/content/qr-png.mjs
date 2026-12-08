#!/usr/bin/env node
// JC-120 受管 QR 產生器：只由 builder.py 在 sandbox 內呼叫，把課程 QR 圖換成新站核准網址。
// 用 repo 既有的 qr-encode.cjs（public domain，見 stock-game-929/v2-mode/QR-LICENSE.md）；輸出 8-bit 灰階 PNG。
//   node qr-png.mjs <sandbox 課程目錄> <mapping.json>   mapping：{"<課程相對 png 路徑>":"https://…"}
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {createRequire} from 'node:module';

const [course, mappingFile] = process.argv.slice(2);
if (!course || !mappingFile) { console.error('usage: qr-png.mjs <course> <mapping.json>'); process.exit(64); }
const encoder = createRequire(import.meta.url)(path.join(course, 'stock-game-929/v2-mode/qr-encode.cjs')).default;
const QUIET = 4;
const SCALE = 10;

function matrix(text) {
  if (!/^https:\/\/[\x21-\x7e]+$/.test(text)) throw Error('QR text must be an ASCII https URL');
  const node = encoder.measure({qr: text, eccLevel: 'M', padding: 0});
  const unit = node._canvas[1]?.w;
  if (!unit) throw Error('QR encoder returned no modules');
  const n = node._width / unit;
  const m = Array.from({length: n}, () => Array(n).fill(false));
  for (const r of node._canvas.slice(1)) m[r.y / unit][r.x / unit] = true;
  return m;
}
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0); out.write(type, 4, 'ascii'); data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function png(text) {
  const m = matrix(text);
  const width = (m.length + QUIET * 2) * SCALE;
  const raw = Buffer.alloc((width + 1) * width, 0xff);
  for (let y = 0; y < width; y++) {
    raw[y * (width + 1)] = 0;
    const my = Math.floor(y / SCALE) - QUIET;
    for (let x = 0; x < width; x++) {
      const mx = Math.floor(x / SCALE) - QUIET;
      if (my >= 0 && mx >= 0 && my < m.length && mx < m.length && m[my][mx]) raw[y * (width + 1) + 1 + x] = 0;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(width, 4); header[8] = 8; header[9] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw, {level: 9})), chunk('IEND', Buffer.alloc(0))]);
}
const mapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
for (const [rel, url] of Object.entries(mapping)) {
  const target = path.resolve(course, rel);
  if (!target.startsWith(path.resolve(course) + path.sep)) throw Error('QR target escapes course');
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.writeFileSync(target, png(url));
}
console.log(JSON.stringify({ok: true, qr: Object.keys(mapping).length}));
