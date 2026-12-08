# IMAP v3.2 每項修正與驗證對照

日期：2026-10-10(Sat)。本檔記錄實作／斷言對照；完整本機與 HTTPS staging 矩陣的結果另由最終驗收收據簽認，尚未完成前不得引用為整體 PASS。

唯一規格 SHA256：`53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc`。規格、Claude／Pi R1 與 staging 工具初始 byte-identical 匯入證據見 [import receipt](evidence/2026-10-10-v32/import-receipt.json)。研究判斷、規則與 headline 未修改。

| 編號 | 修正 → 驗證斷言 |
| --- | --- |
| C-01 | 數值型別先驗與報酬兩位小數；query.numeric-format / query.numeric-string-two-decimals |
| C-02 | G2 移除重複中央第二行並分開圈外標籤；G2.text-overlap / charts.numeric-label-glyph-collision |
| C-03 | G2 最大寬 360px 並置中；recorded G2.max-width-360 |
| C-04 | E1 viewBox 比例及桌機最大高 420px；recorded E1.max-height-420 |
| C-05 | D1 加同刻度總分柱；D1.total-column |
| C-06 | F3 使用 Claude 定稿市場＋產業標題；page-v3.test: finalized public copy / F3.group-annotation |
| C-07 | 移除逐卡來源，集中頁尾定稿文字；page-v3.test: finalized public copy |
| C-08 | 刪除舊版右欄圖例；page-v3.test: finalized public copy |
| C-09 | KPI 按定稿文字呈現；page-v3.test: finalized public copy / copy.prior-date-kpi |
| C-10 | E1 原生選單、線觸控範圍與完整 readout；parallel.line-keyboard / parallel.group-selection |
| C-11 | B1/C1/D1 可點擊與鍵盤讀值；B1.readout-keyboard / C1.readout-keyboard / D1.readout-keyboard |
| C-12 | A3 全尺寸保留定稿兩行及列距說明；page-v3.test: finalized public copy |
| C-13 | B1 號碼對應完整名稱圖例，同座標保留全部成員；B1.numbered-key-association / B1.text-overlap |
| P-01 | A3 定稿兩行說明；page-v3.test: finalized public copy |
| P-02 | B1/C1/D1 點選／Enter readout；B1.readout-keyboard / C1.readout-keyboard / D1.readout-keyboard |
| P-03 | E1 線、六點、名稱整組強調，重播保留選取；parallel.group-selection / parallel.replay-selection |
| P-04 | 真同分共同第一；C1 穩定排序並納第八名同分至最多十名；E1.first-accessible-name / data.packet-charts |
| P-05 | C1 正分實點、零標記、負分空心向下；C1.signed-glyphs |
| P-06 | D1 軸範圍包含完整累計最小最大值；D1.total-column |
| P-07 | 七圖讀屏文字表與 F3 備援說明；charts.text-tables / charts.noscript |
| P-08 | beforeprint 先繪製全部圖；charts.beforeprint-unscrolled |
| P-09 | 七圖原生重播按鈕與 Enter/Space；charts.replay-buttons-keyboard / A3.replay-effect |
| P-10 | F3 SSR inline font-size 改用實際 style 與 CTM 放大；F3.font-min-10px |
| P-11 | 所有 inline JSON 同一安全序列化，DATE_LABEL 驗日期再序列化；page-v3.test 安全序列化與 invalid date |
| P-12 | 中文估值口徑，公式／精確門檻與 R011 預設收合；copy.technical-rule-hidden / copy.empty-states-and-public-method |
| P-13 | 實際文字框避碰、hero 長名換行；B1.text-overlap / C1.text-overlap / E1.text-overlap / layout.after-interaction |
| P-14 | 少群註全部N群、零群可見說明與文字表；F3.group-annotation / copy.empty-states-and-public-method |
| P-15 | synthetic 經完整 frozen 重算鏈，一致性 gate 與破壞 fixture 分離；tool.test consistency / tool.test: synthetic fixtures recompute |
| P-16 | 每卡、API 與 E1 binding 隔離容錯，A3 SSR fallback；charts.fault.* / charts.isolated-failure / page-v3.test |
| X-01 | 桌機／手機查看明細與直接 hash 進站均展開正確可見副本；details.anchor / details.direct-anchor-entry / details.direct-anchor-reload |
| X-02 | 重播保留 E1 選單、readout、整組強調；parallel.replay-selection / parallel.group-selection |
| X-03 | F3 computed font-size × CTM 至少10px；F3.font-min-10px |
| X-04 | earlyMismatch 定稿狀態，earlyConfirmed 已核對；status.early-mismatch |
| X-05 | 空字串／布林／非有限數值拒絕該格並明示警示，合法小數字串兩位小數；query.guard.* / query.invalid-cell.* |
| X-06 | E1 軸名／刻度與選取名稱分開；E1.text-overlap / E1.selected-text-overlap |
| X-07 | B1 同座標合併、穩定編號與完整成員圖例；B1.numbered-key-association / B1.grouped-point-copy |
| X-08 | SVG 保持圖像角色，七圖重播用原生 button；charts.replay-buttons-keyboard |

模板骨架保留；B1 同座標合併且保留完整成員，完整重新計算的 fixtures 與故意損壞 gate 測試分開。WebKit 為 Linux Playwright，不宣稱本人 Safari 實機。Pi 使用與 Codex 相同模型，其靜態複核不作獨立跨模型簽字；Claude Code 提供真正跨模型視覺／文案複審。
