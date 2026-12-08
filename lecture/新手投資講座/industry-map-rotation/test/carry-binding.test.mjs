import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { carryBindingFixture, assertLegacyEngine } from './carry-binding-fixtures.mjs';
import { readCarryBinding } from '../rotation/carry-binding.mjs';
import { carrySelectionView } from '../rotation/carry-state.mjs';
import { admitRotation } from '../rotation/admission.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';
import { filingsFromResponses } from '../../industry-map/pipeline/filings.mjs';
const fails = (fn, code) => assert.throws(fn, e => e.code === code, code);
function files(root, prefix = '') {
  return Object.fromEntries(readdirSync(join(root, prefix), { withFileTypes: true }).flatMap(e => e.isDirectory()
    ? Object.entries(files(root, prefix + e.name + '/')) : [[prefix + e.name, sha256(readFileSync(join(root, prefix, e.name)))]]));
}

test('U4b no policy/decision touches no inputs; formal purpose closed before reads; U0 full/early/valid carry/STOP byte equal', async t => {
  for (const values of [{ policy: null }, { policy: {}, decisionRef: null }]) {
    const opts = new Proxy(values, { get(o, k) { if (!(k in o)) throw Error('disabled input read'); return o[k]; } });
    assert.equal(readCarryBinding(opts), null);
  }
  fails(() => readCarryBinding({ policy: {}, decisionRef: {}, purpose: 'runtime', get root() { throw Error('runtime read'); } }), 'ROTATION_CARRY_RUNTIME_CLOSED');
  await assertLegacyEngine(t);
});

test('U4b positive three exact targets: source/raw/parent/engineering/review/absolute interval verified; active 17 + carried 3; no writes', t => {
  const f = carryBindingFixture(t), input = f.input(), before = files(f.root);
  const carry = readCarryBinding(input), result = admitRotation({ ...f.request, verifiedCarry: carry });
  assert.deepEqual(files(f.root), before);
  assert.deepEqual(result.carryView.counts, { active: 17, carried: 3, pending: 0 });
  assert.equal(result.effectiveState, f.batch.options.state);
  assert.equal(result.nextState.sha256, f.proposed.nextState.sha256);
  assert.equal(result.selection.sha256, f.proposed.selection.sha256);
  assert.equal(result.judgment.sha256, f.proposed.judgment.sha256);
  assert.equal(result.carryView.ledgerObservationEligible, false);
  for (const row of result.carryView.directions.filter(d => d.status === 'carried')) {
    assert.equal(row.active, false); assert.equal(row.rank, null); assert.equal(row.currentScore, null); assert.equal(row.gap, null);
    assert.equal(row.newWinnerEligible, false); assert.equal(row.streakEligible, false);
    assert.equal(row.filing.periodEnd, '2026-06-30'); assert.equal(row.sourceDate, '2026-11-13');
    assert.equal(row.effectiveFrom, '2026-11-16T11:00:00.000+08:00');
    assert.equal(result.baseline.value.directions.find(d => d.directionId === row.directionId).status, 'uncomputable');
  }
  assert.equal(result.adoption.value.carryBindingRef.sha256, input.decisionRef && carry.manifestRef.sha256);
  assert.equal(canonicalJson(admitRotation({ ...f.request, verifiedCarry: carry })), canonicalJson(result));
  fails(() => admitRotation({ ...f.request, verifiedCarry: structuredClone(carry) }), 'ROTATION_CARRY_BLOCKED');
  fails(() => carrySelectionView({ verifiedCarry: carry, selection: f.batch.result.selection, judgment: f.proposed.judgment,
    state: f.batch.options.state, cutoffAt: '2026-11-19T12:00:00Z' }), 'ROTATION_CARRY_BINDING');
});

test('U4b old JC-60 approval cannot authorize a new bundle', t => {
  const f = carryBindingFixture(t), input = f.input();
  const oldRef = f.store('TEST-old-approval.json', { schema: 'imap.filing-carry-policy/v1', provenance: 'TEST/SYNTHETIC' });
  fails(() => readCarryBinding({ ...input, decisionRef: oldRef }), 'ROTATION_CARRY_SCHEMA');
});
for (const [code, market] of [['2382', 'TWSE'], ['3324', 'TPEx'], ['8046', 'TWSE']])
  test(`U4b ${code} cannot borrow original incumbent carry permission`, t => {
    const f = carryBindingFixture(t); Object.assign(f.manifest.targets[0], { code, market });
    fails(() => f.read(), 'ROTATION_CARRY_WHITELIST');
  });

