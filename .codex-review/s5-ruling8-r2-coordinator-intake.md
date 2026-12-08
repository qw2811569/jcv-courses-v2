# Ruling8 R2 coordinator intake — WIP ONLY

2026-10-25(Sun). Original owner R2 intake, not formal review/PR23 acceptance/CI/release/deployment. PR23 remains 2e5c0d9041d7e8d5a80b1158a1eff775ddf9ca17, PR27 incoming9138b82c remains unintegrated. S5 formal NO0/historicalNO2 retained. Ruling8 C plus limitedB remain authority; no schema/raw-store/publish/new public caller arguments.

Cloud task task_e_6adce160d3d4832396b2b869bffd6ea3 fresh READY +50/-7/2files exact. Pi native36inputs/35Git/manifest/injectedbrief/outputSHA verified, process0/groupGone/lockReleased but launcher8 because deliverable test unchanged. Pi explicitly supplied ONLY replacement suffix in pi-build.md; root assembled this exact UTF8 suffix after149392-byte original prefix SHA6555100054f18b1bc6f5134c93bc138fa1d685d1ebc967abfe579022bc5dcd74. Pi partial delivery is not formalNO or YES. No permission is missing for authorized coordinator byteguard assembly; do not re-ask for this routine operation. Ownership remains Cloud runtime and Pi new test suffix, coordinator validation/commit/push only.

Native bounded results (all transports fake):
- syntax and diffcheck pass. New10 root tests with old source fail10/10 at the intended saved/duplicate/lineage boundaries; R2 runtime passes10/10. This includes bothmarkets and content/root/missing actual earlier lineage before any provider/countermutation.
- lifecycle16/16 PASS: bothmarkets first-full/current canonicalhash/same-day0migration/Bdigest/savedJSON/freshNode/assemble; newadmission previouslistingday; malformed provider actualcloseNaN; fullrunLive same-day exactofficial->unique fakeuser_info503; directfallback withoutofficialInputs; historicalsnapshotCalendar futureclosure and earlysafe sentinel; savedretry->early safe sentinel. These finite sentinels do not prove successful dynamicfull->early/publish.
- Four additional cases fail: prior-proof2 is a CONTRACT RECONCILIATION question; forging a new valid-looking price audit for a genuine market-transfer saved snapshot is a PROVEN PRODUCT FAILURE2. Both forged transfer cases have genuine authenticated CAS/index/ledger/source membership and same saved/fresh/assemble positive control before mutation; validator accepts instead of03/05.
- Two source hash cases are PROVEN PRODUCT FAILURE: after same-consumer first-full positive, changing only snapshot.source.rawSha256['universe-'+market] to a different64hexhash is accepted. PR27 explicitly bound this mapping and had a negative test; retain that boundary while adapting native receipt to canonical wrapper.

Prior proof2 detail: Pi's new suffix mutates ONLY retry.options.baseline.events prior officialRow listingdate, leaving CURRENT sealed source/proof/digest unchanged; expects reject but current C validation accepts. Under C the current authenticated profile bytes+tradeDate authorize eligibility; stale prior proof may be deliberately irrelevant. Do not blindly require an old proof to authorize current eligibility, do not reintroduce stale dependency, and do not silently drop/weaken tests. Original negative receipt is preserved here. Runtime/test owners must give exact contract evidence and reconcile only the NEW suffix: copying old hash/native proof into CURRENT snapshot must still reject, zero migrations and exact current hash/digest remain asserted. If prior snapshot proof rejection is independently required by controller authority, prove exact minimal supported caller/contract and preserve no-schema/no-newcaller bound or request named interface; do not manufacture preconditions.

Transfer failure: original PR27 forbids ordinary/transfer IPO exemption. Current R2 validates any current admitted profile row with target-day listing date, but does not bind that price proof to an actual IPO rather than a genuine transfer present in snapshot.events. A transfer source can carry its entry-to-target-market date too. Saved consumer must independently reject forged unsealed price proof and transfer/ordinary exemption, not just rely on producer omission. Preserve successful both-direction <=10% transfers and legitimate same-day IPO C derivation.

Source-hash failure: existing source mapping must agree with the actual authenticated profile used in exception. Do not replace real CAS/ledger membership with hash/URL trust, or loosen consumed-count/migration uniqueness. No schema write needed to assert current mapping.

## Exact additional transfer reproducer
Append temporarily to the supplied s2-regressions.test.mjs and run ^root ruling8 forged transfer ; remove after diagnostic. All setup helpers and exact report original negative remain available. Do not run full suite on development.

