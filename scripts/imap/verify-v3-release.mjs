import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { canonicalJson, sha256, requireGate } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { PAGE_V2_RELEASE_FILES } from '../../lecture/新手投資講座/industry-map/render/output-gates-v2.mjs';
import { verifyPageV3Preview } from '../../lecture/新手投資講座/industry-map/render/verify-page-v3-preview.mjs';
const out = resolve(process.argv[2] ?? 'migration/industry-map/page-v3-preview');
const dry = JSON.parse(await readFile(join(out, 'dry-run-receipt.json')));
for (const [label, release] of [['early', dry.early], ['full', dry.confirmedFull]]) {
  const target = join(out, label); await mkdir(target, { recursive: true });
  const manifest = JSON.parse(await readFile(join(dry.root, 'sequence/manifests', release.releaseId + '.json')));
  for (const name of PAGE_V2_RELEASE_FILES) {
    const bytes = await readFile(join(release.path, name)); requireGate(sha256(bytes) === manifest.files[name].sha256, 'G-PUB-01', 'actual release bytes changed');
    await mkdir(dirname(join(target, name)), { recursive: true }); await copyFile(join(release.path, name), join(target, name));
  }
  await writeFile(join(target, 'status.json'), canonicalJson(release.status));
  const receipt = await verifyPageV3Preview(target);
  await writeFile(join(target, 'actual-release-receipt.json'), canonicalJson({ sourceRelease: release.path, releaseId: release.releaseId, scope: release.scope, files: manifest.files, browser: receipt.status, htmlSha256: receipt.htmlSha256 }));
  console.log(canonicalJson({ label, releaseId: release.releaseId, htmlBytes: receipt.htmlBytes, status: receipt.status }));
}
const full = join(out, 'full'); const html = await readFile(join(full, 'index.html'), 'utf8'); const font = await readFile(join(full, 'assets/fonts/InterVariable.woff2'));
// Fixed normal status is a private preview snapshot only. Keep the full release client unchanged.
const status = canonicalJson({ status: 'normal', activeReleaseId: dry.confirmedFull.releaseId, nextExpectedAt: '2099-01-01T00:00:00Z', reasonCode: 'OK' });
let standalone = html.replace('font-src \'self\'', 'font-src \'self\' data:').replace('assets/fonts/InterVariable.woff2', 'data:font/woff2;base64,' + font.toString('base64'));
standalone = standalone.replace('<script>const CONFIG=', `<script>const PREVIEW_STATUS=${status};const releaseFetch=window.fetch.bind(window);window.fetch=(url,opts)=>String(url).endsWith('status.json')?Promise.resolve(new Response(JSON.stringify(PREVIEW_STATUS),{status:200,headers:{'Content-Type':'application/json'}})):releaseFetch(url,opts);</script><script>const CONFIG=`);
await writeFile(join(out, 'standalone.html'), standalone);
await writeFile(join(out, 'standalone-receipt.json'), canonicalJson({ fullHtmlSha256: sha256(html), standaloneSha256: sha256(standalone), standaloneBytes: Buffer.byteLength(standalone), changes: ['font data URI and font-src data:', 'fixed normal status embedded; public release unaffected'], status: 'PRIVATE_PREVIEW_ONLY_NOT_DEPLOYABLE' }));
