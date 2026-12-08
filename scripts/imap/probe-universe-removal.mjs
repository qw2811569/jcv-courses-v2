import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { canonicalJson, sha256 } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
import {
  civilDate, migrationMatchChecks, parseOfficialMigrations,
  TWSE_PROFILE_URL, TPEX_PROFILE_URL, TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, TPEX_DELISTING_URL,
} from '../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs';
import { officialActionUrls } from '../../lecture/新手投資講座/industry-map/pipeline/official-actions.mjs';

const unknown = 'unknown';
const digest = /^[a-f0-9]{64}$/;
const releaseIdFormat = /^\d{8}-\d{4}-[a-f0-9]{8}$/;
const attemptFormat = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const profileUrls = { TWSE: TWSE_PROFILE_URL, TPEx: TPEX_PROFILE_URL };
const tpexQuery = /^\?date=(\d{4})&response=json(?:&paging-offset=(\d+)&paging-size=10&paging-table=0&paging-order=0&paging-dir=asc)?$/;
const isDate = value => typeof value === 'string' && civilDate(value) === value;
const sameStock = (raw, code) => String(raw ?? '').normalize('NFKC').trim() === code;
const hasText = value => typeof value === 'string' && value !== unknown && value.trim() !== '';
const hasCode = value => hasText(value) || Number.isInteger(value);

function readBytes(path) {
  if (realpathSync(path) !== path || !statSync(path).isFile()) throw Error('file identity unavailable');
  return readFileSync(path);
}
const readJson = path => JSON.parse(readBytes(path));

function loadAttempt(path) {
  const file = resolve(path);
  const id = basename(file).replace(/-finish\.json$/, '');
  if (!attemptFormat.test(id) || basename(file) !== id + '-finish.json') throw Error('expected native UUID-finish.json receipt');
  const { schema, state, attemptId, startedAt, finishedAt, report } = readJson(file);
  const start = Date.parse(startedAt), finish = Date.parse(finishedAt);
  if (schema !== 'imap.attempt/v1' || state !== 'finished' || attemptId !== id || report?.attemptId !== id
    || !Number.isFinite(start) || !Number.isFinite(finish) || start > finish || report.scope !== 'full') {
    throw Error('invalid full attempt receipt');
  }
  return { attemptId, startedAt, finishedAt, tradeDate: isDate(report.date) ? report.date : unknown, report };
}

function loadBaseline(root, attempt, operatorReleaseId, code) {
  let releaseId = operatorReleaseId, evidence = 'operator-selected';
  if (!releaseId) {
    try {
      const status = readJson(join(root, 'site/status.json'));
      const at = Date.parse(status.lastAttemptAt);
      if (status.schema === 'imap.status/v1' && status.status === 'stopped' && status.scope === 'full'
        && attempt.report.status === 'STOP' && status.reasonCode === attempt.report.reasonCode
        && status.lastFailure?.attemptedAt === status.lastAttemptAt
        && status.lastFailure?.reasonCode === status.reasonCode
        && at >= Date.parse(attempt.startedAt) && at <= Date.parse(attempt.finishedAt)) {
        releaseId = status.activeReleaseId;
        evidence = 'status-in-attempt-window';
      }
    } catch { /* An older attempt may no longer have its status file. */ }
  }
  const unavailable = { evidence: unknown, releaseId: releaseIdFormat.test(releaseId ?? '') ? releaseId : unknown, tradeDate: unknown, row: unknown };
  if (!releaseIdFormat.test(releaseId ?? '')) return unavailable;
  try {
    const inputs = readJson(join(root, 'calculations', releaseId, 'inputs.json'));
    const manifest = readJson(join(root, 'manifests', releaseId + '.json'));
    const early = inputs.scope === 'critical-early';
    const market = early ? inputs.fullMarket : inputs.market;
    if (inputs.releaseId !== releaseId || manifest.releaseId !== releaseId || manifest.schema !== 'imap.internal-release/v1'
      || !(early || inputs.scope === 'full') || inputs.scope !== manifest.scope
      || market?.schema !== 'imap.market/v1' || !Array.isArray(market.stocks) || !isDate(market.tradeDate)
      || (isDate(attempt.tradeDate) && market.tradeDate > attempt.tradeDate)
      || sha256(canonicalJson(market)) !== manifest.inputs?.[early ? 'fullMarketSha256' : 'marketSha256']) return unavailable;
    const rows = market.stocks.filter(row => row.code === code);
    const row = rows.length === 1 ? Object.fromEntries(['code', 'name', 'officialName', 'market'].map(key => [key, rows[0][key] ?? unknown])) : rows.length === 0 ? null : unknown;
    return { evidence, releaseId, tradeDate: market.tradeDate, row };
  } catch { return unavailable; }
}

