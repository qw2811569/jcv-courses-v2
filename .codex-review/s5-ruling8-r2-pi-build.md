# S5 ruling8 R2 BUILD — 未套用測試尾段

日期：2026-10-25(Sun)。狀態：**PARTIAL / UNAPPLIED / UNRUN**，不是正式 Pi YES、不是候選驗收。

## 實際檔案操作與限制

- 未寫入 `lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs`，未修改任何 runtime。
- 本報告交付完整替換 ruling8 尾段（下面唯一 `R8-REPLACEMENT-SUFFIX` fence）。需主責批准後，用原件前 149392 **bytes** 接合，不能以字元數切割，也不能把本報告當成已套用的測試檔。
- 已寫 `PI-BLOCKED.json`，請批准主責受控接合，或提供精確局部編輯工具。原因是目前只有整檔覆蓋，無程式化保留原 prefix／執行 SHA 驗證能力；不再冒險重抄大型原測試。不是等待 Cloud 未來修復。
- 無 shell、測試、網路、安裝、browser、VM、dispatch、commit、push、merge 操作。
- `context.md` 宣告 WIP HEAD `6d3515a65f4a1844604a0df6e9b7743167958225`。本 worker 沒有 Git 工具，**未獨立驗證 HEAD**；主責需驗 full HEAD 與 manifest。

讀取工具回傳的精確檔案 SHA（不是自行執行 Git 或 SHA 命令）：

| 路徑（industry-map/ 以下，另註者除外） | SHA256 |
|---|---|
| pipeline/s2-regressions.test.mjs，176319 bytes | `919d48574cf5f816ca5b2ffbc691de92e68d89c197cdf441d2ed701dabfe3133` |
| pipeline/market-ingest.mjs | `6e53b60ad7fad62fc7561effa9dc55fa0b33fff0b5da6cbaf0d3cea1f2d2c92b` |
| pipeline/market-migrations.mjs | `b76df90dc7b9bfd4d36adcc8e8cad32b271004e4bf10948558aafa7632d3cb97` |
| pipeline/official-universe.mjs | `81a0f0817300ceffbe08a15561c80fada73b4278fb51dc59930be07ac5d77138` |
| pipeline/run-live.mjs | `4ca77351257b042175066cdafd5d7defb8737652434fb1ae97e3f2833220f105` |
| pipeline/calendar.mjs | `1d72b8c12f4e0fbf98217fbbb4ab1821b3202fd303f20325399bc7c102f73e5a` |
| repo .codex-review/s5-ruling8-coordinator-intake.md | `da1f4800d6e99a37cbe7b51825f551b95418c9df1b3752b2c7fa0e75fcd226ce` |

Prefix 要求：149392 bytes，SHA `6555100054f18b1bc6f5134c93bc138fa1d685d1ebc967abfe579022bc5dcd74`。worker 未執行 prefix hash；尾段保留原 guard，主責接合前後仍須原生比對。

## 精確 hash 語意修正（僅新增尾段）

已讀 exact WIP 的 `receipt`、`sourceReceipt`、`listingPriceException`、resolver 與 digest：

1. `transitionSha256 = sha256(canonicalJson(canonicalListingReceipt))`，不是僅 code/date/market 的 semantic identity hash。
2. receipt preimage 為 `{code,date,kind,url,rawSha256,sourceBytes,fetchedAt,provenance,contextSha256,record}`（undefined 省略），record 為 `{code,date,kind,name,toMarket,officialRow}`。profile listing 無 fromMarket。context 以 `{tradeDate,baselineSha256:baselineIdentity(earlierBaseline)}` 雜湊；provenance 是 `controlled-cas/v1`。
3. 同日 retry 的 `earlierBaseline` 仍是 controller lineage 的 earlier market；但 receipt 應從**本輪** seal 裡的 profile 原始 bytes 建立。測試刻意改 observation 欄位，因此 rawSha256、sourceBytes、officialRow 必變；fetchedAt 亦可變。整 receipt hash 不應硬等於 first-full hash。
4. 替換尾段不是刪 hash 斷言：從當次已經驗過真 CAS/index/ledger membership 的 source，用既有 `findOfficialMigration` 重建 receipt，要求 proof.record.transitionSha256 **精確等於**新 receipt hash、**不等於**舊 hash；另保留 stale old-hash 單突變拒絕。listing kind 僅用於暫時重建，不塞回 retry migration/event 或 universe.added。
5. B digest 明列 `baselineLineageBinding{marketBaselineSha256:sha256(canonicalJson(actualEarlierMarket)),evidenceRoot,calendarSha256:sha256(canonicalJson(snapshotCalendar(actualEarlierMarket,controllerCalendar)))}`。不是 trust admitted opaque binding，也不是 hash immediate baseline 的日曆來代替 earlier lineage。未增加 validateMarket/assemble/runLive 的 caller 參數。
6. 原錯誤斷言 `hasAuditLeaf(proof.record, first.transitionHash) === true` 的 coordinator FAIL2/2 收據，仍以 `.codex-review/s5-ruling8-coordinator-intake.md` 原件保留；本報告不把它改稱已驗產品需求或 PASS。

## 案例與剩餘風險

以下均是 fence 內**未套用、未執行**的測試設計，不是實跑結果。