test('U4b fourth stock, duplicate direction, unknown version and extra fields refused', t => {
  const f = carryBindingFixture(t), original = structuredClone(f.manifest);
  for (const change of [m => m.targets.push(structuredClone(m.targets[0])), m => m.version = 2, m => m.extra = true,
    m => m.targets[1].directionId = m.targets[0].directionId]) {
    Object.assign(f.manifest, structuredClone(original)); change(f.manifest);
    assert.throws(() => f.read(), e => ['ROTATION_CARRY_SCHEMA', 'ROTATION_CARRY_WHITELIST'].includes(e.code));
    delete f.manifest.extra;
  }
});

test('U4b only adjacent previous quarter; carried full cannot become a new source', t => {
  const f = carryBindingFixture(t); f.manifest.targets[0].carriedFromQuarter = '2026Q1';
  fails(() => f.read(), 'ROTATION_CARRY_QUARTER');
  f.manifest.targets[0].carriedFromQuarter = '2026Q2';
  const original = f.manifest.targets[0].source.acceptedFullRef;
  const ref = f.trust('accepted-full', f.replace(original, v => v.carriedCount = 1));
  f.manifest.targets.forEach(t => t.source.acceptedFullRef = ref);
  fails(() => f.read(), 'ROTATION_CARRY_SOURCE');
});

for (const [label, rows] of [
  ['multiple rows', [{ 公司代號: '3231', 年度: '115', 季別: '3', 出表日期: '1151116' }, { 公司代號: '3231', 年度: '115', 季別: '3', 出表日期: '1151116' }]],
  ['contradictory row', [{ 公司代號: '3231', SecuritiesCompanyCode: '2382', 年度: '115', 季別: '3', 出表日期: '1151116' }]],
  ['new quarter available immediately stops carry', [{ 公司代號: '3231', 年度: '115', 季別: '3', 出表日期: '1151116' }]],
]) test(`U4b ${label} never accepted as zero rows`, t => {
  const f = carryBindingFixture(t, { change: f => f.sourceData[0].push(...rows) });
  fails(() => f.read(), 'ROTATION_CARRY_ABSENT');
});

test('U4b independent research expiry cannot be repaired by absent filings', t => {
  const f = carryBindingFixture(t, { change: f => Object.assign(f.pool.directions[0].candidates[0].validity,
    { validFrom: '2026-11-13', validUntil: '2026-11-15' }) });
  fails(() => f.read(), 'ROTATION_CARRY_RESEARCH');
});

test('U4b same-day price missing and necessary peer missing both refused', t => {
  const f = carryBindingFixture(t, { dayOptions: { unavailable: ['3231'] } });
  fails(() => f.read(), 'ROTATION_CARRY_PRICE');
  const peer = carryBindingFixture(t, { change: f => {
    const c = f.pool.directions[0].candidates[0];
    c.peerDependencies = { status: 'complete', reason: 'TEST necessary peer', contractRef: f.evidence,
      peers: [{ code: '9100', market: 'TPEx', bvpsRef: f.evidence, sameWindowPriceRef: f.evidence,
        sourceRefs: [f.evidence], validity: c.validity }] };
  } });
  fails(() => peer.read(), 'ROTATION_CARRY_PRICE');
});

test('U4b unknown deadline/basis, timezone-free time and expired interval refused', t => {
  const f = carryBindingFixture(t), target = f.manifest.targets[0], original = target.effectiveUntil;
  target.effectiveUntil = null; fails(() => f.read(), 'ROTATION_CARRY_SCHEMA');
  target.effectiveUntil = '2026-11-18T23:59:59.999'; fails(() => f.read(), 'ROTATION_CARRY_SCHEMA');
  target.effectiveUntil = original;
  const ref = f.trust('legal-deadline', f.replace(target.legalDeadlineRef, v => v.deadlineDate = null));
  target.legalDeadlineRef = ref; fails(() => f.read(), 'ROTATION_CARRY_DEADLINE');
  const expired = carryBindingFixture(t, { oldAEnd: '2026-11-16T19:59:59.999+08:00' });
  fails(() => expired.read(), 'ROTATION_CARRY_EXPIRED');
});

