#!/usr/bin/env node
// JC-88 申報季就緒檢查（唯讀、離線）。只 import 現有 carryDeadline，不改 industry-map/ 任何檔。
// 用法：node scripts/imap/season-readiness.mjs --date 2027-02-15 [--judgment <path>] [--categories <json>] [--calendar <json>] [--grace-days 3]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dateValue, offsetDate } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { carryDeadline } from '../../lecture/新手投資講座/industry-map/pipeline/filing-carry-policy.mjs';

const DEFAULT_JUDGMENT = new URL('../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json', import.meta.url);
const QUARTER_ENDS = ['03-31', '06-30', '09-30', '12-31'];
// 出處：filing-carry-policy.mjs carryDeadline() 的 days 表（general/first-listed 45、financial-holding 60）。
// 年報（12-31）沒有 repo 內的法定規則：JC-86 §1.3 只寫「2027-03-31」，那是研究文件的轉述，不是規則來源，所以一律 pending。
const ANNUAL_PENDING = {
  status: 'pending',
  needs: '本人或 Assistant 提供年報（含金控）法定申報期限的原文出處；repo 內沒有，腳本不自行編',
  mentionedBy: 'docs/specs/imap/2026-11-19-pattern-language-fit-and-timeline.md §1.3（轉述 2027-03-31，非規則來源）',
};
const CALENDAR_ASSUMPTION = '只排除週六日、無國定假日；真日曆需維運提供（pending），傳 --calendar 可覆蓋';

const isoDate = value => { dateValue(value); return value; };

/** 小於 date 的最近一個季末（資料觀察日必須晚於期末）。 */
export function latestPeriodEnd(date) {
  isoDate(date);
  const year = Number(date.slice(0, 4));
  const candidates = [];
  for (const y of [year - 1, year]) for (const q of QUARTER_ENDS) candidates.push(`${y}-${q}`);
  return candidates.filter(end => end < date).at(-1);
}
export function previousPeriodEnd(end) {
  const index = QUARTER_ENDS.indexOf(end.slice(5));
  if (index < 0) throw Error('not a quarter end');
  return index === 0 ? `${Number(end.slice(0, 4)) - 1}-12-31` : `${end.slice(0, 4)}-${QUARTER_ENDS[index - 1]}`;
}
/** 類別：explicit 優先；否則 2883 → 金控、名稱含 -KY → 第一上市、其餘一般（啟發式，標明來源）。 */
export function classify(rep, explicit = {}) {
  if (explicit[rep.code]) return { category: explicit[rep.code], categorySource: 'explicit' };
  if (rep.code === '2883') return { category: 'financial-holding', categorySource: 'heuristic:2883' };
  if (/-KY$/i.test(rep.name ?? '')) return { category: 'first-listed', categorySource: 'heuristic:name-suffix-KY' };
  return { category: 'general', categorySource: 'heuristic:default' };
}
function weekdayCalendar(from, through) { return { from, through, holidays: [] }; }

export function stockReadiness({ rep, periodEnd, date, graceDays, calendar, explicitCategories }) {
  const { category, categorySource } = classify(rep, explicitCategories);
  const base = { code: rep.code, name: rep.name, category, categorySource, periodEnd };
  let dates = null; let carry = 'SUPPORTED'; let unsupportedReason = null;
  try {
    // carryDeadline 對季末的要求：日曆須涵蓋到 carryUntil，這裡預設給法定日起 60 天的週末日曆。
    const statutory = offsetDate(periodEnd, category === 'financial-holding' ? 60 : 45);
    dates = carryDeadline({ targetPeriodEnd: periodEnd, graceDays, calendar: calendar ?? weekdayCalendar(statutory, offsetDate(statutory, 60)) }, category);
  } catch (error) {
    // 只有「季末不支援」才是年報規則缺口；日曆／類別等輸入錯誤要明確拒絕，不能冒充成年報缺規則。
    if (error.message !== 'quarter unsupported') throw error;
    carry = 'UNSUPPORTED'; unsupportedReason = error.message;
  }
  if (carry === 'UNSUPPORTED') {
    // 無法定規則可算：視窗終點未知，缺件時 carry 不可用 → STOP G-DATA-03。
    return { ...base, statutoryDeadline: ANNUAL_PENDING, legalDeadline: 'pending', carryUntil: null, carryDeadlineResult: 'UNSUPPORTED', unsupportedReason,
      missingFilingOutcome: 'STOP_G-DATA-03', inStopIfMissingWindow: date > periodEnd };
  }
  const inWindow = date > periodEnd && date <= dates.carryUntil;
  return { ...base, statutoryDeadline: { status: 'known', date: offsetDate(periodEnd, category === 'financial-holding' ? 60 : 45), source: 'filing-carry-policy.mjs carryDeadline days 表' },
    legalDeadline: dates.legalDeadline, carryUntil: dates.carryUntil, carryDeadlineResult: 'SUPPORTED', unsupportedReason: null,
    calendarAssumption: calendar ? 'caller-supplied' : CALENDAR_ASSUMPTION,
    // 支援季末：缺件只有在「已安裝且綁定該季的沿用政策」時才走 carry；沒有就是 STOP。這裡不判斷政策是否安裝。
    missingFilingOutcome: date <= dates.carryUntil && date > periodEnd ? 'CARRY_ONLY_IF_POLICY_INSTALLED_ELSE_STOP_G-DATA-03' : 'STOP_G-DATA-03',
    inStopIfMissingWindow: false, pastCarryWindow: date > dates.carryUntil, inCarryWindow: inWindow };
}

