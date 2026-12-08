# S5 ruling9 admission opening — BUILD handoff, NOT applied / NOT formal review

## 狀態與界線

- 已讀 `context.md`、`pipeline/s2-regressions.test.mjs`、`pipeline/market-ingest.mjs`、`pipeline/raw-store.mjs`；以下 `pipeline/` 都指 `lecture/新手投資講座/industry-map/pipeline/`。
- **沒有修改 `pipeline/s2-regressions.test.mjs`。** 本工具只有整檔覆蓋，沒有 append／concat／保留舊 bytes 的 patch 能力；本次不能安全重送 206,101-byte 既有檔並保證每一 byte 原樣。為避免破壞不可變 prefix，交付下面可擷取的完整追加段，請主責以程式保留原始 bytes 後追加。這是工具交付缺口，不是裁定9授權缺口；施工授權已明確存在。
- 讀取工具回報完整原檔：206101 bytes，SHA-256 `41bba96eecd85c6e89e8386926fb495baf1c28f32f69e225430b3c8b49c0a88a`。追加段另設完整前綴 guard，既有 149392-byte guard 不變。
- 指定 WIP HEAD `86380ad2c34694d8225bad17960c350afaa1021d`；worker 無 Git／shell，**未獨立核對 HEAD**，不得把指定值當作實測收據。
- 讀入 runtime SHA：market-ingest `4901a468498532b9c70e414ec32bf85b6bfc781fe495bb8489198cbeeb61048f`；raw-store `f01c60b24daa6907eb5e9842df0014e25e2fcefe444974fe7fe0339ea1ce4eac`。仍為 opening 前版本；沒有收取 Cloud 新 runtime，不能宣稱整合相容或通過。
- **全部命令與下面 34 個新案例均 UNRUN，尚未安裝為可執行測試。** BUILD 草稿不是正式 YES，正式 NO0／歷史 NO2 不增不減。既有四例歷史產品 RED 不改列 PASS。
- 未改任何 runtime／公共參數／schema／cache／calendar；未執行 network、provider、VM、部署、commit、push、merge、dispatch 或測試。既有兩 monitor 部署 STOP、完整動態 full→early accepted UNRUN、真 Telegram／手機≤1h／十交易日未驗全部保留。

## 追加段設計

沿用真正 `admitOfficialMarket → ingestMarket`、既有 r8 fixture／CAS／saved consumer helpers，不新增產品 helper export。先有同 consumer 正控，負控 direct、JSON loader、fresh OS Node、assemble 四路全部嘗試；不讓第一個失敗的 assert 阻止其餘負控到達。讀取 API 沿既有 `null` 失敗契約，產品 consumer 必須 typed `G-DATA-03`，不匹配 incidental message。

每個市場 TWSE／TPEx 各 17 案，共 34 案：

1. producer exact P first-full and retry（1）：與原 digest JSON-normalized preimage canonical exact；不把 actual earlier full bytes／historical calendar 增作 P 新欄位。
2. writer immutable roundtrip and mismatched hash（1）：真 admission/ingest 後才操作 writer；正常重複寫入不改 bytes，錯誤 opening hash 拒收且 storage inventory 不變。
3. legacy ordinary no exception（1）：由 genuine 普通 ingest 派生無 opening 的歷史 ledger fixture，四 consumer 正控、舊 ledger bytes／inventory 不變。
4. legacy cannot grant price exception（1）：genuine IPO >10 正控後移除 ledger opening，以新 immutable contextRef 保存歷史 fixture；四 consumer typed 拒絕，原 record 不覆寫。
5. damaged opening（3）：admissionSha256 錯、P.resolvedEvents 被改但 admissionSha256 不變、P.tradeDate 被改但 admissionSha256 不變；即使重新計算外層 contextRef 仍拒收。
6. selfhashed binding（4）：P.tradeDate、calendar、critical policy、source mapping 改後連內外 hash 都重算；reader structural roundtrip 不等於產品授權，四 consumer 仍必須驗真實 binding。
7. duplicate sealed proof（1）：P 內同 code/day proof 重複且所有 hash 自洽，不能只檢查 snapshot 自身唯一性。
8. native reconstruction（1）：P 與 snapshot proof 的 transitionSha256 同改且所有 hash 自洽；當次真 CAS profile + tradeDate 重推仍須拒絕。
9. replaced contextRef（1）：兩份各自 genuine admission/ingest/saved 正控後，交換 contextRef 不交換內容。
10. copied root（1）：原 physical root 真正控後複製 CAS/index/ledger 到另一 root，四 consumer 必須拒絕。
11. duplicate snapshot proof（1）：genuine >10 正控後新增同 code/day proof，四 consumer 必須 typed 拒絕。

