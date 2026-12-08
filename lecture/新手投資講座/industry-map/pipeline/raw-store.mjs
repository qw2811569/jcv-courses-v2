import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { realpathSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readValidation, recordValidation } from './cache-validation.mjs';
import { sha256, canonicalJson, GateError } from '../lib/core-data.mjs';

export const defaultDataRoot = () => join(homedir(), '.local/share/jcv-imap');
function externalRoot(root) {
  const full = resolve(root); let existing = full;
  while (!existsSync(existing)) existing = dirname(existing);
  const physical = resolve(realpathSync(existing), relative(existing, full));
  const repo = realpathSync(fileURLToPath(new URL('../../../../', import.meta.url)));
  const rel = relative(repo, physical);
  if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) throw new GateError('G-DATA-03', 'raw storage root must be outside repository');
  return physical;
}
/** Immutable CAS. Existing bytes must decompress to exactly the supplied bytes. */
export async function storeRaw(bytes, { root = defaultDataRoot(), url, fetchedAt } = {}) {
  const dataRoot = externalRoot(root);
  const hash = sha256(bytes); const dir = join(dataRoot, 'raw');
  await mkdir(dir, { recursive: true });
  const path = join(dir, hash + '.json.gz');
  const compressed = gzipSync(bytes, { mtime: 0 });
  try { await writeFile(path, compressed, { flag: 'wx', mode: 0o600 }); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (!gunzipSync(await readFile(path)).equals(Buffer.from(bytes))) throw new GateError('G-DATA-03', 'raw CAS corruption');
  }
  const index = { schema: 'imap.raw-index/v1', sha256: hash, url, fetchedAt, bytes: Buffer.byteLength(bytes) };
  const indexBytes = canonicalJson(index);
  const indexDir = join(dataRoot, 'indices'); await mkdir(indexDir, { recursive: true });
  await writeFile(join(indexDir, sha256(indexBytes) + '.json'), indexBytes, { flag: 'wx', mode: 0o600 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  return hash;
}
export async function fetchJson(url, { token = '', fetchImpl = fetch, root, timeoutMs = 35000 } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  let response;
  try { response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs), redirect: 'error' }); }
  catch (error) {
    // Preserve trusted reason codes, never transport error messages or reflected secrets.
    if (error instanceof GateError) throw error;
    throw new GateError('G-CAL-01', 'endpoint unavailable; market status unknown');
  }
  // Inspect even HTTP error bodies before they can enter any file or message.
  let bytes;
  try { bytes = Buffer.from(await response.arrayBuffer()); } catch { throw new GateError('G-CAL-01', 'response body unavailable'); }
  if (token && bytes.includes(Buffer.from(token))) throw new GateError('SECRET_IN_RESPONSE', 'credential reflected');
  if (!response.ok || bytes.length === 0) throw new GateError('G-CAL-01', 'endpoint error/empty; market status unknown');
  let data;
  try { data = JSON.parse(bytes); } catch { throw new GateError('G-CAL-01', 'endpoint non-JSON; market status unknown'); }
  if (token && JSON.stringify(data).includes(token)) throw new GateError('SECRET_IN_RESPONSE', 'credential reflected');
  const fetchedAt = new Date().toISOString();
  const rawSha256 = await storeRaw(bytes, { root, url, fetchedAt });
  return { data, rawSha256, url, fetchedAt, sourceBytes: bytes.toString('utf8') };
}

/** Re-open an exact fetch receipt from the controlled CAS.  This authenticates
 * repository pipeline provenance (URL/index/bytes), not the remote HTTPS peer
 * against an attacker with the same OS account. */
export async function verifyRawReceipt({ root, url, rawSha256, fetchedAt, sourceBytes }) {
  const dataRoot = externalRoot(root);
  if (typeof url !== 'string' || !/^[a-f0-9]{64}$/.test(rawSha256 ?? '')
    || !Number.isFinite(Date.parse(fetchedAt)) || sha256(sourceBytes) !== rawSha256) return false;
  let names;
  try { names = await readdir(join(dataRoot, 'indices')); } catch { return false; }
  for (const name of names) {
    try {
      const bytes = await readFile(join(dataRoot, 'indices', name)); const index = JSON.parse(bytes);
      if (sha256(bytes) + '.json' !== name || index.url !== url || index.sha256 !== rawSha256
        || index.fetchedAt !== fetchedAt || index.bytes !== Buffer.byteLength(sourceBytes)) continue;
      const raw = gunzipSync(await readFile(join(dataRoot, 'raw', rawSha256 + '.json.gz')));
      if (raw.equals(Buffer.from(sourceBytes))) return true;
    } catch { /* another immutable index may match */ }
  }
  return false;
}

/** Persist the controller-selected membership set.  A receipt/index cannot
 * select itself into this ledger; only the admission stage writes it. */
export async function recordOfficialAdmission({ root, context, admissionSha256, admissionPreimage, sources = [] }) {
  const dataRoot = externalRoot(root);
  if (admissionPreimage === undefined || sha256(canonicalJson(admissionPreimage)) !== admissionSha256) {
    throw new GateError('G-DATA-03', 'official admission opening hash mismatch');
  }
  const record = { schema: 'imap.official-admission/v1', physicalRoot: dataRoot, context, admissionSha256,
    ...(admissionPreimage === undefined ? {} : { admissionPreimage }),
    sources: sources.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt })) };
  const bytes = canonicalJson(record); const contextRef = sha256(bytes);
  const dir = join(dataRoot, 'official-admissions'); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, contextRef + '.json'), bytes, { flag: 'wx', mode: 0o600 }).catch(async error => {
    if (error.code !== 'EEXIST') throw error;
    if ((await readFile(join(dir, contextRef + '.json'), 'utf8')) !== bytes) throw new GateError('G-DATA-03', 'official admission ledger collision');
  });
  return contextRef;
}

