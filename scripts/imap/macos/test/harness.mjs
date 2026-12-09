// JC-124 test harness: builds an isolated "installed release" + data/ledger roots under TMPDIR and a pinned
// node shim. The shim is the only injection point (the config pins `node`): it preloads a fixed clock and the
// synthetic data source. The launcher and engine themselves run unmodified.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const IMAP = 'lecture/新手投資講座/industry-map';
const COPY = [`${IMAP}/pipeline`, `${IMAP}/lib`, `${IMAP}/render`, `${IMAP}/research`, `${IMAP}/ledger`, `${IMAP}/engine`, `${IMAP}/schema`, `${IMAP}/test`,
  'frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline', 'scripts/imap/macos',
  'docs/specs/imap', 'docs/data/imap-prediction-ledger'];
export const FAKE_COMMIT = 'c0ffee'.padEnd(40, '0');

function which(bin) {
  for (const dir of (process.env.PATH ?? '').split(':')) { const p = path.join(dir, bin); try { fs.accessSync(p, fs.constants.X_OK); return p; } catch { /* next */ } }
  for (const p of ['/opt/homebrew/bin/' + bin, '/usr/bin/' + bin]) if (fs.existsSync(p)) return p;
  return null;
}
export function browsersPath() {
  const p = process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.PLAYWRIGHT_BROWSERS_PATH !== '0' ? process.env.PLAYWRIGHT_BROWSERS_PATH
    : process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Caches/ms-playwright') : path.join(os.homedir(), '.cache/ms-playwright');
  return fs.realpathSync(p);
}

/** clock: ISO instant the fake clock starts at; source: fixture-market mode for that process tree. */
export function setClock(env, clock, { tradeDate = '2026-10-08', source = 'ok' } = {}) {
  fs.writeFileSync(env.fixtureFile, JSON.stringify({ clock, tradeDate, source }));
}

export function makeEnv(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jc124-producer-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const codeRoot = path.join(base, 'release');
  for (const rel of COPY) fs.cpSync(path.join(REPO, rel), path.join(codeRoot, rel), { recursive: true });
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(codeRoot, 'node_modules'));
  fs.writeFileSync(path.join(codeRoot, '.jcv-release.json'), JSON.stringify({ schema: 'jcv.imap-producer-release/v1', commit: FAKE_COMMIT }));
  const dataRoot = path.join(base, 'data'); const ledgerRoot = path.join(dataRoot, 'prediction-ledger');
  const logsDir = path.join(base, 'logs'); const secretDir = path.join(base, 'secret'); const binDir = path.join(base, 'bin');
  for (const d of [dataRoot, ledgerRoot, logsDir, secretDir, binDir]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  const finmindEnvFile = path.join(secretDir, 'finmind.env');
  fs.writeFileSync(finmindEnvFile, 'FINMIND_TOKEN=synthetic-only-jc124\n', { mode: 0o600 });
  const fixtureFile = path.join(base, 'fixture.json'); const argvLog = path.join(base, 'argv.log');
  const preload = path.join(base, 'preload.mjs');
  fs.writeFileSync(preload, `import fs from 'node:fs';
import { fixtureFetch } from ${JSON.stringify(new URL('./fixture-market.mjs', import.meta.url).href)};
const F = JSON.parse(fs.readFileSync(${JSON.stringify(fixtureFile)}, 'utf8'));
const RealDate = Date; const start = RealDate.parse(F.clock); const real0 = RealDate.now();
class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(start + (RealDate.now() - real0)); else super(...a); } static now() { return start + (RealDate.now() - real0); } }
globalThis.Date = FakeDate;
fs.appendFileSync(${JSON.stringify(argvLog)}, JSON.stringify({ argv: process.argv.slice(1), env: { IMAP_LEDGER_ROOT: process.env.IMAP_LEDGER_ROOT ?? null, PATH: process.env.PATH } }) + '\\n');
globalThis.fetch = fixtureFetch({ tradeDate: F.tradeDate, mode: F.source });
`);
  const node = path.join(binDir, 'node');
  fs.writeFileSync(node, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} --import ${JSON.stringify(preload)} "$@"\n`, { mode: 0o755 });
  const flock = which('flock'); if (!flock) throw new Error('flock not found (homebrew flock on macOS, util-linux on Linux)');
  const config = { version: 1, codeRoot, codeCommit: FAKE_COMMIT, node, flock, browsersPath: browsersPath(), dataRoot, ledgerRoot,
    finmindEnvFile, judgmentBundleId: '2026-10-09-c', logsDir };
  const configFile = path.join(base, 'producer.json');
  fs.writeFileSync(configFile, JSON.stringify(config, null, 1), { mode: 0o600 });
  const env = { base, codeRoot, dataRoot, ledgerRoot, logsDir, finmindEnvFile, fixtureFile, argvLog, node, flock, config, configFile,
    launcher: path.join(codeRoot, 'scripts/imap/macos/production-macos.mjs') };
  setClock(env, '2026-10-10T10:00:20+08:00');
  return env;
}
export function writeConfig(env, patch) {
  const file = path.join(env.base, 'producer-' + Math.random().toString(16).slice(2) + '.json');
  fs.writeFileSync(file, JSON.stringify({ ...env.config, ...patch }), { mode: 0o600 }); return file;
}
/** Runs the installed launcher through the pinned shim, exactly as the plist would. */
export function launch(env, mode, { configFile = env.configFile, timeout = 240000, tz = 'Asia/Taipei' } = {}) {
  const r = spawnSync(env.node, [env.launcher, mode, '--config', configFile], { cwd: env.codeRoot, encoding: 'utf8', timeout,
    env: { HOME: os.homedir(), PATH: '/usr/bin:/bin', ...(tz === null ? {} : { TZ: tz }) } });
  const lines = r.stdout.trim().split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return { raw: l }; } });
  return { code: r.status, launch: lines.filter(l => l.schema === 'imap.macos-launch/v1').at(-1) ?? null, lines, stderr: r.stderr };
}
export function snapshotTree(dir) {
  const out = {};
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else out[path.relative(dir, p)] = e.isSymbolicLink() ? 'link:' + fs.readlinkSync(p) : fs.statSync(p).size; } };
  if (fs.existsSync(dir)) walk(dir); return out;
}
/** Holds dataRoot/state/run.lock via the engine's own lock in a separate process. */
export async function holdRunLock(env, ms) {
  const moduleUrl = new URL(`file://${env.codeRoot}/${IMAP}/pipeline/run-lock.mjs`).href;
  const child = spawn(process.execPath, ['--input-type=module', '-e', `import { withRunLock } from ${JSON.stringify(moduleUrl)}; await withRunLock(process.argv[1], async () => { process.stdout.write('HELD'); await new Promise(r => setTimeout(r, Number(process.argv[2]))); });`, env.dataRoot, String(ms)],
    { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PATH: `${path.dirname(env.flock)}:${process.env.PATH}` } });
  const exited = new Promise(resolve => child.once('close', resolve));
  await new Promise((resolve, reject) => { child.stdout.once('data', b => String(b) === 'HELD' ? resolve() : reject(new Error('holder'))); child.once('close', () => reject(new Error('holder exited early'))); });
  return { exited };
}
export const plutil = () => process.platform === 'darwin' && fs.existsSync('/usr/bin/plutil');
export function lint(file) { return spawnSync('/usr/bin/plutil', ['-lint', file], { encoding: 'utf8' }); }