```js
for (const direction of ['TWSE', 'TPEx']) {
  test('root ruling8 forged transfer price audit ' + direction + ' ' + label(transferDate), () => sandbox(async root => {
    const fixture = direction === 'TWSE' ? await transferFixture() : await removalOrReverseFixture('reverse');
    profileFor(fixture.docs, fixture.row)[direction === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261013';
    const item = direction === 'TWSE' ? await completeTransfer(root, fixture) : await completeRemovalOrReverse(root, fixture);
    item.saved = await r8SavedPass(root, item, 'r8-transfer-probe.json');
    assert.equal(item.snapshot.events.some(event => event.kind === 'price-exception'), false);
    const source = item.admitted.sourceReceipts.find(source => source.url.endsWith(direction === 'TWSE' ? 't187ap03_L' : 'mopsfin_t187ap03_O'));
    assert.ok(source); assert.equal(await verifyRawReceipt({root, ...source}),true);
    const listing = findOfficialMigration({code:item.row.code,kind:'listing',name:item.row.name,toMarket:direction,baselineDate:item.baseline.tradeDate,tradeDate:transferDate},[{...source,provenance:'controlled-cas/v1',contextSha256:item.snapshot.officialContext.contextSha256}]);
    assert.ok(listing,'setup: same authenticated profile independently parses listing date');
    const { listingPriceException } = await import('./market-migrations.mjs');
    const changed = structuredClone(item.snapshot);changed.events.push(listingPriceException(listing,direction));
    changed.stocks.find(row => row.code === item.row.code).dailyChangePct=11;
    await r8RejectSaved(root,item,changed,item.saved.options,r8PriceProofGate);
  }));
}

```

## Exact source mapping reproducer
```js

for (const market of ['TWSE','TPEx']) test('root ruling8 snapshot universe source hash '+market+' '+label('2026-10-12'),()=>sandbox(async root=>{
 const item=await r8Complete(root,market);const changed=structuredClone(item.saved.snapshot);
 changed.source.rawSha256['universe-'+market]='a'.repeat(64);
 assert.notEqual(changed.source.rawSha256['universe-'+market],item.source.rawSha256);
 await r8RejectSaved(root,item,changed,item.saved.options,r8PriceProofGate);
}));

```

## Original failures including prior-proof contract question
```text
TAP version 13
# Subtest: ruling8 listing persistence retry authority TWSE / prior proof 2026-10-12(Mon)
not ok 1 - ruling8 listing persistence retry authority TWSE / prior proof 2026-10-12(Mon)
  ---
  duration_ms: 5231.171946
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2350:3'
  failureType: 'testCodeFailure'
  error: 'Missing expected exception (gate03).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    r8RejectSaved (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2143:10)
    file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2366:13
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:358:3)
  ...
# Subtest: ruling8 listing persistence retry authority TPEx / prior proof 2026-10-12(Mon)
not ok 2 - ruling8 listing persistence retry authority TPEx / prior proof 2026-10-12(Mon)
  ---
  duration_ms: 5026.460505
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2350:3'
  failureType: 'testCodeFailure'
  error: 'Missing expected exception (gate03).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    r8RejectSaved (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2143:10)
    file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2366:13
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:785:7)
  ...
# Subtest: root ruling8 forged transfer price audit TWSE 2026-10-13(Tue)
not ok 3 - root ruling8 forged transfer price audit TWSE 2026-10-13(Tue)
  ---
  duration_ms: 3005.880882
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2517:3'
  failureType: 'testCodeFailure'
  error: 'Missing expected exception (r8PriceProofGate).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    r8RejectSaved (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2143:10)
    file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2530:11
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:785:7)
  ...
# Subtest: root ruling8 forged transfer price audit TPEx 2026-10-13(Tue)
not ok 4 - root ruling8 forged transfer price audit TPEx 2026-10-13(Tue)
  ---
  duration_ms: 2415.264389
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2517:3'
  failureType: 'testCodeFailure'
  error: 'Missing expected exception (r8PriceProofGate).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    r8RejectSaved (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2143:10)
    file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2530:11
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:785:7)
  ...
1..4
# tests 4
# suites 0
# pass 0
# fail 4
# cancelled 0
# skipped 0
# todo 0
# duration_ms 17990.042027

```

## Source mapping original failures
```text
TAP version 13
# Subtest: root ruling8 snapshot universe source hash TWSE 2026-10-12(Mon)
not ok 1 - root ruling8 snapshot universe source hash TWSE 2026-10-12(Mon)
  ---
  duration_ms: 2876.487975
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2517:39'
  failureType: 'testCodeFailure'
  error: 'Missing expected exception (r8PriceProofGate).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    r8RejectSaved (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2143:10)
    file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2521:8
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:358:3)
  ...
# Subtest: root ruling8 snapshot universe source hash TPEx 2026-10-12(Mon)
not ok 2 - root ruling8 snapshot universe source hash TPEx 2026-10-12(Mon)
  ---
  duration_ms: 2525.582637
  type: 'test'
  location: '/mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs:2517:39'
  failureType: 'testCodeFailure'
  error: 'Missing expected exception (r8PriceProofGate).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    r8RejectSaved (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2143:10)
    file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:2521:8
    async sandbox (file:///mnt/data/worktrees/p4-stability-s5-ruling8-r2/lecture/%E6%96%B0%E6%89%8B%E6%8A%95%E8%B3%87%E8%AC%9B%E5%BA%A7/industry-map/pipeline/s2-regressions.test.mjs:58:12)
    async Test.run (node:internal/test_runner/test:1110:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:785:7)
  ...
1..2
# tests 2
# suites 0
# pass 0
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 6417.522574

```

No aggregate/fullsuite/nativeCI/formalPi dispatched or claimed yet. Two monitor deployment STOPs, complete dynamicfull->early acceptedUNRUN, trueTelegram/phone<=1h/ten tradingdays pending. No externaldata/secret/FinMind/VM/browser/deploy/merge; no scoring/research/quota/cache changes. Candidate retained, WIP is only a repairinput.
