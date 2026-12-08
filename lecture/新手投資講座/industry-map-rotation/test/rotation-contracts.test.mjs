import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, unlinkSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { canonicalJson, canonicalSha256, sha256, parseJson, validateContract, validateChain,
  readContract, readPolicy, readPool, readState, readSelection, readTransition, readRef, validateCancellation,
  decimalExact, compareExact, displayExact, windowMetrics, rotationScore, routeMargin, compareDecisionOrder, nextStreak, validateShadowMetrics } from '../rotation/contracts.mjs';
import { syntheticFixture } from './synthetic-fixtures.mjs';
import { legacyOutputs } from './legacy-fixtures.mjs';

const asOf = '2026-11-17T12:00:00Z';
const options = f => ({ root: f.root, asOf, purpose: 'synthetic-test', verifyOwnerEvidence: () => true });
const rejects = (fn, code) => assert.throws(fn, error => error.code === code);

test('TEST/SYNTHETIC five v1 contracts: complete path/SHA chain, exact/display and research recommendation versus owner adoption', t => {
  const f = syntheticFixture(t), opts = { root: f.root };
  const receipts = Object.fromEntries(['policy', 'pool', 'state', 'selection', 'transition'].map(kind => [kind, readContract(kind, f[`${kind}Ref`], opts)]));
  receipts.nextState = readState(f.nextStateRef, opts);
  assert.equal(validateChain(receipts), true);
  for (const [id,q] of Object.entries(f.policy.questions)) assert.equal(q.status, ['Q1','Q3','Q5','Q6','Q10'].includes(id) ? 'research-recommended' : 'pending');
  assert.equal(readPool(f.poolRef, opts).value.directions.length, 20);
  assert.equal(readState(f.stateRef, opts).value.seedRef.sha256, f.evidence.sha256);
  assert.equal(readSelection(f.selectionRef, opts).value.directions[0].candidates[0].score.exact, '60/1');
  assert.equal(readTransition(f.transitionRef, opts).value.action, 'hold');
});

test('missing policy returns null without pool/input/state reads, network or rotation writes', t => {
  const f = syntheticFixture(t); unlinkSync(join(f.root, 'rotation-policy.json'));
  // Broken candidate/state paths would throw if touched. Only the policy absence is probed.
  unlinkSync(join(f.root, 'candidate-library.json')); unlinkSync(join(f.root, 'rotation-state.json'));
  const before = readdirSync(f.root), fetch = globalThis.fetch;
  globalThis.fetch = () => { throw Error('unexpected network'); }; t.after(() => { globalThis.fetch = fetch; });
  assert.equal(readPolicy({ root: f.root, asOf }), null);
  assert.deepEqual(readdirSync(f.root), before);
});

test('present pending, fake signature and TEST policy cannot fall back or read a broken candidate pool', t => {
  const f = syntheticFixture(t); unlinkSync(join(f.root, 'candidate-library.json'));
  rejects(() => readPolicy(options(f)), 'ROTATION_AUTHORIZATION');
  f.assumeSigned();
  rejects(() => readPolicy({ ...options(f), verifyOwnerEvidence: () => false }), 'ROTATION_AUTHORIZATION');
  rejects(() => readPolicy({ ...options(f), purpose: 'runtime' }), 'ROTATION_AUTHORIZATION');
  rejects(() => readPolicy({ ...options(f), verifyOwnerEvidence: undefined }), 'ROTATION_AUTHORIZATION');
});

test('explicit TEST assumed authorization passes only the injected verifier; no real approval claimed', t => {
  const f = syntheticFixture(t); const ref = f.assumeSigned();
  assert.equal(readPolicy(options(f)).sha256, ref.sha256);
});

for (const [label, mutate, code] of [
  ['future approval', p => { p.approvedAt = '2026-11-18T00:00:00Z'; }, 'ROTATION_VALIDITY'],
  ['expired policy', p => { p.validFrom = '2026-11-01'; p.validUntil = '2026-11-16'; }, 'ROTATION_VALIDITY'],
  ['not yet valid', p => { p.validFrom = '2026-11-18'; }, 'ROTATION_VALIDITY'],
  ['unknown version', p => { p.version = 2; }, 'ROTATION_SCHEMA'],
  ['unknown schema', p => { p.schema = 'imap.rotation-policy/v2'; }, 'ROTATION_SCHEMA'],
  ['extra field', p => { p.extra = true; }, 'ROTATION_SCHEMA'],
  ['nested extra field', p => { p.parameters.newWinner.extra = true; }, 'ROTATION_SCHEMA'],
  ['wrong pool SHA', p => { p.poolRef.sha256 = '0'.repeat(64); }, 'ROTATION_SHA'],
  ['missing R5 approval', p => { p.authorizations.R5 = { status: 'pending', ref: null }; }, 'ROTATION_AUTHORIZATION'],
  ['pending Q3', p => { p.questions.Q3.status = 'pending'; }, 'ROTATION_PENDING'],
  ['pending precision', p => { p.parameters.precision.status = 'pending'; }, 'ROTATION_PENDING'],
  ['missing owner ref', p => { p.ownerRuling = null; }, 'ROTATION_AUTHORIZATION'],
  ['invalid date', p => { p.validUntil = '2026-11-31'; }, 'ROTATION_SCHEMA'],
]) test(`policy rejects ${label}`, t => {
  const f = syntheticFixture(t); f.assumeSigned(); mutate(f.policy); f.save('rotation-policy.json', f.policy);
  rejects(() => readPolicy(options(f)), code);
});

test('every contract rejects wrong raw SHA, extra fields and missing required refs', t => {
  const f = syntheticFixture(t);
  for (const kind of ['policy', 'pool', 'state', 'selection', 'transition']) {
    rejects(() => readContract(kind, { ...f[`${kind}Ref`], sha256: '0'.repeat(64) }, { root: f.root }), 'ROTATION_SHA');
    rejects(() => validateContract(kind, { ...f[kind], unexpected: true }), 'ROTATION_SCHEMA');
    const missing = structuredClone(f[kind]); delete missing[Object.keys(missing).find(k => /Ref$|Ruling$/.test(k))];
    rejects(() => validateContract(kind, missing), 'ROTATION_SCHEMA');
  }
});

test('canonical SHA is key/whitespace independent; raw refs remain byte exact; duplicate/NaN/undefined rejected', t => {
  const f = syntheticFixture(t);
  assert.equal(canonicalSha256({ b: 2, a: [1, '8.00'] }), canonicalSha256({ a: [1, '8.00'], b: 2 }));
  assert.equal(canonicalJson({ b: 2, a: 1 }), '{"a":1,"b":2}\n');
  const pretty = JSON.stringify(f.state, null, 2); const r = f.save('pretty-state.json', pretty);
  assert.notEqual(r.sha256, canonicalSha256(f.state));
  assert.equal(readState(r, { root: f.root }).canonicalSha256, canonicalSha256(f.state));
  for (const source of ['{"a":1,"a":2}', '{"a":1,"\\u0061":2}', '{"x":[{"a":1,"a":2}]}', '{"x":1e999}', '{"x":NaN}', '{"x":1} junk']) rejects(() => parseJson(source), 'ROTATION_JSON');
  for (const value of [NaN, { a: undefined }, new Date(), [, 1]]) rejects(() => canonicalJson(value), 'ROTATION_JSON');
  rejects(() => parseJson(Buffer.from([0xff])), 'ROTATION_JSON');
});

test('references reject missing, path traversal, absolute path, symlink escape and broken policy link', t => {
  const f = syntheticFixture(t);
  for (const path of ['../outside', '/etc/passwd']) rejects(() => readRef({ path, sha256: f.evidence.sha256 }, { root: f.root }), 'ROTATION_REF');
  symlinkSync('/etc/hosts', join(f.root, 'escape')); rejects(() => readRef({ path: 'escape', sha256: f.evidence.sha256 }, { root: f.root }), 'ROTATION_REF');
  unlinkSync(join(f.root, 'rotation-policy.json')); symlinkSync('missing-policy', join(f.root, 'rotation-policy.json'));
  assert.throws(() => readPolicy(options(f))); // Existing invalid path must never be null/legacy fallback.
  assert.throws(() => readState({ path: 'missing', sha256: f.evidence.sha256 }, { root: f.root }));
});

test('pool seed/duplicates, state loss, incomplete scores and handover typing fail closed', t => {
  const f = syntheticFixture(t);
  const checks = [
    ['pool', v => { v.directions[0].initialSeed = '0000'; }, 'ROTATION_IDENTITY'],
    ['pool', v => { v.directions[1].directionId = 1; }, 'ROTATION_SCHEMA'],
    ['state', v => { v.seedRef = null; }, 'ROTATION_STATE'],
    ['state', v => { v.priorStateSha = '0'.repeat(64); }, 'ROTATION_SHA'],
    ['state', v => { v.directions[0].streak = 1; }, 'ROTATION_STATE'],
    ['selection', v => { v.directions[0].candidates[0].score = null; }, 'ROTATION_SCHEMA'],
    ['selection', v => { v.directions[0].selectedCode = '0000'; }, 'ROTATION_IDENTITY'],
    ['transition', v => { v.action = 'rotate'; }, 'ROTATION_TRANSITION'],
    ['transition', v => { v.toCode = '9001'; }, 'ROTATION_TRANSITION'],
  ];
  for (const [kind, mutate, code] of checks) { const value = structuredClone(f[kind]); mutate(value); rejects(() => validateContract(kind, value), code); }
});

test('chain rejects a validly rehashed policy/pool/state/selection splice', t => {
  const f = syntheticFixture(t), opts = { root: f.root };
  const receipts = Object.fromEntries(['policy', 'pool', 'state', 'selection', 'transition'].map(kind => [kind, readContract(kind, f[`${kind}Ref`], opts)]));
  receipts.nextState = readState(f.nextStateRef, opts);
  receipts.state.value.poolSha = '0'.repeat(64);
  receipts.state.bytes = Buffer.from(canonicalJson(receipts.state.value)); receipts.state.sha256 = sha256(receipts.state.bytes);
  rejects(() => validateChain(receipts), 'ROTATION_SHA');
});

function chainFixture(f) {
  const opts = { root: f.root };
  const receipts = Object.fromEntries(['policy', 'pool', 'state', 'selection', 'transition'].map(kind => [kind, readContract(kind, f[`${kind}Ref`], opts)]));
  receipts.nextState = readState(f.nextStateRef, opts);
  return receipts;
}
function rehashDecision(c) {
  const rehash = name => { c[name].bytes = Buffer.from(canonicalJson(c[name].value)); c[name].sha256 = sha256(c[name].bytes); };
  rehash('selection');
  c.nextState.value.selectionRef.sha256 = c.selection.sha256;
  rehash('nextState');
  c.transition.value.selectionRef.sha256 = c.selection.sha256;
  c.transition.value.nextStateRef.sha256 = c.nextState.sha256;
  rehash('transition');
}
function rebindState(c) {
  c.state.bytes=Buffer.from(canonicalJson(c.state.value));c.state.sha256=sha256(c.state.bytes);
  for(const v of [c.selection.value,c.nextState.value,c.transition.value])v.priorStateRef.sha256=c.state.sha256;
  c.nextState.value.priorStateSha=c.state.sha256;
  rehashDecision(c);
}
function effectiveFixture(f, i = 0) {
  const c=chainFixture(f), st=c.state.value.directions[i], row=c.selection.value.directions[i];
  const fromCode=String(9000+i*2),toCode=String(9001+i*2);
  const key={policySha:c.state.value.policySha,poolSha:c.state.value.poolSha,directionId:i+1,incumbentCode:fromCode,toCode,researchRefsSha:f.evidence.sha256,route:'normal'};
  const pending={status:'pending',toCode,route:'normal',decisionDate:'2026-11-16',effectiveDate:'2026-11-17',frozenRank:i+1,decisionRef:f.evidence,researchRefs:[f.evidence],reasonCodes:[],commitIntentRef:null,commitReceiptRef:null};
  const pendingRef=f.save(`TEST-frozen-pending-${i}.json`,pending);
  Object.assign(st,{selectedAt:'2026-09-01',eligibleHoldingSessions:20,route:'normal',challenger:toCode,streak:5,lastEvaluatedDate:'2026-11-16',streakKey:key,streakKeySha:canonicalSha256(key),pendingDecision:pending,pendingDecisionRef:pendingRef});
  const challenger=row.candidates[1];
  for(const w of [challenger.window20,challenger.window60]) {w.endpoints.stockEnd.value='118';Object.assign(w,windowMetrics(Object.fromEntries(Object.entries(w.endpoints).map(([k,e])=>[k,e.value]))));}
  challenger.score=rotationScore(challenger.window20.momentum.exact,challenger.window60.momentum.exact);
  Object.assign(row,{selectedCode:toCode,route:'normal',incumbentComparable:true,challengerCode:toCode,gap:{exact:'8/1',display:'8.00'},selectionMargin:{exact:'8/1',display:'8.00'},priority:1,streakDays:6,streakKey:key,streakKeySha:canonicalSha256(key),streakQualified:true});
  const done={...structuredClone(pending),status:'effective',commitIntentRef:f.evidence,commitReceiptRef:f.evidence};
  Object.assign(c.nextState.value.directions[i],{incumbent:toCode,selectedAt:'2026-11-17',eligibleHoldingSessions:0,pendingDecision:done,pendingDecisionRef:pendingRef});
  Object.assign(c.transition.value,{eventType:'handover',action:'rotate',directionId:i+1,fromCode,toCode,decidedOn:'2026-11-16',effectiveOn:'2026-11-17',decidedAt:'2026-11-16T12:00:00Z',effectiveAt:'2026-11-17T12:01:00Z',decisionStatus:'effective',pendingDecisionRef:pendingRef,commitIntentRef:f.evidence,commitReceiptRef:f.evidence,commitId:'TEST-commit',streak:6,leadPoints:{exact:'8/1',display:'8.00'}});
  rebindState(c);return c;
}
function pendingHoldFixture(f) {
  const c=effectiveFixture(f), st=c.state.value.directions[0], row=c.selection.value.directions[0];
  row.selectedCode=st.incumbent;
  c.nextState.value.directions[0]={...structuredClone(st),lastEvaluatedDate:'2026-11-17',streak:6,eligibleHoldingSessions:21};
  c.transition.value={...structuredClone(f.transition),streak:6,leadPoints:row.gap};
  rebindState(c);return c;
}
for (const [label, mutate, code] of [
  ['hold to pool outsider', c => { c.nextState.value.directions[0].incumbent = '9999'; }, 'ROTATION_IDENTITY'],
  ['hold to another pool member', c => { c.nextState.value.directions[0].incumbent = '9001'; }, 'ROTATION_IDENTITY'],
  ['next challenger outside pool', c => { c.nextState.value.directions[0].challenger = '9999'; }, 'ROTATION_IDENTITY'],
  ['unrelated direction handover', c => { c.nextState.value.directions[1].incumbent = '9003'; }, 'ROTATION_IDENTITY'],
  ['selection input splice', (c, ref) => { c.selection.value.inputRefs = [ref]; }, 'ROTATION_INPUT'],
  ['transition input splice', (c, ref) => { c.transition.value.inputRefs = [ref]; }, 'ROTATION_INPUT'],
  ['next state input splice', (c, ref) => { c.nextState.value.inputRefs = [ref]; }, 'ROTATION_INPUT'],
  ['selection calendar splice', (c, ref) => { c.selection.value.calendarRef = ref; }, 'ROTATION_INPUT'],
  ['next state calendar splice', (c, ref) => { c.nextState.value.calendarRef = ref; }, 'ROTATION_INPUT'],
]) test(`R1/R2 regression: rehashed ${label} is rejected`, t => {
  const f = syntheticFixture(t), c = chainFixture(f), other = f.save('TEST-other-input.txt', 'TEST/SYNTHETIC different original\n');
  mutate(c, other); rehashDecision(c); rejects(() => validateChain(c), code);
});

