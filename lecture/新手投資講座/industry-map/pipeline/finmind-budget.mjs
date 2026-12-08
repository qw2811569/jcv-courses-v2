import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { canonicalJson, sha256, GateError, requireGate, weekdayLabel } from '../lib/core-data.mjs';
import { readValidation, writeValidation, recordValidation } from './cache-validation.mjs';
import { storeRaw } from './raw-store.mjs';
import { withFileLock } from './run-lock.mjs';

export const USER_INFO_URL = 'https://api.web.finmindtrade.com/v2/user_info';
import { DAILY_LIMIT } from './finmind-policy.mjs';
export { DAILY_LIMIT };
export function taipeiDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export async function atomicJson(path, value) {
  const temp = path + '.' + randomUUID() + '.tmp';
  try { await writeFile(temp, canonicalJson(value), { mode: 0o600, flag: 'wx' }); await rename(temp, path); }
  finally { await rm(temp, { force: true }); }
}
async function readOptional(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw new GateError('FINMIND_STATE_INVALID', 'state unavailable'); }
}
export async function createBudgetFetch({ token, root, fetchImpl = fetch, now = () => new Date(), requiredCalls = 16, reserve = 100 }) {
  const stateDir = join(root, 'state'); await mkdir(stateDir, { recursive: true, mode: 0o700 });
  const counterPath = join(stateDir, 'finmind-calls.json'); const lock = join(stateDir, 'finmind-budget.lock');
  const used = new Map();
  let actualCalls = 0; let cacheHits = 0; let quota = null; let verified = false; let remaining = 0;
  const withLock = fn => withFileLock(join(stateDir, 'finmind-budget.flock'), fn, { busyCode: 'FINMIND_BUDGET_BUSY', busyMessage: 'another caller holds the budget lock', legacyDirectory: lock });
  async function countCall() {
    const date = taipeiDate(now()); const previous = await readOptional(counterPath);
    if (previous) requireGate(/^\d{4}-\d{2}-\d{2}$/.test(previous.date) && Number.isInteger(previous.calls) && previous.calls >= 0 && previous.calls <= DAILY_LIMIT, 'FINMIND_STATE_INVALID', 'invalid counter');
    const calls = previous?.date === date ? previous.calls : 0;
    requireGate(calls < DAILY_LIMIT, 'FINMIND_DAILY_LIMIT', 'daily call budget exhausted');
    // Persist before sending, including timeouts, HTTP failures and user_info.
    await atomicJson(counterPath, { date, dateLabel: weekdayLabel(date), calls: calls + 1, limit: DAILY_LIMIT }); actualCalls++;
  }
  async function wire(url, options = {}) {
    let response; let bytes;
    try { response = await fetchImpl(url, { ...options, headers: { Accept: 'application/json', Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(35000) }); bytes = Buffer.from(await response.arrayBuffer()); }
    catch { throw new GateError('FINMIND_ENDPOINT_UNAVAILABLE', 'endpoint unavailable'); }
    if (bytes.includes(Buffer.from(token))) throw new GateError('SECRET_IN_RESPONSE', 'credential reflected');
    let data;
    try { data = JSON.parse(bytes); } catch { throw new GateError('FINMIND_RESPONSE_INVALID', 'invalid response'); }
    requireGate(!JSON.stringify(data).includes(token), 'SECRET_IN_RESPONSE', 'credential reflected');
    requireGate(response.ok, 'FINMIND_HTTP_ERROR', 'endpoint rejected request');
    return { data, bytes, response: new Response(bytes, { status: response.status, headers: { 'content-type': 'application/json' } }) };
  }
  async function checkQuota() {
    return withLock(async () => {
      await countCall(); const { data } = await wire(USER_INFO_URL);
      const used = data.user_count; const limit = data.api_request_limit;
      requireGate(Number.isSafeInteger(used) && Number.isSafeInteger(limit) && used >= 0 && limit > 0 && used <= limit, 'FINMIND_QUOTA_UNKNOWN', 'quota response unavailable');
      quota = { used, limit, remaining: limit - used, reserve, checkedAt: now().toISOString() };
      await atomicJson(join(stateDir, 'finmind-quota.json'), quota);
      requireGate(quota.remaining >= requiredCalls + reserve, 'FINMIND_QUOTA_LOW', 'preserve shared P1 quota');
      remaining = quota.remaining; verified = true; return quota;
    });
  }
  async function guardedFetch(url, options = {}) {
    const parsed = new URL(url);
    if (parsed.hostname !== 'api.finmindtrade.com') {
      requireGate(!parsed.hostname.endsWith('finmindtrade.com'), 'FINMIND_REQUEST_INVALID', 'quota endpoint available only through preflight');
      return fetchImpl(url, options);
    }
    requireGate(parsed.protocol === 'https:' && parsed.pathname === '/api/v4/data' && !parsed.username && !parsed.password && !parsed.searchParams.has('token'), 'FINMIND_REQUEST_INVALID', 'invalid data endpoint');
    requireGate(verified, 'FINMIND_QUOTA_UNKNOWN', 'quota preflight required');
    const key = sha256(parsed.toString()); const cachePath = join(stateDir, 'finmind-cache-' + key + '.json');
    return withLock(async () => {
      const cached = await readOptional(cachePath);
      const validation = await readValidation(root, parsed.toString());
      const needsRefresh = validation?.status === 'unverified';
      if (cached && !needsRefresh) {
        requireGate(cached.url === parsed.toString() && /^[a-f0-9]{64}$/.test(cached.sha256), 'FINMIND_CACHE_INVALID', 'cache identity invalid');
        let bytes;
        try { bytes = gunzipSync(await readFile(join(root, 'raw', cached.sha256 + '.json.gz'))); } catch { throw new GateError('FINMIND_CACHE_INVALID', 'cache unavailable'); }
        requireGate(sha256(bytes) === cached.sha256 && !bytes.includes(Buffer.from(token)), 'FINMIND_CACHE_INVALID', 'cache bytes invalid');
        used.set(parsed.toString(), cached.sha256);
        cacheHits++; return new Response(bytes, { headers: { 'content-type': 'application/json' } });
      }
      requireGate(remaining > reserve, 'FINMIND_QUOTA_LOW', 'preserve shared P1 quota');
      if (needsRefresh) {
        const date = taipeiDate(now());
        const refreshes = validation.refreshDate === date ? validation.refreshes : 0;
        requireGate(refreshes < 2, 'FINMIND_REFRESH_LIMIT', 'same URL daily refresh limit exhausted');
        // Persist before transport, including failed refreshes.
        await countCall(); remaining--;
        await writeValidation(root, parsed.toString(), { ...validation, refreshDate: date, refreshes: refreshes + 1 });
      } else { await countCall(); remaining--; }
      const result = await wire(parsed.toString(), options);
      requireGate(result.data.status === 200 && Array.isArray(result.data.data) && (result.data.data.length > 0 || ['TaiwanStockDelisting', 'TaiwanStockSuspended'].includes(parsed.searchParams.get('dataset'))), 'FINMIND_RESPONSE_INVALID', 'provider dataset unavailable');
      const hash = await storeRaw(result.bytes, { root, url: parsed.toString(), fetchedAt: now().toISOString() });
      used.set(parsed.toString(), hash);
      await atomicJson(cachePath, { url: parsed.toString(), sha256: hash });
      return result.response;
    });
  }
  return { fetch: guardedFetch, checkQuota, recordValidation: (status, reasonCode, at) => recordValidation(root, used, status, reasonCode, at), stats: () => ({ actualCalls, cacheHits, quota }) };
}
