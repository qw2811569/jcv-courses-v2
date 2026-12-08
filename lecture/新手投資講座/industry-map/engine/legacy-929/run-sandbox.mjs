#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { verifyRestore } from '../../archive/verify-restore.mjs';

const imapRoot = fileURLToPath(new URL('../../', import.meta.url));
const prefix = 'docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide';
export const EXPECTED_PAGE_SHA256 = '7a6950e37cee2118c77f1b1c2a72bbbb017c35f7ecf2b48fad8c6f3c823ee16c';
export const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

export function canonicalJson(value) {
  function sorted(item) {
    if (Array.isArray(item)) return item.map(sorted);
    if (item !== null && typeof item === 'object') {
      return Object.fromEntries(Object.keys(item).sort().map(key => [key, sorted(item[key])]));
    }
    return item;
  }
  return JSON.stringify(sorted(value), null, 2) + '\n';
}

// Copies are intentional: realpath() in the Python verifier and import.meta.url
// must see the historical layout, and any legacy writes must stay disposable.
export function runSandbox() {
  const start = performance.now();
  const archive = path.join(imapRoot, 'archive/legacy-929');
  const research = path.join(imapRoot, 'research/legacy-929');
  verifyRestore(archive);
  verifyRestore(research, 'MANIFEST.json');
  const archiveManifest = JSON.parse(fs.readFileSync(path.join(archive, 'RESTORE-MANIFEST.json'), 'utf8'));
  const researchManifest = JSON.parse(fs.readFileSync(path.join(research, 'MANIFEST.json'), 'utf8'));
  // mkdtemp is Node's mktemp -d equivalent; no shell or historical source root.
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'imap-legacy-929-'));
  try {
    const repo = path.join(sandbox, 'repo');
    const market = path.join(repo, prefix);
    function copy(root, entry) {
      const bytes = fs.readFileSync(path.join(root, entry.path));
      if (bytes.length !== entry.bytes || sha256(bytes) !== entry.sha256) throw Error(`Changed input: ${entry.path}`);
      const relative = entry.path.startsWith('_external/')
        ? 'docs/self-media/' + entry.path.slice('_external/'.length)
        : prefix + '/' + entry.path;
      const target = path.join(repo, relative);
      if (fs.existsSync(target) && !fs.readFileSync(target).equals(bytes)) throw Error(`Archive/research conflict: ${entry.path}`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
    }
    for (const entry of archiveManifest.files) copy(archive, entry);
    for (const entry of researchManifest.files) copy(research, entry);
    // The verifier locates its repository by this marker. No main-tree rules
    // or files are needed; the two external inputs are mapped above.
    fs.writeFileSync(path.join(repo, 'CLAUDE.md'), '# Disposable historical layout\n');
    const output = path.join(repo, 'docs/self-media/lecture/新手投資講座/分享教材/market-observer-929.html');
    fs.mkdirSync(path.dirname(output), { recursive: true });
    const engine = pathToFileURL(path.join(market, 'pipeline/score-engine.mjs')).href;
    const wrapper = path.join(sandbox, 'capture-score.mjs');
    const register = path.join(sandbox, 'capture-register.mjs');
    const callsPath = path.join(sandbox, 'score-calls.json');
    // Only ESM resolution is redirected. Both the old builder and engine on
    // disk stay byte-identical, including the source Python checks inspect.
    fs.writeFileSync(wrapper, `import fs from 'node:fs';
import { scoreDirections as original } from ${JSON.stringify(engine + '?uncaptured')};
export * from ${JSON.stringify(engine + '?uncaptured')};
const calls = [];
export function scoreDirections(...args) {
  const input = structuredClone(args[0]);
  const output = original(...args);
  const stack = new Error().stack.split('\\n').slice(2).map(line => line.replaceAll(${JSON.stringify(sandbox)}, '@sandbox'));
  calls.push({index: calls.length + 1, input, output: structuredClone(output), stack});
  return output;
}
process.on('exit', () => fs.writeFileSync(${JSON.stringify(callsPath)}, JSON.stringify(calls)));
`);
    fs.writeFileSync(register, `import { registerHooks } from 'node:module';
registerHooks({resolve(specifier, context, nextResolve) {
  const result = nextResolve(specifier, context);
  return result.url === ${JSON.stringify(engine)} ? {...result, url: ${JSON.stringify(pathToFileURL(wrapper).href)}} : result;
}});
`);
    const childStart = performance.now();
    const result = spawnSync(process.execPath, ['--import', register, path.join(market, 'pipeline/build-observer-929.mjs')], {
      cwd: repo, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024,
      env: { PATH: process.env.PATH, HOME: sandbox, TZ: 'Asia/Taipei', PYTHONDONTWRITEBYTECODE: '1' },
    });
    const buildSeconds = (performance.now() - childStart) / 1000;
    if (result.error || result.status !== 0) throw Error(`Legacy build failed (${result.status}): ${result.error?.message || result.stderr || result.stdout}`);
    const bytes = fs.readFileSync(output);
    const calls = JSON.parse(fs.readFileSync(callsPath, 'utf8'));
    // Bind the page oracle to the actual call site, never assume "last call":
    // the next call scores the old classroom version for the delta cards.
    const pageCalls = calls.filter(call => call.stack.some(line => /pipeline\/build-observer-929\.mjs:78:/.test(line)));
    if (pageCalls.length !== 1) throw Error(`Expected one page score call at frozen builder line 78, got ${pageCalls.length}`);
    return { bytes, sha256: sha256(bytes), calls, pageCallIndex: pageCalls[0].index,
      assembledInput: pageCalls[0].input, scored: pageCalls[0].output,
      buildSeconds, totalSeconds: (performance.now() - start) / 1000,
      stdout: result.stdout, stderr: result.stderr };
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = runSandbox();
  console.log(canonicalJson({ sha256: result.sha256, bytes: result.bytes.length,
    buildSeconds: result.buildSeconds, totalSeconds: result.totalSeconds,
    scoreDirectionsCalls: result.calls.length, pageCallIndex: result.pageCallIndex }));
}