test('R3 regression: same instant in UTC and +08:00 uses the same Taipei policy day', t => {
  const f = syntheticFixture(t); f.assumeSigned(); f.policy.validUntil = '2026-11-17'; f.save('rotation-policy.json', f.policy);
  for (const instant of ['2026-11-17T16:30:00Z', '2026-11-18T00:30:00+08:00']) rejects(() => readPolicy({ ...options(f), asOf: instant }), 'ROTATION_VALIDITY');
  const a = readPolicy({ ...options(f), asOf: '2026-11-17T15:30:00Z' });
  const b = readPolicy({ ...options(f), asOf: '2026-11-17T23:30:00+08:00' });
  assert.equal(a.sha256, b.sha256);
});

test('R4 regression: invalid pin cannot be active; pin-invalid needs the matching status and reason', t => {
  const f = syntheticFixture(t), value = structuredClone(f.selection), row = value.directions[0];
  row.pin = { status: 'invalid', ref: f.evidence };
  rejects(() => validateContract('selection', value), 'ROTATION_SCHEMA');
  row.availability = 'pin-invalid'; row.reasonCodes = ['ROTATION_PIN_INVALID'];
  validateContract('selection', value);
  row.pin.status = 'active'; rejects(() => validateContract('selection', value), 'ROTATION_SCHEMA');
});

test('round2 positive: exact frozen pending completes with matching full commit',t=>{const f=syntheticFixture(t);assert.equal(validateChain(effectiveFixture(f)),true);});

test('round3 positive: hold preserves the exact frozen pending while daily streak advances',t=>{const f=syntheticFixture(t);assert.equal(validateChain(pendingHoldFixture(f)),true);});
test('round3 positive: qualified defer creates a new frozen pending; hold cannot create it',t=>{
  const f=syntheticFixture(t),c=pendingHoldFixture(f),st=c.state.value.directions[0],row=c.selection.value.directions[0],ns=c.nextState.value.directions[0];
  st.pendingDecision=null;st.pendingDecisionRef=null;
  Object.assign(ns.pendingDecision,{decisionDate:'2026-11-17',effectiveDate:'2026-11-18'});
  const ref=f.save('TEST-new-weekly-pending.json',ns.pendingDecision);ns.pendingDecisionRef=ref;row.pendingOrder=1;
  Object.assign(c.transition.value,{action:'defer',toCode:'9001',decisionStatus:'pending',pendingDecisionRef:ref,effectiveOn:'2026-11-18'});
  rebindState(c);assert.equal(validateChain(c),true);
  Object.assign(c.transition.value,{action:'hold',toCode:'9000',decisionStatus:'decided',pendingDecisionRef:null,effectiveOn:null});
  rebindState(c);rejects(()=>validateChain(c),'ROTATION_TRANSITION');
});
test('round3 major: relabeling hold as defer cannot reschedule an existing frozen slot',t=>{
  const f=syntheticFixture(t),c=pendingHoldFixture(f),ns=c.nextState.value.directions[0];
  Object.assign(ns.pendingDecision,{decisionDate:'2026-11-17',effectiveDate:'2026-11-18'});
  c.selection.value.directions[0].pendingOrder=1;
  Object.assign(c.transition.value,{action:'defer',toCode:'9001',decisionStatus:'pending',pendingDecisionRef:ns.pendingDecisionRef,effectiveOn:'2026-11-18'});
  rebindState(c);rejects(()=>validateChain(c),'ROTATION_TRANSITION');
});
test('round3 positive: successful full can cancel only its original frozen pending',t=>{
  const f=syntheticFixture(t),c=pendingHoldFixture(f),row=c.selection.value.directions[0],ns=c.nextState.value.directions[0];
  Object.assign(row,{route:'none',challengerCode:null,gap:null,selectionMargin:null,priority:null,streakDays:0,streakKey:null,streakKeySha:null,streakQualified:false});
  row.candidates[1].newWinnerEligible=false;row.candidates[1].eligibilityReasons=['TEST_RESEARCH_STALE'];
  Object.assign(ns,{route:'none',challenger:null,streak:0,streakKey:null,streakKeySha:null});
  ns.pendingDecision.status='cancelled';ns.pendingDecision.reasonCodes=['TEST_CANDIDATE_INELIGIBLE'];
  Object.assign(c.transition.value,{eventType:'cancellation',action:'cancel',decisionStatus:'cancelled',pendingDecisionRef:ns.pendingDecisionRef,decidedOn:'2026-11-16',decidedAt:'2026-11-16T12:00:00Z',effectiveOn:'2026-11-17',cancelledOn:'2026-11-17',cancelledAt:'2026-11-17T12:00:00Z',streak:0,leadPoints:null});
  rebindState(c);assert.equal(validateChain(c),true);
  c.transition.value.decidedOn='2026-11-15';c.transition.value.decidedAt='2026-11-15T12:00:00Z';rebindState(c);
  rejects(()=>validateChain(c),'ROTATION_TRANSITION');
});
test('round3 positive: a completed slot can be cleared while priorStateRef preserves its record',t=>{
  const f=syntheticFixture(t),c=pendingHoldFixture(f);
  c.state.value.directions[0].pendingDecision.status='cancelled';c.state.value.directions[0].pendingDecision.reasonCodes=['TEST_PREVIOUS_CANCELLATION'];
  c.nextState.value.directions[0].pendingDecision=null;c.nextState.value.directions[0].pendingDecisionRef=null;
  rebindState(c);assert.equal(validateChain(c),true);
});
for(const [label,mutate] of [
  ['erase frozen pending',c=>{c.nextState.value.directions[0].pendingDecision=null;c.nextState.value.directions[0].pendingDecisionRef=null;}],
  ['reschedule frozen pending',c=>{c.nextState.value.directions[0].pendingDecision.effectiveDate='2026-11-18';}],
  ['invent effective pending',c=>{const d=c.nextState.value.directions[0].pendingDecision;d.status='effective';d.toCode='9000';d.commitIntentRef=c.transition.value.policyRef;d.commitReceiptRef=c.transition.value.policyRef;}],
]) test(`round3 major: hold cannot ${label}`,t=>{
  const f=syntheticFixture(t),c=pendingHoldFixture(f);mutate(c);rebindState(c);rejects(()=>validateChain(c),'ROTATION_TRANSITION');
});
for(const [label,mutate] of [
  ['prior streak one cannot become six',c=>{c.state.value.directions[0].streak=1;}],
  ['missing prior full resets to one',c=>{c.state.value.directions[0].lastEvaluatedDate='2026-11-13';}],
]) test(`round3 major: handover ${label}`,t=>{
  const f=syntheticFixture(t),c=effectiveFixture(f);mutate(c);rebindState(c);rejects(()=>validateChain(c),'ROTATION_STATE');
});

