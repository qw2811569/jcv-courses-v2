// TEST/SYNTHETIC only: invented 9000..9039, pending policies, no owner words.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { engineFixture, assertLegacyEngine } from './rotation-engine-fixtures.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';
import { selectRotation } from '../rotation/select.mjs';
import { candidateFilingsFromSources } from '../rotation/candidate-filings.mjs';
import { buildCandidateMarket } from '../rotation/candidate-market.mjs';
import { marketRequestPlan } from '../../industry-map/pipeline/market-ingest.mjs';
import { calculationInputs, buildBaseline } from '../rotation/baseline.mjs';
import { admitRotation, admissionImplementation } from '../rotation/admission.mjs';
export { assertLegacyEngine };

export function admissionFixture(t, change = () => {}, prepare = () => {}, filingSourceChange = () => {}, storeFilingsReceipts = true) {
  const f = engineFixture(t, f => {
    f.policy.implementationRef = f.save('TEST-U4-implementation.json', admissionImplementation());
    prepare(f);
    const source = { label: 'TEST/SYNTHETIC evidence', internalRef: 'TEST-only', date: '2026-11-16', validUntil: '2026-12-31' };
    for (const rows of f.sourceData) for (const r of rows) r['出表日期'] = '1151116';
    for (const d of f.pool.directions) for (const c of d.candidates) {
      const direction = { id: d.directionId, direction: d.name, status: 'scored', representative: { code: c.code, name: c.name },
        members: d.candidates.map(c => c.code), factors: Object.fromEntries(['轉', '缺', '漲', '財'].map(k => [k, {
          level: 0.5, reason: `TEST ${c.code} ${k}`, sources: [source], observedAt: '2026-11-16', validUntil: '2026-12-31' }])),
        valuation: { method: 'pe', comparable: true, quality: 'anchored', sources: [source], validUntil: '2026-12-31',
          eps: { value: '10', window: 'TEST-same-window', periodEnd: c.validity.periodEnd }, multiple: { value: '20', sourceTier: 'TEST' } },
        catalyst: { event: true, dated: true, profitLink: true, reason: `TEST ${c.code}`, sources: [source], validUntil: '2026-12-31' },
        headlineTemplate: `TEST ${c.code} {close} {upsidePct}` };
      const value = { schema: 'imap.rotation-research-slice/TEST-v1', provenance: 'TEST/SYNTHETIC', author: 'TEST author',
        rubricVersion: '2026-09-27-legacy929', directionId: d.directionId, code: c.code, market: c.market, periodEnd: c.validity.periodEnd,
        direction, factors: direction.factors, valuation: direction.valuation, catalyst: direction.catalyst, headlineTemplate: direction.headlineTemplate };
      const ref = f.save(`TEST-research-${c.code}.json`, value);
      const fields = ['factors', 'valuation', 'catalyst', 'headlineTemplate'];
      const review = f.save(`TEST-review-${c.code}.json`, { schema: 'imap.rotation-research-review/TEST-v1', provenance: 'TEST/SYNTHETIC',
        reviewer: 'TEST independent reviewer', result: 'pass', researchRef: ref, availableAt: '2026-11-16T02:00:00Z', fields });
      c.researchSliceRef = ref; c.reviewRefs = [review];
      Object.assign(c.research, { researchVersionSha: ref.sha256, factorsRef: ref, valuationInputsRef: ref, catalystRef: ref, headlineTemplateRef: ref,
        locator: { repo: 'TEST/SYNTHETIC', commit: '1'.repeat(40), artifactRef: ref, jsonPointer: '' } });
      c.research.fieldEvidence = fields.map(field => ({ ...c.research.fieldEvidence[0], jsonPointer: `/${field}`, fieldKey: field,
        valueRef: ref, rawRef: ref, reviewRef: review, locator: c.research.locator, validUntil: '2026-12-31' }));
    }
    change(f);
  });
  const save = r => {
    const path = join(f.root, r.ref.path); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, r.bytes); return r;
  };
  const rubric = save(memoryReceipt(JSON.parse(readFileSync(new URL('../../industry-map/research/rubric/2026-09-27-legacy929.json', import.meta.url))), 'rubric'));
  const priorJudgment = save(memoryReceipt({ schema: 'imap.judgment/v2', bundleId: '2026-11-13-test-synthetic-seed',
    rubricVersion: rubric.value.version, basedOn: { kind: 'judgment-v2', ...f.evidence },
    directions: f.pool.value.directions.map(d => JSON.parse(readFileSync(join(f.root, d.candidates[0].researchSliceRef.path))).direction) }, 'judgment'));
  [f.policy, f.pool, f.calendar, f.seed, ...f.qualifications].forEach(save);
  const decisions = new Map();
  function marketFor(date, scores = {}, unavailable = []) {
    const plan = marketRequestPlan(date, f.calendar.value), fetchedAt = `${date}T12:00:00Z`;
    const profiles = [...f.pool.value.directions.flatMap(d => d.candidates.map(c => ({ code: c.code, market: c.market }))),
      ...Array.from({ length: 60 }, (_, i) => ({ code: String(9300 + i), market: i % 2 ? 'TPEx' : 'TWSE' }))];
    const currentPrice = code => String(Number(scores[code] ?? '50') + 50);
    const lineageRef = save(memoryReceipt({ schema: 'imap.rotation-market-lineage/v1', provenance: 'TEST/SYNTHETIC', tradeDate: date,
      stocks: profiles.map(p => ({ ...p, start: plan.dates[0], end: date, marketStatus: 'stable', corporateActionStatus: 'verified',
        suspended: false, availableAt: fetchedAt, refs: [f.evidence] })) }, 'market-lineage')).ref;
    const obligationsRef = save(memoryReceipt({ schema: 'imap.rotation-price-obligations/v1', provenance: 'TEST/SYNTHETIC',
      evaluationDate: date, predictions: [] }, 'price-obligations')).ref;
    const sources = plan.urls.map(url => {
      const u = new URL(url), dataset = u.searchParams.get('dataset'), day = u.searchParams.get('start_date'), id = u.searchParams.get('data_id');
      let data;
      if (dataset && id) data = { status: 200, data: plan.dates.map(date => ({ date, stock_id: id,
        [dataset === 'TaiwanStockTotalReturnIndex' ? 'price' : 'close']: '100' })) };
      else if (['TaiwanStockPrice', 'TaiwanStockPriceAdj'].includes(dataset)) data = { status: 200,
        data: profiles.filter(p => !unavailable.includes(p.code)).map(p => ({ date: day, stock_id: p.code, close: day === date ? currentPrice(p.code) : '100' })) };
      else if (dataset) data = { status: 200, data: [] };
      else if (url.endsWith('/t187ap03_L') || url.endsWith('/mopsfin_t187ap03_O')) data = profiles
        .filter(p => p.market === (url.endsWith('/t187ap03_L') ? 'TWSE' : 'TPEx')).map(p => ({ 公司代號: p.code, 公司簡稱: 'TEST/SYNTHETIC' }));
      else {
        const market = url.includes('twse.com.tw') ? 'TWSE' : 'TPEx';
        data = { date: date.replaceAll('-', ''), stat: 'OK', tables: [{ fields: market === 'TWSE' ? ['證券代號', '收盤價'] : ['代號', '收盤'],
          data: profiles.filter(p => p.market === market).map(p => [p.code, currentPrice(p.code)]) }] };
      }
      const bytes = canonicalJson(data), hash = sha256(bytes), rawRef = f.save(`TEST-U1-raw-${hash}.json`, bytes);
      // Fabricated controlled CAS receipts. These files are fixture evidence, never a real fetch.
      mkdirSync(join(f.root, 'raw'), { recursive: true }); mkdirSync(join(f.root, 'indices'), { recursive: true });
      writeFileSync(join(f.root, 'raw', hash + '.json.gz'), gzipSync(bytes, { mtime: 0 }));
      const index = canonicalJson({ schema: 'imap.raw-index/v1', sha256: hash, url, fetchedAt, bytes: Buffer.byteLength(bytes) });
      writeFileSync(join(f.root, 'indices', sha256(index) + '.json'), index);
      return { url, rawRef, rawSha256: hash, fetchedAt };
    });
    const inputRef = save(memoryReceipt({ schema: 'imap.rotation-market-input/v1', version: 1, provenance: 'TEST/SYNTHETIC',
      runMode: 'full', tradeDate: date, calendarRef: f.calendar.ref, obligationsRef, lineageRef, sources,
      pendingRefs: Object.fromEntries(['R1', 'R2', 'R5', 'R7'].map(k => [k, [f.evidence]])) }, 'market-input')).ref;
    return save(memoryReceipt(buildCandidateMarket({ root: f.root, poolRef: f.pool.ref, inputRef, evaluationDate: date,
      asOf: fetchedAt, purpose: 'synthetic-test' }).value, 'market'));
  }
  function day(date, opts = {}) {
    const state = opts.state ?? f.seed;
    const options = f.day(date, { ...opts, state, commit: false });
    options.judgmentRef = (opts.judgment ?? priorJudgment).ref;
    options.market = marketFor(date, opts.scores, opts.unavailable);
    // Real U2 producer over synthetic raw documents, revalidated by admission.
    const sources = f.sources().map(s => ({ ...s, fetchedAt: `${date}T10:00:00Z` }));
    filingSourceChange(sources);
    if (storeFilingsReceipts) for (const s of sources) {
      const bytes = readFileSync(join(f.root, s.rawRef.path)), hash = sha256(bytes);
      writeFileSync(join(f.root, 'raw', hash + '.json.gz'), gzipSync(bytes, { mtime: 0 }));
      const index = canonicalJson({ schema: 'imap.raw-index/v1', sha256: hash, url: s.url, fetchedAt: s.fetchedAt, bytes: bytes.length });
      writeFileSync(join(f.root, 'indices', sha256(index) + '.json'), index);
    }
    options.filings = memoryReceipt(candidateFilingsFromSources({ root: f.root, poolRef: f.pool.ref, sources, observedOn: date,
      cutoffAt: options.cutoffAt }).snapshot, 'filings');
    options.decisionSelections = [...decisions.values()];
    options.qualifications = options.qualifications.map(q => {
      const stock = options.market.value.stocks.find(s => s.code === q.value.code);
      const close = stock.window20?.rawPrices.end.value;
      // Fixture prices 100/125 have integral exact upside; no float enters qualification.
      const upside = close ? String((20000n - 100n * BigInt(close)) / BigInt(close)) : null;
      return memoryReceipt({ ...q.value, upsidePct: upside, ...opts.qualificationChanges?.[q.value.code] }, 'qualification');
    });
    // Build input using the engine itself; no copy of its canonical-input algorithm.
    let result;
    try { result = selectRotation(options); } catch (error) {
      if (error.code !== 'ROTATION_COMMIT_REQUIRED') throw error;
      const noDue = structuredClone(state.value);
      // Obtain input from the original proposal by using a non-effective commit placeholder.
      // The canonical input does not contain commit evidence. Compute it through a failed-full-free engine evaluation on a preceding state without due pending.
      for (const row of noDue.directions) { row.pendingDecision = null; row.pendingDecisionRef = null; }
      const probe = selectRotation({ ...options, state: memoryReceipt(noDue, 'state') });
      options.commit = memoryReceipt({ schema: 'imap.rotation-full-commit/TEST-v1', provenance: 'TEST/SYNTHETIC',
        inputRef: probe.input.ref, priorStateRef: state.ref, intentRef: f.evidence, commitId: 'TEST-only',
        effectiveAt: options.cutoffAt, pendingRefs: state.value.directions.filter(d => d.pendingDecision?.status === 'pending').map(d => d.pendingDecisionRef) }, 'commit');
      result = selectRotation(options);
    }
    if (result.selection) decisions.set(result.selection.sha256, result.selection);
    const receipts = [options.market, options.filings, ...options.qualifications, ...options.decisionSelections,
      ...(options.overrides ?? []), ...(options.pins ?? []), ...(options.commit ? [options.commit] : []), result.input,
      result.selection, result.nextState, ...result.transitions, ...result.pendingDecisions].filter(Boolean);
    receipts.forEach(save);
    return { options, result };
  }
  function previous(state = f.seed, judgment = priorJudgment, opts = {}) {
    // Baseline is the caller's previously committed input set; no admission is implied.
    const date = state.value.directions[0].lastEvaluatedDate;
    const raw = f.day(date, { state: f.seed, ...opts });
    for (const report of raw.filings.value.candidates) report.evidence = [{ periodEnd: '2026-09-30' }];
    raw.filings = memoryReceipt(raw.filings.value, 'filings');
    const calc = calculationInputs(raw);
    const baseline = buildBaseline({ judgment, rubric, ...calc, state, date, originRef: f.policy.value.baselineRef });
    [judgment, state, calc.market, calc.filings, baseline].forEach(save);
    return { judgment, rubric, ...calc, baseline };
  }
  function request(batch, prior = previous(batch.options.state), overrides = {}) {
    const delegation = save(memoryReceipt({ schema: 'imap.rotation-delegation/TEST-v1', provenance: 'TEST/SYNTHETIC', mode: 'simulation',
      availableAt: '2026-11-16T03:00:00Z', validFrom: '2026-11-16', validUntil: '2026-12-31', policyRef: f.policy.ref, poolRef: f.pool.ref,
      implementationRef: f.policy.value.implementationRef, calendarRef: f.calendar.ref, priorStateRef: batch.options.state.ref,
      baselineRef: prior.baseline.ref, overrideRefs: (batch.options.overrides ?? []).map(r => r.ref) }, 'delegation'));
    const trusted = delegation.sha256;
    return { purpose: 'synthetic-test', root: f.root, policy: f.policy, engineOptions: batch.options, result: batch.result,
      previous: prior, delegation, verifyTestAuthority: receipt => receipt.sha256 === trusted, ...overrides };
  }
  function week(scores = { '9000': '50', '9001': '75' }) {
    let state = f.seed, batch;
    for (const date of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']) {
      batch = day(date, { state, scores }); state = batch.result.nextState;
    }
    return batch;
  }
  return { ...f, saveReceipt: save, rubric, priorJudgment, day, previous, request, week,
    admit: (batch, prior, overrides) => admitRotation(request(batch, prior, overrides)),
    override: (date, directionId = 1, toCode = '9001') => {
      const d = f.pool.value.directions.find(d => d.directionId === directionId);
      return save(memoryReceipt({ schema: 'imap.rotation-override/TEST-v1', provenance: 'TEST/SYNTHETIC', directionId,
        fromCode: d.initialSeed, toCode, targetEffectiveDate: date, availableAt: `${date}T03:00:00Z`,
        policySha: f.policy.sha256, poolSha: f.pool.sha256, exactResearchRef: d.candidates.find(c => c.code === toCode)?.researchSliceRef ?? f.evidence,
        ownerRef: f.evidence, reason: 'TEST/SYNTHETIC override simulation' }, 'override'));
    } };
}
