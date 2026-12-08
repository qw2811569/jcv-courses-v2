// JC-87: replay every stored official TWSE/TPEx close table through the current
// parser. New originals dropped anywhere in the repo are picked up by the
// directory scan, so an unseen change-sign format turns this red before it can
// reach the production machine (see 2026-11-18 post-deploy G-DATA-05 stop).
// Read-only: never edits archive/fixtures, never touches the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { defaultCalendar } from '../pipeline/calendar.mjs';
import { criticalCodes } from '../pipeline/critical-codes.mjs';
import { ingestEarlyMarket, officialCloseUrls, parseEarlyRows } from '../pipeline/early-market.mjs';
import { parseOfficialCloses } from '../pipeline/market-ingest.mjs';

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const judgment = JSON.parse(readFileSync(new URL('../research/judgment/2026-10-09-c.json', import.meta.url)));
const codes = criticalCodes(judgment);
const SKIP_DIRS = new Set(['node_modules', '.git', '.tmp', 'frozen-inputs']);
const codeField = market => market === 'TWSE' ? '證券代號' : '代號';

// ---- discovery (directory scan, no hard-coded file list) ------------------
function* jsonFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink() || SKIP_DIRS.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* jsonFiles(path);
    else if (/\.json(\.gz)?$/.test(entry.name)) yield path;
  }
}
function* ownersOfTables(value, path) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value.tables)) yield [value, path];
  for (const key of Object.keys(value)) yield* ownersOfTables(value[key], path + '.' + key);
}
const marketOf = table => ['TWSE', 'TPEx'].find(market => table?.fields?.includes(codeField(market))
  && table.fields.some(field => /^收盤/.test(field)));
export function discoverCorpus(root = repoRoot) {
  const found = [];
  for (const file of jsonFiles(root)) {
    let doc;
    try { const bytes = readFileSync(file); doc = JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes); } catch { continue; }
    for (const [owner, path] of ownersOfTables(doc, '$')) {
      const table = owner.tables.find(marketOf);
      if (!table) continue;
      found.push({ label: relative(root, file).split(sep).join('/') + (path === '$' ? '' : path), doc: owner,
        market: marketOf(table), empty: !(table.data?.length > 0) });
    }
  }
  return found;
}