| 案例 | fixture / asserted boundary |
|---|---|
| TWSE / TPEx first full | prior80 保留；實際 direct ingest >10%，唯一 listing、wrapped officialRow、當次 canonical receipt hash、JSON/new loader/fresh Node/assemble |
| same-day retry | 新 source bytes；零 listing/delisting/transfer、added/removed 皆空；seal events/sources 不變；saved 只給 immediate baseline/root；精確 current hash + digest |
| root 三失敗 | 三種具名測試獨立於 retry 舊 hash assertion 與 digest assertion：duplicate proof、saved retry consumer、changed actual lineage before provider；兩市場皆有 |
| actual lineage | same-ingest positive 先成功，再單變 content/root/missing；short baselineIdentity 不變但 full hash 必變；真 provider fake 能完整回應，仍要求零 requests + counter bytes 不變 |
| sealed/storage | event/source/native proof mutation、CAS/index/ledger missing/corrupt、copied root、missing root/baseline/context；保存正控後拒絕，direct ingest before-provider + counter preservation |
| free profile | missing/future/before baseline/wrong code/TPEx observation-only；direct + real runLive unique fake user_info 正控後，live negative 兩 host/user_info 零次 |
| full runLive retry | 直接安裝同日 first-full saved baseline + 既有 marketBaseline/root；故意不預存 filings，避免 complete replay 繞過 user_info；只容許 exact 7 official docs + 唯一 fake user_info503，既有 runFake 驗 reader/releases/deadline |
| direct fallback | officialInputs omitted；同日 immediate baseline + internal baselineLineage；真 admission 4 URLs → fake providers → >10% → saved/fresh/assemble；未注入新 exported helper |
| historical calendar | 從 validated current calendar 去掉 future extraClosures，在 admission 前建立 coherent historical fixture；snapshotCalendar(new controller calendar) 還原原 hash；direct use new calendar 必拒；單改 snapshot calendar hash 的獨立反控 |
| NEW admission previous listing day | 完整同日 direct positive 後，用前一交易日 date 的新 profile bytes 再 admission；若免費拒必03/零 provider，若 admission 成功則不得有 price proof，實際 >10% provider 必05；不把 after-seal membership mutation 冒充此案例 |
| numeric | ordinary/prior-day/other ordinary >10% 均05且 provider 實到；saved NaN05 保留；新增 provider 本身回 critical close='NaN'，先有 same-ingest positive，再預期02，而非僅改 saved JSON |
| transfers | 雙向有效 <=10 control + saved/fresh/assemble 後，只改 provider prior close，必05；不授予 IPO 例外 |
| stale proof | prior proof/native row mutation、current source mutation、retry copied old transition hash 均拒；不增加 persisted eligibility 欄位 |
| saved retry → early | 既有 saved caller fields 原樣，第一個 early official 日期安全 sentinel；無 browser/publish 成功、完整動態 full→early 仍 UNRUN |

Gate ordering：缺/壞 price proof 可能在逐股 >10% 檢查先 G-DATA-05，亦可能在後段 provenance G-DATA-03。因此僅 price-proof shape/missing/duplicate 案例接受這兩種 **typed GateError**，其餘 provenance/storage/lineage/migration 案例仍固定03，saved NaN固定05，malformed critical provider close固定02。fresh Node 必須乾淨 setup、validation phase、零 network；不接受 setup error、TypeError、任意 STOP 或「未拋錯」。duplicate proof 不計 migration。

已知 coordinator 產品負收據（非本 worker 重跑）：duplicate audit 未拒；saved same-day consumer03；changed lineage 做了16 fake calls。新增測試預期會持續揭露它們，直到 Cloud 有限 runtime 修復；本報告不宣稱其修好。old-calendar、fallback、full retry sentinel 的 executable fixture 尚無 native 收據，若 setup 不符需由主責回傳 diagnostics，不得把 setup failure 當產品反控通過。

S5 NO0／historical NO2、S1/S2/S3 NO2 不變；BUILD 不計 formalNO。PR23/PR27 未動。兩 monitor deployment STOP、dynamic full→early accepted UNRUN、真 Telegram、手機≤1h、十交易日觀察與 staging/production 接受皆未完成。

## 主責接合與驗收（只列建議，未執行）

先批准 PI-BLOCKED 的受控接合選項並確認 full HEAD。擷取下方唯一 fence；assert 輸入全文 SHA、前149392 bytes SHA、suffix marker 後，以 `originalBytes.subarray(0,149392)` + fence UTF-8 bytes 組合；再 assert prefix 與原件逐 byte 相等及 git diff 僅 ruling8 新尾段。不得接到舊尾段之後（會重複宣告）。

接合後由主責執行 syntax/prefix guard 與小型 filters，全部 transports 必 fake：

```sh
node --check 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test --test-name-pattern='^root ruling8' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test --test-name-pattern='^ruling8 listing persistence (same-day retry|full runLive same-day|fallback same-day|historical calendar|new admission prior day|malformed provider)' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
```

完整 focused/aggregate **只在 jcv-ci-1**：

```sh
node --test 'lecture/新手投資講座/industry-map/pipeline/s1-free-gates.test.mjs'
node --test 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test 'lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs'
```

## R8-REPLACEMENT-SUFFIX

