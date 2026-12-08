#!/usr/bin/env node
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { canonicalJson, sha256, requireGate } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { PAGE_V2_RELEASE_FILES } from '../../lecture/新手投資講座/industry-map/render/output-gates-v2.mjs';
import { verifyPageV2Preview } from '../../lecture/新手投資講座/industry-map/render/verify-page-v2-preview.mjs';
const out = resolve(process.argv[2] ?? 'migration/industry-map/v2-release');
const dry = JSON.parse(await readFile(join(out,'dry-run-receipt.json')));
for (const [label, release] of [['early',dry.early],['full',dry.confirmedFull]]) {
  const target = join(out,label); await mkdir(target,{recursive:true});
  const manifest = JSON.parse(await readFile(join(dry.root,'sequence/manifests',release.releaseId+'.json')));
  for (const name of PAGE_V2_RELEASE_FILES) {
    const bytes=await readFile(join(release.path,name));requireGate(sha256(bytes)===manifest.files[name].sha256,'G-PUB-01','actual release bytes changed');
    await mkdir(dirname(join(target,name)),{recursive:true});await copyFile(join(release.path,name),join(target,name));
  }
  await writeFile(join(target,'status.json'),canonicalJson(release.status));
  const receipt=await verifyPageV2Preview(target);
  await writeFile(join(target,'actual-release-receipt.json'),canonicalJson({sourceRelease:release.path,releaseId:release.releaseId,scope:release.scope,files:manifest.files,statusSha256:sha256(canonicalJson(release.status)),browser:receipt.status,htmlSha256:receipt.htmlSha256}));
  console.log(canonicalJson({label,releaseId:release.releaseId,status:receipt.status,htmlBytes:receipt.htmlBytes,stocksGzipBytes:receipt.stocksGzipBytes}));
}