// ---- replay ---------------------------------------------------------------
const rawQuote = (table, record, market) => {
  const at = name => table.fields.indexOf(name);
  return { close: record[table.fields.findIndex(f => /^收盤/.test(f))],
    sign: market === 'TWSE' ? record[at('漲跌(+/-)')] : undefined,
    change: record[at(market === 'TWSE' ? '漲跌價差' : '漲跌')] };
};
const brief = value => String(JSON.stringify(value) ?? 'n/a').slice(0, 80);
// Returns one entry per critical code; status separates "original has no row"
// and "no usable close" from "parser failed / silently null".
export function replay({ label, doc, market }, criticals = codes) {
  const out = { label, market, tradeDate: null, tableStatus: 'ok', rows: [] };
  const date = String(doc.date ?? '').replaceAll('/', '');
  if (!/^\d{8}$/.test(date)) { out.tableStatus = 'unreplayable: no date'; return out; }
  out.tradeDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`;
  const table = doc.tables.find(t => marketOf(t) === market);
  let parsed;
  try { parseOfficialCloses(doc, market, out.tradeDate); parsed = parseEarlyRows(doc, market, out.tradeDate); }
  catch (error) { out.tableStatus = `parser threw ${error.code ?? error.name}: ${error.message}`; }
  const index = table.fields.indexOf(codeField(market));
  for (const code of criticals) {
    const record = table.data?.find(row => row[index] === code);
    if (!record) { out.rows.push({ code, status: 'no-original-row' }); continue; }
    const raw = rawQuote(table, record, market);
    const sign = market === 'TWSE' ? String(raw.sign).replace(/<[^>]*>/g, '').trim() : null;
    const base = { code, raw: { sign: raw.sign, change: raw.change, close: raw.close }, signX: sign === 'X' };
    if (!parsed) { out.rows.push({ ...base, status: 'parse-failed', reason: out.tableStatus }); continue; }
    const row = parsed.find(r => r.code === code);
    if (!row) {
      // Independent of the parser: a plain positive decimal close must not be dropped.
      const plain = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(String(raw.close).trim()) && Number(String(raw.close).replaceAll(',', '')) > 0;
      out.rows.push(plain ? { ...base, status: 'dropped-valid-close', reason: 'original close is a valid positive decimal but the parser omitted the row' } : { ...base, status: 'no-usable-close' });
      continue;
    }
    out.rows.push(Number.isFinite(row.dailyChangePct) ? { ...base, status: 'parsed', dailyChangePct: row.dailyChangePct }
      : { ...base, status: 'silent-null', reason: 'dailyChangePct is not a finite number' });
  }
  return out;
}
export function violations(results) {
  return results.flatMap(r => [
    ...(r.tableStatus.startsWith('unreplayable') ? [`${r.label}: ${r.tableStatus}`] : []),
    ...r.rows.filter(row => ['parse-failed', 'silent-null', 'dropped-valid-close'].includes(row.status))
      .map(row => `${r.label} (${r.market} ${r.tradeDate}) stock ${row.code}: ${row.status} - ${row.reason}; raw sign=${brief(row.raw.sign)} change=${brief(row.raw.change)} close=${brief(row.raw.close)}`),
  ]);
}
const assertClean = results => { const bad = violations(results); assert.deepEqual(bad, [], bad.join('\n')); };

const corpus = discoverCorpus();
const replayable = corpus.filter(item => !item.empty);
const results = replayable.map(item => replay(item));
const inScope = item => /^(lecture\/新手投資講座\/industry-map\/(test|archive)\/|docs\/specs\/imap\/reviews\/evidence\/)/.test(item.label);

test('corpus discovery finds stored official close tables by directory scan', () => {
  assert.ok(replayable.length >= 16, `only ${replayable.length} tables discovered`);
  for (const market of ['TWSE', 'TPEx']) assert.ok(replayable.some(item => item.market === market), `${market} missing`);
  assert.ok(corpus.some(item => item.label.includes('/test/fixtures/gdata03-prod/')), 'gdata03-prod fixtures not scanned');
  assert.ok(corpus.some(item => item.label.includes('/archive/')), 'archive originals not scanned');
  t_diag('discovered', replayable.map(item => `${item.market} ${item.doc.date} ${item.label}`));
});
function t_diag(name, value) { process.stdout.write(`# ${name}: ${JSON.stringify(value)}\n`); }

test('replay matches the JC-83 hand inventory: 16 data tables in test/archive/evidence scope', () => {
  const scoped = replayable.filter(inScope);
  assert.equal(scoped.length, 16, scoped.map(item => item.label).join('\n'));
  t_diag('emptyTablesInScope', corpus.filter(item => item.empty && inScope(item)).length);
});

test('every stored table replays: no critical stock row throws or silently becomes null', () => {
  assertClean(results);
});

test('each critical stock is either parsed or explicitly absent/unusable in the original', () => {
  for (const r of results) for (const row of r.rows)
    assert.ok(['parsed', 'no-original-row', 'no-usable-close'].includes(row.status), `${r.label} ${row.code}: ${row.status}`);
  const parsedCount = results.reduce((n, r) => n + r.rows.filter(row => row.status === 'parsed').length, 0);
  assert.ok(parsedCount > 0, 'no critical row parsed from any original');
  t_diag('criticalRowsParsed', parsedCount);
});

test('2330 sign X on 2026-09-16 stays in the corpus and parses to a finite change', () => {
  const hit = results.find(r => r.label.endsWith('proof-extension/raw/twse-20260916.json'));
  assert.ok(hit, 'archived 9/16 TWSE table not discovered');
  const row = hit.rows.find(r => r.code === '2330');
  assert.equal(row.status, 'parsed'); assert.equal(row.signX, true);
});

// ---- 除息/除權 rows: stored originals must stay on the JC-83 rejection branch ----
test('stored 除息/除權 change cells stay rejected (null), never silently turned into a number', () => {
  let seen = 0;
  for (const item of replayable.filter(x => x.market === 'TPEx')) {
    const date = String(item.doc.date).replaceAll('/', ''); const tradeDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`;
    const table = item.doc.tables.find(x => marketOf(x) === 'TPEx'); const at = name => table.fields.indexOf(name);
    const rows = parseEarlyRows(item.doc, 'TPEx', tradeDate);
    for (const rec of table.data) {
      if (!/除息|除權/.test(String(rec[at('漲跌')]))) continue;
      const row = rows.find(r => r.code === rec[at('代號')]); if (!row) continue; // no usable close
      seen++; assert.equal(row.dailyChangePct, null, `${item.label} stock ${row.code}: ${brief(rec[at('漲跌')])} must stay rejected`);
    }
  }
  assert.ok(seen > 0, 'no 除息/除權 row found in stored TPEx originals');
  t_diag('exRightsRowsRejected', seen);
});
for (const text of ['除息 ', '除權 ']) test(`negative control: critical stock 3491 with "${text.trim()}" is reported with table, stock and raw value`, () => {
  const bad = violations([replay(synthetic('TPEx', ['3491', 'TEST', '100.00', text]), ['3491'])]);
  assert.equal(bad.length, 1); assert.match(bad[0], /stock 3491: silent-null/); assert.ok(bad[0].includes(text.trim()));
});

// ---- X rows keep their official-sign traceability marker -------------------
async function earlyWith(t, tradeDate, market, label, realRow) {
  const root = await mkdtemp(join(tmpdir(), 'TEST-SYNTHETIC-jc87-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.mock.method(globalThis, 'fetch', () => assert.fail('external HTTP forbidden'));
  const urls = officialCloseUrls(tradeDate); const stamp = tradeDate.replaceAll('-', '');
  const docs = Object.fromEntries(['TWSE', 'TPEx'].map(m => [m, { provenance: 'TEST/SYNTHETIC', stat: 'OK', date: stamp, tables: [{
    fields: m === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
    data: codes.filter(code => (code === '3491' ? 'TPEx' : 'TWSE') === m).map(code => code === realRow.code && m === market
      ? realRow.record : m === 'TWSE' ? [code, 'TEST stock', '100.00', '<p> </p>', '0.00'] : [code, 'TEST stock', '100.00', '0.00']) }] }]));
  return ingestEarlyMarket({ tradeDate, calendar: defaultCalendar(), judgment, root, fetchImpl: async url =>
    Response.json(docs[url === urls.TWSE ? 'TWSE' : 'TPEx']) });
}
for (const r of results) for (const row of r.rows.filter(x => x.status === 'parsed' && x.signX)) {
  test(`stored X row ${row.code} (${r.label}) keeps "official sign X" marker through the early path`, async t => {
    const doc = corpus.find(item => item.label === r.label).doc;
    const table = doc.tables.find(x => marketOf(x) === 'TWSE');
    const record = table.data.find(rec => rec[table.fields.indexOf('證券代號')] === row.code);
    // Keep the original sign/change/close bytes; only the table width is normalised.
    const at = name => table.fields.indexOf(name);
    const copy = [row.code, 'TEST stock', record[table.fields.findIndex(f => /^收盤/.test(f))], record[at('漲跌(+/-)')], record[at('漲跌價差')]];
    const { snapshot } = await earlyWith(t, r.tradeDate, 'TWSE', r.label, { code: row.code, record: copy });
    assert.ok(snapshot.source.limitations.includes('official sign X: ' + row.code));
  });
}

// ---- negative controls: synthetic unknown symbols must turn the replay red --
function synthetic(market, record) {
  return { label: 'TEST/SYNTHETIC negative control', market, doc: { provenance: 'TEST/SYNTHETIC', stat: 'OK', date: '20261118',
    tables: [{ fields: market === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'], data: [record] }] } };
}
for (const [name, item] of [
  ['full-width ＋ sign on 2344', synthetic('TWSE', ['2344', 'TEST', '100.00', '＋', '1.00'])],
  ['HTML tag as change on 2344', synthetic('TWSE', ['2344', 'TEST', '100.00', '+', '<b>1.00</b>'])],
  ['full-width ＋ change on TPEx 3491', synthetic('TPEx', ['3491', 'TEST', '100.00', '＋1.00'])],
  ['dash placeholder on 2330', synthetic('TWSE', ['2330', 'TEST', '100.00', '+', '--'])],
]) test(`negative control: ${name} makes the replay fail and names table, stock and raw value`, () => {
  const bad = violations([replay(item)]);
  assert.equal(bad.length, 1, bad.join('\n'));
  assert.match(bad[0], /TEST\/SYNTHETIC negative control/); assert.match(bad[0], /stock (2344|3491|2330): (parse-failed|silent-null)/);
  assert.match(bad[0], /raw sign=.*change=/);
  assert.throws(() => assertClean([replay(item)]), /stock (2344|3491|2330)/);
});

test('negative control: a stock absent from the original is reported as absent, not as a failure', () => {
  const item = synthetic('TWSE', ['9999', 'TEST', '100.00', '+', '1.00']);
  const r = replay(item);
  assert.ok(r.rows.every(row => row.status === 'no-original-row'));
  assert.deepEqual(violations([r]), []);
});

test('negative control: a valid close the parser omits is flagged, a placeholder close is not', () => {
  const halted = synthetic('TWSE', ['2344', 'TEST', '--', '+', '1.00']);
  halted.doc.tables[0].data.push(['9999', 'TEST', '100.00', '+', '1.00']);
  assert.equal(replay(halted, ['2344']).rows[0].status, 'no-usable-close');
  const r = replay(synthetic('TWSE', ['2344', 'TEST', '100.00', '+', '1.00']), ['2344']); assert.equal(r.rows[0].status, 'parsed');
  // Simulate a parser regression by hiding the row the parser would return.
  const lost = { ...r, rows: [{ ...r.rows[0], status: 'dropped-valid-close', reason: 'x' }] };
  assert.match(violations([lost])[0], /dropped-valid-close/);
});

test('negative control: sign X with parseable change is accepted, not flagged', () => {
  const r = replay(synthetic('TWSE', ['2344', 'TEST', '100.00', '<p>X</p>', '0.00']), ['2344']);
  assert.equal(r.rows[0].status, 'parsed'); assert.deepEqual(violations([r]), []);
});