```js
// ruling8 listing persistence BUILD: C pure derivation, B controller lineage.
// Replace only the ruling8 suffix AFTER the exact 149392-byte prefix.
// No successful runLive quota/provider response; successful synthetic providers
// remain confined to direct ingestMarket. All tests require injected transports.
import { snapshotCalendar as r8SnapshotCalendar, defaultCalendar as r8DefaultCalendar } from './calendar.mjs';
test.before(async () => {
  const bytes = await readFile(fileURLToPath(import.meta.url));
  assert.equal(sha256(bytes.subarray(0, 149392)), '6555100054f18b1bc6f5134c93bc138fa1d685d1ebc967abfe579022bc5dcd74', 'ruling8 preserves full original S2 byte prefix');
});
const r8MigrationKinds = new Set(['listing', 'delisting', 'market-transfer']);
const r8Gate05 = error => error?.name === 'GateError' && error.code === 'G-DATA-05';
const r8Gate02 = error => error?.name === 'GateError' && error.code === 'G-DATA-02';
const r8GateCal = error => error?.name === 'GateError' && error.code === 'G-CAL-01';
const r8PriceProofGate = error => gate03(error) || r8Gate05(error);
async function r8Fixture(market) {
  const input = await approvedInput();
  const row = market === 'TWSE' ? noncriticalTwse(input) : noncriticalTpex(input);
  const old = coreFixture('2026-10-08');
  old.market.stocks = old.market.stocks.filter(stock => stock.code !== row.code); reindex(old.market, input);
  assert.equal(validateMarket(old.market, marketOptions(old)).status, 'PASS', 'setup: coherent earlier baseline, IPO absent');
  const docs = officialBodies(input); const native = profileFor(docs, row);
  native[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261012';
  if (market === 'TPEx') native.Date = '1151013';
  return { input, row, old, baseline: old.market, docs };
}
function r8Bytes(docs) {
  // FIRST synthetic response bytes, not reserialized admitted official bytes.
  return new Map([...docs].map(([url, doc]) => [url, ' \n' + JSON.stringify(doc, null, 1) + '\n\t']));
}
function r8Official(bytes, requests, mismatches) {
  return async (url, init) => {
    url = String(url); requests.push(url);
    if (!bytes.has(url) || finmindHost(new URL(url).hostname) || init?.headers?.Authorization !== undefined) {
      mismatches.push(url); return response({ synthetic: 'ruling8 fixture mismatch' }, 503);
    }
    return new Response(bytes.get(url));
  };
}
function r8Provider(input, requests, { code, prior = '80', otherCode = null } = {}) {
  const base = providerTransport(input, requests);
  const previous = marketRequestPlan(input.evaluationDate, input.calendar).dates.at(-2);
  return async (url, init) => {
    const fetched = await base(url, init); const doc = await fetched.json(); const u = new URL(url);
    if (u.searchParams.get('dataset') === 'TaiwanStockPrice' && !u.searchParams.has('data_id') && u.searchParams.get('start_date') === previous) {
      for (const id of [code, otherCode].filter(Boolean)) {
        const value = doc.data.find(row => row.stock_id === id); assert.ok(value, 'setup: provider target exists'); value.close = prior;
      }
    }
    return response(doc);
  };
}
function r8Proof(snapshot, code) {
  const matches = snapshot.events.filter(event => event.code === code && event.kind === 'price-exception');
  assert.equal(matches.length, 1, 'one existing-schema price audit/code/day, not a new transition'); return matches[0];
}
function r8CanonicalListing(item, earlierBaseline) {
  // r8Admit has already authenticated this CURRENT source via real CAS/index/
  // ledger. Reconstruct with the existing public parser, never from proof fields
  // or the old receipt hash. This local receipt is NOT a new universe migration.
  const contextSha256 = sha256(canonicalJson({ tradeDate: item.input.evaluationDate, baselineSha256: baselineIdentity(earlierBaseline) }));
  const listing = findOfficialMigration({ code: item.row.code, kind: 'listing', name: item.row.name, toMarket: item.row.market,
    baselineDate: earlierBaseline.tradeDate, tradeDate: item.input.evaluationDate }, [{ ...item.source, provenance: 'controlled-cas/v1', contextSha256 }]);
  assert.ok(listing, 'current authenticated bytes reconstruct the canonical listing');
  assert.equal(listing.date, item.input.evaluationDate);
  assert.deepEqual(listing.record.officialRow, profileFor(item.docs, item.row));
  return listing;
}
async function r8SavedPass(root, item, pathName = 'r8-consumer.json') {
  // Existing saved consumer contract: immediate baseline + controller root.
  // Do not add baselineLineage or any other newly mandatory caller argument.
  const options = marketOptions(item.input, item.baseline); delete options.evidenceRoot;
  const path = join(root, pathName);
  await writeFile(path, canonicalJson({ snapshot: item.snapshot, options }));
  const saved = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(validateMarket(saved.snapshot, { ...saved.options, evidenceRoot: root }).status, 'PASS');
  assert.equal((await loadConsumer(path, root)).result.status, 'PASS');
  await assertFreshPass(path, root);
  assert.equal(r1Assemble(item, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
  return { ...saved, path };
}
async function r8Admit(root, fixture, baseline = fixture.baseline, baselineLineage = null) {
  const args = { ...admissionArgs(fixture.input, baseline, root), ...(baselineLineage ? { baselineLineage } : {}) };
  const bytes = r8Bytes(fixture.docs); const officialRequests = []; const mismatches = [];
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: r8Official(bytes, officialRequests, mismatches) });
  assert.deepEqual(mismatches, [], 'setup: swallowed transport assertion is not product evidence');
  const expected = marketRequestPlan(fixture.input.evaluationDate, fixture.input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
  assert.deepEqual(officialRequests.slice().sort(), expected.slice().sort(), 'only exact four official URLs before provider');
  const url = expected.find(url => url.includes(fixture.row.market === 'TWSE' ? 't187ap03_L' : 't187ap03_O'));
  const sources = admitted.sourceReceipts.filter(source => source.url === url); assert.equal(sources.length, 1);
  const source = sources[0]; assert.equal(source.sourceBytes, bytes.get(url)); assert.equal(source.rawSha256, sha256(bytes.get(url)));
  assert.equal(await verifyRawReceipt({ root, ...source }), true);
  const ledgerBytes = await readFile(join(root, 'official-admissions', admitted.validationContext.contextRef + '.json'));
  assert.equal(sha256(ledgerBytes), admitted.validationContext.contextRef);
  const ledger = JSON.parse(ledgerBytes); assert.equal(ledger.physicalRoot, root);
  assert.equal(ledger.sources.filter(s => s.url === source.url && s.rawSha256 === source.rawSha256 && s.fetchedAt === source.fetchedAt).length, 1);
  return { ...fixture, baseline, args, admitted, source, bytes, ledger };
}
async function r8Complete(root, market, fixture = null) {
  const item = await r8Admit(root, fixture ?? await r8Fixture(market));
  const sealedEvents = canonicalJson(item.admitted.resolvedEvents); const sealedSources = canonicalJson(item.admitted.sourceReceipts);
  const migrations = item.admitted.resolvedEvents.filter(event => r8MigrationKinds.has(event.kind));
  assert.equal(migrations.length, 1); assert.equal(migrations[0].kind, 'listing'); assert.equal(migrations[0].code, item.row.code);
  const providerRequests = [];
  const { snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: r8Provider(item.input, providerRequests, { code: item.row.code }) });
  assert.ok(providerRequests.length > 0); assert.equal(canonicalJson(item.admitted.resolvedEvents), sealedEvents, 'no post-seal event append');
  assert.equal(canonicalJson(item.admitted.sourceReceipts), sealedSources, 'no post-seal source append');
  const stock = snapshot.stocks.find(stock => stock.code === item.row.code);
  assert.ok(Math.abs(stock.dailyChangePct) > 10, 'positive MUST exercise price exemption, not <=10 control');
  assert.equal(snapshot.events.filter(event => r8MigrationKinds.has(event.kind)).length, 1);
  assert.equal(snapshot.universe.added.length, 1);
  const proof = r8Proof(snapshot, item.row.code);
  assert.equal(proof.record.code, item.row.code); assert.equal(proof.record.market, market); assert.equal(proof.record.date, item.input.evaluationDate);
  assert.deepEqual(proof.record.officialRow, profileFor(item.docs, item.row), 'canonical proof wraps native row');
  const canonicalListing = r8CanonicalListing(item, item.baseline);
  assert.equal(canonicalJson(migrations[0]), canonicalJson(canonicalListing), 'first-full transition is the exact current canonical receipt');
  const transitionHash = sha256(canonicalJson(canonicalListing));
  assert.equal(proof.record.transitionSha256, transitionHash);
  assert.deepEqual(proof.record.profile, { url: item.source.url, rawSha256: item.source.rawSha256 });
  assert.equal(proof.url, item.source.url); assert.equal(proof.rawSha256, item.source.rawSha256); assert.equal(proof.sourceBytes, item.source.sourceBytes);
  assert.equal(snapshot.listingPriceEligibilities, undefined, 'C has no separate persisted conclusion array');
  const result = { ...item, snapshot, transitionHash };
  result.saved = await r8SavedPass(root, result); return result;
}
async function r8RetryIngest(root, first, { docs = null, input = first.input } = {}) {
  // Deliberately NO old-hash/digest/saved retry assertion in this setup helper:
  // the independent root cases must reach their own exact failing consumer.
  const baseline = JSON.parse(JSON.stringify(first.snapshot));
  const baselineLineage = { marketBaseline: first.baseline, evidenceRoot: root };
  docs ??= structuredClone(first.docs);
  profileFor(docs, first.row).syntheticObservation = 'ruling8 same-day new bytes';
  const item = await r8Admit(root, { ...first, input, docs }, baseline, baselineLineage);
  assert.notEqual(item.source.rawSha256, first.source.rawSha256);
  assert.deepEqual(item.admitted.resolvedEvents.filter(event => r8MigrationKinds.has(event.kind)), [], 'same-day delta consumes zero migrations');
  const events = canonicalJson(item.admitted.resolvedEvents); const sources = canonicalJson(item.admitted.sourceReceipts); const calls = [];
  const { snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: r8Provider(item.input, calls, { code: item.row.code }) });
  assert.ok(calls.length > 0); assert.equal(canonicalJson(item.admitted.resolvedEvents), events); assert.equal(canonicalJson(item.admitted.sourceReceipts), sources);
  assert.deepEqual(snapshot.events.filter(event => r8MigrationKinds.has(event.kind)), []);
  assert.deepEqual(snapshot.universe.added, []); assert.deepEqual(snapshot.universe.removed, []);
  assert.ok(Math.abs(snapshot.stocks.find(row => row.code === item.row.code).dailyChangePct) > 10);
  assert.equal(snapshot.listingPriceEligibilities, undefined);
  return { ...item, snapshot };
}
function r8AssertRetryDigest(item, first, root) {
  const actualLineage = item.args.baselineLineage;
  const binding = { marketBaselineSha256: sha256(canonicalJson(actualLineage.marketBaseline)), evidenceRoot: actualLineage.evidenceRoot,
    calendarSha256: sha256(canonicalJson(r8SnapshotCalendar(actualLineage.marketBaseline, item.input.calendar))) };
  assert.equal(actualLineage.evidenceRoot, root);
  assert.equal(binding.marketBaselineSha256, sha256(canonicalJson(first.baseline)));
  const preimage = {
    tradeDate: item.args.tradeDate, calendar: item.args.calendar, representativeCodes: item.args.representativeCodes, criticalCodes: item.args.criticalCodes,
    baseline: item.baseline, profiles: item.admitted.profiles, resolvedEvents: item.admitted.resolvedEvents, rawSha256: item.admitted.rawSha256, sample: item.admitted.sample,
    official: Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, [...item.admitted.official[market]].sort()])),
    sources: item.admitted.sourceReceipts.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt })), baselineLineageBinding: binding
  };
  assert.equal(item.ledger.admissionSha256, sha256(canonicalJson(JSON.parse(JSON.stringify(preimage)))), 'B exact digest binds actual controller full lineage content/root/historical calendar');
}
async function r8Retry(root, first) {
  const item = await r8RetryIngest(root, first);
  // Saved consumer is NOT bypassed by supplying the internal ingest lineage.
  const saved = await r8SavedPass(root, item, 'r8-retry-consumer.json');
  const proof = r8Proof(item.snapshot, item.row.code);
  const currentListing = r8CanonicalListing(item, first.baseline);
  const transitionHash = sha256(canonicalJson(currentListing));
  assert.equal(proof.record.transitionSha256, transitionHash, 'current bytes reconstruct exact canonical receipt hash');
  assert.notEqual(transitionHash, first.transitionHash, 'entire receipt hash changes when current authenticated source bytes change');
  assert.equal(proof.rawSha256, item.source.rawSha256); assert.equal(proof.sourceBytes, item.source.sourceBytes);
  assert.deepEqual(proof.record.profile, { url: item.source.url, rawSha256: item.source.rawSha256 });
  assert.deepEqual(proof.record.officialRow, profileFor(item.docs, item.row));
  r8AssertRetryDigest(item, first, root);
  return { ...item, saved, transitionHash };
}
async function r8FreshRejectFor(path, root, predicate) {
  const outcome = await freshConsumer(path, root);
  assert.equal(outcome.kind, 'rejected', 'true fresh consumer must reject, never setup-error or return PASS');
  assert.ok(predicate({ name: outcome.name, code: outcome.code }), 'only documented typed gate ordering accepted: ' + JSON.stringify(outcome));
}
async function r8RejectSaved(root, item, snapshot, options = item.saved.options, predicate = gate03) {
  assert.throws(() => validateMarket(snapshot, { ...options, evidenceRoot: root }), predicate);
  await writeFile(item.saved.path, canonicalJson({ snapshot, options }));
  await assert.rejects(loadConsumer(item.saved.path, root), predicate);
  await r8FreshRejectFor(item.saved.path, root, predicate);
  assert.throws(() => assemble({ ...item.input, market: snapshot, baseline: null, marketBaseline: options.baseline, evidenceRoot: root }), predicate);
}
async function r8RejectBeforeProviderCounter(root, item, args = item.args, admitted = item.admitted) {
  const path = join(root, 'state/finmind-calls.json');
  const before = Buffer.from('{ "calls":7, "synthetic":"ruling8 exact bytes" }\n'); await writeFile(path, before);
  const calls = []; let failure;
  // Use a real successful fake provider, not a 503 that could disguise a late
  // rejection. Any request (official, user_info, either FinMind host) fails 0.
  try { await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: r8Provider(item.input, calls, { code: item.row.code }) }); }
  catch (error) { failure = error; }
  assert.deepEqual(calls, [], 'free admission/lineage rejection must precede EVERY provider request');
  assert.ok(gate03(failure), 'typed G-DATA-03, not an arbitrary sentinel error');
  assert.deepEqual(await readFile(path), before, 'free rejection preserves exact counter bytes');
}
for (const market of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence first full ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => { await r8Complete(root, market); }));
  test('ruling8 listing persistence same-day retry ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market); await r8Retry(root, first);
  }));
  test('root ruling8 saved same-day consumer ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    const retry = await r8RetryIngest(root, first);
    // No transition-hash or digest expectation before this actual saved path.
    await r8SavedPass(root, retry, 'r8-root-saved.json');
  }));
  test('root ruling8 duplicate price audit ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    const snapshot = structuredClone(item.saved.snapshot);
    snapshot.events.push(structuredClone(r8Proof(snapshot, item.row.code)));
    await r8RejectSaved(root, item, snapshot, item.saved.options, r8PriceProofGate);
  }));
  for (const mode of ['lineage content', 'lineage root', 'missing lineage']) {
    test('root ruling8 changed lineage before provider ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
      const first = await r8Complete(root, market); const retry = await r8RetryIngest(root, first);
      // r8RetryIngest has a successful SAME ingest with these sealed inputs.
      // It deliberately does not call the independently broken saved consumer.
      const args = { ...retry.args, baselineLineage: structuredClone(retry.args.baselineLineage) };
      if (mode === 'missing lineage') delete args.baselineLineage;
      if (mode === 'lineage root') args.baselineLineage.evidenceRoot = join(root, 'not-controller-root');
      if (mode === 'lineage content') {
        const changed = args.baselineLineage.marketBaseline;
        const row = changed.stocks[0]; row.close = row.close === '101' ? '102' : '101';
        assert.equal(baselineIdentity(changed), baselineIdentity(first.baseline), 'short identity deliberately unchanged');
        assert.notEqual(sha256(canonicalJson(changed)), sha256(canonicalJson(first.baseline)), 'actual full content differs');
      }
      await r8RejectBeforeProviderCounter(root, retry, args);
    }));
  }
}
function r8ReplaceLeaf(value, before, after) {
  let changed = 0;
  if (value && typeof value === 'object') for (const key of Object.keys(value)) {
    if (value[key] === before) { value[key] = after; changed++; }
    else changed += r8ReplaceLeaf(value[key], before, after);
  }
  return changed;
}
const r8ProofMutations = ['wrong code', 'wrong market', 'wrong date', 'wrong URL', 'wrong route', 'wrong hash', 'raw bytes', 'native row', 'transition hash', 'missing price audit', 'duplicate price audit', 'duplicate migration', 'unused migration', 'missing context', 'source membership'];
for (const market of ['TWSE', 'TPEx']) for (const mode of r8ProofMutations) {
  test('ruling8 listing persistence saved proof ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    const snapshot = structuredClone(item.saved.snapshot); const proof = r8Proof(snapshot, item.row.code);
    if (mode === 'wrong code') proof.record.code = '9999';
    if (mode === 'wrong market') proof.record.market = market === 'TWSE' ? 'TPEx' : 'TWSE';
    if (mode === 'wrong date') proof.record.date = '2026-10-13';
    if (mode === 'wrong URL' || mode === 'wrong route') {
      const url = mode === 'wrong URL' ? 'https://example.invalid/profile' : item.source.url + '/wrong-route';
      assert.ok(r8ReplaceLeaf(proof, item.source.url, url) > 0);
    }
    if (mode === 'wrong hash') assert.ok(r8ReplaceLeaf(proof, item.source.rawSha256, '0'.repeat(64)) > 0);
    if (mode === 'raw bytes') { proof.sourceBytes += '\n'; proof.rawSha256 = sha256(proof.sourceBytes); }
    if (mode === 'native row') proof.record.officialRow[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261009';
    if (mode === 'transition hash') assert.ok(r8ReplaceLeaf(proof.record, item.transitionHash, '0'.repeat(64)) > 0);
    if (mode === 'missing price audit') snapshot.events = snapshot.events.filter(event => event !== proof);
    if (mode === 'duplicate price audit') snapshot.events.push(structuredClone(proof));
    if (mode === 'duplicate migration' || mode === 'unused migration') {
      const migration = structuredClone(snapshot.events.find(event => event.kind === 'listing'));
      if (mode === 'unused migration') migration.code = '9999';
      snapshot.events.push(migration);
    }
    if (mode === 'missing context') delete snapshot.officialContext;
    if (mode === 'source membership') snapshot.officialContext.sources = snapshot.officialContext.sources.filter(source => source.url !== item.source.url);
    const predicate = ['duplicate migration', 'unused migration', 'missing context', 'source membership'].includes(mode) ? gate03 : r8PriceProofGate;
    await r8RejectSaved(root, item, snapshot, item.saved.options, predicate);
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['raw bytes', 'index URL', 'index length', 'missing CAS', 'missing index', 'missing ledger', 'replaced ledger', 'wrong root', 'missing root', 'missing baseline']) {
  test('ruling8 listing persistence trusted storage ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    let args = item.args;
    if (['raw bytes', 'index URL', 'index length', 'missing CAS'].includes(mode)) await mutateCas(root, item.source.rawSha256, mode);
    if (mode === 'missing index') {
      let count = 0;
      for (const name of await readdir(join(root, 'indices'))) {
        const index = JSON.parse(await readFile(join(root, 'indices', name), 'utf8'));
        if (index.sha256 === item.source.rawSha256) { await rm(join(root, 'indices', name)); count++; }
      }
      assert.ok(count > 0);
    }
    if (mode === 'missing ledger' || mode === 'replaced ledger') {
      const path = join(root, 'official-admissions', item.snapshot.officialContext.contextRef + '.json');
      if (mode === 'missing ledger') await rm(path); else await writeFile(path, canonicalJson({ ...item.ledger, sources: [] }));
    }
    if (mode === 'wrong root') {
      const other = join(root, 'copied-controller-root'); await mkdir(other);
      for (const dir of ['raw', 'indices', 'official-admissions']) await cp(join(root, dir), join(other, dir), { recursive: true });
      await assertFreshReject(item.saved.path, other);
      assert.throws(() => validateMarket(item.snapshot, marketOptions(item.input, item.baseline, other)), gate03);
      assert.throws(() => r1Assemble(item, item.snapshot, other), gate03);
      args = { ...args, root: other };
    } else if (mode === 'missing root') {
      await assertFreshReject(item.saved.path, undefined);
      assert.throws(() => validateMarket(item.snapshot, item.saved.options), gate03);
      assert.throws(() => r1Assemble(item, item.snapshot, undefined), gate03);
      args = { ...args, root: null };
    } else {
      await r8RejectSaved(root, item, item.snapshot, { ...item.saved.options, ...(mode === 'missing baseline' ? { baseline: null } : {}) });
      if (mode === 'missing baseline') args = { ...args, baseline: null };
    }
    await r8RejectBeforeProviderCounter(root, item, args);
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['event', 'source bytes', 'source membership', 'native proof']) {
  test('ruling8 listing persistence sealed admission ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const admitted = structuredClone(item.admitted);
    if (mode === 'event') admitted.resolvedEvents.push(structuredClone(admitted.resolvedEvents.find(e => e.kind === 'listing')));
    if (mode === 'source bytes') admitted.sourceReceipts.find(s => s.url === item.source.url).sourceBytes += '\n';
    if (mode === 'source membership') admitted.sourceReceipts = admitted.sourceReceipts.filter(s => s.url !== item.source.url);
    if (mode === 'native proof') {
      const proof = admitted.resolvedEvents.find(e => e.kind === 'price-exception' && e.code === item.row.code);
      assert.ok(proof, 'C audit must be sealed before provider'); proof.record.officialRow[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261013';
    }
    await r8RejectBeforeProviderCounter(root, item, item.args, admitted);
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['missing', 'future', 'before baseline', 'wrong code']) {
  test('ruling8 listing persistence free profile gate ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    await r8Complete(join(root, 'direct-positive'), market);
    await sandbox(async liveRoot => {
      const good = await r8Fixture(market);
      const old = { ...good.input, market: good.baseline, evaluationDate: good.baseline.tradeDate, calendar: good.old.calendar, filings: good.old.filings };
      await installBaseline(liveRoot, baselineInput(old));
      assertAdmissionProbe(await runFake(liveRoot, good.input, good.docs), good.docs.keys());
    });
    const bad = await r8Fixture(market); const profile = profileFor(bad.docs, bad.row); const key = market === 'TWSE' ? '上市日期' : 'DateOfListing';
    if (mode === 'missing') { delete profile[key]; if (market === 'TPEx') profile.Date = '1151012'; }
    if (mode === 'future') profile[key] = '20261013';
    if (mode === 'before baseline') profile[key] = '20261008';
    if (mode === 'wrong code') profile[market === 'TWSE' ? '公司代號' : 'SecuritiesCompanyCode'] = '9999';
    const requests = []; const mismatches = []; let failure;
    try { await admitOfficialMarket({ ...admissionArgs(bad.input, bad.baseline, join(root, 'negative')), fetchImpl: r8Official(r8Bytes(bad.docs), requests, mismatches) }); }
    catch (error) { failure = error; }
    assert.deepEqual(mismatches, []); assert.ok(gate03(failure), 'free profile semantics must fail with G-DATA-03');
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
    const old = { ...bad.input, market: bad.baseline, evaluationDate: bad.baseline.tradeDate, calendar: bad.old.calendar, filings: bad.old.filings };
    await installBaseline(root, baselineInput(old)); assertFreeStop(await runFake(root, bad.input, bad.docs));
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['ordinary', 'prior listing day', 'other ordinary high', 'NaN']) {
  test('ruling8 listing persistence numeric policy ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    if (mode === 'NaN') {
      const snapshot = structuredClone(first.snapshot); snapshot.stocks.find(row => row.code === first.row.code).dailyChangePct = NaN;
      assert.throws(() => validateMarket(snapshot, marketOptions(first.input, first.baseline, root)), r8Gate05); return;
    }
    const fixture = await r8Fixture(market);
    if (mode === 'ordinary') fixture.baseline = coreFixture('2026-10-08').market;
    if (mode === 'prior listing day') profileFor(fixture.docs, fixture.row)[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261009';
    const item = await r8Admit(join(root, 'numeric-negative'), fixture);
    const ordinary = item.input.market.stocks.find(row => row.code !== item.row.code && /^90\d{2}$/.test(row.code)); assert.ok(ordinary);
    const calls = [];
    await assert.rejects(ingestMarket({ ...item.args, officialInputs: item.admitted, token,
      fetchImpl: r8Provider(item.input, calls, { code: item.row.code, otherCode: mode === 'other ordinary high' ? ordinary.code : null }) }), r8Gate05);
    assert.ok(calls.length > 0, 'numeric rejection depends on actual provider returns, NOT free prediction');
  }));
}
for (const market of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence malformed provider ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); // SAME ingest positive first
    const calls = []; const provider = r8Provider(item.input, calls, { code: item.row.code });
    const critical = item.args.criticalCodes[0]; assert.ok(critical); let changed = 0;
    await assert.rejects(ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: async (url, init) => {
      const doc = await (await provider(url, init)).json(); const u = new URL(url);
      if (u.searchParams.get('dataset') === 'TaiwanStockPrice' && !u.searchParams.has('data_id') && u.searchParams.get('start_date') === item.input.evaluationDate) {
        const row = doc.data.find(row => row.stock_id === critical); assert.ok(row); row.close = 'NaN'; changed++;
      }
      return response(doc);
    } }), r8Gate02, 'malformed numeric provider close cannot become a valid critical close or price exception');
    assert.equal(changed, 1, 'actual provider response, not saved snapshot mutation'); assert.ok(calls.length > 0);
  }));
}
for (const direction of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence transfer no exception ' + direction + ' ' + label(transferDate), () => sandbox(async root => {
    const fixture = direction === 'TWSE' ? await transferFixture() : await removalOrReverseFixture('reverse');
    profileFor(fixture.docs, fixture.row)[direction === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261013';
    const item = direction === 'TWSE' ? await completeTransfer(root, fixture) : await completeRemovalOrReverse(root, fixture);
    await r8SavedPass(root, item);
    const calls = [];
    await assert.rejects(ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: r8Provider(item.input, calls, { code: item.row.code }) }), r8Gate05);
    assert.ok(calls.length > 0);
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['missing lineage', 'lineage content', 'lineage root', 'prior proof', 'current source', 'old transition hash']) {
  test('ruling8 listing persistence retry authority ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market); const retry = await r8Retry(root, first);
    if (mode === 'missing lineage' || mode === 'lineage content' || mode === 'lineage root') {
      const args = { ...retry.args, baselineLineage: structuredClone(retry.args.baselineLineage) };
      if (mode === 'missing lineage') delete args.baselineLineage;
      if (mode === 'lineage root') args.baselineLineage.evidenceRoot = join(root, 'not-controller-root');
      if (mode === 'lineage content') {
        const changed = args.baselineLineage.marketBaseline;
        const row = changed.stocks[0]; row.close = row.close === '101' ? '102' : '101';
        assert.equal(baselineIdentity(changed), baselineIdentity(first.baseline));
        assert.notEqual(sha256(canonicalJson(changed)), sha256(canonicalJson(first.baseline)));
      }
      await r8RejectBeforeProviderCounter(root, retry, args);
    } else if (mode === 'prior proof') {
      const changed = structuredClone(retry.saved.snapshot); const prior = structuredClone(retry.baseline);
      r8Proof(prior, first.row.code).record.officialRow[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261009';
      await r8RejectSaved(root, retry, changed, { ...retry.saved.options, baseline: prior });
    } else if (mode === 'old transition hash') {
      const changed = structuredClone(retry.saved.snapshot);
      assert.notEqual(first.transitionHash, retry.transitionHash);
      r8Proof(changed, retry.row.code).record.transitionSha256 = first.transitionHash;
      await r8RejectSaved(root, retry, changed, retry.saved.options, r8PriceProofGate);
    } else {
      const changed = structuredClone(retry.admitted);
      const source = changed.sourceReceipts.find(source => source.url === retry.source.url);
      source.sourceBytes = first.source.sourceBytes; source.rawSha256 = first.source.rawSha256;
      await r8RejectBeforeProviderCounter(root, retry, retry.args, changed);
    }
  }));
}
for (const market of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence new admission prior day ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    const positive = await r8RetryIngest(root, first); // genuine SAME admission/ingest positive
    const docs = structuredClone(positive.docs);
    const key = market === 'TWSE' ? '上市日期' : 'DateOfListing';
    profileFor(docs, first.row)[key] = '20261009';
    const bytes = r8Bytes(docs); const requests = []; const mismatches = [];
    const path = join(root, 'state/finmind-calls.json'); const before = Buffer.from('{ "calls":7, "synthetic":"new admission" }\n'); await writeFile(path, before);
    let admitted; let failure;
    try { admitted = await admitOfficialMarket({ ...positive.args, fetchImpl: r8Official(bytes, requests, mismatches) }); }
    catch (error) { failure = error; }
    assert.deepEqual(mismatches, []); assert.ok(requests.includes(positive.source.url), 'new changed profile actually fetched');
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
    assert.deepEqual(await readFile(path), before);
    if (failure) {
      assert.ok(gate03(failure), 'free semantic rejection may be G-DATA-03 only');
    } else {
      const current = admitted.sourceReceipts.find(source => source.url === positive.source.url); assert.ok(current);
      assert.equal(current.sourceBytes, bytes.get(current.url)); assert.notEqual(current.rawSha256, positive.source.rawSha256);
      assert.equal(await verifyRawReceipt({ root, ...current }), true);
      assert.deepEqual(admitted.resolvedEvents.filter(e => e.kind === 'price-exception' && e.code === first.row.code), [], 'new previous-day source must not inherit old price proof');
      assert.deepEqual(admitted.resolvedEvents.filter(e => r8MigrationKinds.has(e.kind)), [], 'no same-day migration invented');
      const calls = [];
      await assert.rejects(ingestMarket({ ...positive.args, officialInputs: admitted, token, fetchImpl: r8Provider(first.input, calls, { code: first.row.code }) }), r8Gate05);
      assert.ok(calls.length > 0, 'only provider reveals >10%; not a free G-DATA-05 prediction');
    }
  }));
  test('ruling8 listing persistence full runLive same-day ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    const full = baselineInput({ ...first.input, market: first.saved.snapshot, fullMarket: first.saved.snapshot,
      marketBaseline: first.baseline, evidenceRoot: root });
    await installBaseline(root, full);
    // No filings were ingested in this root: boundedReplay cannot silently
    // bypass the unique user_info sentinel with complete provider cache.
    for (const source of FILINGS_SOURCES) assert.equal(first.snapshot.officialContext.sources.some(s => s.url === source.url), false);
    const docs = structuredClone(first.docs); profileFor(docs, first.row).syntheticObservation = 'full runLive retry';
    assertAdmissionProbe(await runFake(root, first.input, docs), docs.keys());
    // Existing runFake asserts exact official closure -> fake user_info503,
    // zero successful quota/provider responses, reader/releases/deadline intact.
  }));
  test('ruling8 listing persistence fallback same-day ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    const baseline = structuredClone(first.snapshot); const baselineLineage = { marketBaseline: first.baseline, evidenceRoot: root };
    const docs = structuredClone(first.docs); profileFor(docs, first.row).syntheticObservation = 'fallback current bytes';
    const bytes = r8Bytes(docs); const requests = []; const mismatches = []; const providerCalls = [];
    const official = r8Official(bytes, requests, mismatches); const provider = r8Provider(first.input, providerCalls, { code: first.row.code });
    const args = { ...admissionArgs(first.input, baseline, root), baselineLineage };
    const { snapshot } = await ingestMarket({ ...args, token, fetchImpl: async (url, init) => {
      if (finmindHost(new URL(url).hostname)) return provider(url, init);
      return official(url, init);
    } }); // officialInputs intentionally omitted, not null supplied as a mock
    assert.deepEqual(mismatches, []);
    const expected = marketRequestPlan(first.input.evaluationDate, first.input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
    assert.deepEqual(requests.slice().sort(), expected.slice().sort()); assert.ok(providerCalls.length > 0);
    assert.deepEqual(snapshot.events.filter(e => r8MigrationKinds.has(e.kind)), []);
    assert.deepEqual(snapshot.universe.added, []); assert.deepEqual(snapshot.universe.removed, []);
    assert.ok(Math.abs(snapshot.stocks.find(row => row.code === first.row.code).dailyChangePct) > 10);
    const proof = r8Proof(snapshot, first.row.code);
    assert.equal(proof.sourceBytes, bytes.get(proof.url)); assert.equal(proof.rawSha256, sha256(bytes.get(proof.url)));
    const currentSource = { url: proof.url, sourceBytes: bytes.get(proof.url), rawSha256: sha256(bytes.get(proof.url)), fetchedAt: proof.fetchedAt };
    assert.equal(await verifyRawReceipt({ root, ...currentSource }), true);
    const canonical = r8CanonicalListing({ ...first, docs, source: currentSource }, first.baseline);
    assert.equal(proof.record.transitionSha256, sha256(canonicalJson(canonical)));
    await r8SavedPass(root, { ...first, baseline, args, snapshot }, 'r8-fallback.json');
  }));
  test('ruling8 listing persistence historical calendar ' + market + ' ' + label('2026-10-12') + ' / future ' + label('2026-10-23'), () => sandbox(async root => {
    const controllerCalendar = r8DefaultCalendar();
    assert.ok(controllerCalendar.extraClosures?.some(row => row.date === '2026-10-23'), 'setup: actual reviewed future closure, not invented announcement');
    const historical = structuredClone(controllerCalendar); delete historical.extraClosures;
    const fixture = await r8Fixture(market);
    // Fixture-only legacy data BEFORE admission: all windows precede the future
    // closure, so regenerate exact calendar bindings without changing sessions.
    for (const input of [fixture.input, fixture.old]) {
      input.calendar = historical; input.market.calendarSha256 = sha256(canonicalJson(historical));
      assert.equal(validateMarket(input.market, marketOptions(input)).status, 'PASS');
    }
    const first = await r8Complete(root, market, fixture);
    const restored = r8SnapshotCalendar(first.snapshot, controllerCalendar);
    assert.equal(canonicalJson(restored), canonicalJson(historical));
    const item = { ...first, input: { ...first.input, calendar: restored } };
    await r8SavedPass(root, item, 'r8-historical-calendar.json');
    assert.throws(() => validateMarket(first.snapshot, { ...marketOptions(first.input, first.baseline, root), calendar: controllerCalendar }), r8GateCal, 'raw new calendar is not the snapshot calendar');
    const bad = structuredClone(first.snapshot); bad.calendarSha256 = '0'.repeat(64);
    assert.throws(() => r8SnapshotCalendar(bad, controllerCalendar), r8GateCal, 'independent one-hash mutation must not be repaired by fallback');
    // Revalidation of the old trusted full through the actual early controller
    // uses defaultCalendar (with that future closure) and snapshotCalendar.
    const full = baselineInput({ ...first.input, market: first.snapshot, fullMarket: first.snapshot, marketBaseline: first.baseline, evidenceRoot: root });
    await installBaseline(root, full);
    const next = await approvedInput('2026-10-13'); const docs = officialBodies(next);
    const url = [...docs.keys()].find(value => value.includes('MI_INDEX?')); assert.ok(url);
    docs.get(url).date = first.snapshot.tradeDate.replaceAll('-', '');
    const calls = []; const before = Buffer.from('{ "calls":7, "synthetic":"historical calendar" }\n');
    const counter = join(root, 'state/finmind-calls.json'); await writeFile(counter, before);
    const pointer = await currentTarget(root); const releases = await readdir(join(root, 'site/releases'));
    const report = await runLive({ root, evaluationDate: next.evaluationDate, runDate: next.runDate, judgmentBundleId: next.judgment.bundleId,
      now: new Date(next.evaluationDate + 'T15:10:00+08:00'), fetchImpl: async (requested, init) => {
        calls.push({ url: String(requested), authorization: init?.headers?.Authorization ?? null });
        if (String(requested) !== url) return response({ synthetic: 'unexpected historical calendar sentinel URL' }, 503);
        return response(docs.get(url));
      } });
    assert.equal(report.scope, 'critical-early'); assert.equal(report.status, 'STOP'); assert.equal(report.reasonCode, 'IMAP_EARLY_NOT_AVAILABLE_DATE');
    assert.deepEqual(calls, [{ url, authorization: null }]); assert.equal(report.finmindCalls, 0); assert.equal(report.finmind.actualCalls, 0);
    assert.deepEqual(await readFile(counter), before); assert.equal(await currentTarget(root), pointer);
    assert.deepEqual(await readdir(join(root, 'site/releases')), releases);
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null); await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
  }));
}
for (const market of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence saved retry early sentinel ' + market + ' ' + label('2026-10-13'), () => sandbox(async root => {
    const first = await r8Complete(root, market); const retry = await r8Retry(root, first);
    const full = baselineInput({ ...retry.input, market: retry.saved.snapshot, fullMarket: retry.saved.snapshot, marketBaseline: retry.baseline, evidenceRoot: root,
      fullMarketLineage: { marketBaseline: retry.baseline, evidenceRoot: root } });
    await installBaseline(root, full);
    const path = join(root, 'calculations', full.releaseId, 'inputs.json'); const savedBytes = await readFile(path);
    const next = await approvedInput('2026-10-13'); const docs = officialBodies(next);
    const url = [...docs.keys()].find(value => value.includes('MI_INDEX?')); assert.ok(url);
    docs.get(url).date = retry.snapshot.tradeDate.replaceAll('-', '');
    const before = Buffer.from('{ "calls": 7, "synthetic": "ruling8 early sentinel" }\n');
    const counter = join(root, 'state/finmind-calls.json'); await writeFile(counter, before);
    const pointer = await currentTarget(root); const releases = await readdir(join(root, 'site/releases')); const calls = [];
    const report = await runLive({ root, evaluationDate: next.evaluationDate, runDate: next.runDate, judgmentBundleId: next.judgment.bundleId,
      now: new Date(next.evaluationDate + 'T15:10:00+08:00'), fetchImpl: async (requested, init) => {
        calls.push({ url: String(requested), authorization: init?.headers?.Authorization ?? null });
        if (String(requested) !== url) return response({ synthetic: 'unexpected sentinel transport' }, 503);
        return response(docs.get(url));
      } });
    assert.equal(report.scope, 'critical-early'); assert.equal(report.status, 'STOP'); assert.equal(report.reasonCode, 'IMAP_EARLY_NOT_AVAILABLE_DATE');
    assert.deepEqual(calls, [{ url, authorization: null }]); assert.equal(report.finmindCalls, 0); assert.equal(report.finmind.actualCalls, 0);
    assert.deepEqual(await readFile(counter), before); assert.deepEqual(await readFile(path), savedBytes);
    assert.equal(await currentTarget(root), pointer); assert.deepEqual(await readdir(join(root, 'site/releases')), releases);
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null); await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
    assert.equal(JSON.parse(await readFile(join(root, 'site/status.json'), 'utf8')).nextExpectedAt, pendingDeadline);
    // Finite sentinel only, NOT successful dynamic full->early/publish/browser.
  }));
}
```