test('U4b later approval cannot reopen three calendar days; empty intersection refused', t => {
  const f = carryBindingFixture(t, { date: '2026-11-19' });
  f.decision.availableAt = '2026-11-19T10:00:00+08:00';
  f.manifest.targets.forEach(t => t.effectiveFrom = '2026-11-19T10:00:00.000+08:00');
  fails(() => f.read(), 'ROTATION_CARRY_EXPIRED');
});

test('U4b same-event old A signed end wins; omission and extension refused; inclusive last instant verified', t => {
  const f = carryBindingFixture(t, { oldAEnd: '2026-11-16T20:00:00.000+08:00' });
  assert.ok(f.read());
  f.manifest.targets[0].oldARef = null;
  fails(() => f.read(), 'ROTATION_CARRY_DEADLINE');
  const another = carryBindingFixture(t, { oldAEnd: '2026-11-16T20:00:00.000+08:00' });
  another.manifest.targets[0].effectiveUntil = '2026-11-18T23:59:59.999+08:00';
  fails(() => another.read(), 'ROTATION_CARRY_EXPIRED');
});

for (const kind of ['source', 'target', 'engineering']) test(`U4b ${kind} SHA drift refused, no adoption or state advance`, t => {
  const f = carryBindingFixture(t), input = f.input(), target = f.manifest.targets[0];
  const ref = kind === 'source' ? target.source.judgmentRef : kind === 'target' ? target.judgmentRef : f.r9.engineeringRef;
  writeFileSync(join(f.root, ref.path), readFileSync(join(f.root, ref.path), 'utf8') + ' ');
  const state = f.batch.options.state.bytes;
  fails(() => readCarryBinding(input), 'ROTATION_SHA');
  assert.equal(f.batch.options.state.bytes, state);
});

test('U4b changed engineering bytes with a freshly computed file hash still fail actual closure', t => {
  const f = carryBindingFixture(t);
  f.r9.engineeringRef = f.replace(f.r9.engineeringRef, v => { v.files[0].sha256 = 'f'.repeat(64); });
  fails(() => f.read(), 'ROTATION_CARRY_IMPLEMENTATION');
});

test('U4b unlisted target judgment, selection and all parent reference drift refused', t => {
  const f = carryBindingFixture(t), input = f.input();
  const altered = memoryReceipt({ ...f.proposed.judgment.value, bundleId: '2026-11-16-test-unlisted-target' }, 'judgment');
  fails(() => readCarryBinding({ ...input, targetJudgment: altered }), 'ROTATION_CARRY_TARGET');
  for (const k of Object.keys(f.manifest.parentRefs)) {
    const original = f.manifest.parentRefs[k];
    f.manifest.parentRefs[k] = f.store(`TEST-wrong-${k}.json`, { provenance: 'TEST/SYNTHETIC' });
    fails(() => f.read(), 'ROTATION_CARRY_BINDING');
    f.manifest.parentRefs[k] = original;
  }
});

test('U4b unsigned parent R9 and missing independent Q7-B evidence cannot adopt', t => {
  const f = carryBindingFixture(t), input = f.input();
  f.trusted.delete('R9:' + f.decision.r9Ref.path);
  fails(() => readCarryBinding(input), 'ROTATION_CARRY_AUTHORITY');
  f.trust('R9', f.decision.r9Ref); f.trusted.delete('Q7-B:' + input.decisionRef.path);
  fails(() => readCarryBinding(input), 'ROTATION_CARRY_AUTHORITY');
});

test('U4b carry cannot repair globally empty raw, unverifiable raw or invalid calendar', t => {
  const f = carryBindingFixture(t), input = f.input(), ref = f.batch.options.filings.value.sources[0].rawRef;
  writeFileSync(join(f.root, ref.path), '[]\n');
  fails(() => readCarryBinding(input), 'G-DATA-03');
  const badCalendar = memoryReceipt({ ...f.calendar.value, status: 'invalid' }, 'calendar');
  fails(() => readCarryBinding({ ...input, calendar: badCalendar }), 'ROTATION_CARRY_BINDING');
});

