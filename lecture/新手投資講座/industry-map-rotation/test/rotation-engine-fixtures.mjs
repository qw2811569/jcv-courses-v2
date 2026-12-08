// TEST/SYNTHETIC only. Invented 9000..9039 identities, pending policy, no owner words.
import r1 from '../../../../scripts/imap/rotation-research-intake-r1.json' with { type: 'json' };
import { candidateFilingsFixture, assertLegacyFilings } from './candidate-filings-fixtures.mjs';
import { canonicalJson, sha256, validateChain } from '../rotation/contracts.mjs';
import { windowMetrics } from '../rotation/exact.mjs';
import { memoryReceipt, createSeedState, sessionContext } from '../rotation/state.mjs';
import { selectRotation } from '../rotation/select.mjs';
import { filingObservationEligibility } from '../rotation/carry-adapter.mjs';
export { assertLegacyFilings as assertLegacyEngine };

// Use R1 identities with invented values when testing the v2 roster guard.
export function useR1Roster(f, limit = r1.directions.length) {
  const filings = new Map(f.sourceData.flatMap((rows, index) => rows.map(row => [row['公司代號'], { row, index }])));
  for (const { directionId, stocks, originalRepresentativeCode } of r1.directions.slice(0, limit)) {
    const direction = f.pool.directions.find(d => d.directionId === directionId);
    for (const [i, candidate] of direction.candidates.entries()) {
      const { row, index } = filings.get(candidate.code);
      if (candidate.market !== stocks[i].market) {
        f.sourceData[index].splice(f.sourceData[index].indexOf(row), 1);
        f.sourceData[stocks[i].market === 'TWSE' ? 0 : 2].push(row);
      }
      Object.assign(candidate, stocks[i]);
      row['公司代號'] = candidate.code;
      for (const field of candidate.research.fieldEvidence) field.candidateCode = candidate.code;
    }
    Object.assign(direction.seed, stocks.find(stock => stock.code === originalRepresentativeCode));
    direction.initialSeed = originalRepresentativeCode;
  }
}