function tpexParts(url) {
  return typeof url === 'string' && url.startsWith(TPEX_DELISTING_URL)
    ? url.slice(TPEX_DELISTING_URL.length).match(tpexQuery) : null;
}
function inScope(url) {
  return Object.values(profileUrls).includes(url) || [TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL].includes(url) || Boolean(tpexParts(url));
}

// This version of the finish receipt has no attempt ID in its CAS indices.
// Preserve every verified candidate in the window, including repeated URLs.
function windowSources(root, { startedAt, finishedAt }) {
  const dir = join(root, 'indices');
  const sources = new Map();
  let names;
  try {
    if (realpathSync(dir) !== dir) throw Error('invalid indices directory');
    names = readdirSync(dir).sort();
  } catch (error) {
    if (error.code === 'ENOENT') return sources;
    throw error;
  }
  for (const name of names) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
    let index;
    try {
      const bytes = readBytes(join(dir, name));
      if (sha256(bytes) + '.json' !== name) continue;
      index = JSON.parse(bytes);
    } catch { continue; }
    if (!index || typeof index !== 'object' || Array.isArray(index)) continue;
    const { schema, url, sha256: rawSha256, fetchedAt, bytes: size } = index;
    const at = Date.parse(fetchedAt);
    if (schema !== 'imap.raw-index/v1' || !inScope(url) || !digest.test(rawSha256 ?? '')
      || !Number.isFinite(at) || at < Date.parse(startedAt) || at > Date.parse(finishedAt)) continue;
    const source = { url, rawSha256, fetchedAt };
    try {
      const raw = gunzipSync(readBytes(join(root, 'raw', rawSha256 + '.json.gz')));
      if (sha256(raw) !== rawSha256 || raw.length !== size) throw Error('unverified CAS');
      source.sourceBytes = raw.toString('utf8');
      source.document = JSON.parse(source.sourceBytes);
    } catch { source.document = unknown; }
    if (!sources.has(url)) sources.set(url, []);
    sources.get(url).push(source);
  }
  return sources;
}

function collectActionRows(entries, code) {
  if (!entries) return { rawRows: unknown, missingCode: true };
  const rawRows = entries.filter(item => sameStock(item.rawCode, code)).map(item => item.row);
  const missingCode = entries.some(item => !hasCode(item.rawCode));
  return { rawRows: missingCode && !rawRows.length ? unknown : rawRows, missingCode };
}

