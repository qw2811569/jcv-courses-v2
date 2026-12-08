// Read-only local inventory CLI. Never loads credentials or invokes a runner.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rotationImplementation } from './implementation.mjs';
import { canonicalJson, canonicalSha256, sha256 } from './contracts.mjs';
import { need, same } from './state.mjs';

const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const base = 'lecture/新手投資講座/industry-map-rotation';
const digest = paths => paths.sort().map(path => ({ path, sha256: sha256(readFileSync(resolve(repo, path))) }));
export function engineeringManifest(engineeringCommit) {
  need(/^[a-f0-9]{40}$/.test(engineeringCommit), 'ROTATION_MANIFEST_COMMIT', 'full engineering commit required');
  const runtime = rotationImplementation();
  const testPaths = readdirSync(resolve(repo, base, 'test')).filter(n => n.endsWith('.mjs')).map(n => `${base}/test/${n}`);
  testPaths.push(`${base}/test/fixtures/legacy-bytes.json.gz`, `${base}/test/research-intake/receipt.test.mjs`);
  const attachments = ['docs/specs/imap/2026-11-18-rotation-u8-handoff.md',
    'docs/specs/imap/2026-11-18-rotation-u8-shadow.md',
    'docs/specs/imap/2026-11-18-q7b-r9-signing-draft.md',
    'docs/specs/imap/2026-11-17-rotation-engineering-plan.md',
    'docs/specs/2026-10-08-industry-map-autoupdate.md',
    'docs/specs/imap/proposals/2026-11-rotation-partial-publish/README.md'];
  for (const dir of ['rotation', 'render']) for (const name of readdirSync(resolve(repo, base, dir)))
    if (name.endsWith('.md')) attachments.push(`${base}/${dir}/${name}`);
  return { ...runtime, engineeringCommit, activationApproved: false, acceptanceFiles: digest(testPaths),
    attachments: digest(attachments), closureKeyFormat: 'path-SHA256(UTF8(path)) => SHA256(file bytes)' };
}
export function verifyEngineeringManifest(manifest) {
  const actual = engineeringManifest(manifest.engineeringCommit);
  need(same(manifest, actual), 'ROTATION_MANIFEST_DRIFT', 'engineering or acceptance bytes differ');
  return { status: 'MATCH', runtimeFiles: actual.files.length, acceptanceFiles: actual.acceptanceFiles.length,
    attachments: actual.attachments.length, manifestSha256: canonicalSha256(actual), closureSha256: actual.closureSha256 };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, arg] = process.argv.slice(2);
  if (mode === '--commit') process.stdout.write(canonicalJson(engineeringManifest(arg)));
  else if (mode === '--verify') console.log(JSON.stringify(verifyEngineeringManifest(JSON.parse(readFileSync(arg)))));
  else throw Error('usage: engineering-manifest.mjs --commit <40 hex> | --verify <manifest.json>');
}