export function engineFixture(t, change = () => {}) {
  const f = candidateFilingsFixture(t);
  for (const d of f.pool.directions) {
    d.competition = 'enabled'; d.comparisonStatus = 'comparable';
    d.seed.effectiveFrom = '2026-10-12';
    for (const c of d.candidates) c.peerDependencies = { status: 'none', reason: 'TEST explicit no peers', contractRef: f.evidence, peers: [] };
  }
  const policy = f.policy;
  policy.validFrom = '2026-10-12'; policy.validUntil = '2026-12-31';
  for (const d of f.pool.directions) for (const c of d.candidates) {
    c.validity.validUntil = policy.validUntil;
    for (const e of c.research.fieldEvidence) e.validUntil = policy.validUntil;
  }
  change(f);
  const pool = memoryReceipt(f.pool, 'pool'); policy.poolRef = pool.ref;
  const policyReceipt = memoryReceipt(policy, 'policy');
  const holidays = [{ date: '2026-01-01', label: '2026-01-01(Thu)', name: 'TEST holiday' }, ...(f.holidays ?? [])];
  const source = canonicalJson({ stat: 'ok', queryYear: 2026, title: 'TEST/SYNTHETIC NOT OFFICIAL', data: holidays.map(h => [h.date, h.name]) });
  const calendar = memoryReceipt({ schema: 'imap.calendar/v1', year: 2026, status: 'source-verified', source: {
    url: 'https://www.twse.com.tw/rwd/zh/holidaySchedule/holidaySchedule?response=json&queryYear=115', acquiredOn: '2026-11-16',
    sha256: sha256(source), bytes: source }, holidays }, 'calendar');
  const qualifications = pool.value.directions.flatMap(d => d.candidates.map(c => memoryReceipt({
    schema: 'imap.rotation-qualification/TEST-v1', provenance: 'TEST/SYNTHETIC', directionId: d.directionId,
    code: c.code, market: c.market, researchSliceRef: c.researchSliceRef, availableAt: '2026-11-16T02:00:00Z',
    financialFactor: '0.5', valuationComparable: true, upsidePct: '0', epsWindowStale: false }, 'qualification')));
  const base = { purpose: 'synthetic-test', policy: policyReceipt, pool, calendar, qualifications, judgmentRef: f.evidence };
  const seed = createSeedState({ ...base, date: '2026-11-13' });
  const decisions = new Map();
  function day(date, { scores = {}, unavailable = [], filings = {}, qualificationChanges = {}, pins = [], state = seed,
    fullStatus = 'succeeded', runMode = 'full', commit = true, overrides = [] } = {}) {
    const cutoffAt = `${date}T12:00:00Z`, sessions = sessionContext(calendar, date, policy.parameters.windows.long);
    const q = qualifications.map(r => memoryReceipt({ ...r.value, ...(qualificationChanges[r.value.code] ?? {}) }, 'qualification'));
    const stocks = pool.value.directions.flatMap(d => d.candidates.map(c => {
      const target = scores[c.code] ?? '50', end = String(Number(target) + 50);
      // All tests pass literal endpoints; arbitrary precision cases replace these below.
      const makeWindow = w => {
        const start = sessions.dates.at(-w - 1), endpoint = (value, date, basis) => ({ value, date, market: c.market, basis, rawRef: f.evidence });
        const endpoints = { stockStart: endpoint('100', start, 'provider-adjusted'), stockEnd: endpoint(end, date, 'provider-adjusted'),
          indexStart: endpoint('100', start, 'official-total-return-index'), indexEnd: endpoint('100', date, 'official-total-return-index') };
        return { start, end: date, endpoints, stockBasis: 'provider-adjusted', benchmarkBasis: 'official-total-return-index',
          rawPrices: { start: endpoint('100', start, 'unadjusted'), end: endpoint(end, date, 'unadjusted') },
          priceReturn: windowMetrics(Object.fromEntries(Object.entries(endpoints).map(([k, e]) => [k, e.value]))).stockReturn,
          ...windowMetrics(Object.fromEntries(Object.entries(endpoints).map(([k, e]) => [k, e.value]))) };
      };
      return { code: c.code, market: c.market, roles: [{ kind: 'candidate', directionId: d.directionId, candidateCode: c.code, sourceRef: c.researchSliceRef }],
        dataAvailability: unavailable.includes(c.code) ? 'unavailable' : 'available', reasonCodes: unavailable.includes(c.code) ? ['TEST_STOCK_ABSENT'] : [],
        window20: unavailable.includes(c.code) ? null : makeWindow(policy.parameters.windows.short),
        window60: unavailable.includes(c.code) ? null : makeWindow(policy.parameters.windows.long),
        rawRefs: [f.evidence], lineageRef: f.evidence, dataDate: date, availableAt: cutoffAt, lineageAvailableAt: cutoffAt,
        liquidity20: null, liquidityReason: 'five_endpoints_are_not_daily_volume' };
    }));
    const market = memoryReceipt({ schema: 'imap.rotation-candidate-market/v1', version: 1, provenance: 'TEST/SYNTHETIC',
      runMode: 'full', tradeDate: date, availableAt: cutoffAt, cutoffAt, poolRef: pool.ref, calendarRef: calendar.ref,
      inputRef: f.evidence, obligationsRef: f.evidence, lineageRef: f.evidence,
      sources: Array.from({ length: 20 }, (_, i) => ({ url: `https://TEST.invalid/${i}`, rawSha256: f.evidence.sha256, rawRef: f.evidence, fetchedAt: cutoffAt })),
      precision: { status: 'pending', inputSource: 'raw-endpoints', arithmetic: 'reduced-rational', displayDigits: 2, legacyEightDigits: 'display-only', refs: [f.evidence] },
      pendingRefs: Object.fromEntries(['R1', 'R2', 'R5', 'R7'].map(k => [k, [f.evidence]])),
      coverage: { universe: stocks.length, suspended: 0, denominator: stocks.length, validCloses: stocks.length }, stocks,
      candidates: pool.value.directions.flatMap(d => d.candidates.map(c => ({ directionId: d.directionId, code: c.code, market: c.market,
        peerKeys: [], peerStatus: 'none', dataAvailability: unavailable.includes(c.code) ? 'unavailable' : 'available',
        reasonCodes: unavailable.includes(c.code) ? ['TEST_STOCK_ABSENT'] : [] }))) }, 'market');
    const reports = pool.value.directions.flatMap(d => d.candidates.map(c => ({ directionId: d.directionId, code: c.code, market: c.market,
      status: 'available', reasonCode: null, detailCode: 'TEST_UNIQUE', message: 'TEST/SYNTHETIC', rawSha256s: [f.evidence.sha256],
      dataDate: date, availableAt: cutoffAt, researchSliceRef: c.researchSliceRef, researchStatus: 'valid', epsPeriodEnd: c.validity.periodEnd,
      evidence: [], carry: null, newWinnerEligible: true, streakEligible: true, ...(filings[c.code] ?? {}) })));
    const filingReceipt = memoryReceipt({ schema: 'imap.rotation-candidate-filings/v1', version: 1, provenance: 'TEST/SYNTHETIC',
      observedOn: date, cutoffAt, poolRef: pool.ref, sources: ['TWSE', 'TWSE', 'TPEx'].map((market, i) => ({
        url: `https://TEST.invalid/filings/${i}`, market, rawRef: f.evidence, fetchedAt: cutoffAt, dataDate: date })),
      candidates: reports, ledgerObservation: filingObservationEligibility(reports) }, 'filings');
    const options = { ...base, date, cutoffAt, state, pins, overrides, market, filings: filingReceipt, qualifications: q, fullStatus, runMode,
      decisionSelections: [...decisions.values()] };
    // Commit evidence is explicitly synthetic, never an actual publisher receipt.
    if (commit && state.value.directions.some(d => d.pendingDecision?.status === 'pending' && d.pendingDecision.effectiveDate === date)) {
      const withoutCommit = { ...options, commit: null };
      try { selectRotation(withoutCommit); } catch (error) { if (error.code !== 'ROTATION_COMMIT_REQUIRED') throw error; }
      const sorted = [...q].sort((a, b) => a.ref.path < b.ref.path ? -1 : 1);
      const input = memoryReceipt({ provenance: 'TEST/SYNTHETIC', date, cutoffAt, marketRef: market.ref, filingsRef: filingReceipt.ref,
        calendarRef: calendar.ref, judgmentRef: f.evidence, qualificationRefs: sorted.map(q => q.ref),
        pinRefs: [...pins].sort((a, b) => a.value.directionId - b.value.directionId).map(p => p.ref),
        overrideRefs: [...overrides].sort((a, b) => a.value.directionId - b.value.directionId).map(r => r.ref) }, 'input');
      options.commit = memoryReceipt({ schema: 'imap.rotation-full-commit/TEST-v1', provenance: 'TEST/SYNTHETIC',
        inputRef: input.ref, priorStateRef: state.ref, intentRef: f.evidence, commitId: 'TEST-only', effectiveAt: cutoffAt,
        pendingRefs: state.value.directions.filter(d => d.pendingDecision?.status === 'pending').map(d => d.pendingDecisionRef) }, 'commit');
    }
    return options;
  }
  function run(date, opts = {}) {
    const options = day(date, opts), result = selectRotation(options);
    if (result.selection) { decisions.set(result.selection.sha256, result.selection); validateEngineChain(options, result); }
    return result;
  }
  return { ...f, ...base, seed, day, run, decisions };
}

export const direction = (result, id = 1) => result.selection.value.directions.find(d => d.directionId === id);
export const stateDirection = (result, id = 1) => result.nextState.value.directions.find(d => d.directionId === id);
export function week(f, options = {}) {
  let state = options.state ?? f.seed, result;
  for (const date of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']) {
    result = f.run(date, { ...options, state }); state = result.nextState;
  }
  return result;
}
export function validateEngineChain(options, result) {
  const receipt = r => ({ value: r.value, bytes: r.bytes, sha256: r.sha256 });
  return validateChain({ policy: receipt(options.policy), pool: receipt(options.pool), state: receipt(options.state),
    selection: receipt(result.selection), nextState: receipt(result.nextState), transitions: result.transitions.map(receipt) });
}
