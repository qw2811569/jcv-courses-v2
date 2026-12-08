# IMAP page v3.1 本機交付

沿用 `feat/imap-charts-v3`／指定 worktree，基底 `a10220a`，實作 commit `a9cb455107c89cc5e8c1871af9466f31514ad5b4`。只推送 private 分支（push 前 GitHub hooks readback：0）；不開 PR、不部署。審查檔已 byte-identical 帶入：[review-import-receipt.json](review-import-receipt.json)，SHA256 `98f3d863f9d787de58881aeab43dd556958b35b423807f1fe40b5b9d6de388cb`。

## 六項修改

1. E1 先繪其餘方向、最後繪第一名整組（線、圓點與標籤）；重播後也保留該顺序，同值段維持深藍。
2. SVG 文字以 `font-size × hypot(getScreenCTM().c, getScreenCTM().d)` 計實際字級，按縮放補到至少 10.1px，並用 ResizeObserver 重驗已繪文字。F3 SSR 軸名／數字升為 17 單位，左／右留白 180／64；A3 同受字級 guard。
3. G2 刻線由 1 增為 2 SVG 單位（共用線寬換算後 3.6），三段改為 `#081F5C`／`#526DAF`／`#8B99B5`，全部文字至少 11.1px。
4. B1 移除重疊的旋轉縱軸標題；單位已在副標「縱軸估值空間（%）」呈現。
5. D1 改「{第一名}的 {分} 分來自 {N} 個得分項目」；有負分保留中性句。E1 改「{N} 個方向被估值扣分」。
6. A3 改「價格顯示到小數兩位；計分用完整數字。」

## 瀏覽器實測

full／early 兩份均 PASS；每個 `<text>` 逐一檢查，包含空白 text；A3 未採用估值的 fixture 無 SVG，該卡 text 數為 0。另驗 E1 第一名 path 在全部方向 path 之後、1280→375 不 reload 的字級補足、下拉／重播／reduced-motion／單卡故障／個股查詢及無外部請求。詳見兩份 `browser-receipt.json`。

| 寬度 | A3 | B1 | C1 | D1 | E1 | F3 | G2 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1280 | 17.5880 | 10.1000 | 10.1000 | 10.1000 | 20.5996 | 10.7463 | 11.1000 |
| 390 | 13.6882 | 10.1000 | 10.1000 | 10.1000 | 10.1000 | 10.8677 | 11.1000 |
| 375 | 13.1142 | 10.1000 | 10.1000 | 10.1000 | 10.1000 | 10.4125 | 11.1000 |

單位為實際 px，表內四捨五入；斷言用原始浮點數，全部 ≥10px，G2 全部 ≥11px。五種 synthetic 邊界（0 優先席／全負／估值 null／同分／前一行情日 early）各三寬度均 PASS。已直接檢視本輪 B1、C1、D1、E1、F3 手機及 G2 手機／桌機單圖，標籤及第一名重疊段可讀。

## 本機產物與資料界線

只重播既有已接受的 2026-10-08(Thu) 資料與 archived raw，不取得新行情，也不增加行情雙證主張。native packet 除 releaseId 外一致、stocks bytes 完全一致，外部行情請求 0；G-DET／G-REND-01～04／G-PUB PASS。native early baseline 是同日 full；前一日 2026-10-07(Wed) 僅用明確 synthetic fixture 驗標示／查詢，不假造前日原始資料。

- [full/index.html](full/index.html)／[early/index.html](early/index.html)：各 189,139 bytes，manifest/readback hashes 逐檔核對。
- `full/preview-{1280,390,375}.png`／early 同名：6 張全頁；A3 與六圖各三寬度各兩版：42 張單圖，覆蓋指定目錄。
- [standalone.html](standalone.html)：659,217 bytes，SHA256 `4ce03094ad05a8cb6f7ad0f31df97807ab7f531f7bd0fda030d966922f73fe57`；file:// 私人離線預覽，字型／固定 normal status 內嵌，六圖 PASS，七種 public 檔案 canary 全拒絕。保留原查詢 client，單檔個股查詢仍需要 matching release 的 stocks.json。

## 候選 program bundle（未送出）

上一輪原始模板已清除，改由已驗收 v3 candidate 重建：先驗 tar `956a5f3c336932d9196a132eeb355b984a0c093eb2307bd2e0289333a7ffeb18`、manifest `c9aba62793a96d4e5aed1c82eacb5bd92d24667fcef3ba81f855575eaa130e9e` 和逐檔 bytes。builder 僅允許既有原模板／上一版已接受模板兩組固定 identity，沒有安裝依賴。新包包含本輪 byte-identical 審查檔。

- 保留 `/home/chenkuichen/.local/share/jcv-imap-page-v31-candidate-20261010/code.tar`，19,742,720 bytes。
- tar SHA256 `771b2c47960f24f4656f22bea363fb8a5223b1dc61007313b986c0e4fe2f183f`。
- manifest SHA256 `fe8a2684448f190e291e4e2e11acbd6397b5ef835842e99f864bd4b313d30be5`，副本 [bundle-manifest.json](bundle-manifest.json)。
- 實際 tar receive／manifest gate PASS：1346 檔、110 relative imports，renderer／引擎／字型／license／timer bytes 精確相等；未送出／未呼叫部署 action。

## 測試與限制

- 完整 IMAP（含 archive）489/489；獨立 v3 8/8（已含在 489）；遊戲 64/64；UI 13/13；frozen 105 檔 PASS；隔離 build PASS。
- deploy scope 17/17；forced command 7/7 拒絕；standalone／實際 tar gate PASS。數字見 [tests-v31-receipt.json](tests-v31-receipt.json)。
- 額外執行課程 `check:all`：原始結果 49 項，29 PASS／20 FAIL。18 項與 repo 已記錄舊教材／receipt／缺 pypdf 問題對應（`migration/claude-p4-result.md` §4）；另 2 項是 build 自動改寫 `source-manifest.json` 導致 staged-blob／wiring 連動紅燈。已逐 byte 還原該檔，兩個 gate 各別重跑 PASS（156 資產及 15 mutations）；沒有宣稱完整 check:all 綠。完整私有錯誤輸出留 `.tmp/v31-check-all.log`，提交摘要 [check-all-v31-receipt.json](check-all-v31-receipt.json) 及 [check-all-restoration-receipt.json](check-all-restoration-receipt.json)。
- 環境：shared context revision 5 check PASS；fresh native metadata 已確認開發 VM／project。codebase graph 尚未涵蓋這批 IMAP，coverage 為 missing/excluded；依來源檔補查，未主張圖譜完整。
- 開工 `df -h /`：`/dev/root 242G 217G 25G 90% /`；完成打包／清理：`/dev/root 242G 218G 25G 91% /`。全程未低於 20G；快照有同主機併行活動，不歸因為本輪專屬磁碟用量。
- 僅刪本輪 `.tmp/v31-template`／`.tmp/v31-release-bundle`；保留指定 worktree、既有原始資料、新 replay root `/tmp/jcv-imap-v2-release-v31-20261010` 和兩版 candidate。無旁支教材／研究資料／環境變更。

交付界線：本輪是可供 Claude 複審的本機預覽及未送出候選 bundle；正式頁面驗收不在此範圍。
