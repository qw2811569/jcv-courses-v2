# 原生receipt共用helper與mutation測試

新增檔案（沒有改三個既有gate或manifest）：

- `docs/self-media/lecture/新手投資講座/lib/native-receipt-evidence.mjs`
- `docs/self-media/lecture/新手投資講座/check-native-receipt-evidence.mjs`

## API

`verifyNativeReceiptEvidence({manifest, source, receipt, rawByLane})` 是純驗證器；source/raw用Buffer。錯誤throw `Native receipt evidence: ...`。receipt依manifest的version_id精確唯一挑append條目，驗Artifact ID、version label/id、source hash/bytes、manifest已釘各source hash/bytes、核心相等記錄、wrapper長度與總長、raw hash/bytes及source恰好出現一次。

結果包含`content_equal`、`source_sha256`、`version_id`與每lane的`executed/retained/reverified`、真實驗過raw的prefix/suffix hash。B僅hash者reverified=false；C/D未執行者executed=false；viewer_interactions_verified固定false（本驗證器沒有瀏覽器操作證據）。`all_recorded_body_reads_reverified`在當前A raw+B hash下為false。

`readNativeReceiptEvidence({courseRoot, manifest, source?})` 是檔案介面，優先讀manifest `private_artifact.native_receipt`；不讓archive R57蓋過現行精確路徑。若宣稱保留raw卻無檔會fail，不自動退回舊收據。R61 A路原件為receipt同目錄`readback.html`；後續可在lane加入`file`或`path`。

## 已執行驗證

`node .../check-native-receipt-evidence.mjs`：**14 fixture checks PASS，其中13個mutation拒絕案例**。

1. 正常兩路記錄／一路raw：A重驗、B不重驗、C/D未執行。
2. raw中段篡改失敗。
3. raw少一byte失敗。
4. 錯version_id失敗。
5. 錯Artifact ID失敗。
6. 錯manifest來源hash失敗。
7. 錯實際source失敗。
8. R57舊receipt不能代替當前版。
9. 同version_id重複receipt失敗。
10. raw夾兩份完整source，即使重算raw hash與長度pins也失敗。
11. wrapper位移改但總長不變仍失敗。
12. 宣稱保留raw却沒提供，不能靠布林通過。
13. 所有lane只留hash，不能聲稱獨立raw驗證完成。
14. 給未執行lane補raw失敗，不能假裝做過。

輸出在 `native-helper-check.json`。

## 目前真實來源驗證結果

本次fixture通過後，接現行來源回報 **FAIL：receipt source SHA mismatch**。讀取時manifest仍V68、receipt source `1ad5f10...`，本機來源已前進到 `8b3cb382...`。這是當下內容漂移，驗證器正確拒絕；沒有拿舊版或抄本機hash把它變綠。待主責完成新版原生發布並同步manifest後再跑。

需要只跑fixtures時可加`--fixtures-only`；此模式current_evidence明确NOT_RUN，不可用來聲稱現行發布同步。預設包含真實驗證，失敗exit1。

此helper不以檔案複製/四份同hash來冒稱四路，不驗證server身份或跨帳號互動，不把B歷史hash敘述當成這次raw逐檔比對。原先gate如何分開「內容同步」與「未做no-path/跨帳號」仍由主責整合。

## Loader覆蓋補強

root指出頂層receipt loader未選到readback，已修正：pure與filesystem loader共用`selectCurrentVersion`，頂層與append都按同一套精確唯一版本邏輯。新增兩組temp-directory filesystem測試，真正寫入小型fixture原件及raw，不改現行文件；兩種格式都驗證顯式current receipt優先、raw檔被篡改會失敗、current receipt刪除後不會讀舊archive冒充。測試建立的temp目錄以finally清理。

現在16個具名checks PASS（原13個mutation不變，另兩個filesystem組各含raw篡改與缺current檔的拒絕操作）。`native-helper-fixtures.json`記錄current evidence NOT_RUN；預設`native-helper-check.json`仍檢查實際manifest，未同步前會如實FAIL。未採用root正在發布的新收據作假manifest改寫。

## V69現行原件完成後覆核

Claude更新manifest與R62原件後，重新執行預設完整檢查，現行結果已 **PASS**：Version69 `1789833456-33b1`，source `8b3cb38231824de01ef585f985f2527ac569b83cd1c02e13f692317218b20ae7`。16 fixture checks仍PASS。A executed/retained/reverified=true；B executed=true、retained/reverified=false；C/D三者false。結果覆寫至 `native-helper-check.json`，沒有把先前漂移失敗隱藏成一直成功，本節記錄完成發布後的新驗證。
