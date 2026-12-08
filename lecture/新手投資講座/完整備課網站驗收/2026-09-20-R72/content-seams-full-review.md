# R72 content seams 完整差異報告

檢查時間：2026-09-20
檢查範圍：`check-content-seams.mjs` 全檔、`課堂主稿.json`、生成 `分享教材/classroom.html`、私人頁與 after-class。

## 當前 gate 停點

目前 gate 通過歷史 target、TSMC recurring EPS、智邦季度結構、光聖 selector／供給約束、coach 互動與來源 seam；停在 line 124：

`AssertionError: classroom PS bridge missing`

這不是 selector 過寬。`classroom.html` 實際沒有 `ps-multiple-bridge` class，且現行投影的 PS 兩張 slide 也沒有完整數字橋接句：

`25倍 PE × 20.73% 歸母淨利率 ≈ 5.18倍 PS`

生成 deck 只有概念句「PS 和 PE 常常是同一組獲利假設換個寫法。兩把尺得到同樣答案，不代表互相驗證。」因此 gate 要求的「可投影核對數字＋同一組假設＋不是第二份證據」目前是實際教學缺頁，不宜只改 selector。

## 對照證據

- `課堂主稿.json` 的 `val-ps.html` 與 `stageHtml/publicStageHtml` 有 5.18、25 倍、20.73% 和同一組假設的完整說明。
- `分享教材/after-class.html` 有完整課後 PS 算式。
- `分享教材/classroom.html` 搜尋 `ps-multiple-bridge` 為 0；生成投影的 PS slides 只有概念及 1,372.32／−3.02% 等內容，沒有上述數字橋接句。
- 因此缺口在 master-to-deck projection consumer／renderer 接線，與 R72 33 檔重估資料無關。

## 其他 gate assertion 逐項狀態

已確認或前一停點已確認：

- 歷史 64.21% 目標有「舊」與不作本輪基準標示。
- TSMC 一次性 Vanguard 收益未被重複計入，27.74%／3040.11 已排除，+16.73% 保留。
- 智邦模型含 2026Q3、Q4、2027Q1、Q2 四季，沒有「尚未拆成 Q1／Q2」殘句。
- sectors overview 提到光聖不會被 h1-h3 issuer selector 計入；實際 issuer slide 只有一張。
- 移除／複製 issuer、移除原料「沒到／分配不到」、移除「缺是阻力不是助力」的隔離 mutation 均會被拒絕。
- sectors.coach 已有可執行的問學員提示，speaker script 仍到達私人頁。
- observer 公共說明已改為「可計算的估值空間」。

尚待 PS bridge 補上後才能讓 gate 繼續驗證：

- classroom 生成 bridge node/class 與三句必要文案。
- 後續 receipt／manifest 發布標籤是否完全一致，需在 sourcefreeze 的 R72 receipt 更新後再跑全 gate。

## 最小修法建議

由 root 在主稿或 renderer 接線一處補一個投影可見的 bridge node，保留 class `ps-multiple-bridge`，並讓同一個 node 的文字同時包含：

1. `25倍 PE × 20.73% 歸母淨利率 ≈ 5.18倍 PS`
2. `同一組獲利假設`
3. `不是第二份證據`

之後重建 classroom，再跑原 gate。不要把 assertion 改成只找寬泛的「PS」或只保留概念句，否則會失去對數字口徑的驗收。

本輪未修改主稿、renderer、生成頁或 gate。
