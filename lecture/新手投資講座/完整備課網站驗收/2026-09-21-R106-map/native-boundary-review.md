# R106-map boundary review

核對日期：2026-09-21（Asia/Taipei）

範圍：`docs/self-media/lecture/新手投資講座`。本次只讀比較與收據核對；沒有執行 VM、publish、verify-live、register，也沒有修改原始教材或部署檔。

## 結論

R106 的 `分享教材/market-observer.html` 相對 `before-market-observer.html` 有三個內容差異區域：

1. header 導覽新增 `#nanya-annual-comparison` 的「南亞轉型與獲利情境」連結。
2. 新增 `section#nanya-annual-comparison`，包含摩根大通／未具名法人年度 EPS、目標價與三個追蹤卡。
3. 既有「塑化｜南亞 1303」coverage 卡的句子更新：由「接著要核對支撐350元的獲利、倍數與達價期限，才判斷能否列入正式名單」改為「摩根大通年度EPS已補到；永豐EPS兩者定價仍待補」，並加入新節連結。這是 R106 額外的既有卡文字修訂，不能簡化成只有 nav + 新 section。

評分與模型資料未變：兩份 HTML 的 `observer-data` JSON 內容 SHA-256 都是 `e5a4eb3b5584938487d7c5d36590331c758400099cf5b7c8259995ec519e6c1d`（1,865,892 bytes）；20 個既有 score total 序列相同：`76,66,57,54,54,47,44,44,42,42,38,30,27,24,24,24,14,10,10,10`。目前教材 SHA-256 是 `e0afe7ac531a0082dabcc3543ce4904f2bc384b3ee876441cd89ddfdbe4286fa`；R106 `local-boundary.json` 的 HTML SHA 與之相符。

## R88 teaching freeze

`完整備課網站驗收/2026-09-20-R88/teaching-freeze.json` 的三個檔案均逐一重算相符：

| 檔案 | SHA-256 | 結果 |
|---|---|---|
| `課堂主稿.json` | `7e3e699249590633c865fd4237db11e3e5f08508c5ededb5f12768d535998f59` | PASS |
| `奎叔完整備課-2026-09-15.html` | `751173779e3ad3425268e58f394e505bd190a7ccc2bbb36ef7476b4820bc6e7c` | PASS |
| `分享教材/classroom.html` | `df0ab5d9206fbf72714e1edd407633a5e7627cead668bae514f7eecd6664739a` | PASS |

## R106 相對 R104 的部署接線

五支流程的差異符合逐輪沿用模式：

- `stage-r106-map-vm.sh`：只改 R106 名稱與 `/tmp/course-r106-map-hub-public-stage`；payload 仍只含 `materials/market-observer.html`。
- `publish-r106-map-vm.sh`：只改 R106 名稱、stage 路徑、release metadata 與 next symlink；baseline 明確要求 `1474152b78478229abec78cebce329c2060b67555d4a0da11b479b0587c3bc90`。
- `replay-remote.sh`：同一 baseline 與 R106 stage/replay 路徑，保留腐敗 replay copy 負測試與 current unchanged 檢查。
- `verify-live.py`：`old` 正確指向 `2026-09-21-R104-map`，部署 revision 標為 R106-map，仍驗 7 條 live HTTP + 5 條 service HTTP、單一 changed asset 與 R88 freeze。
- `register-single-asset.py`：只把 deployment/asset/release note 索引更新為 R106-map，仍要求 content release `R88`、Version 94、12 路回讀與單一 `market_observer` 變更。

已有的 `replay.log` 顯示 R106 replay 曾通過，baseline 為上述 SHA，且 `corrupt_copy_rejected=true`、`current_unchanged=true`。這只證明 replay copy 與靜態流程，不證明 R106 已 publish 或 live 回讀。

## 缺口／錯誤

R106 目錄目前只有 source snapshot、腳本、`local-boundary.json` 與 `replay.log`；找不到 `replay-approved-manifest.sha256`、`remote-publish.json`、`live-http-r88-reread.json`、`service-http-r88-reread.json` 或 live gzip 收據。因此：

- `publish-r106-map-vm.sh` 在沒有 replay 核准 manifest 時會 fail closed，不能宣稱 publish 已完成。
- `verify-live.py` 依賴尚未存在的 `remote-publish.json`，目前不能宣稱 R106 live verify 已完成。
- `register-single-asset.py` 依賴上述 publish/live/boundary 收據，目前不能宣稱 register 已完成。

沒有發現 baseline、R104 old 目錄、R88 三檔 freeze 或評分資料接線錯誤；主要 boundary finding 是既有南亞 coverage 卡另有一句文字修訂，以及 R106 尚缺 publish/live/register 收據。