export function readOfficialAdmission({ root, contextRef }) {
  try {
    const dataRoot = externalRoot(root);
    if (!/^[a-f0-9]{64}$/.test(contextRef ?? '')) return null;
    const bytes = readFileSync(join(dataRoot, 'official-admissions', contextRef + '.json'), 'utf8');
    if (sha256(bytes) !== contextRef) return null;
    const record = JSON.parse(bytes);
    if (record.schema !== 'imap.official-admission/v1' || record.physicalRoot !== dataRoot) return null;
    if (record.admissionPreimage !== undefined
      && sha256(canonicalJson(record.admissionPreimage)) !== record.admissionSha256) return null;
    return record;
  } catch { return null; }
}

/** Synchronous counterpart for the intentionally synchronous snapshot gate. */
export function verifyStoredReceipt({ root, url, rawSha256, fetchedAt }) {
  try {
    const dataRoot = externalRoot(root); const names = readFileSync;
    const entries = readdirSync(join(dataRoot, 'indices'));
    for (const name of entries) {
      const bytes = names(join(dataRoot, 'indices', name)); const index = JSON.parse(bytes);
      if (sha256(bytes) + '.json' !== name || index.url !== url || index.sha256 !== rawSha256 || index.fetchedAt !== fetchedAt) continue;
      const raw = gunzipSync(names(join(dataRoot, 'raw', rawSha256 + '.json.gz')));
      if (sha256(raw) === rawSha256 && raw.length === index.bytes) return true;
    }
  } catch { /* invalid/missing controlled evidence */ }
  return false;
}

/** Return the exact bytes authenticated by a stored fetch receipt. */
export function readStoredReceiptBytes({ root, url, rawSha256, fetchedAt }) {
  try {
    const dataRoot = externalRoot(root);
    for (const name of readdirSync(join(dataRoot, 'indices'))) {
      const bytes = readFileSync(join(dataRoot, 'indices', name)); const index = JSON.parse(bytes);
      if (sha256(bytes) + '.json' !== name || index.url !== url || index.sha256 !== rawSha256
        || index.fetchedAt !== fetchedAt) continue;
      const raw = gunzipSync(readFileSync(join(dataRoot, 'raw', rawSha256 + '.json.gz')));
      if (sha256(raw) === rawSha256 && raw.length === index.bytes) return raw.toString('utf8');
    }
  } catch { /* invalid/missing controlled evidence */ }
  return null;
}

/** Freeze a complete exact-URL CAS set before choosing quota-free replay. */
export async function prepareCacheReplay({ root, urls, token = '' }) {
  const wanted = new Set(urls); const indices = new Map(); const responses = new Map();
  let names;
  try { names = await readdir(join(root, 'indices')); }
  catch (error) { if (error.code === 'ENOENT') return { complete: false, missing: [...wanted] }; throw new GateError('FINMIND_CACHE_INVALID', 'raw indices unavailable'); }
  for (const name of names.sort()) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
    let bytes; let index;
    try { bytes = await readFile(join(root, 'indices', name)); index = JSON.parse(bytes); }
    catch { throw new GateError('FINMIND_CACHE_INVALID', 'raw index invalid'); }
    if (!wanted.has(index.url)) continue;
    if (sha256(bytes) + '.json' !== name || !/^[a-f0-9]{64}$/.test(index.sha256) || !Number.isFinite(Date.parse(index.fetchedAt))) throw new GateError('FINMIND_CACHE_INVALID', 'raw index identity invalid');
    const prior = indices.get(index.url);
    if (!prior || index.fetchedAt > prior.fetchedAt) indices.set(index.url, index);
  }
  for (const [url, index] of indices) {
    const validation = await readValidation(root, url);
    if (validation?.status === 'unverified') continue;
    let bytes;
    try { bytes = gunzipSync(await readFile(join(root, 'raw', index.sha256 + '.json.gz'))); }
    catch (error) { if (error.code === 'ENOENT') continue; throw new GateError('FINMIND_CACHE_INVALID', 'raw content unavailable'); }
    if (sha256(bytes) !== index.sha256 || bytes.length !== index.bytes) throw new GateError('FINMIND_CACHE_INVALID', 'raw content hash mismatch');
    let data;
    try { data = JSON.parse(bytes); } catch { throw new GateError('FINMIND_CACHE_INVALID', 'raw content non-JSON'); }
    if (token && (bytes.includes(Buffer.from(token)) || JSON.stringify(data).includes(token))) throw new GateError('SECRET_IN_RESPONSE', 'credential reflected');
    responses.set(url, bytes);
  }
  const missing = [...wanted].filter(url => !responses.has(url));
  let cacheHits = 0; const used = new Map();
  return { complete: missing.length === 0, missing, hashes: Object.fromEntries([...indices].map(([url, index]) => [url, index.sha256])),
    fetch: async url => {
      const bytes = responses.get(String(url));
      if (missing.length || !bytes) throw new GateError('FINMIND_CACHE_INVALID', 'request outside complete cache plan');
      cacheHits++;
      if (new URL(String(url)).hostname === 'api.finmindtrade.com') used.set(String(url), indices.get(String(url)).sha256);
      return new Response(bytes, { headers: { 'content-type': 'application/json' } });
    }, recordValidation: (status, reasonCode, now) => recordValidation(root, used, status, reasonCode, now), stats: () => ({ actualCalls: 0, cacheHits, quota: null }) };
}
