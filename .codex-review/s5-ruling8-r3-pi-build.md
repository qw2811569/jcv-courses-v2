# S5 ruling8 R3 BUILD — suffix-only，UNAPPLIED / UNRUN

日期：2026-10-25(Sun)。**不是正式 Pi YES、不是驗收候選、不是 same-HEAD CI 證據**。S5 formal NO0 / historical NO2 不變；BUILD 不計 NO。

## 交付與實際操作

- `r8-regressions-suffix.mjs`：完整替換 ruling8 尾段，56708 bytes；task_write 回傳 SHA256 `d11e84675ff37d30f1a3535873b3405be0f2f2060e2209b1b1ef7fc43f23f699`。以原 marker 開頭且僅一處；不含原149392-byte prefix，不是額外 production module。
- `pi-build.md`：本報告。
- 未寫任何 runtime、schema、raw-store、publish、原 `s2-regressions.test.mjs` 或其他 owner 檔案；未執行 shell、測試、網路、部署、dispatch、commit、push、merge。
- 本次交付已寫成獨立 suffix 檔；**尚未由 coordinator 套入原測試，所有本輪測試均 UNRUN**。例行 byteguard 接合已獲授權，無須再請本人批准；未建立新的 PI-BLOCKED。
- brief/context 宣告 full WIP HEAD `97f38de7f38c80930641581a821dbfa5d9e292df`，branch `feat/imap-v35-ruling8-wip-20261025`。無 Git/VM 工具，**未獨立驗 full HEAD、repo/host metadata**；主責接合前原生核對。PR23 `2e5c0d9041d7e8d5a80b1158a1eff775ddf9ca17` 與未整合 PR27 `9138b82c3ed81d5614b67a419f920c18438b4c31` 不變。

讀取工具回傳（非本 worker 執行 SHA/Git）：

| 輸入 | SHA256 |
|---|---|
| `.codex-review/s5-ruling8-r2-coordinator-intake.md` | `b0393645b3d91f7f7fd5aaaefcddcfbdf98cbf18f45473ec4fd88ef364f7e36d` |
| `.codex-review/s5-ruling8-r2-pi-build.md` | `57ce5b3b181dcd6ade0abb5c9549ec22f73e2a3c6afa948a2a798dade0363fd6` |
| `pipeline/s2-regressions.test.mjs`，193039 bytes | `845f80554e1ff92ffb1d63e330dba968063ac8239371c7966e17a9c016c53aec` |
| `pipeline/market-ingest.mjs` | `b9bcad0bdfcc2e0d428cf97f548c2d65c636655f0ac939a8163425dff99813d9` |
| `pipeline/market-migrations.mjs` | `b76df90dc7b9bfd4d36adcc8e8cad32b271004e4bf10948558aafa7632d3cb97` |
| `pipeline/official-universe.mjs` | `81a0f0817300ceffbe08a15561c80fada73b4278fb51dc59930be07ac5d77138` |

`pipeline/` 表示 `lecture/新手投資講座/industry-map/pipeline/`。原 prefix 要求149392 **bytes** / SHA `6555100054f18b1bc6f5134c93bc138fa1d685d1ebc967abfe579022bc5dcd74`；未手抄 prefix，原 guard 留在 suffix。

## 已實作（但未套用／未執行）

### 新 saved consumer 反控

每例先在相同 root、相同 consumer 跑真 direct ingest、JSON/new-loader、fresh OS Node、assemble 正控，再修改 saved snapshot；負控沿用 `r8RejectSaved` 驗四個 consumer。fresh Node 仍必須 clean exit、validation phase、零 network，setup-error / TypeError / 任意 STOP 都不能冒充拒絕。

