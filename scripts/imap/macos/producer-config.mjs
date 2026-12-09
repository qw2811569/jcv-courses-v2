// JC-124: trusted install config for the macOS producer. Fail closed on anything ambiguous.
// The config is written by HA outside any repo; it holds paths only (never secret values).
import fs from 'node:fs';
import path from 'node:path';

export const RELEASE_MARKER = '.jcv-release.json';
export const RELEASE_SCHEMA = 'jcv.imap-producer-release/v1';
export const RUN_LIVE_REL = 'lecture/新手投資講座/industry-map/pipeline/run-live.mjs';
// Read-only evidence volumes: the producer must never write there.
export const FORBIDDEN_PREFIXES = ['/Volumes/jcv-prod-snapshot', '/Volumes/jcv-imap-recovery'];
const KEYS = ['version', 'codeRoot', 'codeCommit', 'node', 'flock', 'browsersPath', 'dataRoot', 'ledgerRoot', 'finmindEnvFile', 'judgmentBundleId', 'logsDir'];

export class ConfigError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message) => { throw new ConfigError(code, message); };
const ABS = v => typeof v === 'string' && path.isAbsolute(v) && path.normalize(v) === v && v !== '/' && !v.endsWith('/');
const inside = (child, parent) => { const rel = path.relative(parent, child); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); };

function realDir(value, key, { owned = true } = {}) {
  let st; try { st = fs.lstatSync(value); } catch { fail('IMAP_MACOS_PATH_MISSING', `${key} missing`); }
  if (st.isSymbolicLink() || !st.isDirectory()) fail('IMAP_MACOS_PATH_TYPE', `${key} must be a real directory`);
  if (fs.realpathSync(value) !== value) fail('IMAP_MACOS_PATH_TYPE', `${key} must not pass through a symlink`);
  if (owned && st.uid !== process.getuid()) fail('IMAP_MACOS_PATH_OWNER', `${key} must be owned by the producer account`);
  if (owned && (st.mode & 0o022)) fail('IMAP_MACOS_PATH_MODE', `${key} must not be group/other writable`);
  return st;
}
function executable(value, key) {
  let st; try { st = fs.statSync(value); } catch { fail('IMAP_MACOS_PATH_MISSING', `${key} missing`); }
  if (!st.isFile()) fail('IMAP_MACOS_PATH_TYPE', `${key} must be a file`);
  try { fs.accessSync(value, fs.constants.X_OK); } catch { fail('IMAP_MACOS_PATH_MODE', `${key} not executable`); }
}
function noGitAbove(dir) {
  for (let cur = dir; ; cur = path.dirname(cur)) {
    if (fs.existsSync(path.join(cur, '.git'))) fail('IMAP_MACOS_DEV_CHECKOUT', 'codeRoot is inside a Git checkout; install an exported release');
    if (cur === path.dirname(cur)) return;
  }
}

/** launcherFile: realpath of the running launcher; it must belong to codeRoot (no running from a dev checkout). */
export function loadProducerConfig(file, { launcherFile } = {}) {
  if (!ABS(file)) fail('IMAP_MACOS_CONFIG', 'config path must be absolute');
  let st; try { st = fs.lstatSync(file); } catch { fail('IMAP_MACOS_CONFIG', 'config missing'); }
  if (!st.isFile() || st.isSymbolicLink()) fail('IMAP_MACOS_CONFIG', 'config must be a regular file');
  if (st.uid !== process.getuid() || (st.mode & 0o022)) fail('IMAP_MACOS_CONFIG', 'config must be owned by the producer account and not group/other writable');
  let c; try { c = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { fail('IMAP_MACOS_CONFIG', 'config is not JSON'); }
  if (!c || typeof c !== 'object' || Array.isArray(c)) fail('IMAP_MACOS_CONFIG', 'config must be an object');
  const keys = Object.keys(c).sort();
  if (keys.join() !== [...KEYS].sort().join()) fail('IMAP_MACOS_CONFIG', `config keys must be exactly: ${KEYS.join(', ')}`);
  if (c.version !== 1) fail('IMAP_MACOS_CONFIG', 'version must be 1');
  for (const k of KEYS.filter(k => !['version', 'codeCommit', 'judgmentBundleId'].includes(k))) if (!ABS(c[k])) fail('IMAP_MACOS_CONFIG', `${k} must be an absolute normalized path`);
  if (!/^[0-9a-f]{40}$/.test(c.codeCommit)) fail('IMAP_MACOS_CONFIG', 'codeCommit must be a 40-hex commit');
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9-]{1,32}$/.test(c.judgmentBundleId)) fail('IMAP_MACOS_CONFIG', 'invalid judgmentBundleId');
  for (const k of ['codeRoot', 'dataRoot', 'ledgerRoot', 'finmindEnvFile', 'logsDir', 'browsersPath']) {
    if (FORBIDDEN_PREFIXES.some(p => inside(c[k], p))) fail('IMAP_MACOS_FORBIDDEN_ROOT', `${k} is on a read-only evidence volume`);
  }

  realDir(c.codeRoot, 'codeRoot');
  noGitAbove(c.codeRoot);
  if (launcherFile !== undefined && !inside(fs.realpathSync(launcherFile), c.codeRoot)) fail('IMAP_MACOS_DEV_CHECKOUT', 'launcher is not running from codeRoot');
  let marker; try { marker = JSON.parse(fs.readFileSync(path.join(c.codeRoot, RELEASE_MARKER), 'utf8')); } catch { fail('IMAP_MACOS_RELEASE', 'release marker missing'); }
  if (marker?.schema !== RELEASE_SCHEMA || marker.commit !== c.codeCommit) fail('IMAP_MACOS_RELEASE', 'release marker does not match codeCommit');
  if (!fs.existsSync(path.join(c.codeRoot, RUN_LIVE_REL))) fail('IMAP_MACOS_RELEASE', 'run-live.mjs missing from codeRoot');
  const judgment = path.join(c.codeRoot, 'lecture/新手投資講座/industry-map/research/judgment', c.judgmentBundleId + '.json');
  if (!fs.existsSync(judgment)) fail('IMAP_MACOS_RELEASE', 'judgment bundle missing from codeRoot');

  realDir(c.dataRoot, 'dataRoot'); realDir(c.ledgerRoot, 'ledgerRoot'); realDir(c.logsDir, 'logsDir');
  realDir(c.browsersPath, 'browsersPath', { owned: false });
  for (const k of ['dataRoot', 'ledgerRoot', 'logsDir', 'finmindEnvFile']) {
    if (inside(c[k], c.codeRoot) || inside(c.codeRoot, c[k])) fail('IMAP_MACOS_PATH_OVERLAP', `${k} must be outside codeRoot`);
  }
  const site = path.join(c.dataRoot, 'site');
  // The old Linux root had site -> /srv/jcv-imap/site; on macOS the site must be a real directory in dataRoot.
  if (fs.existsSync(site) || isLink(site)) realDir(site, 'dataRoot/site');
  let env; try { env = fs.lstatSync(c.finmindEnvFile); } catch { fail('IMAP_MACOS_CREDENTIAL', 'credential file missing'); }
  if (!env.isFile() || env.isSymbolicLink()) fail('IMAP_MACOS_CREDENTIAL', 'credential path must be a regular file');
  if (env.uid !== process.getuid() || (env.mode & 0o077)) fail('IMAP_MACOS_CREDENTIAL', 'credential file must be owned by the producer account, mode 0600');
  executable(c.node, 'node'); executable(c.flock, 'flock');
  return Object.freeze({ ...c });
}
function isLink(p) { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } }
