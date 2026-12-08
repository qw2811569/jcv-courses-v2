# IMAP v3.2 R2 anchor evidence 最終限定 delta 靜態複核（Pi）

## 結論

**PASS；本次限定 delta 未結事項 0。** 最終 source 將 anchor evidence 的 `expectedUrl`／`actualUrl` 改為 `expectedPath`／`actualPath`（pathname＋hash），但成功門檻仍比較完整 URL；未發現因此放寬斷言或引入確定 bug。

這是 evidence 穩定化的靜態結論，不是完整矩陣、產品修復、native auth、候選部署或正式環境驗收。Pi 與 Codex 同模型，**不是獨立跨模型簽字**。

## 來源與方法

依授權全文讀取兩個來源，只新增本文；未改 code、未執行 shell／測試、未查外部或 live metadata。SHA256 均取自 task_read 回傳，未自行重算。

| 本輪實際讀取來源 | sourceSha256 |
| --- | --- |
| `scripts/imap/e2e/v32-checks.mjs` | `9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87` |
| `docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-anchor-native-terminal.md` | `e579a625112287337a08c97663820dd28ca4ba544273bcb35eb49ffb83d6177f` |

前報告記載的舊 `v32-checks.mjs` SHA 為 `94a014cd635bb8cc0433b61dc9ba230364b49cfb2e0f9fae005f0a89b64a1b57`。舊 source 本輪未取得，故以先前報告界定已結 A1／A2／native 與本輪 delta，不聲稱做過兩份 source 的逐位元 diff，也不將前報告內其他來源 SHA 當成本輪親讀證據。

## 最終 source 核對

| 項目 | 靜態結果 |
| --- | --- |
| Evidence 穩定化 | `expectedPath: anchorUrl.pathname + anchorUrl.hash`；`actualPath` 取當下 `page.url()` 的 pathname＋hash。兩欄不再包含本機 loopback port，也不包含 origin／query；這僅改記錄口徑，不是導航判定口徑。 |
| 精確導航 | entry 仍先 `goto('about:blank')` 再 `goto(anchorUrl.href)`；reload 仍 `page.reload()`。兩階段皆 `waitForURL(anchorUrl.href, {timeout:3000})`，未改成 pathname-only。 |
| 成功條件 | 明確為 `page.url() === anchorUrl.href && evidence.detailOpen !== null && evidence.expandedVisible`。因此即使 pathname＋hash 相同，origin／port／query 不符也不能 PASS。 |
| 展開及可見 | 仍等 `.expanded` 的 `state:'visible'`，並驗 details 的 `open` attribute 存在及 expanded 可見；未增加手動展開、retry 或放寬條件。 |
| 分階段結果 | 仍分別產生 `details.direct-anchor-entry`／`details.direct-anchor-reload`，保留 stage；entry 的 false 不會在此檔被 reload 的 true 改寫。runner 彙總行為沿用前報告，未在本輪重新讀取。 |
| 錯誤 fail-closed | 階段內 catch 仍回 `pass:false` 並取 stage evidence／截短 error；若診斷取值也失敗，外層 attempt 仍記該 ID 的 false 與 generic error，沒有轉成成功。 |

`waitForURL` 的 3000 ms 在本輪 source 明確可見；visible 等待仍未指定 timeout，沿用 runner default。前報告記載 default visible 3000 ms、navigation 15000 ms；本輪未讀 runner，僅確認此檔沒有新增 timeout 覆寫，不重新認證外部預設值。這些仍是各操作門檻，不是整階段總耗時上限。

`href`、`hash`、`readyState`、`detailCount`、`detailOpen`、`expandedVisible` 與錯誤診斷仍保留。完整 URL 不再寫入這兩個 evidence 欄位，故 pathname＋hash 相同的 origin／query mismatch 不能只靠這兩欄辨識；但完整 URL gate 仍會 FAIL，這是此次刻意縮減診斷欄位的取捨，非新增通過缺口。

## 範圍外／尚缺證據

- 前報告已結清 A1／A2，native delta 未結 0；本輪不重簽 native source、IAM／OAuth、SSH、shared checker、adapter 或部署。
- 主責提供「完整 matrix 第一輪 30/540 均 0 FAIL」；本輪未讀取結果檔，僅列為主責回報，**全部兩輪仍 pending**。
- 欄位去除 random port 的效果可由 source 確認；整體兩輪 fingerprint 是否一致仍需實跑，不能由這兩欄的穩定性推定全部 evidence 穩定。
- direct-anchor 仍只取第一個 href，且以當下 `page.url()` 建立基底；未擴大至所有 anchor、點擊流程或入口 redirect 的重新認證。
- 缺最終 source 對應的完整兩輪 results／coverage／fingerprint，以及 authenticated staging／候選 bytes 證據。以上 pending 不是本次新增確定 bug，也不授完整驗收 PASS。

## 建議主責驗收（Pi 未執行）

以下命令沿用前報告的 runner 用法；本輪未重新讀取 `run.mjs`。若相同 source 的完整矩陣已在跑，保留並完成現有兩輪，不重複啟動。

```sh
# 完整 local 兩輪
node scripts/imap/e2e/run.mjs --repeat 2 --out .tmp/imap-v32-r2-anchor-final-local

# 若需針對 anchor 原問題追加診斷
node scripts/imap/e2e/run.mjs --fixtures signed-top --browsers firefox --widths 320,375,390,414,768,1024,1280,1440,1920 --repeat 2 --out .tmp/imap-v32-r2-anchor-final-firefox
```

核對 source inventory 對應本文最終 SHA、entry／reload 均有 coverage、每輪 0 FAIL、兩輪 fingerprint 相同，且成功 evidence 使用 `expectedPath`／`actualPath`。失敗保留 stage evidence／log／截圖，不降門檻。authenticated staging 僅於主責依既有授權流程核對候選部署及 bytes 後續跑；本文不作部署批准，也不要求為此次 evidence delta 重新進行 native auth。