test('round2 major: hold cannot publish a different representative from next-state', t => {
  const f=syntheticFixture(t),c=chainFixture(f);c.selection.value.directions[0].selectedCode='9001';rehashDecision(c);
  rejects(()=>validateChain(c),'ROTATION_IDENTITY');
});

for(const [label,mutate] of [
  ['no prior pending',c=>{c.state.value.directions[0].pendingDecision=null;c.state.value.directions[0].pendingDecisionRef=null;}],
  ['wrong frozen target',c=>{c.state.value.directions[0].pendingDecision.toCode='9999';}],
  ['wrong frozen route',c=>{c.state.value.directions[0].pendingDecision.route='replacement';}],
  ['wrong original decision day',c=>{c.state.value.directions[0].pendingDecision.decisionDate='2026-11-15';}],
  ['rescheduled effective day',c=>{c.state.value.directions[0].pendingDecision.effectiveDate='2026-11-18';}],
  ['missing completion in next state',c=>{c.nextState.value.directions[0].pendingDecision=null;c.nextState.value.directions[0].pendingDecisionRef=null;}],
]) test(`round2 major: handover rejects ${label}`,t=>{
  const f=syntheticFixture(t),c=effectiveFixture(f);mutate(c);rebindState(c);
  assert.throws(()=>validateChain(c));
});

test('same-day multi-direction handovers bind the whole next state; an unrecorded handover is rejected', t => {
  const f=syntheticFixture(t), c=effectiveFixture(f), second=effectiveFixture(f,1);
  c.state.value.directions[1]=second.state.value.directions[1];
  c.selection.value.directions[1]=second.selection.value.directions[1];
  c.nextState.value.directions[1]=second.nextState.value.directions[1];
  rebindState(c);
  const value={...second.transition.value,priorStateRef:c.transition.value.priorStateRef,selectionRef:c.transition.value.selectionRef,nextStateRef:c.transition.value.nextStateRef};
  const bytes=Buffer.from(canonicalJson(value)), events=[c.transition,{value,bytes,sha256:sha256(bytes)}];
  const {transition,...rest}=c;
  assert.equal(validateChain({...rest,transitions:events}),true);
  rejects(()=>validateChain({...rest,transitions:events.slice(0,1)}),'ROTATION_IDENTITY');
});

test('RS-36 Q3: raw rational endpoints, clamp-before-weighting and exact near-8/60 boundaries', () => {
  const w = (stockEnd, indexEnd = '100') => windowMetrics({ stockStart:'100',stockEnd,indexStart:'100',indexEnd });
  const basic = w('110','102');
  assert.equal(basic.stockReturn.exact,'10/1'); assert.equal(basic.benchmarkReturn.exact,'2/1');
  assert.equal(basic.excessReturn.exact,'8/1'); assert.equal(rotationScore(basic.momentum.exact,basic.momentum.exact).exact,'58/1');
  assert.equal(rotationScore(w('40').momentum.exact,w('180').momentum.exact).exact,'60/1');
  const near = rotationScore(w('117.999999999').momentum.exact,w('117.999999999').momentum.exact);
  assert.deepEqual(near,{exact:'67999999999/1000000000',display:'68.00'});
  const gap = routeMargin('normal',near.exact,'60/1').gap;
  assert.equal(gap.exact,'7999999999/1000000000'); assert.equal(compareExact(gap.exact,'8/1'),-1);
  assert.equal(compareExact(routeMargin('normal',w('118').momentum.exact,'60/1').gap.exact,'8/1'),0);
  assert.equal(compareExact(decimalExact('7.999'),'8/1'),-1);
  assert.equal(compareExact(decimalExact('59.999'),'60/1'),-1); assert.equal(compareExact(decimalExact('60'),'60/1'),0);
  assert.equal(displayExact(decimalExact('68.005')),'68.01'); assert.equal(displayExact(decimalExact('-0.005')),'-0.01');
  assert.equal(displayExact(decimalExact('-0.0001')),'0.00');
  assert.throws(()=>w('NaN')); assert.throws(()=>w('0')); assert.throws(()=>w('-1'));
});