原四普通／同日 transfer 反例、first-full／retry／prior-proof 權威矩陣、零 migration／B digest／current hash、S1 free gate 原碼全部保留，不另複製大 fixture。新增段不另宣稱 counter/provider0 驗證；那些只能由真正 runLive free-gate fixture 驗。

### 產品 setup 假設／風險

- `recordOfficialAdmission` 既有 public export 接受批准的 optional `admissionPreimage`；`readOfficialAdmission` 仍以 record／null 回傳。writer 對存在但 hash 不匹配的 P 拋 `GateError/G-DATA-03`。
- 無 opening 的舊 record 仍能被 reader 讀取；普通不帶 price-exception 的 saved 路徑仍可用。測試不要求新 writer 產生舊 record，也不要求或容許自動補寫。
- 直接 fs 只用來建立**新名稱**的 malformed／legacy 測試 ledger，不覆寫任何 genuine record；所有寫入皆 `flag:'wx'`。這是測試 corruption seam，不是產品 migration／補寫策略。
- coherent 自算 hash fixture 的 reader 正控只證明 structural hash roundtrip；它不被說成 genuine 產品安全正控。每個案例先經 genuine admission/ingest 及四 consumer，產品負控再重驗 bindings/native proof。
- 原始 P 的 `baseline` 可包含既有 immediate snapshot；不額外塞入 earlier lineage bytes。saved caller 不增加 lineage 必填參數；既有 caller baseline 舊 audit 非權威矩陣需另外保留跑驗。
- 外層 contextRef 未重算的原位 ledger corruption 已有原 prefix 的 storage 測試；本新增段特別驗**重算外層 hash 也不能掩蓋 opening 損壞**。沒有原位覆寫舊 record。

## 主責接續／建議命令（均 UNRUN）

先核對實際 repo／full HEAD 與 Cloud runtime，再從下方唯一 javascript fenced block 擷取 suffix。追加前以 bytes 驗原完整 SHA 和149392-byte SHA；用程式組合 `oldBytes + UTF8(suffix)`，原子替換並驗 `newBytes.subarray(0, oldBytes.length).equals(oldBytes)`。不要手動重打原檔；此報告不會自動套用。

有限 filter 使用：

```sh
node --test --test-reporter=tap --test-name-pattern='<單一 filter>' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
```

每個市場逐一選下面一個具名案例 filter，不要在開發機跑全 suite／全新段 aggregate：

- `^ruling9 admission opening producer exact P first-full and retry TWSE `（再 TPEx）
- `^ruling9 admission opening writer immutable roundtrip and mismatched hash TWSE `（再 TPEx）
- 其餘以程式內完整新案例名稱各取一個 filter；damaged/selfhashed mode 也逐一選。
- `^root ruling8 same-day transfer forged price audit`、`^root ruling8 forged ordinary price audit`：原四產品 RED 必須轉 PASS，四負 consumer 都需原生到達。
- `^ruling8 listing persistence first full`、`^ruling8 listing persistence same-day retry`、`^ruling8 listing persistence retry authority .+ / prior proof `。
- S1 原有 free gates 由主責挑有限 filter；完整 S1/S2/IMAP aggregate 僅後續 jcv-ci-1 CI。

同 HEAD 正式 Pi review／真跨模型簽字／專用 CI 均另行，不能使用本 BUILD 代替。

## 可追加原碼（唯一 javascript fenced block；尚未寫入測試檔）

