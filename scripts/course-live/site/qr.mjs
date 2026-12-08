// 以 repo 既有的 qr-encode.cjs（public domain，見 v2-mode/QR-LICENSE.md）產生 QR；不另引入套件。
import {createRequire} from 'node:module';
import path from 'node:path';
import zlib from 'node:zlib';
import {CODE_ROOT, COURSE_DIR} from './config.mjs';

const require = createRequire(import.meta.url);
const encoder = require(path.join(CODE_ROOT, COURSE_DIR, 'stock-game-929/v2-mode/qr-encode.cjs')).default;
const QUIET = 4;

export function qrMatrix(text, eccLevel = 'M') {
  if (typeof text !== 'string' || !/^https:\/\/[\x21-\x7e]+$/.test(text)) throw Error('QR text must be an ASCII https URL');
  const node = encoder.measure({qr: text, eccLevel, padding: 0});
  const unit = node._canvas[1]?.w;
  if (!unit) throw Error('QR encoder returned no modules');
  const n = node._width / unit;
  const matrix = Array.from({length: n}, () => Array(n).fill(false));
  for (const rect of node._canvas.slice(1)) matrix[rect.y / unit][rect.x / unit] = true;
  return matrix;
}

export function qrSvg(text, {label = '掃描開啟課程頁'} = {}) {
  const matrix = qrMatrix(text);
  const size = matrix.length + QUIET * 2;
  let d = '';
  matrix.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + QUIET},${y + QUIET}h1v1h-1z`; }));
  const safe = String(label).replace(/[<>&"]/g, '');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="${safe}"><rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="${d}"/></svg>`);
}

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0); out.write(type, 4, 'ascii'); data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

export function qrPng(text, scale = 10) {
  const matrix = qrMatrix(text);
  const modules = matrix.length + QUIET * 2, width = modules * scale;
  const raw = Buffer.alloc((width + 1) * width, 0xff);
  for (let y = 0; y < width; y++) {
    raw[y * (width + 1)] = 0; // filter: none
    const my = Math.floor(y / scale) - QUIET;
    for (let x = 0; x < width; x++) {
      const mx = Math.floor(x / scale) - QUIET;
      if (my >= 0 && mx >= 0 && my < matrix.length && mx < matrix.length && matrix[my][mx]) raw[y * (width + 1) + 1 + x] = 0;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(width, 4); header[8] = 8; header[9] = 0; // 8-bit grayscale
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw, {level: 9})), chunk('IEND', Buffer.alloc(0))]);
}