test('RS-36 Q3: selection recomputes from raw; eight-place compatibility value cannot change score', t => {
  const f = syntheticFixture(t), s = structuredClone(f.selection), c = s.directions[0].candidates[0];
  c.window20.compatibilityTotalReturnPct8 = 999;
  validateContract('selection',s);
  c.window20.endpoints.stockEnd.value = '117.999999999';
  rejects(()=>validateContract('selection',s),'ROTATION_PRECISION');
  c.window20 = structuredClone(f.selection.directions[0].candidates[0].window20);
  c.score.exact = '120/2'; rejects(()=>validateContract('selection',s),'ROTATION_PRECISION');
});

test('RS-36 v1 recommendations reject incompatible formula/windows/thresholds instead of silently reinterpreting them', t => {
  const f=syntheticFixture(t);
  for(const mutate of [p=>{p.windows.short=10;},p=>{p.weights.short='-100';},p=>{p.minLeadPoints='7';},p=>{p.replacementMinScore='59';}]) {
    const value=structuredClone(f.policy);mutate(value.parameters);rejects(()=>validateContract('policy',value),'ROTATION_SCHEMA');
  }
});

test('RS-36 Q1/Q2: seed, explicit peer status and per-field research time/identity are required', t => {
  const f = syntheticFixture(t), pool = structuredClone(f.pool), c = pool.directions[0].candidates[0];
  assert.equal(c.research.status,'pending'); assert.equal(c.peerDependencies.status,'pending');
  c.peerDependencies.status = 'none';
  const locator = {repo:'TEST/SYNTHETIC',commit:'a'.repeat(40),artifactRef:f.evidence,jsonPointer:'/TEST'};
  const field = {fieldKey:'1+9000+/factors/財/level',directionId:1,candidateCode:'9000',jsonPointer:'/factors/財/level',valueRef:f.evidence,rawRef:f.evidence,locator,dataPeriod:'TEST 2026Q3',observedAt:'2026-11-15T08:00:00Z',publishedAt:'2026-11-15',firstObservedAt:'2026-11-15T08:00:00Z',fetchedAt:'2026-11-15T08:00:00Z',sourceAvailableAt:'2026-11-15T08:00:00Z',validFrom:'2026-11-15T08:00:00Z',validUntil:'2026-11-18',invalidatedAt:null,reviewRef:f.evidence};
  Object.assign(c.research,{status:'complete',missingFields:[],locator,factorsRef:f.evidence,valuationInputsRef:f.evidence,catalystRef:f.evidence,headlineTemplateRef:f.evidence,fieldEvidence:[field],producedAt:'2026-11-16T08:00:00Z',reviewAvailableAt:'2026-11-16T09:00:00Z',availableAt:'2026-11-16T09:00:00Z',researchVersionSha:f.evidence.sha256});
  validateContract('pool',pool); // Complete TEST shape, still no adoption/owner authority.
  c.research.availableAt='2026-11-16T08:00:00Z'; rejects(()=>validateContract('pool',pool),'ROTATION_VALIDITY');
  c.research.availableAt='2026-11-16T09:00:00Z'; field.firstObservedAt=null; rejects(()=>validateContract('pool',pool),'ROTATION_VALIDITY');
  field.firstObservedAt='2026-11-15T08:00:00Z';field.candidateCode='9001'; rejects(()=>validateContract('pool',pool),'ROTATION_IDENTITY');
  field.candidateCode='9000';pool.directions[0].seed.status='approved'; rejects(()=>validateContract('pool',pool),'ROTATION_AUTHORIZATION');
});

test('RS-36 Q5: pending Friday to Monday full commit; early/rollover/third-slot cannot enter v1', t => {
  const f = syntheticFixture(t), pending = {...structuredClone(f.transition),action:'defer',decisionStatus:'pending',pendingDecisionRef:f.evidence,decidedOn:'2026-11-20',decidedAt:'2026-11-20T12:00:00Z',effectiveOn:'2026-11-23'};
  validateContract('transition',pending);
  const effective = {...pending,eventType:'handover',action:'rotate',toCode:'9001',decisionStatus:'effective',effectiveAt:'2026-11-23T12:01:00Z',commitId:'TEST-monday-full',commitIntentRef:f.evidence,commitReceiptRef:f.evidence};
  validateContract('transition',effective);
  rejects(()=>validateContract('transition',{...effective,commitReceiptRef:null}),'ROTATION_TRANSITION');
  rejects(()=>validateContract('transition',{...effective,fullStatus:'unavailable'}),'ROTATION_TRANSITION');
  rejects(()=>validateContract('transition',{...effective,runMode:'critical-early'}),'ROTATION_SCHEMA');
  for (const field of ['rolloverAllowed','thirdRankReplacementAllowed']) {
    const p=structuredClone(f.policy);p.parameters.activation[field]=true;rejects(()=>validateContract('policy',p),'ROTATION_SCHEMA');
  }
});

