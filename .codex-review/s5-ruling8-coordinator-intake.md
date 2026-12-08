# Ruling8 coordinator intake — WIP ONLY

2026-10-25(Sun). This is a continuation input, NOT PR23 acceptance or formal Pi review. PR23 remains 2e5c0d9041d7e8d5a80b1158a1eff775ddf9ca17; PR27 9138b82c remains unintegrated. S5 NO0/historical NO2 retained.

Cloud task task_e_6adcd21cb20c8323bc87d1761259d8c3 fresh READY +118/-14/4 files exact. Pi native34 inputs/33 Git/source/output SHA checked, model exit0, launcher8 (BUILD fixture incomplete), groupGone/lockReleased. Pi changed three original prefix regions without authorization; all those changes REJECTED. Only marked new suffix accepted on exact original149392-byte prefix SHA6555100054f18b1bc6f5134c93bc138fa1d685d1ebc967abfe579022bc5dcd74. In added helper r8Provider only, prior100→80 fixes setup to exercise >10%; no assertion removed.

Bounded coordinator results:
- syntax PASS; first full TWSE/TPEx PASS2/2 including savedJSON/freshNode/assemble. Missing ajv initial setup failure preserved separately; existing v34 dependencies used, no install.
- same-day tests FAIL2/2 at prior canonical transition hash assertion. This is a proof-projection reconciliation issue until investigated: current bytes/fetchedAt/context change receipt hash, ruling8 C derives from current sealed profile. Do NOT classify old receipt hash equality as independently proven product requirement; do NOT silently weaken it either. Runtime/test owners must report exact canonical transition projection.
- Three separate root probes reproduce product failures AFTER successful same-consumer setup controls, independent of the old-hash assertion: duplicate price audit accepted; same-day admitted/ingested full fails existing saved validateMarket contract with G-DATA-03 listing price eligibility lineage invalid; sealed lineage full-content mutation still makes16 fake provider requests (expected0). All transports synthetic; no live FinMind.

No schema/raw-store/publish/score/quota/research/monitor changes authorized. C plus limitedB remains approved. Original tests prefix immutable; large suites only dedicatedCI. SameHEAD Pi/CI not yet dispatched. Deployment/trueTelegram/phone<=1h/ten-trading-day and two monitor STOPs remain pending.

## Exact bounded root reproducer suffix

Append temporarily to pipeline/s2-regressions.test.mjs and run filter ^root ruling8 ; remove after diagnostic. Existing helpers supply real CAS/ledger and positive controls.

```js

test('root ruling8 saved same-day consumer 2026-10-12(Mon)', () => sandbox(async root => {
  const first=await r8Complete(root,'TWSE');
  const baseline=structuredClone(first.snapshot);
  const baselineLineage={marketBaseline:first.baseline,evidenceRoot:root};
  const docs=structuredClone(first.docs);profileFor(docs,first.row).syntheticObservation='root retry';
  const retry=await r8Admit(root,{...first,docs},baseline,baselineLineage);
  const calls=[];
  const {snapshot}=await ingestMarket({...retry.args,officialInputs:retry.admitted,token,fetchImpl:r8Provider(first.input,calls,{code:first.row.code})});
  assert.ok(calls.length>0);assert.deepEqual(snapshot.universe.added,[]);
  assert.ok(Math.abs(snapshot.stocks.find(s=>s.code===first.row.code).dailyChangePct)>10);
  // Actual saved consumer contract: immediate marketBaseline and evidenceRoot,
  // with no new public publish/assemble/runLive arguments.
  const options=marketOptions(first.input,baseline,root);
  const saved=JSON.parse(canonicalJson({snapshot,options}));
  assert.equal(validateMarket(saved.snapshot,saved.options).status,'PASS');
}));
test('root ruling8 changed lineage before provider 2026-10-12(Mon)', () => sandbox(async root => {
  const first=await r8Complete(root,'TWSE');
  const baseline=structuredClone(first.snapshot);const baselineLineage={marketBaseline:first.baseline,evidenceRoot:root};
  const retry=await r8Admit(root,first,baseline,baselineLineage);const positive=[];
  await ingestMarket({...retry.args,officialInputs:retry.admitted,token,fetchImpl:r8Provider(first.input,positive,{code:first.row.code})});
  assert.ok(positive.length>0,'same-ingest positive before one lineage mutation');
  const bad=structuredClone(baselineLineage);bad.marketBaseline.stocks[0].close='101';
  assert.notEqual(sha256(canonicalJson(bad.marketBaseline)),sha256(canonicalJson(baselineLineage.marketBaseline)));
  const calls=[];let rejected=false;
  try{await ingestMarket({...retry.args,baselineLineage:bad,officialInputs:retry.admitted,token,fetchImpl:r8Provider(first.input,calls,{code:first.row.code})});}catch(e){rejected=gate03(e);}
  assert.equal(calls.length,0,'mutated controller lineage must fail before any provider');
  assert.equal(rejected,true);
}));

```

## Root negative output

```text
TAP version 13
# Subtest: ruling8 listing persistence saved proof TWSE / duplicate price audit 2026-10-12(Mon)
not ok 1 - ruling8 listing persistence saved proof TWSE / duplicate price audit 2026-10-12(Mon)
  ---
  duration_ms: 3076.742148
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2125:3'
  failureType: 'testCodeFailure'
  error: 'Missing expected exception (gate03).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    r8RejectSaved (file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2119:10)
    file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2148:11
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:358:3)
  ...
# Subtest: root ruling8 saved same-day consumer 2026-10-12(Mon)
not ok 2 - root ruling8 saved same-day consumer 2026-10-12(Mon)
  ---
  duration_ms: 3039.072328
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2300:1'
  failureType: 'testCodeFailure'
  error: 'G-DATA-03: listing price eligibility lineage invalid'
  code: 'G-DATA-03'
  name: 'GateError'
  stack: |-
    requireGate (file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/lib/core-data.mjs:18:78)
    validateMarket (file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/market-ingest.mjs:298:35)
    file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2314:16
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:785:7)
  ...
# Subtest: root ruling8 changed lineage before provider 2026-10-12(Mon)
not ok 3 - root ruling8 changed lineage before provider 2026-10-12(Mon)
  ---
  duration_ms: 3169.099788
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2316:1'
  failureType: 'testCodeFailure'
  error: |-
    mutated controller lineage must fail before any provider
    
    16 !== 0
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 0
  actual: 16
  operator: 'strictEqual'
  stack: |-
    file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2326:10
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:785:7)
  ...
1..3
# tests 3
# suites 0
# pass 0
# fail 3
# cancelled 0
# skipped 0
# todo 0
# duration_ms 10286.515483

```
