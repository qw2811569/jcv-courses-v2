import test from 'node:test';
import assert from 'node:assert/strict';
import { carryDeadline, filingPolicyBindings } from '../../lecture/新手投資講座/industry-map/pipeline/filing-carry-policy.mjs';
import { seasonReadiness, latestPeriodEnd, loadRepresentatives } from './season-readiness.mjs';

// TEST / SYNTHETIC：代表公司全是合成，不代表任何真實申報資料。
const reps = [
  { code: 'T001', name: 'TEST-SYNTHETIC-GENERAL' },
  { code: 'T002', name: 'TEST-SYNTHETIC-KY' },
  { code: 'T003', name: 'TEST-SYNTHETIC-FH' },
];
const explicit = { T003: 'financial-holding' };
const run = date => seasonReadiness({ date, representatives: reps, explicitCategories: explicit });
const by = (result, code) => result.stocks.find(row => row.code === code);

test('JC-88 期末選擇：四種季末與跨年，資料觀察日必須晚於期末', () => {
  assert.equal(latestPeriodEnd('2026-04-01'), '2026-03-31');
  assert.equal(latestPeriodEnd('2026-07-01'), '2026-06-30');
  assert.equal(latestPeriodEnd('2026-10-01'), '2026-09-30');
  assert.equal(latestPeriodEnd('2027-01-01'), '2026-12-31');
  assert.equal(latestPeriodEnd('2026-12-31'), '2026-09-30', '期末當天還不算新季');
  assert.equal(latestPeriodEnd('2026-01-01'), '2025-12-31');
  assert.equal(latestPeriodEnd('2027-03-31'), '2026-12-31');
  assert.equal(latestPeriodEnd('2027-04-01'), '2027-03-31');
});

test('JC-88 正件：03-31／06-30／09-30 期末 carryDeadline 支援，且與 JC-60 生產值一致', () => {
  for (const date of ['2026-04-01', '2026-07-01', '2026-10-01']) {
    const result = run(date);
    assert.ok(result.stocks.every(row => row.carryDeadlineResult === 'SUPPORTED'), date);
    assert.equal(result.summary.carryUnsupportedCount, 0);
    assert.equal(result.summary.annualPeriod, false);
  }
  // 09-30 期末：一般／第一上市 11/16→11/19，金控 11/30→12/03（docs/specs/imap/2026-11-17-filing-carry-activation.md）
  const q3 = run('2026-11-15');
  assert.deepEqual([by(q3, 'T001').legalDeadline, by(q3, 'T001').carryUntil], ['2026-11-16', '2026-11-19']);
  assert.deepEqual([by(q3, 'T002').legalDeadline, by(q3, 'T002').carryUntil], ['2026-11-16', '2026-11-19']);
  assert.deepEqual([by(q3, 'T003').legalDeadline, by(q3, 'T003').carryUntil], ['2026-11-30', '2026-12-03']);
  assert.equal(by(q3, 'T003').category, 'financial-holding');
  assert.equal(by(q3, 'T002').categorySource, 'heuristic:name-suffix-KY');
});

test('JC-88 負件：12-31 年報期末 UNSUPPORTED，法定期限留 pending 並寫明要誰提供', () => {
  const result = run('2027-02-15');
  assert.equal(result.expectedPeriodEnd, '2026-12-31');
  assert.equal(result.summary.annualPeriod, true);
  assert.equal(result.summary.carryUnsupportedCount, 3);
  assert.equal(result.summary.verdict, 'RISK_STOP_IF_ANY_REP_MISSING_NO_CARRY');
  for (const row of result.stocks) {
    assert.equal(row.carryDeadlineResult, 'UNSUPPORTED');
    assert.equal(row.unsupportedReason, 'quarter unsupported');
    assert.equal(row.legalDeadline, 'pending');
    assert.equal(row.statutoryDeadline.status, 'pending');
    assert.match(row.statutoryDeadline.needs, /本人或 Assistant/);
    assert.equal(row.missingFilingOutcome, 'STOP_G-DATA-03');
    assert.equal(row.inStopIfMissingWindow, true);
    assert.equal(row.carryUntil, null);
  }
});

test('JC-88 邊界：年報窗口 2027-01-01 起、到 03-31 為止；04-01 換成 Q1 支援季', () => {
  assert.equal(run('2026-12-31').summary.annualPeriod, false, '12/31 當天仍是 Q3');
  assert.equal(run('2027-01-01').summary.annualPeriod, true);
  assert.equal(run('2027-03-31').summary.annualPeriod, true);
  const q1 = run('2027-04-01');
  assert.equal(q1.expectedPeriodEnd, '2027-03-31');
  assert.equal(q1.summary.carryUnsupportedCount, 0);
  assert.equal(q1.summary.verdict, 'CARRY_POSSIBLE_IF_POLICY_INSTALLED');
});

