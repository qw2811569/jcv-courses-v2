#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { PAGE_V2_FILES, scanPageV2Bytes } from './output-gates-v2.mjs';
const root = resolve(process.argv[2] ?? 'migration/industry-map/page-v2-preview');
const files = Object.fromEntries(await Promise.all(PAGE_V2_FILES.map(async name => [name, await readFile(join(root, name))])));
scanPageV2Bytes(files);
const server = createServer((req, res) => {
  const key = req.url === '/' ? 'index.html' : req.url.slice(1);
  const bytes = Object.hasOwn(files, key) ? files[key] : null;
  res.writeHead(bytes ? 200 : 404, { 'Content-Type': key.endsWith('.html') ? 'text/html; charset=utf-8' : key.endsWith('.woff2') ? 'font/woff2' : 'application/json', 'Cache-Control': 'no-store' });
  res.end(bytes ?? '{}');
});
server.listen(0, '127.0.0.1', () => console.log(`Preview: http://127.0.0.1:${server.address().port}/`));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