test('U4b consumer reopens raw and signatures; an earlier verification cannot survive changes', t => {
  const f = carryBindingFixture(t), carry = f.read();
  f.trusted.delete('R9:' + f.decision.r9Ref.path);
  fails(() => admitRotation({ ...f.request, verifiedCarry: carry }), 'ROTATION_CARRY_AUTHORITY');
  f.trust('R9', f.decision.r9Ref);
  const ref = f.manifest.targets[0].source.rawSources[0].rawRef;
  writeFileSync(join(f.root, ref.path), readFileSync(join(f.root, ref.path), 'utf8') + ' ');
  fails(() => admitRotation({ ...f.request, verifiedCarry: carry }), 'ROTATION_SHA');
});

test('U4b interval takes earlier carry/R9/research ends and refuses extension', t => {
  for (const kind of ['carry', 'R9', 'research']) {
    const f = carryBindingFixture(t, { change: fixture => {
      if (kind === 'research') for (const d of fixture.pool.directions) for (const c of d.candidates)
        if (['3231', '3017', '3037'].includes(c.code)) c.validity.validUntil = '2026-11-17';
    } });
    const until = kind === 'research' ? '2026-11-17T23:59:59.999+08:00' : '2026-11-16T22:00:00.000+08:00';
    if (kind === 'carry') f.decision.validUntil = until;
    if (kind === 'R9') f.r9.validUntil = until;
    fails(() => f.read(), 'ROTATION_CARRY_EXPIRED');
    f.manifest.targets.forEach(t => t.effectiveUntil = until);
    assert.ok(f.read());
  }
});

test('U4b review SHA drift refused without advancing source state', t => {
  const f = carryBindingFixture(t), target = f.manifest.targets[0];
  const ref = f.replace(target.reviewRefs[0], v => v.reviewer = 'TEST author');
  // Replacing raw bytes behind the original exact ref fails before a self-review can be used.
  fails(() => f.read(), 'ROTATION_SHA');
  assert.notEqual(ref.sha256, target.reviewRefs[0].sha256);
});

test('review R1: yesterday zero-row raw cannot authorize today even with coherent snapshot refs', t => {
  const f = carryBindingFixture(t, {
    change: f => { for (const rows of f.sourceData) for (const r of rows) r['出表日期'] = '1151113'; },
    filingSourceChange: sources => sources.forEach(s => s.fetchedAt = '2026-11-15T10:00:00Z'),
  });
  fails(() => f.read(), 'ROTATION_CARRY_RECEIPT');
});

test('review R1: same-day timestamp without controlled fetch receipt cannot freshen old raw', t => {
  const f = carryBindingFixture(t, { storeFilingsReceipts: false });
  fails(() => f.read(), 'ROTATION_CARRY_RECEIPT');
});

test('review R1: later same-day receipt supersedes absence; evidence after cutoff does not', t => {
  const addReceipt = (f, fetchedAt) => {
    const s = f.batch.options.filings.value.sources[0], rows = JSON.parse(readFileSync(join(f.root, s.rawRef.path)));
    rows.push({ 公司代號: '3231', 年度: '115', 季別: '3', 出表日期: '1151116' });
    const bytes = canonicalJson(rows), hash = sha256(bytes);
    writeFileSync(join(f.root, 'raw', hash + '.json.gz'), gzipSync(bytes, { mtime: 0 }));
    const index = canonicalJson({ schema: 'imap.raw-index/v1', url: s.url, sha256: hash, fetchedAt, bytes: Buffer.byteLength(bytes) });
    writeFileSync(join(f.root, 'indices', sha256(index) + '.json'), index);
  };
  const newer = carryBindingFixture(t); addReceipt(newer, '2026-11-16T11:00:00Z');
  fails(() => newer.read(), 'ROTATION_CARRY_RECEIPT');
  const future = carryBindingFixture(t); addReceipt(future, '2026-11-16T13:00:00Z');
  assert.ok(future.read());
});