test('JC-88 法定期限前一天與後一天：Q3（09-30 期末）與 Q1 2027（03-31 期末）', () => {
  // 一般公司：法定日 11/14 週六 → 順延到 11/16，carryUntil 11/19
  const dayBefore = run('2026-11-15'), onLegal = run('2026-11-16'), after = run('2026-11-17'), lastCarry = run('2026-11-19'), past = run('2026-11-20');
  for (const result of [dayBefore, onLegal, after, lastCarry]) {
    assert.equal(by(result, 'T001').inCarryWindow, true);
    assert.equal(by(result, 'T001').missingFilingOutcome, 'CARRY_ONLY_IF_POLICY_INSTALLED_ELSE_STOP_G-DATA-03');
  }
  assert.equal(by(past, 'T001').inCarryWindow, false);
  assert.equal(by(past, 'T001').pastCarryWindow, true);
  assert.equal(by(past, 'T001').missingFilingOutcome, 'STOP_G-DATA-03');
  assert.equal(by(past, 'T003').inCarryWindow, true, '金控至 12/03，同日仍在窗口');
  // Q1 2027：03-31 + 45 = 05-15（週六）→ 05-17，carryUntil 05-20
  const q1 = run('2027-05-14');
  assert.deepEqual([by(q1, 'T001').legalDeadline, by(q1, 'T001').carryUntil], ['2027-05-17', '2027-05-20']);
  assert.equal(by(run('2027-05-20'), 'T001').inCarryWindow, true);
  assert.equal(by(run('2027-05-21'), 'T001').pastCarryWindow, true);
  assert.equal(by(run('2027-05-21'), 'T001').inStopIfMissingWindow, false, '已過窗口＝逾期，不是季節性窗口');
});

test('JC-88 換季日未知：04-01 起仍列出「交易所還在服務年報」情境；可明確指定來源季別', () => {
  const q1 = run('2027-04-01');
  assert.equal(q1.summary.verdict, 'CARRY_POSSIBLE_IF_POLICY_INSTALLED');
  assert.equal(q1.summary.worstCaseVerdict, 'RISK_STOP_IF_ANY_REP_MISSING_NO_CARRY', '若交易所還在放 12-31，年報風險不能被日期清除');
  assert.deepEqual(q1.scenarios.map(row => row.servedPeriodEnd), ['2027-03-31', '2026-12-31']);
  // 類似 10/30 真原件：日期已過 09-30，但來源仍全是 Q2（06-30）
  const pre = seasonReadiness({ date: '2026-10-30', representatives: reps, explicitCategories: explicit, servedPeriodEnd: '2026-06-30' });
  assert.equal(pre.summary.servedPeriodEnd, '2026-06-30');
  assert.equal(pre.scenarios.length, 1);
  assert.throws(() => seasonReadiness({ date: '2026-10-30', representatives: reps, servedPeriodEnd: '2025-12-31' }), /servedPeriodEnd/);
});

test('JC-88 負件：日曆涵蓋不足是輸入錯誤，不能冒充成年報規則缺失', () => {
  const shortCalendar = { from: '2026-01-01', through: '2026-12-31', holidays: [] };
  assert.throws(() => seasonReadiness({ date: '2027-05-14', representatives: reps, explicitCategories: explicit, calendar: shortCalendar }), /calendar/);
});

test('JC-88 負件：無效日期與無效期末被拒絕', () => {
  assert.throws(() => run('2027-02-30'), RangeError);
  assert.throws(() => run('2027/02/15'), TypeError);
});

test('JC-88 守門：現有 carryDeadline 對 12-31 仍拋 quarter unsupported，且 JC-60 綁定 SHA 未變', () => {
  const calendar = { from: '2027-03-31', through: '2027-06-30', holidays: [] };
  assert.throws(() => carryDeadline({ targetPeriodEnd: '2026-12-31', graceDays: 3, calendar }, 'general'), /quarter unsupported/);
  // 若有人改了 17 個綁定檔，已安裝的沿用政策即失效；此處提早在 CI 發現。
  assert.equal(filingPolicyBindings().implementationSha256, 'c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae');
});

test('JC-88 預設代表公司取自 judgment 2026-10-09-c（20 檔，2883 為金控）', () => {
  const real = loadRepresentatives();
  assert.equal(real.length, 20);
  const result = seasonReadiness({ date: '2027-02-15', representatives: real });
  assert.equal(result.summary.stockCount, 20);
  assert.equal(result.summary.carryUnsupportedCount, 20);
  assert.equal(result.stocks.find(row => row.code === '2883').category, 'financial-holding');
  assert.equal(result.stocks.find(row => row.code === '6781').category, 'first-listed');
});
