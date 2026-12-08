import { canonicalJson, sha256, weekdayLabel, requireGate, GateError } from '../lib/core-data.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { parseDecimal } from '../lib/valuation-math.mjs';
import { fetchJson } from './raw-store.mjs';
import { isTradeDate } from './calendar.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { decimal, validClose, equalDecimal, parseOfficialCloses, officialEvent } from './market-ingest.mjs';

// Ephemeral diagnostics: valid snapshot bytes stay unchanged, and failed rows
// retain their original quote only until the critical-stock gate projects it.
const officialChanges = new WeakMap();
const unsignedChange = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
const officialFetches = new WeakSet();

export function officialCloseUrls(tradeDate) {
  weekdayLabel(tradeDate);
  return {
    TWSE: `https://www.twse.com.tw/exchangeReport/MI_INDEX?response=json&date=${tradeDate.replaceAll('-', '')}&type=ALLBUT0999`,
    TPEx: `https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=${tradeDate.replaceAll('-', '/')}&response=json`
  };
}
// A hard network boundary: early mode cannot reach FinMind, even accidentally.
export function earlyFetch(fetchImpl = fetch) {
  if (officialFetches.has(fetchImpl)) return fetchImpl;
  const maxAttempts = 3;
  const attemptTimeoutMs = 45_000;
  const retryDelaysMs = [1_000, 3_000];

  const readWithAbort = async (signal, read) => {
    signal.throwIfAborted();
    const { promise, reject } = Promise.withResolvers();
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    try {
      // Also bound alternate transports whose body reader ignores its signal.
      return await Promise.race([promise, Promise.resolve().then(() => {
        signal.throwIfAborted();
        return read();
      })]);
    } finally {
      signal.removeEventListener('abort', abort);
    }
  };

  const wrapped = async (url, options) => {
    const parsed = new URL(url);
    requireGate(['www.twse.com.tw', 'openapi.twse.com.tw', 'www.tpex.org.tw'].includes(parsed.hostname), 'IMAP_EARLY_NETWORK_FORBIDDEN', 'early endpoint forbidden');
    requireGate(!options?.headers?.Authorization, 'IMAP_EARLY_NETWORK_FORBIDDEN', 'early authorization forbidden');
    // Only idempotent official reads are retried. A content/status failure
    // returns immediately to the unchanged fetchJson and admission gates.
    if (options?.method && options.method.toUpperCase() !== 'GET') return fetchImpl(url, options);
    const callerSignal = options?.signal;
    const cancellation = new AbortController();
    const forwardCancellation = () => {
      // fetchJson's shared timeout is replaced by the per-attempt deadline.
      if (callerSignal.reason?.name !== 'TimeoutError') cancellation.abort(callerSignal.reason);
    };
    if (callerSignal?.aborted) forwardCancellation();
    else callerSignal?.addEventListener('abort', forwardCancellation, { once: true });
    try {
      let cause; let lastFailure; let attempts = 0;
      while (attempts < maxAttempts) {
        attempts++;
        const deadline = new AbortController();
        const signal = AbortSignal.any([deadline.signal, cancellation.signal]);
        const deadlineTimer = setTimeout(() => {
          deadline.abort(new DOMException('The operation timed out', 'TimeoutError'));
        }, attemptTimeoutMs);
        try {
          let response;
          try { response = await readWithAbort(signal, () => fetchImpl(url, { ...options, signal })); }
          catch (error) {
            if (error instanceof GateError) throw error;
            cause = new GateError('G-CAL-01', 'endpoint unavailable; market status unknown'); lastFailure = 'network';
          }
          if (response) {
            const { status, statusText, headers } = response;
            if (!response.ok) {
              if (callerSignal?.aborted && callerSignal.reason?.name === 'TimeoutError') {
                // The caller deadline elapsed before headers, so no body read had begun.
                deadline.abort(callerSignal.reason);
                cause = new GateError('G-CAL-01', 'endpoint unavailable; market status unknown'); lastFailure = 'network';
                break;
              }
              const sourceBody = response.body;
              if (!callerSignal || !sourceBody || sourceBody.locked || response.bodyUsed) return response;
              // Stream HTTP errors to fetchJson under its original deadline.
              // The pipe cancels the upstream body and releases its listener on completion.
              const body = sourceBody.pipeThrough(new TransformStream(), { signal: callerSignal });
              return new Response(body, { status, statusText, headers });
            }
            let bytes;
            try { bytes = await readWithAbort(signal, () => response.arrayBuffer()); }
            catch (error) {
              if (error instanceof GateError) throw error;
              cause = new GateError('G-CAL-01', 'response body unavailable'); lastFailure = 'body';
            }
            // All bytes are now local, so fetchJson can read them after its timeout.
            if (bytes !== undefined) return new Response(bytes.byteLength ? bytes : null,
              { status, statusText, headers });
          }
        } finally {
          clearTimeout(deadlineTimer);
        }
        if (attempts === maxAttempts || cancellation.signal.aborted) break;
        await new Promise(resolve => {
          const finish = () => {
            clearTimeout(timer);
            cancellation.signal.removeEventListener('abort', finish);
            resolve();
          };
          const timer = setTimeout(finish, retryDelaysMs[attempts - 1]);
          cancellation.signal.addEventListener('abort', finish, { once: true });
        });
        if (cancellation.signal.aborted) break;
      }
      const error = new GateError('G-CAL-01', 'official source read failed', { cause });
      error.officialSourceRead = { attempts, maxAttempts, lastFailure };
      throw error;
    } finally {
      callerSignal?.removeEventListener('abort', forwardCancellation);
    }
  };
  officialFetches.add(wrapped); return wrapped;
}
export function parseEarlyRows(doc, market, tradeDate) {
  const closes = parseOfficialCloses(doc, market, tradeDate);
  const codeField = market === 'TWSE' ? '證券代號' : '代號';
  const table = doc.tables.find(t => t.fields?.includes(codeField) && t.fields.some(f => /^收盤/.test(f)));
  const index = name => table.fields.indexOf(name);
  const rows = [];
  for (const record of table.data) {
    const code = record[index(codeField)]; if (!closes.has(code)) continue;
    // Decimal strings match full-market price representation without binary rounding.
    const close = closes.get(code).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
    const quote = { market, tradeDate, close: record[table.fields.findIndex(field => /^收盤/.test(field))],
      sign: market === 'TWSE' ? record[index('漲跌(+/-)')] : null,
      change: record[index(market === 'TWSE' ? '漲跌價差' : '漲跌')] };
    let row;
    let change;
    try {
      if (market === 'TWSE') {
        const sign = String(record[index('漲跌(+/-)')]).replace(/<[^>]*>/g, '').trim();
        requireGate(['+', '-', '', 'X'].includes(sign), 'G-DATA-05', 'official change sign unknown');
        const rawChange = String(quote.change).trim();
        quote.signX = sign === 'X';
        requireGate(unsignedChange.test(quote.signX ? rawChange.replace(/^[+-]/, '') : rawChange), 'G-DATA-05', 'official change invalid');
        change = Number(decimal(quote.signX ? rawChange.replace(/^\+/, '') : rawChange)) * (sign === '-' ? -1 : 1);
        requireGate(sign !== '' || change === 0, 'G-DATA-05', 'official change sign missing');
      } else {
        // TPEx may include an explicit positive sign; the exact decimal parser
        // intentionally accepts only its canonical representation.
        const rawChange = String(record[index('漲跌')]).trim();
        requireGate(unsignedChange.test(rawChange.replace(/^[+-]/, '')), 'G-DATA-05', 'official change invalid');
        change = Number(decimal(rawChange.replace(/^\+/, '')));
      }
      const end = parseDecimal(close); const delta = parseDecimal(String(change));
      const prior = end.n * delta.d - delta.n * end.d;
      requireGate(Number.isFinite(change) && prior > 0n, 'G-DATA-05', 'official change invalid');
      row = { code, name: record[index(market === 'TWSE' ? '證券名稱' : '名稱')], market, close,
        date: tradeDate, dateLabel: weekdayLabel(tradeDate), dailyChangePct: Number(delta.n * end.d * 100n) / Number(prior) };
    } catch (error) {
      // Keep unknown changes visible; critical rows fail G-DATA-05 below.
      quote.error = error instanceof GateError ? error : new GateError('G-DATA-05', 'official change invalid');
      row = { code, market, close, date: tradeDate, dateLabel: weekdayLabel(tradeDate), dailyChangePct: null };
    }
    officialChanges.set(row, quote); rows.push(row);
  }
  return rows;
}
export function validateCriticalMarket(snapshot, { expectedTradeDate, calendar, criticalCodes: codes, scope } = {}) {
  requireGate(scope === 'critical-early' && snapshot?.schema === 'imap.critical-market/v1', 'G-DATA-03', 'critical scope/schema mismatch');
  requireGate(isTradeDate(expectedTradeDate, calendar), 'G-CAL-01', 'trade date unknown/closed');
  requireGate(snapshot.tradeDate === expectedTradeDate && snapshot.tradeDateLabel === weekdayLabel(expectedTradeDate), 'G-DATA-01', 'critical date mismatch');
  requireGate(snapshot.calendarSha256 === sha256(canonicalJson(calendar)) && snapshot.source.status === 'complete', 'G-CAL-01', 'critical calendar/source unknown');
  const stocks = snapshot.stocks;
  requireGate(canonicalJson(stocks.map(r => r.code).sort()) === canonicalJson(codes) && new Set(stocks.map(r => r.code)).size === stocks.length,
    'G-DATA-03', 'critical coverage/identity incomplete', () => ({ affectedStockCodes: [...codes.filter(code => !stocks.some(row => row.code === code)), ...stocks.filter((row, i) => !codes.includes(row.code) || stocks.findIndex(other => other.code === row.code) !== i).map(row => row.code)] }));
  for (const row of stocks) {
    requireGate(['TWSE', 'TPEx'].includes(row.market), 'G-DATA-03', 'critical market invalid', { affectedStockCodes: [row.code] });
    requireGate(row.date === expectedTradeDate && row.dateLabel === weekdayLabel(expectedTradeDate), 'G-DATA-01', 'critical row date mismatch');
    requireGate(validClose(row.close), 'G-DATA-02', 'critical close invalid');
    const changeGate = (condition, detail) => {
      if (condition) return;
      const quote = officialChanges.get(row);
      const error = new GateError('G-DATA-05', detail, { affectedStockCodes: [row.code], cause: quote?.error });
      if (quote) {
        const { error: cause, ...raw } = quote;
        error.officialChange = { ...raw, rawSha256: snapshot.source.rawSha256['official-' + row.market] };
      }
      throw error;
    };
    changeGate(typeof row.dailyChangePct === 'number' && Number.isFinite(row.dailyChangePct), 'critical daily change unknown');
    if (Math.abs(row.dailyChangePct) > 10) changeGate(snapshot.events.some(e => officialEvent(e, row.code, expectedTradeDate, 'price-exception')), 'price limit exception lacks official record');
    const anchor = snapshot.anchors.checked.find(a => a.code === row.code);
    requireGate(anchor?.match === true && anchor.provider === row.market.toLowerCase() && anchor.date === expectedTradeDate
      && equalDecimal(anchor.officialClose, row.close) && equalDecimal(anchor.close, row.close), 'G-DATA-04', 'critical official provenance mismatch');
  }
  requireGate(snapshot.anchors.checked.length === codes.length && snapshot.source.rawSha256['official-TWSE'] && snapshot.source.rawSha256['official-TPEx'], 'G-DATA-04', 'critical official provenance missing');
  validateSnapshot('critical-market', snapshot, 'G-DATA-03');
  return { status: 'PASS' };
}
export async function ingestEarlyMarket({ tradeDate, calendar, judgment, root, fetchImpl = fetch, events = [] }) {
  requireGate(isTradeDate(tradeDate, calendar), 'G-CAL-01', 'requested day closed');
  const codes = criticalCodes(judgment); const all = []; const rawSha256 = {}; const endpoints = [];
  for (const [market, url] of Object.entries(officialCloseUrls(tradeDate))) {
    let response;
    try { response = await fetchJson(url, { root, fetchImpl: earlyFetch(fetchImpl) }); }
    catch (error) { if (error.code === 'G-CAL-01') throw new GateError('IMAP_EARLY_NOT_AVAILABLE_EMPTY', 'official unavailable', { cause: error }); throw error; }
    let rows;
    try { rows = parseEarlyRows(response.data, market, tradeDate); }
    catch (error) { throw new GateError(error.code === 'G-DATA-01' ? 'IMAP_EARLY_NOT_AVAILABLE_DATE' : 'IMAP_EARLY_NOT_AVAILABLE_EMPTY', 'official not yet available', { cause: error }); }
    all.push(...rows); rawSha256['official-' + market] = response.rawSha256;
    endpoints.push({ market, url, responseBytes: Buffer.byteLength(response.sourceBytes), parsedRows: rows.length, tradeDateLabel: weekdayLabel(tradeDate), rawSha256: response.rawSha256 });
  }
  requireGate(new Set(all.map(r => r.code)).size === all.length, 'G-DATA-03', 'official cross-market duplicate', () => ({ affectedStockCodes: all.filter((row, i) => all.findIndex(other => other.code === row.code) !== i).map(row => row.code) }));
  const stocks = all.filter(row => codes.includes(row.code)).sort((a, b) => a.code.localeCompare(b.code));
  requireGate(stocks.length === codes.length, 'IMAP_EARLY_NOT_AVAILABLE_CRITICAL', 'critical close not yet available');
  const snapshot = { schema: 'imap.critical-market/v1', tradeDate, tradeDateLabel: weekdayLabel(tradeDate), calendarSha256: sha256(canonicalJson(calendar)),
    source: { provider: 'official-critical', status: 'complete', rawSha256 }, stocks, events,
    anchors: { checked: stocks.map(row => ({ code: row.code, date: tradeDate, dateLabel: weekdayLabel(tradeDate), provider: row.market.toLowerCase(), close: row.close, officialClose: row.close, match: true })) } };
  // Owner ruling relayed in JC-83: compute a parseable X delta, retaining the
  // official non-comparable sign in existing source metadata and raw binding.
  const signX = stocks.filter(row => officialChanges.get(row)?.signX).map(row => 'official sign X: ' + row.code);
  if (signX.length) snapshot.source.limitations = signX;
  validateCriticalMarket(snapshot, { expectedTradeDate: tradeDate, calendar, criticalCodes: codes, scope: 'critical-early' });
  return { snapshot, endpoints };
}