| 測試名稱前綴 | 兩市場／方向的具體邊界 |
|---|---|
| `root ruling8 forged transfer price audit` | 保留 root reproducer 的 authentic current profile entry date、唯一 genuine transfer、CAS/index/selected-root ledger membership；只加由既有 parser + listingPriceException 產生的 forged audit 與11% dailyChangePct。拒絕03/05，不得只靠 producer 不產生 audit。 |
| `root ruling8 same-day transfer forged price audit` | 完整 first transfer 正控後，以同日 baseline + 既有 internal earlier lineage 重新 admission，profile bytes 真變；<=10 direct ingest / saved / fresh / assemble 正控、零 migration、added/removed空、真 B digest，再在 saved snapshot 加 current-source forgery與11%。不新增 transition。 |
| `root ruling8 forged ordinary price audit` | earlier baseline 已有同 code、同 market；profile 恰含當天 listingdate，<=10正控無 migration/audit，再加 authentic-profile audit與11%，不得取得 IPO 例外。 |
| `root ruling8 snapshot universe source hash` | 先完成真正 >10 IPO 四 consumer 正控；**僅**改 `source.rawSha256['universe-'+market]` 一個不同64hex值，保留 current audit、context、CAS/index/ledger原件。 |
| `root ruling8 retry universe source hash` | 同日 IPO retry 精確 current hash / B digest 正控後，僅把 mapping 換成 first-full 的真舊 hash；舊真 bytes 不能取代本次 admitted profile。 |

`r8AuthenticateProfile` 從實際 admitted source、CAS/index 與內容定址 ledger 讀回證據，另投影 current ledger 到**測試 fixture**供 digest 檢查；不寫 admission/snapshot 欄位。same-day transfer 正控不套 IPO-only 的「exact four URLs」helper：earlier transfer resolution 可以在 admission 前讀既有 action feed，但 market/profile各一次、URL必屬 frozen docs、無FinMind；seal 後 provider transport 僅允許原 provider plan，official refetch即失敗。seal比較明確投影 events/sources/official Map entries，不把 Map 當普通 JSON 物件。

price-proof/mapping 負控只接受 typed `GateError` 的03或05（逐股 price gate可能先於後段 provenance）；storage/lineage/migration仍固定03，saved NaN固定05，實際 malformed critical provider close固定02。沒有擴大成任意錯誤。

### `prior proof`：僅修正新增 suffix 的契約誤解

原 mutation 保留：只把 immediate baseline 舊 `price-exception.record.officialRow` listingdate 改成前一天；current sealed source、current proof、current ledger/digest都不改。

精確語意依據：

1. C 定義資格由 **CURRENT admitted profile bytes + tradeDate** 推導，沒有「舊價格資格」persisted欄位或傳遞規則。`r8Retry` 以本輪已認證 source 重建完整 canonical receipt，要求 hash與current proof精確相同且不同於first-full；migration/added/removed皆空。
2. 現有 `validateMarket(snapshot,{baseline,evidenceRoot,...})` 使用 `baselineIdentity(baseline)` 比對 live context；`official-universe.mjs:baselineIdentity` 僅投影 schema/date/universe及各股code/name/officialName/market，**不含舊 events**。已讀 exact source 中 saved consumer 不遞迴驗 baseline 舊 audit，也未要求 saved caller 傳 internal baselineLineage。
3. B 的 full-content/root/historical-calendar binding 是 admission/ingest 的既有 internal lineage digest約束。不能把「saved比對基準的舊audit突變」偷偷升級成新 public caller、schema或 stale eligibility依賴。原 `lineage content/root/missing` before-provider反控與B digest完整保留；不是說 controller admission 的 baseline full bytes可以任改。
4. 因此該 case改驗：原舊audit突變對未變的current snapshot沒有授權或撤銷效果，四consumer仍由current證據通過；current snapshot bytes完全不變、current canonicalhash精確、零migration、B digest與信任存放庫原樣。
5. **加強而非只改成PASS**：在同一case，給完整原始有效舊baseline proof，刪current audit仍必拒03/05；舊proof不能補缺。另新增獨立 `current native proof`、`current proof hash`、`current proof source`、`copied prior audit`（整份first-full舊audit搬入current）兩市場saved/fresh/assemble負控。原 `current source` admission替換與 `old transition hash`單突變拒絕不動。舊source即使還在同root CAS也不是current ledger membership。

這不是宣告舊baseline corruption為產品必修；也不是刪除／skip／silence原安全目標。原失敗收據保留於唯讀intake（下列原失敗片段仍列出）。若主責有獨立controller要求遞迴驗 prior proof，需交出 exact既有caller與契約證據；本交付沒有增API或捏造該要求。

### 精確 hash rationale／保留項目

`transitionSha256 = sha256(canonicalJson(canonicalListingReceipt))`，**不是**code/date/market semantic hash，也不應固定等於first-full。receipt preimage為 `{code,date,kind,url,rawSha256,sourceBytes,fetchedAt,provenance,contextSha256,record}`，undefined省略；profile record為 `{code,date,kind,name,toMarket,officialRow}`。context仍以earlier baseline identity + tradeDate建構。

retry syntheticObservation讓本輪sourceBytes/rawSha256/officialRow變化，故完整receipt hash必變；從本輪真CAS/index/ledger source、既有 `findOfficialMigration` 重建的精確hash才是assertion，不從proof欄位反推。保留prior='80'實際provider資料、>10正控，沒有以<=10避開IPO例外。

B preimage仍明列 `baselineLineageBinding{marketBaselineSha256:sha256(canonicalJson(actualEarlierMarket)),evidenceRoot,calendarSha256:sha256(canonicalJson(snapshotCalendar(actualEarlierMarket,controllerCalendar)))}`，不是trust opaque binding或只用short identity。

原26個finite成功案例的test/helper斷言保留：原root10（saved same-day、duplicate、actual lineage content/root/missing）及lifecycle16（firstfull、same-day currenthash/Bdigest、newadmission previousday、actualproviderNaN、fullrunLive unique fake user_info503、directfallback、historicalcalendar、earlysentinels）。這是保留**coordinator既有歷史收據**，不是本輪重跑26PASS。其餘原suffix矩陣也保留：proof identity/URL/hash/native/bytes、重複migration/unusedmigration、sealed mutation、missing baseline/root/CAS/index/ledger、copiedroot、free profile/malformed numeric、normal/transfer不豁免、provider前零requests與counter bytes不變。未動149392-byte內S1/S2/S3相關assertions、source pin authority、quota40、score/research或retrycache。

## Root 原始重現尾段（歷史診斷，不要再接到本交付尾端）

以下逐字保留intake提供的兩段reproducer程式；本輪已整合為具同名root測試與更強存放庫不變斷言。intake原件及完整TAP未修改，SHA見上表；此處不是本worker實跑。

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

```js
for (const market of ['TWSE','TPEx']) test('root ruling8 snapshot universe source hash '+market+' '+label('2026-10-12'),()=>sandbox(async root=>{
 const item=await r8Complete(root,market);const changed=structuredClone(item.saved.snapshot);
 changed.source.rawSha256['universe-'+market]='a'.repeat(64);
 assert.notEqual(changed.source.rawSha256['universe-'+market],item.source.rawSha256);
 await r8RejectSaved(root,item,changed,item.saved.options,r8PriceProofGate);
}));
```

### 原始失敗日誌片段（coordinator歷史，完整stack仍在唯讀intake）

```text
# Subtest: ruling8 listing persistence retry authority TWSE / prior proof 2026-10-12(Mon)
not ok 1 - ruling8 listing persistence retry authority TWSE / prior proof 2026-10-12(Mon)
  error: 'Missing expected exception (gate03).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
# Subtest: ruling8 listing persistence retry authority TPEx / prior proof 2026-10-12(Mon)
not ok 2 - ruling8 listing persistence retry authority TPEx / prior proof 2026-10-12(Mon)
  error: 'Missing expected exception (gate03).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
# Subtest: root ruling8 forged transfer price audit TWSE 2026-10-13(Tue)
not ok 3 - root ruling8 forged transfer price audit TWSE 2026-10-13(Tue)
  error: 'Missing expected exception (r8PriceProofGate).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
# Subtest: root ruling8 forged transfer price audit TPEx 2026-10-13(Tue)
not ok 4 - root ruling8 forged transfer price audit TPEx 2026-10-13(Tue)
  error: 'Missing expected exception (r8PriceProofGate).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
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

```text
# Subtest: root ruling8 snapshot universe source hash TWSE 2026-10-12(Mon)
not ok 1 - root ruling8 snapshot universe source hash TWSE 2026-10-12(Mon)
  error: 'Missing expected exception (r8PriceProofGate).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