function actionRows(source, sources, code) {
  const doc = source.document;
  if (source.url === TWSE_DELISTING_URL) {
    return collectActionRows(Array.isArray(doc) ? doc.map(row => ({ row, rawCode: row?.Code })) : null, code);
  }
  const parts = tpexParts(source.url);
  const initials = parts?.[2] ? sources.get(TPEX_DELISTING_URL + '?date=' + parts[1] + '&response=json') ?? [] : [];
  const earlier = initials.filter(item => item.fetchedAt <= source.fetchedAt && Array.isArray(item.document?.tables?.[0]?.fields));
  const tableFields = earlier.length === 1 ? earlier[0].document.tables[0].fields : undefined;
  const tables = tableFields ? [{ fields: tableFields, data: doc?.data }] : doc?.tables ?? [doc];
  const codeField = parts ? '股票代號' : '公司代號';
  const tablesWithCode = Array.isArray(tables)
    ? tables.filter(table => Array.isArray(table?.fields) && table.fields.includes(codeField) && Array.isArray(table.data)) : [];
  const entries = tablesWithCode.flatMap(table => {
    const column = table.fields.indexOf(codeField);
    return table.data.map(row => ({ row, rawCode: row?.[column] }));
  });
  return { tableFields, ...collectActionRows(tablesWithCode.length ? entries : null, code) };
}

function actionCandidate(source, sources, baseline, tradeDate, code) {
  const { url, rawSha256, fetchedAt } = source;
  const { rawRows, tableFields, missingCode } = actionRows(source, sources, code);
  const result = { url, rawSha256, fetchedAt, rawRows, parseStatus: unknown, rows: unknown };
  if (rawRows === unknown) return result;
  const criteria = { code, kind: 'delisting', name: baseline.row?.name,
    officialName: baseline.row?.officialName === unknown ? undefined : baseline.row?.officialName,
    fromMarket: baseline.row?.market, baselineDate: baseline.tradeDate, tradeDate };
  const unevaluated = (officialRow, verdict) => ({ officialRow, migration: unknown, checks: {
    code: unknown, kind: unknown, meetsBaselineDate: unknown, onOrBeforeTradeDate: unknown,
    fromMarket: unknown, toMarket: true, legacyName: unknown, name: unknown, nameMatch: unknown,
  }, acceptedByLegacyMatches: verdict, acceptedByCurrentMatches: verdict });
  try {
    const events = parseOfficialMigrations({ ...source, tableFields, provenance: 'controlled-cas/v1' });
    result.parseStatus = missingCode ? unknown : 'parsed';
    result.rows = rawRows.map(officialRow => {
      const event = events.find(row => canonicalJson(row.officialRow) === canonicalJson(officialRow));
      if (!event) return unevaluated(officialRow, missingCode ? unknown : false);
      const checks = migrationMatchChecks(event, criteria);
      if (!isDate(tradeDate)) checks.onOrBeforeTradeDate = unknown;
      if (!isDate(baseline.tradeDate)) checks.meetsBaselineDate = unknown;
      const knownMarket = ['TWSE', 'TPEx'].includes(criteria.fromMarket);
      if (!knownMarket) checks.fromMarket = unknown;
      const expectedName = criteria.fromMarket === 'TPEx' ? criteria.officialName ?? criteria.name : criteria.name;
      if (!knownMarket || !hasText(expectedName) || !hasText(event.name)) checks.legacyName = unknown;
      const missingTwseFullName = criteria.fromMarket === 'TWSE' && !hasText(criteria.officialName) && !checks.name;
      if (checks.legacyName === unknown || missingTwseFullName) {
        checks.name = unknown;
        checks.nameMatch = unknown;
      }
      const required = [checks.code, checks.kind, checks.onOrBeforeTradeDate, checks.fromMarket, checks.toMarket];
      const verdict = (name, baselineCheck) => name === false || baselineCheck === false || required.includes(false) ? false
        : missingCode || name === unknown || baselineCheck === unknown || required.includes(unknown) ? unknown : true;
      const legacyBaselineCheck = event.date === baseline.tradeDate ? false : checks.meetsBaselineDate;
      return { officialRow, migration: { code: event.code, kind: event.kind, date: event.date, name: hasText(event.name) ? event.name : unknown, fromMarket: event.fromMarket ?? null,
        toMarket: event.toMarket ?? null }, checks, acceptedByLegacyMatches: verdict(checks.legacyName, legacyBaselineCheck),
        acceptedByCurrentMatches: verdict(checks.name, checks.meetsBaselineDate) };
    });
  } catch (error) {
    result.parseStatus = !missingCode && error.code === 'G-DATA-03' ? 'rejected-by-migration-parser' : unknown;
    result.rows = rawRows.map(officialRow => unevaluated(officialRow, unknown));
  }
  return result;
}