test('review R2: source alias contradiction refused with coherent raw/filings/packet/accepted-full hashes', t => {
  const f = carryBindingFixture(t), source = f.manifest.targets[0].source;
  source.rawSources[0].rawRef = f.replace(source.rawSources[0].rawRef, rows => rows.find(r => r.公司代號 === '3231').Season = '3');
  const parsed = filingsFromResponses({ judgment: f.priorJudgment.value, observedOn: source.date,
    responses: source.rawSources.map(s => ({ ...s, data: JSON.parse(readFileSync(join(f.root, s.rawRef.path))), rawSha256: s.rawRef.sha256 })) }).snapshot;
  const filingsRef = f.replace(source.filingsRef, v => Object.assign(v, parsed));
  const packetRef = f.replace(source.packetRef, v => v.filingsRef = filingsRef);
  const acceptedFullRef = f.trust('accepted-full', f.replace(source.acceptedFullRef, v => Object.assign(v,
    { rawSources: source.rawSources, filingsRef, packetRef })));
  for (const target of f.manifest.targets) Object.assign(target.source, { filingsRef, packetRef, acceptedFullRef });
  fails(() => f.read(), 'ROTATION_CARRY_SOURCE');
});

for (const [label, times] of [['future availability', { availableAt: '2026-11-17T00:00:00+08:00' }],
  ['invalidated at cutoff', { invalidatedAt: '2026-11-16T20:00:00+08:00' }]])
  test(`review R3: necessary peer ${label} refused despite current price and validity dates`, t => {
    const f = carryBindingFixture(t, { change: f => {
      const c = f.pool.directions[0].candidates[0];
      c.peerDependencies = { status: 'complete', reason: 'TEST current-price peer with invalid availability', contractRef: f.evidence,
        peers: [{ code: '9301', market: 'TPEx', bvpsRef: f.evidence, sameWindowPriceRef: f.evidence,
          sourceRefs: [f.evidence], validity: { ...c.validity, ...times } }] };
    } });
    fails(() => f.read(), 'ROTATION_CARRY_PRICE');
  });

for (const [label, modify] of [['self review', r => r.reviewer = 'TEST author'], ['missing field review', r => r.fields = []]])
  test(`review minor: ${label} refused with coherent research/review/pool/manifest refs`, t => {
    const f = carryBindingFixture(t, { change: f => {
      const c = f.pool.directions[0].candidates[0], ref = c.reviewRefs[0];
      const review = JSON.parse(readFileSync(join(f.root, ref.path))); modify(review);
      const updated = f.save(ref.path, review); c.reviewRefs = [updated];
      for (const e of c.research.fieldEvidence) e.reviewRef = updated;
    } });
    fails(() => f.read(), 'ROTATION_CARRY_REVIEW');
  });

for (const [label, epsPeriodEnd, reason] of [['future quarter', '2026-09-30', 'FILINGS_EPS_WINDOW_INVALID'],
  ['stale quarter', '2026-03-31', 'FILINGS_EPS_OR_PERIOD_STALE']])
  test(`review R4: ${label} EPS cannot enter prior-quarter carry with coherent refs`, t => {
    const f = carryBindingFixture(t, { change: f => {
      const c = f.pool.directions[0].candidates[0], r = c.research;
      const slice = JSON.parse(readFileSync(join(f.root, c.researchSliceRef.path)));
      slice.valuation.eps.periodEnd = epsPeriodEnd;
      slice.direction.valuation.eps.periodEnd = epsPeriodEnd;
      const ref = f.save(c.researchSliceRef.path, slice);
      c.researchSliceRef = ref; r.researchVersionSha = ref.sha256;
      r.locator = { ...r.locator, artifactRef: ref };
      for (const k of ['factorsRef', 'valuationInputsRef', 'catalystRef', 'headlineTemplateRef']) r[k] = ref;
      const review = JSON.parse(readFileSync(join(f.root, c.reviewRefs[0].path)));
      review.researchRef = ref;
      const reviewRef = f.save(c.reviewRefs[0].path, review); c.reviewRefs = [reviewRef];
      for (const e of r.fieldEvidence) Object.assign(e, { valueRef: ref, rawRef: ref, reviewRef, locator: r.locator });
    } });
    const report = f.batch.options.filings.value.candidates.find(c => c.code === '3231');
    assert.equal(report.status, 'absent'); assert.equal(report.researchStatus, reason);
    fails(() => f.read(), 'ROTATION_CARRY_RESEARCH');
  });