function scenario({ date, periodEnd, representatives, graceDays, calendar, explicitCategories }) {
  const stocks = representatives.map(rep => stockReadiness({ rep, periodEnd, date, graceDays, calendar, explicitCategories }));
  const unsupported = stocks.filter(row => row.carryDeadlineResult === 'UNSUPPORTED');
  return {
    servedPeriodEnd: periodEnd,
    summary: {
      stockCount: stocks.length,
      carryUnsupportedCount: unsupported.length,
      inStopIfMissingWindowCount: stocks.filter(row => row.inStopIfMissingWindow).length,
      annualPeriod: periodEnd.endsWith('12-31'),
      verdict: unsupported.length ? 'RISK_STOP_IF_ANY_REP_MISSING_NO_CARRY' : stocks.some(row => row.inCarryWindow) ? 'CARRY_POSSIBLE_IF_POLICY_INSTALLED' : 'NO_SEASONAL_RISK_AFTER_CARRY_WINDOW',
    },
    stocks,
  };
}
/** 交易所哪天換季未知，所以同時給「最新季末」與「前一季末」兩個情境；servedPeriodEnd 可明確指定來源實際服務的期末。 */
export function seasonReadiness({ date, representatives, graceDays = 3, calendar, explicitCategories = {}, servedPeriodEnd }) {
  isoDate(date);
  const latest = latestPeriodEnd(date);
  const fallback = previousPeriodEnd(latest);
  if (servedPeriodEnd !== undefined && ![latest, fallback].includes(servedPeriodEnd)) throw Error('servedPeriodEnd must be the latest or previous quarter end');
  const ends = servedPeriodEnd ? [servedPeriodEnd] : [latest, fallback];
  const scenarios = ends.map(periodEnd => scenario({ date, periodEnd, representatives, graceDays, calendar, explicitCategories }));
  const primary = scenarios[0];
  return {
    schema: 'imap.season-readiness/v1', date, graceDays,
    expectedPeriodEnd: latest, fallbackPeriodEnd: fallback,
    note: '交易所換季日未知：最新季末（若已換季）與前一季末（若尚未換季）兩個情境都列出，worstCaseVerdict 取風險較高者；用 --served-period-end 指定實際看到的季別。換季機制見 docs/specs/imap/2026-11-19-season-readiness.md',
    scenarios,
    summary: { ...primary.summary, servedPeriodEnd: primary.servedPeriodEnd,
      worstCaseVerdict: scenarios.some(row => row.summary.verdict === 'RISK_STOP_IF_ANY_REP_MISSING_NO_CARRY') ? 'RISK_STOP_IF_ANY_REP_MISSING_NO_CARRY' : primary.summary.verdict },
    stocks: primary.stocks,
  };
}

export function loadRepresentatives(path = DEFAULT_JUDGMENT) {
  const judgment = JSON.parse(readFileSync(path));
  return judgment.directions.map(row => ({ code: row.representative.code, name: row.representative.name }));
}

function main(argv) {
  const arg = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const date = arg('--date');
  if (!date) { console.error('usage: season-readiness.mjs --date YYYY-MM-DD [--judgment path] [--categories json] [--calendar json] [--grace-days n] [--served-period-end YYYY-MM-DD]'); process.exit(2); }
  const result = seasonReadiness({
    date, representatives: loadRepresentatives(arg('--judgment') ?? DEFAULT_JUDGMENT),
    graceDays: arg('--grace-days') === undefined ? 3 : Number(arg('--grace-days')),
    calendar: arg('--calendar') ? JSON.parse(readFileSync(arg('--calendar'))) : undefined, servedPeriodEnd: arg('--served-period-end'),
    explicitCategories: arg('--categories') ? JSON.parse(readFileSync(arg('--categories'))) : {},
  });
  console.log(JSON.stringify(result, null, 2));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