function profileCandidate({ rawSha256, fetchedAt, document }, code) {
  const candidate = { rawSha256, fetchedAt, contains: unknown, rawRows: unknown };
  if (!Array.isArray(document) || !document.length) return candidate;
  const rawCode = row => row?.['公司代號'] ?? row?.SecuritiesCompanyCode;
  candidate.rawRows = document.filter(row => sameStock(rawCode(row), code));
  if (document.some(row => !hasCode(rawCode(row)))) return candidate;

  // S3 ignores non-four-digit codes and requires an abbreviation and industry
  // for each admitted row. Keep raw target rows even when the table is invalid.
  const equities = document.filter(row => /^\d{4}$/.test(String(rawCode(row))));
  const codes = new Set(equities.map(row => String(rawCode(row))));
  const hasIdentity = row => {
    const name = row['公司簡稱'] ?? row.CompanyAbbreviation;
    const industry = row['產業別'] ?? row.SecuritiesIndustryCode;
    return typeof name === 'string' && name.length > 0 && typeof industry === 'string' && industry.length > 0;
  };
  if (codes.size > 0 && codes.size === equities.length && equities.every(hasIdentity)) candidate.contains = codes.has(code);
  return candidate;
}

export function probeUniverseRemoval(rootArg, receiptPath, code, operatorReleaseId) {
  if (!/^\d{4}$/.test(code ?? '') || (operatorReleaseId !== undefined && !releaseIdFormat.test(operatorReleaseId))) {
    throw Error('expected four-digit code and optional release ID');
  }
  const root = realpathSync(rootArg);
  const attempt = loadAttempt(receiptPath);
  const { attemptId, tradeDate, startedAt, finishedAt, report } = attempt;
  const baseline = loadBaseline(root, attempt, operatorReleaseId, code);
  const sources = windowSources(root, attempt);
  const profiles = Object.fromEntries(Object.entries(profileUrls).map(([market, url]) => {
    const candidates = (sources.get(url) ?? []).map(source => profileCandidate(source, code));
    return [market, { url, contains: candidates.length === 1 ? candidates[0].contains : unknown, candidates }];
  }));
  const initialUrls = isDate(tradeDate) ? officialActionUrls(tradeDate, {
    baselineDate: isDate(baseline.tradeDate) ? baseline.tradeDate : undefined,
  }) : [TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL];
  const actionUrls = new Set([...initialUrls, ...[...sources.keys()].filter(url => !Object.values(profileUrls).includes(url))]);
  const officialActions = [...actionUrls].map(url => {
    const candidates = (sources.get(url) ?? []).map(source => actionCandidate(source, sources, baseline, tradeDate, code));
    return { url, evidence: candidates.length ? 'in-attempt-window' : unknown, candidates };
  });
  return { code, attempt: { attemptId, startedAt, finishedAt, tradeDate, status: report.status, stopCode: report.stopDetail?.code ?? unknown },
    baseline, sourceEvidence: 'verified-cas-candidates-in-attempt-window', exactAttemptSources: unknown, profiles, officialActions };
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    if (args.length < 3 || args.length > 4) throw Error('usage: node scripts/imap/probe-universe-removal.mjs DATA_ROOT UUID-finish.json CODE [BASELINE_RELEASE_ID]');
    console.log(JSON.stringify(probeUniverseRemoval(...args), null, 2));
  } catch {
    console.error('Probe unavailable. Check DATA_ROOT, native UUID-finish.json, four-digit CODE and optional BASELINE_RELEASE_ID.');
    process.exitCode = 2;
  }
}
