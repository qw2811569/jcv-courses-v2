// RS-36 Q3 contract arithmetic. No selection, clock, file, fetch or writer.
const gcd = (a, b) => { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a; };
const rational = (n, d = 1n) => {
  if (d <= 0n) throw new RangeError('positive denominator required');
  const g = gcd(n, d); return { n: n / g, d: d / g };
};
const add = (a, b) => rational(a.n * b.d + b.n * a.d, a.d * b.d);
const neg = a => ({ n: -a.n, d: a.d });
const mul = (a, b) => rational(a.n * b.n, a.d * b.d);
const text = a => `${a.n}/${a.d}`;
export function parseExact(s) {
  if (!/^-?(0|[1-9]\d*)\/[1-9]\d*$/.test(s)) throw new TypeError('exact fraction required');
  const [n, d] = s.split('/').map(BigInt), value = rational(n, d);
  if (text(value) !== s) throw new TypeError('reduced fraction required'); return value;
}
export function decimalExact(s) {
  if (typeof s !== 'string' || !/^-?(0|[1-9]\d*)(\.\d+)?$/.test(s)) throw new TypeError('literal decimal required');
  const [whole, fraction = ''] = s.replace(/^-/, '').split('.');
  return text(rational((s.startsWith('-') ? -1n : 1n) * BigInt(whole + fraction), 10n ** BigInt(fraction.length)));
}
export function compareExact(a, b) {
  const x = parseExact(a), y = parseExact(b), diff = x.n * y.d - y.n * x.d;
  return diff < 0n ? -1 : diff > 0n ? 1 : 0;
}
export function displayExact(s) {
  const { n, d } = parseExact(s), magnitude = n < 0n ? -n : n;
  let cents = magnitude * 100n / d;
  if ((magnitude * 100n % d) * 2n >= d) cents++;
  return `${n < 0n && cents !== 0n ? '-' : ''}${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}
export const exactValue = s => ({ exact: s, display: displayExact(s) });
const subtract = (a, b) => text(add(parseExact(a), neg(parseExact(b))));
const returnPct = (start, end) => {
  const a = parseExact(decimalExact(start)), b = parseExact(decimalExact(end));
  if (a.n <= 0n || b.n <= 0n) throw new RangeError('positive endpoints required');
  return text(mul(rational(100n), add(rational(b.n * a.d, b.d * a.n), rational(-1n))));
};
export function windowMetrics({ stockStart, stockEnd, indexStart, indexEnd }) {
  const stockReturn = returnPct(stockStart, stockEnd), benchmarkReturn = returnPct(indexStart, indexEnd);
  const excessReturn = subtract(stockReturn, benchmarkReturn);
  const raw = text(add(rational(50n), parseExact(excessReturn)));
  const momentum = compareExact(raw, '0/1') < 0 ? '0/1' : compareExact(raw, '100/1') > 0 ? '100/1' : raw;
  return Object.fromEntries(Object.entries({ stockReturn, benchmarkReturn, excessReturn, momentum }).map(([k, v]) => [k, exactValue(v)]));
}
export function rotationScore(m20, m60) {
  return exactValue(text(add(mul(parseExact(m60), rational(3n, 5n)), mul(parseExact(m20), rational(2n, 5n)))));
}
export function routeMargin(route, challengerScore, incumbentScore = null) {
  if (route === 'replacement') return { gap: null, selectionMargin: exactValue(subtract(challengerScore, '60/1')) };
  if (route !== 'normal' || incumbentScore === null) throw new TypeError('normal needs incumbent score');
  const gap = exactValue(subtract(challengerScore, incumbentScore)); return { gap, selectionMargin: gap };
}
export function compareDecisionOrder(a, b) {
  return a.priority - b.priority || b.streakDays - a.streakDays
    || -compareExact(a.selectionMargin.exact, b.selectionMargin.exact) || a.directionId - b.directionId;
}

/** Verify/derive one declared streak step; it does not choose a challenger or a seat. */
export function nextStreak({ priorStreak, sameKey, consecutiveSession, sameSession = false, qualified, pinBlocked, priorPin = false }) {
  if (pinBlocked || !qualified) return 0;
  if (sameSession) return sameKey && !priorPin ? priorStreak : 1;
  return sameKey && consecutiveSession && !priorPin ? priorStreak + 1 : 1;
}

/** RS-36 Q10 fixed-denominator report contract, not a shadow runner. */
export function validateShadowMetrics(m) {
  if (!m || !['perCandidateDays','maxPendingRunByDirection','transitionsByDirection','transitionsByDay'].every(k => Array.isArray(m[k])) || !m.violations || typeof m.violations !== 'object') return false;
  const ints = [m.fullDays, m.qualifiedCandidateDays, m.activeDirectionDays, m.totalTransitions,
    ...m.perCandidateDays, ...m.maxPendingRunByDirection, ...m.transitionsByDirection, ...m.transitionsByDay];
  if (m.perCandidateDays.length !== 6 || m.maxPendingRunByDirection.length !== 3 || m.transitionsByDirection.length !== 3 || m.transitionsByDay.length !== 20 || ints.some(n => !Number.isSafeInteger(n) || n < 0)) return false;
  return m.fullDays === 20 && m.qualifiedCandidateDays === m.perCandidateDays.reduce((a, b) => a + b, 0)
    && m.qualifiedCandidateDays >= 114 && m.perCandidateDays.every(n => n >= 18 && n <= 20)
    && m.activeDirectionDays >= 57 && m.activeDirectionDays <= 60 && m.maxPendingRunByDirection.every(n => n <= 1)
    && m.totalTransitions === m.transitionsByDirection.reduce((a, b) => a + b, 0)
    && m.totalTransitions === m.transitionsByDay.reduce((a, b) => a + b, 0)
    && m.totalTransitions <= 3 && m.transitionsByDirection.every(n => n <= 1) && m.transitionsByDay.every(n => n <= 2)
    && m.refsAndTimeVerified === true && m.exactRecomputeEqual === true && m.recoveryAndLegacyEqual === true
    && Object.keys(m.violations).length === 6 && ['unapproved', 'expired', 'future', 'earlyEffective', 'orphan', 'duplicate'].every(k => m.violations[k] === 0);
}
