import test from 'node:test';
import assert from 'node:assert/strict';
import { GateError } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { stopDetail, STOP_STOCK_LIMIT } from '../../lecture/新手投資講座/industry-map/pipeline/stop-detail.mjs';
import { calendarCheckCodes, changeCheckCodes, dataCheckGroups, stopDiagnosticCodes } from '../../lecture/新手投資講座/industry-map/pipeline/stop-checks.mjs';
import { stopDetailLabel } from './monitor-health.mjs';
import { safeText } from './production-monitor.mjs';

test('JC-52 six fields preserve actual data/calendar/early catalogue diagnostics', () => {
  for (const [gate, subcase, step] of [['G-DATA-03', 'duplicate official code', 'S4'], ['G-CAL-01', 'calendar source binding', 'S1'], ['IMAP_EARLY_NOT_AVAILABLE_CRITICAL', 'official unavailable', 'S4']]) {
    const detail = stopDetail(new GateError(gate, subcase, { affectedStockCodes: ['2330'] }), { step });
    const text = stopDetailLabel(detail);
    for (const key of ['gate', 'code', 'subcase', 'message', 'step']) assert.ok(text.includes(`${key}：${detail[key] ?? '未記錄'}`), key);
    assert.match(text, /affectedStockCodes：2330/);
  }
});
test('JC-52 missing/legacy fields show explicit unknown for every slot', () => {
  for (const detail of [undefined, null, {}, { gate: null, code: null, subcase: null, affectedStockCodes: null, message: null, step: null }]) {
    const text = stopDetailLabel(detail);
    for (const key of ['gate', 'code', 'subcase', 'affectedStockCodes', 'message', 'step']) assert.ok(text.includes(`${key}：未記錄`), key);
  }
});
test('JC-52 display never forwards arbitrary strings, spoofed messages, stock identities or extra fields', () => {
  const secret = 'synthetic-secret-canary-DO-NOT-SEND';
  const trusted = stopDetail(new GateError('G-DATA-03', 'duplicate official code', { affectedStockCodes: ['2330'] }), { step: 'S4' });
  for (const value of [secret, `Bearer ${secret}`, `https://example.invalid/?token=${secret}`, `/etc/${secret}`]) {
    const fields = { gate: value, code: value, subcase: value, affectedStockCodes: ['2330', value], message: value, step: value, raw: value };
    const text = stopDetailLabel(fields); assert.ok(!text.includes(secret)); assert.ok(!text.includes('2330'));
    const forged = stopDetailLabel({ ...trusted, message: 'G-DATA-03: ' + value, step: value, raw: value });
    assert.match(forged, /message：未記錄/); assert.match(forged, /step：未記錄/); assert.ok(!forged.includes(secret));
  }
});
test('JC-52 stock limit is preserved and the worst reviewed text fits the notification budget', () => {
  const detail = stopDetail(new GateError('G-DATA-03', 'official universe change lacks effective announcement', { affectedStockCodes: Array.from({ length: 55 }, (_, n) => String(1000 + n)) }), { step: 'S6' });
  assert.equal(detail.affectedStockCodes.length, STOP_STOCK_LIMIT);
  const text = stopDetailLabel(detail);
  assert.ok(text.includes('1049')); assert.ok(!text.includes('1050')); assert.ok(text.length < 2000);
  assert.match(stopDetailLabel({ ...detail, affectedStockCodes: [] }), /affectedStockCodes：\[\]/);
});

test('JC-106: notification shows the literal run-live, publication, watchdog and rollback reason codes', () => {
  const now = new Date('2026-11-21T10:10:00+08:00');
  const codes = [
    'OK', 'G-CAL-01', 'G-DATA-01', 'G-DATA-02', 'G-DATA-03', 'G-DATA-04', 'G-DATA-05',
    'G-DET-01', 'G-DIFF-01', 'G-ENG-01', 'G-ENG-02', 'G-ENG-03', 'G-PROV-01', 'G-PUB-01',
    'G-REND-01', 'G-REND-02', 'G-REND-03', 'G-REND-04',
    'FINMIND_BUDGET_BUSY', 'FINMIND_CACHE_INVALID', 'FINMIND_CREDENTIAL_UNAVAILABLE', 'FINMIND_DAILY_LIMIT',
    'FINMIND_ENDPOINT_UNAVAILABLE', 'FINMIND_HTTP_ERROR', 'FINMIND_QUOTA_LOW', 'FINMIND_QUOTA_UNKNOWN',
    'FINMIND_REFRESH_LIMIT', 'FINMIND_REQUEST_INVALID', 'FINMIND_RESPONSE_INVALID', 'FINMIND_STATE_INVALID', 'FINMIND_TOKEN_REQUIRED',
    'IMAP_DEADLINE_MISSED', 'IMAP_EARLY_BEFORE_WINDOW', 'IMAP_EARLY_NETWORK_FORBIDDEN', 'IMAP_EARLY_NOT_AVAILABLE',
    'IMAP_EARLY_NOT_AVAILABLE_CRITICAL', 'IMAP_EARLY_NOT_AVAILABLE_DATE', 'IMAP_EARLY_NOT_AVAILABLE_EMPTY',
    'IMAP_HISTORICAL_REPLAY_FORBIDDEN', 'IMAP_LOCK_UNAVAILABLE', 'IMAP_PUBLISH_BUSY', 'IMAP_ROLLED_BACK',
    'IMAP_RUNTIME_ERROR', 'IMAP_RUN_BUSY', 'IMAP_STATUS_INVALID', 'SECRET_IN_RESPONSE',
  ];
  for (const reasonCode of codes) {
    const text = safeText('single-failure', now, null, reasonCode, { reasonCode });
    assert.ok(text.includes(`停止 reasonCode：${reasonCode}\n`), reasonCode);
  }
  const reasonCode = 'G-DATA-06_SYNTHETIC_SECRET_CANARY';
  const text = safeText('single-failure', now, null, reasonCode,
    { reasonCode, stopDetail: { gate: reasonCode, code: reasonCode, subcase: reasonCode, message: `Bearer ${reasonCode}` } });
  assert.ok(!text.includes(reasonCode));
  assert.match(text, /停止 reasonCode：未記錄/);
});

test('JC-106: every producer detail code survives the notification projection', t => {
  const emitted = new Set();
  for (const [gate, checks] of [['G-DATA-03', dataCheckGroups], ['G-DATA-05', changeCheckCodes], ['G-CAL-01', calendarCheckCodes]]) {
    for (const [subcase, code] of checks) {
      const detail = stopDetail(new GateError(gate, subcase), { step: 'S4' });
      assert.equal(detail.code, code);
      const text = stopDetailLabel(detail);
      assert.ok(text.includes(`code：${code}\n`), subcase);
      assert.ok(text.includes(`message：${detail.message}\n`), subcase);
      emitted.add(code);
      if (['D05_PRICE_EXCEPTION_UNAUTHENTICATED', 'SOURCE_ENDPOINT_UNAVAILABLE'].includes(code)) {
        t.diagnostic(JSON.stringify({ gate, code, message: detail.message, category: detail.category }));
      }
      if (code === 'SOURCE_ENDPOINT_UNAVAILABLE') assert.match(text, /分類：官方來源讀取失敗/);
    }
  }
  assert.deepEqual(emitted, stopDiagnosticCodes);
});