test('RS-36 Q5: no full cancels the frozen pending without repricing, streak advance or rescheduling', t => {
  const f = syntheticFixture(t);
  const before = structuredClone(f.state);before.selectionRef=f.selectionRef;
  before.directions.forEach(r=>{r.lastEvaluatedDate='2026-11-20';});
  const decision = {status:'pending',toCode:'9001',route:'normal',decisionDate:'2026-11-20',effectiveDate:'2026-11-23',frozenRank:1,decisionRef:f.selectionRef,researchRefs:[f.evidence],reasonCodes:[],commitIntentRef:null,commitReceiptRef:null};
  const pendingRef=f.save('TEST-pending.json',decision);
  Object.assign(before.directions[0],{pendingDecision:decision,pendingDecisionRef:pendingRef});
  const receipt = value => {const bytes=Buffer.from(canonicalJson(value));return {value,bytes,sha256:sha256(bytes)};};
  const state=receipt(before), after=structuredClone(before);
  after.priorStateSha=state.sha256;after.priorStateRef={path:'TEST-prior-state.json',sha256:state.sha256};
  after.directions[0].pendingDecision.status='cancelled';after.directions[0].pendingDecision.reasonCodes=['TEST_NO_FULL'];
  const next=receipt(after);
  const tr={...structuredClone(f.transition),eventType:'cancellation',action:'cancel',fullStatus:'unavailable',decisionStatus:'cancelled',pendingDecisionRef:pendingRef,selectionRef:f.selectionRef,
    decidedOn:'2026-11-20',decidedAt:'2026-11-20T12:00:00Z',effectiveOn:'2026-11-23',cancelledOn:'2026-11-23',cancelledAt:'2026-11-23T15:00:00Z',
    priorStateRef:{path:'TEST-prior-state.json',sha256:state.sha256},nextStateRef:{path:'TEST-cancelled-state.json',sha256:next.sha256}};
  assert.equal(validateCancellation({state,transition:receipt(tr),nextState:next}),true);
  const wrongDate={...tr,decidedOn:'2026-11-19',decidedAt:'2026-11-19T12:00:00Z'};
  rejects(()=>validateCancellation({state,transition:receipt(wrongDate),nextState:next}),'ROTATION_TRANSITION');
  after.directions[0].pendingDecision.effectiveDate='2026-11-24';const rolled=receipt(after);tr.nextStateRef.sha256=rolled.sha256;
  rejects(()=>validateCancellation({state,transition:receipt(tr),nextState:rolled}),'ROTATION_TRANSITION');
});

test('RS-36 Q6: route margin and numeric priority order are 1,3,11; replacement gap stays null', () => {
  const one={directionId:1,priority:0,streakDays:6,...routeMargin('replacement','64/1')};
  const three={directionId:3,priority:0,streakDays:5,...routeMargin('replacement','70/1')};
  const eleven={directionId:11,priority:1,streakDays:9,...routeMargin('normal','75/1','60/1')};
  assert.equal(one.gap,null);assert.equal(one.selectionMargin.exact,'4/1');assert.equal(three.selectionMargin.exact,'10/1');
  assert.deepEqual([eleven,three,one].sort(compareDecisionOrder).map(r=>r.directionId),[1,3,11]);
  assert.deepEqual([{...one,directionId:3},one].sort(compareDecisionOrder).map(r=>r.directionId),[1,3]);
});

test('RS-36 Q6: replacement absence reasons preserve 1..5; challenger gap resets; cooldown still accrues', () => {
  const series = qualified => {let prior=0;return qualified.map(q=>prior=nextStreak({priorStreak:prior,sameKey:true,consecutiveSession:true,qualified:q,pinBlocked:false}));};
  assert.deepEqual(series([true,true,true,true,true]),[1,2,3,4,5]); // absent->stale incumbent is not a key change.
  assert.deepEqual(series([true,true,false,true,true]),[1,2,0,1,2]); // challenger/peer missing on day3.
  assert.equal(nextStreak({priorStreak:5,sameKey:false,consecutiveSession:true,qualified:true,pinBlocked:false}),1); // replacement->normal / research version.
  assert.equal(nextStreak({priorStreak:7,sameKey:true,consecutiveSession:true,qualified:true,pinBlocked:false}),8); // cooldown19->20 doesn't reset.
  assert.equal(nextStreak({priorStreak:8,sameKey:true,consecutiveSession:false,qualified:true,pinBlocked:false}),1); // global full gap.
  assert.equal(nextStreak({priorStreak:8,sameKey:true,consecutiveSession:true,qualified:true,pinBlocked:true}),0);
  assert.equal(nextStreak({priorStreak:0,sameKey:true,consecutiveSession:true,qualified:true,pinBlocked:false,priorPin:true}),1);
  assert.equal(nextStreak({priorStreak:5,sameKey:true,consecutiveSession:true,sameSession:true,qualified:true,pinBlocked:false}),5);
});