# Subtest: root ruling8 snapshot universe source hash TPEx 2026-10-12(Mon)
not ok 2 - root ruling8 snapshot universe source hash TPEx 2026-10-12(Mon)
  error: 'Missing expected exception (r8PriceProofGate).'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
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

transfer2、mapping2是已證產品缺陷；priorproof2是契約調整，不拿既有assert預期當產品需求。新增same-day transfer／ordinary／retry mapping仍UNRUN，預期可揭露當前consumer邊界問題，不能先稱已證產品缺陷或已修好。

## 主責接合與有限驗收建議（全未執行）

在正確P4工作樹原生驗 `git rev-parse HEAD` 等於上列full WIP；核輸入檔SHA。用 **Buffer bytes** 而非字元切割：檢查原前149392-byte SHA，取該prefix + 本suffix UTF-8 bytes，覆換整個舊ruling8尾段（不是append到舊suffix後）；接合前後prefix逐byte相等，marker只一次、suffix SHA exact、git diff僅新增尾段。此為coordinator既有授權。

```sh
node --check 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
git diff --check
```

開發環境僅以下**小型filters，逐條執行／保存各自TAP**；全用既有fake transports，勿把本suffix作獨立module執行。每條2到4cases：

```sh
node --test --test-name-pattern='^root ruling8 (forged transfer price audit|snapshot universe source hash)' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test --test-name-pattern='^root ruling8 same-day transfer forged price audit' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test --test-name-pattern='^root ruling8 (forged ordinary price audit|retry universe source hash)' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test --test-name-pattern='^ruling8 listing persistence retry authority .+ / prior proof ' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test --test-name-pattern='^ruling8 listing persistence retry authority .+ / (current native proof|current proof hash) ' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test --test-name-pattern='^ruling8 listing persistence retry authority .+ / (current proof source|copied prior audit) ' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test --test-name-pattern='^ruling8 listing persistence retry authority .+ / (current source|old transition hash) ' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
```

原26有限收據的保留重驗：將下列pattern **一次選一項** 執行，changed-lineage亦一次選一mode（2cases）；不要在開發機跑全suffix或aggregate：

- `^root ruling8 saved same-day consumer`
- `^root ruling8 duplicate price audit`
- `^root ruling8 changed lineage before provider .+ / lineage content `（另兩項 `lineage root`、`missing lineage`）
- `^ruling8 listing persistence first full`
- `^ruling8 listing persistence same-day retry`
- `^ruling8 listing persistence new admission prior day`
- `^ruling8 listing persistence malformed provider`
- `^ruling8 listing persistence full runLive same-day`
- `^ruling8 listing persistence fallback same-day`
- `^ruling8 listing persistence historical calendar`
- `^ruling8 listing persistence saved retry early sentinel`

例如：

```sh
node --test --test-name-pattern='^ruling8 listing persistence same-day retry' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
```

剩餘原suffix安全矩陣與完整測試只交**jcv-ci-1專用CI**，由主責另行排程，不在開發環境跑：

```sh
node --test 'lecture/新手投資講座/industry-map/pipeline/s1-free-gates.test.mjs'
node --test 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
node --test 'lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs'
```

## 未解風險／部署 STOP

- 缺本輪原生syntax/prefix接合/finite TAP及same-HEAD完整CI；本worker不能執行，也未讀未來Cloud修補。若新增same-day transfer setup不能完成，應回傳exact typed gate/transport/ledger diagnostics，不得把setup失敗算負控成功。
- 完整動態full→early成功發佈仍 **accepted UNRUN**；只有安全STOPsentinel，不代表publish/browser驗收。
- 兩monitor部署STOP保留：daily20 / pipeline40 reader/run/message邊界；獨立package/import/UID/group/ACL/socket/state/rollback邊界。
- 真Telegram、手機≤1h、十交易日、staging/prod驗收仍待辦；本輪無任何外部資料、secret、browser、VM/GCP操作。
- GraphVerify generation 2026-10-08(Thu)，五targetpaths缺失／未追蹤；沿brief指定exact Git/source fallback，不宣稱graph窮盡。