```javascript

// ruling9 admission opening BUILD suffix. All preceding 206101 bytes stay exact.
// This suite deliberately reuses the genuine admission/ingest and four saved
// consumers above. No runtime helper exports or public consumer args are added.
import { recordOfficialAdmission as r9RecordAdmission, readOfficialAdmission as r9ReadAdmission } from './raw-store.mjs';

test.before(async () => {
  const bytes = await readFile(fileURLToPath(import.meta.url));
  assert.equal(sha256(bytes.subarray(0, 206101)), '41bba96eecd85c6e89e8386926fb495baf1c28f32f69e225430b3c8b49c0a88a', 'ruling9 preserves the COMPLETE prior test file, not only the old 149392-byte prefix');
});

function r9ExpectedP(item) {
  // EXACT old admissionDigest input shape, including null B. JSON normalization
  // removes undefined as before; do not add actual earlier-full/calendar bytes.
  return JSON.parse(JSON.stringify({
    tradeDate: item.args.tradeDate, calendar: item.args.calendar,
    representativeCodes: item.args.representativeCodes, criticalCodes: item.args.criticalCodes,
    baseline: item.baseline, baselineLineageBinding: item.admitted.baselineLineageBinding ?? null,
    profiles: item.admitted.profiles, resolvedEvents: item.admitted.resolvedEvents,
    rawSha256: item.admitted.rawSha256, sample: item.admitted.sample,
    official: Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, [...item.admitted.official[market]].sort()])),
    sources: item.admitted.sourceReceipts.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt }))
  }));
}
async function r9GenuineRecord(root, item) {
  const contextRef = item.snapshot.officialContext.contextRef;
  const path = join(root, 'official-admissions', contextRef + '.json');
  const bytes = await readFile(path);
  assert.equal(sha256(bytes), contextRef);
  const record = JSON.parse(bytes);
  assert.equal(record.physicalRoot, root);
  assert.ok(record.admissionPreimage && typeof record.admissionPreimage === 'object', 'new genuine admission must persist its opening');
  assert.equal(canonicalJson(record.admissionPreimage), canonicalJson(r9ExpectedP(item)), 'producer persists EXACT old JSON-normalized digest preimage');
  assert.equal(sha256(canonicalJson(record.admissionPreimage)), record.admissionSha256);
  assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef })), canonicalJson(record), 'real reader positive before any malformed-ledger negative');
  return { contextRef, path, bytes, record };
}
async function r9Pass(root, item, snapshot = item.snapshot, pathName = 'r9-consumer.json') {
  return r8SavedPass(root, { ...item, snapshot }, pathName);
}
async function r9RejectAll(evidenceRoot, item, saved, snapshot) {
  await writeFile(saved.path, canonicalJson({ snapshot, options: saved.options }));
  // Attempt ALL four negative consumers even when the first assertion fails.
  // Do not accept generic rejection, setup failure, G-DATA-05 or HTTP sentinels.
  const failures = [];
  for (const [name, check] of [
    ['direct', () => assert.throws(() => validateMarket(snapshot, { ...saved.options, evidenceRoot }), gate03)],
    ['JSON loader', () => assert.rejects(loadConsumer(saved.path, evidenceRoot), gate03)],
    ['fresh OS Node', () => assertFreshReject(saved.path, evidenceRoot)],
    ['assemble', () => assert.throws(() => assemble({ ...item.input, market: snapshot, baseline: null,
      marketBaseline: saved.options.baseline, evidenceRoot }), gate03)]
  ]) {
    try { await check(); }
    catch (error) { failures.push({ consumer: name, name: error.name, message: error.message }); }
  }
  assert.deepEqual(failures, [], 'all four saved negatives must actually reach typed G-DATA-03; details=' + JSON.stringify(failures));
}
function r9Bind(snapshot, contextRef) {
  const changed = structuredClone(snapshot);
  changed.officialContext.contextRef = contextRef;
  changed.source.officialAdmission = contextRef;
  return changed;
}
async function r9NewRecord(root, original, mutate, { rehashAdmission = false } = {}) {
  const record = structuredClone(original.record);
  mutate(record);
  if (rehashAdmission) record.admissionSha256 = sha256(canonicalJson(record.admissionPreimage));
  const bytes = canonicalJson(record); const contextRef = sha256(bytes);
  assert.notEqual(contextRef, original.contextRef, 'negative/legacy fixture gets a NEW immutable file; never overwrite genuine admission');
  await writeFile(join(root, 'official-admissions', contextRef + '.json'), bytes, { flag: 'wx', mode: 0o600 });
  assert.deepEqual(await readFile(original.path), original.bytes, 'genuine record stays byte-identical');
  return { record, contextRef };
}
async function r9Ordinary(root, market) {
  const fixture = await r8Fixture(market);
  fixture.baseline = coreFixture('2026-10-08').market; // target already present
  const item = await r8Admit(root, fixture); const calls = [];
  const { snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token,
    fetchImpl: providerTransport(item.input, calls) });
  assert.ok(calls.length > 0, 'genuine direct ingest, not ledger-only fixture');
  assert.equal(snapshot.events.some(event => event.kind === 'price-exception'), false);
  assert.ok(snapshot.stocks.every(row => row.dailyChangePct === null || Math.abs(row.dailyChangePct) <= 10));
  item.snapshot = snapshot; item.saved = await r9Pass(root, item);
  return item;
}

for (const market of ['TWSE', 'TPEx']) {
  test('ruling9 admission opening producer exact P first-full and retry ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    await r9GenuineRecord(root, first);
    const retry = await r8Retry(root, first);
    const { record } = await r9GenuineRecord(root, retry);
    assert.deepEqual(retry.snapshot.events.filter(event => r8MigrationKinds.has(event.kind)), []);
    assert.deepEqual(retry.snapshot.universe.added, []);
    assert.deepEqual(retry.snapshot.universe.removed, []);
    assert.equal(record.admissionPreimage.resolvedEvents.filter(event => event.kind === 'price-exception' && event.code === retry.row.code).length, 1);
    assert.equal(canonicalJson(r8Proof(retry.snapshot, retry.row.code)), canonicalJson(record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === retry.row.code)));
    r8AssertRetryDigest(retry, first, root);
  }));

  test('ruling9 admission opening writer immutable roundtrip and mismatched hash ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    const original = await r9GenuineRecord(root, item);
    const args = { root, context: original.record.context, admissionSha256: original.record.admissionSha256,
      sources: item.admitted.sourceReceipts, admissionPreimage: structuredClone(original.record.admissionPreimage) };
    const inventory = await r1TrustInventory(root);
    assert.equal(await r9RecordAdmission(args), original.contextRef, 'writer same authentic P is the same immutable full-record hash');
    assert.deepEqual(await readFile(original.path), original.bytes);
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: original.contextRef })), canonicalJson(original.record));
    const bad = structuredClone(args.admissionPreimage); bad.tradeDate = '2026-10-13';
    assert.notEqual(sha256(canonicalJson(bad)), args.admissionSha256);
    await assert.rejects(r9RecordAdmission({ ...args, admissionPreimage: bad }), gate03);
    assert.deepEqual(await r1TrustInventory(root), inventory, 'mismatched opening creates/replaces no CAS/index/ledger file');
  }));

  test('ruling9 admission opening legacy ordinary no exception ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r9Ordinary(root, market);
    const original = await r9GenuineRecord(root, item);
    const legacy = await r9NewRecord(root, original, record => { delete record.admissionPreimage; });
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: legacy.contextRef })), canonicalJson(legacy.record));
    const snapshot = r9Bind(item.snapshot, legacy.contextRef);
    const inventory = await r1TrustInventory(root);
    await r9Pass(root, item, snapshot, 'r9-legacy-ordinary.json');
    assert.deepEqual(await r1TrustInventory(root), inventory, 'legacy ordinary validation must not silently add opening, rebuild or rewrite');
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  test('ruling9 admission opening legacy cannot grant price exception ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    const legacy = await r9NewRecord(root, original, record => { delete record.admissionPreimage; });
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: legacy.contextRef })), canonicalJson(legacy.record), 'reader supports legacy records, NOT new price authorization');
    const inventory = await r1TrustInventory(root);
    await r9RejectAll(root, item, saved, r9Bind(saved.snapshot, legacy.contextRef));
    assert.deepEqual(await r1TrustInventory(root), inventory, 'no automatic legacy repair on rejection');
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  for (const mode of ['admission hash', 'resolvedEvents same admission hash', 'binding same admission hash']) {
    test('ruling9 admission opening damaged opening ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
      const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
      const original = await r9GenuineRecord(root, item);
      const bad = await r9NewRecord(root, original, record => {
        if (mode === 'admission hash') record.admissionSha256 = record.admissionSha256 === '0'.repeat(64) ? '1'.repeat(64) : '0'.repeat(64);
        if (mode === 'resolvedEvents same admission hash') record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code).record.transitionSha256 = '0'.repeat(64);
        if (mode === 'binding same admission hash') record.admissionPreimage.tradeDate = '2026-10-13';
      });
      assert.notEqual(sha256(canonicalJson(bad.record.admissionPreimage)), bad.record.admissionSha256);
      assert.equal(r9ReadAdmission({ root, contextRef: bad.contextRef }), null, 'reader must enforce inner opening hash even with correct outer contextRef');
      const inventory = await r1TrustInventory(root);
      await r9RejectAll(root, item, saved, r9Bind(saved.snapshot, bad.contextRef));
      assert.deepEqual(await r1TrustInventory(root), inventory);
      assert.deepEqual(await readFile(original.path), original.bytes);
    }));
  }

  for (const mode of ['tradeDate', 'calendar', 'critical policy', 'source mapping']) {
    test('ruling9 admission opening selfhashed binding ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
      const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
      const original = await r9GenuineRecord(root, item);
      const bad = await r9NewRecord(root, original, record => {
        const p = record.admissionPreimage;
        if (mode === 'tradeDate') p.tradeDate = '2026-10-13';
        if (mode === 'calendar') p.calendar = { ...p.calendar, schema: 'synthetic-invalid-opening-calendar' };
        if (mode === 'critical policy') { assert.ok(p.criticalCodes.length > 1); p.criticalCodes = p.criticalCodes.slice(1); }
        if (mode === 'source mapping') p.rawSha256['universe-' + market] = '0'.repeat(64);
      }, { rehashAdmission: true });
      assert.equal(sha256(canonicalJson(bad.record.admissionPreimage)), bad.record.admissionSha256);
      // A structural reader roundtrip is deliberately NOT claimed as genuine
      // product authorization. The original true product positive ran above.
      assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: bad.contextRef })), canonicalJson(bad.record));
      await r9RejectAll(root, item, saved, r9Bind(saved.snapshot, bad.contextRef));
      assert.deepEqual(await readFile(original.path), original.bytes);
    }));
  }

  test('ruling9 admission opening duplicate sealed proof ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    const bad = await r9NewRecord(root, original, record => {
      const proof = record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code);
      assert.ok(proof); record.admissionPreimage.resolvedEvents.push(structuredClone(proof));
    }, { rehashAdmission: true });
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: bad.contextRef })), canonicalJson(bad.record));
    const snapshot = r9Bind(saved.snapshot, bad.contextRef);
    assert.equal(snapshot.events.filter(event => event.kind === 'price-exception' && event.code === item.row.code).length, 1, 'ONLY opening has duplicate proof');
    await r9RejectAll(root, item, saved, snapshot);
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  test('ruling9 admission opening native reconstruction after coherent hashes ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    assert.notEqual(r8Proof(saved.snapshot, item.row.code).record.transitionSha256, '0'.repeat(64));
    const bad = await r9NewRecord(root, original, record => {
      record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code).record.transitionSha256 = '0'.repeat(64);
    }, { rehashAdmission: true });
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: bad.contextRef })), canonicalJson(bad.record));
    const snapshot = r9Bind(saved.snapshot, bad.contextRef);
    r8Proof(snapshot, item.row.code).record.transitionSha256 = '0'.repeat(64);
    assert.equal(canonicalJson(r8Proof(snapshot, item.row.code)), canonicalJson(bad.record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code)), 'opening and snapshot agree, so rederive native proof from real current CAS');
    assert.equal(await verifyRawReceipt({ root, ...item.source }), true, 'native bytes are still genuine and unchanged');
    await r9RejectAll(root, item, saved, snapshot);
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  test('ruling9 admission opening replaced contextRef ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market); const saved = await r9Pass(root, first);
    const original = await r9GenuineRecord(root, first);
    const docs = structuredClone(first.docs);
    profileFor(docs, first.row).syntheticObservation = 'ruling9 independently genuine second opening';
    const second = await r8Complete(root, market, { ...first, docs });
    const secondRecord = await r9GenuineRecord(root, second);
    assert.notEqual(original.contextRef, secondRecord.contextRef);
    assert.notEqual(first.source.rawSha256, second.source.rawSha256);
    // The second reference is real, not all-zero or a self-written fake record.
    // Both full product positives precede replacing only the first reference.
    await r9Pass(root, first, first.snapshot, 'r9-first-again.json');
    await r9RejectAll(root, first, saved, r9Bind(saved.snapshot, secondRecord.contextRef));
    assert.deepEqual(await readFile(original.path), original.bytes);
    assert.deepEqual(await readFile(secondRecord.path), secondRecord.bytes);
  }));

  test('ruling9 admission opening copied root ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    const other = join(root, 'r9-copied-controller-root'); await mkdir(other);
    for (const dir of ['raw', 'indices', 'official-admissions']) await cp(join(root, dir), join(other, dir), { recursive: true });
    assert.equal(r9ReadAdmission({ root: other, contextRef: original.contextRef }), null, 'copied bytes cannot change physicalRoot authority');
    await r9RejectAll(other, item, saved, saved.snapshot);
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  test('ruling9 admission opening duplicate snapshot proof ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    const snapshot = structuredClone(saved.snapshot);
    snapshot.events.push(structuredClone(r8Proof(snapshot, item.row.code)));
    const inventory = await r1TrustInventory(root);
    await r9RejectAll(root, item, saved, snapshot);
    assert.deepEqual(await r1TrustInventory(root), inventory);
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));
}
```