for (const route of ['normal','replacement']) test(`RS-36 Q6: ${route} declared key, raw margin and 4->5 streak bind across the full chain`, t => {
  const f=syntheticFixture(t), state=structuredClone(f.state), selection=structuredClone(f.selection);
  const sr=state.directions[0], row=selection.directions[0], incumbent=row.candidates[0], challenger=row.candidates[1];
  const key={policySha:state.policySha,poolSha:state.poolSha,directionId:1,incumbentCode:'9000',toCode:'9001',researchRefsSha:f.evidence.sha256,route};
  const keySha=canonicalSha256(key);
  Object.assign(sr,{route,challenger:'9001',streak:4,streakKey:key,streakKeySha:keySha,lastEvaluatedDate:'2026-11-16'});
  for(const w of [challenger.window20,challenger.window60]) {
    w.endpoints.stockEnd.value=route==='normal'?'118':'114';
    Object.assign(w,windowMetrics(Object.fromEntries(Object.entries(w.endpoints).map(([k,e])=>[k,e.value]))));
  }
  challenger.score=rotationScore(challenger.window20.momentum.exact,challenger.window60.momentum.exact);
  const margin=routeMargin(route,challenger.score.exact,route==='normal'?'60/1':null);
  Object.assign(row,{route,incumbentComparable:route==='normal',challengerCode:'9001',...margin,priority:route==='normal'?1:0,streakDays:5,streakKey:key,streakKeySha:keySha,streakQualified:true});
  if(route==='replacement') {
    Object.assign(incumbent,{status:'excluded',dataAvailability:'absent',newWinnerEligible:false,reasonCodes:['TEST_ABSENT'],qualifiedReasons:[],window20:null,window60:null,score:null});
    row.availability='pending';row.reasonCodes=['ROTATION_DIRECTION_PENDING'];
  }
  const receipt=value=>{const bytes=Buffer.from(canonicalJson(value));return{value,bytes,sha256:sha256(bytes)};};
  const prior=receipt(state);selection.priorStateRef={path:'TEST-prior.json',sha256:prior.sha256};
  const selected=receipt(selection), next=structuredClone(state);
  next.priorStateSha=prior.sha256;next.priorStateRef=selection.priorStateRef;next.selectionRef={path:'TEST-selection.json',sha256:selected.sha256};
  next.directions[0].streak=5;next.directions[0].lastEvaluatedDate='2026-11-17';
  const after=receipt(next), tr={...structuredClone(f.transition),priorStateRef:selection.priorStateRef,selectionRef:next.selectionRef,nextStateRef:{path:'TEST-next.json',sha256:after.sha256}};
  const c={policy:readContract('policy',f.policyRef,{root:f.root}),pool:readPool(f.poolRef,{root:f.root}),state:prior,selection:selected,nextState:after,transition:receipt(tr)};
  assert.equal(validateChain(c),true);
  next.directions[0].streak=6;c.nextState=receipt(next);tr.nextStateRef.sha256=c.nextState.sha256;c.transition=receipt(tr);
  rejects(()=>validateChain(c),'ROTATION_STATE');
  const badKey={...key,inputSha:f.evidence.sha256};sr.streakKey=badKey;sr.streakKeySha=canonicalSha256(badKey);
  rejects(()=>validateContract('state',state),'ROTATION_SCHEMA');
});

test('RS-36 Q10: 120/60/20 fixed denominators, per-stock and consecutive-pending gates, zero tolerance', () => {
  const m={fullDays:20,qualifiedCandidateDays:114,perCandidateDays:[19,19,19,19,19,19],activeDirectionDays:57,maxPendingRunByDirection:[1,1,1],totalTransitions:0,transitionsByDirection:[0,0,0],transitionsByDay:Array(20).fill(0),refsAndTimeVerified:true,exactRecomputeEqual:true,recoveryAndLegacyEqual:true,violations:{unapproved:0,expired:0,future:0,earlyEffective:0,orphan:0,duplicate:0}};
  assert.equal(validateShadowMetrics(m),true);
  assert.equal(validateShadowMetrics({...m,qualifiedCandidateDays:115,perCandidateDays:[17,20,20,20,19,19]}),false);
  assert.equal(validateShadowMetrics({...m,activeDirectionDays:58,maxPendingRunByDirection:[2,0,0]}),false);
  assert.equal(validateShadowMetrics({...m,fullDays:19}),false);
  assert.equal(validateShadowMetrics({...m,totalTransitions:null}),false);
  assert.equal(validateShadowMetrics({...m,violations:{...m.violations,orphan:1}}),false);
});

test('no-policy legacy full / critical-early / valid TEST carry / STOP are byte-for-byte unchanged', async t => {
  const fetch = globalThis.fetch; let unexpected = 0;
  globalThis.fetch = () => { unexpected++; throw Error('external network forbidden'); }; t.after(() => { globalThis.fetch = fetch; });
  const expected = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/legacy-bytes.json.gz', import.meta.url))));
  const actual = await legacyOutputs(t);
  for (const kind of ['full', 'early', 'carry']) {
    assert.equal(actual[kind].assembled, expected[kind].assembled, `${kind} assembled bytes`);
    assert.equal(actual[kind].packet, expected[kind].packet, `${kind} packet bytes`);
    assert.deepEqual(actual[kind].files, expected[kind].files, `${kind} every public file byte`);
    console.log(`LEGACY ${kind}: assembled=${sha256(actual[kind].assembled)} packet=${sha256(actual[kind].packet)} render=${sha256(Buffer.from(actual[kind].files['index.html'], 'base64'))} BYTE_EQUAL`);
  }
  assert.deepEqual(actual.stop, expected.stop); assert.deepEqual(actual.fingerprints, expected.fingerprints);
  assert.equal(unexpected, 0); console.log(`LEGACY STOP=${actual.stop.reasonCode}; approval, carry bindings, A/F/G fingerprints and old codeClosure inventory BYTE_EQUAL`);
});
