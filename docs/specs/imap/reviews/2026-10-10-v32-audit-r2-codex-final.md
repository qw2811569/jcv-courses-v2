# IMAP v3.2 第 2 輪 Codex 功能驗收

驗收：2026-10-10(Sat) 20:27:12 UTC。唯一原工單與 fixlist SHA `53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc`。範圍為本機及 jcv-staging；正式未操作。

## 結論

本機與 HTTPS 測試機完整矩陣各兩輪 0 FAIL、各自完整 results.json bytes 指紋相同；實際 full／早版各兩輪亦通過。候選部署、工具／程式／payload 回滾、byte-identical fixtures 重裝、HTTP bytes、故障注入、回歸全部通過。原產品 finding 已結；N63證據缺口的揭露與post-check另见最終交付及sidecar。

## 矩陣

| 範圍 | 每輪資料情境組合 | 每輪總 cases | 每輪 checks | FAIL／輪數 | 兩輪總秒數 | results 指紋 |
| --- | --- | --- | --- | --- | --- | --- |
| 本機完整 | 540 | 543 | 58797 / 58797 | 0 / 2 | 10960 | `cf2d4d22f17c0c6d3cccc3b29df1caacf0ebfb8289ca469d1f6146e11caa5895` |
| HTTPS 完整 fixtures | 540 | 543 | 58797 / 58797 | 0 / 2 | 12482 | `985fc5e96526daba58a2d3e53a7aeaf03f9d64a292c8ecc39276522e38db9b31` |
| HTTPS 實際早版 | 30 | 30 | 3078 / 3078 | 0 / 2 | 458 | `16548aecc939fb045423e0774648d8a88c496177dc0b6bfec6d4e0f7684514c2` |
| HTTPS 實際 full | 30 | 30 | 3078 / 3078 | 0 / 2 | 511 | `ca3f877cd648c7873493f10ada8b1527bcd04a78b486bf021377c34ef8717ed0` |

18 fixtures × 3 引擎 ×（9 寬度＋390 reduced-motion）＝540 組／輪；本機另外包含每引擎 LOCAL_FAULT_PROBE。WebKit 是 Linux Playwright，未宣稱 Safari 實機。reduced-motion 是規格的 390px 子集，未宣稱每寬度都跑 reduce。

資源 admission／policy／完整年份與 UTC 星期／batch task 覆蓋／來源 SHA 另由 resource-audit 原件驗過。單一引擎，單引擎最多四頁；實際 capacity tiers 見各 audit。policy samples 不代表 OS 資源預留，外層 deadline 不保證全部 Promise 取消或程序硬退出。

## 候選與測試機

bundle tar SHA256：`fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`。
manifest SHA256：`3083a57ff338757f6c67f5da9831286c9980274366914428e01d9460c371be7f`。
fixtures tar SHA256：`37caf65aeb382808893f5b838b5c7bde444650287ea641d10a816e6c8834d1eb`。
full `20261009-1808-68032391`；新早版 `20261008-1520-123da95d`。

2026-10-08(Thu) frozen raw/cache 重播；FinMind 0、network fallback false。timer disabled/inactive，P2 PID／restart／unit SHA／health 前後相同、HTTP 200。歷史早版 bytes 保留，最終 program/current 指向候選 full。native metadata 僅驗指定 staging 身分及 sudo operator，不宣稱本輪重驗 GCP IAM Owner／OAuth。

## 全部指定回歸

| 套件 | 結果 | 秒數 | 原始 log SHA256 |
| --- | --- | --- | --- |
| imap-charts-tools | exit 0，tests 535／FAIL 0 | 164.55 | `9b074a8a3a4b0ffb0228bd9ecb07dac3d8c6b3be703bb879af6f41c00a241870` |
| npm-test | exit 0，tests 64／FAIL 0 | 15.41 | `146c95e0279fa3f9ef4adf6090d4d4090e586138a479d6a86f8580fc7a042c07` |
| deploy-scope | exit 0，tests 見原始 log／FAIL 0 | 0.1 | `163c923567e8e722b029dd76b77ba231a080456574f0151f1de8d0a35640da13` |
| staging-tools | exit 0，tests 13／FAIL 0 | 0.65 | `bb5f0f48c13444deb5a45ab37ed5cf903f983908354cb3112d1705002ac305b0` |
| native-identity | exit 0，tests 3／FAIL 0 | 0.08 | `f29d282465e9d8652f24edd05ea3f9c9f92979b542217aa94cc6a5551c769dcb` |
| current-cache | exit 0，tests 10／FAIL 0 | 0.31 | `775ca5e73e8f33ae5a17d6b53580685199cf81b2a5017b6e81e88924cf2c8966` |

npm test 內的 games 與 frozen 檢查數以原始 log 的各段輸出為準；deploy scope 強制拒絕 case 另列原始輸出。此範圍是原工單要求的圖表／IMAP／tools／npm／frozen／deploy scope／staging tools／native identity，不宣稱 repo 全部 check:all。

## 中斷前後及新增 finding

| 項目 | 中斷時 | 本輪終局 |
| --- | --- | --- |
| C/P/X 原清單 | 實作完成、矩陣待驗 | 全情境本機＋HTTPS 兩輪通過 |
| Claude N/N2 視覺 | 已結；來源 SHA 留存 | renderer 與其簽署 bytes 相同 |
| Pi keyboard/details/anchor | 靜態已結、small7 中斷 | 完整矩陣及 keyboard coverage 通過 |
| staging tool/native | 靜態已結、部署待驗 | apply→rollback→reapply、程式／payload rollback、full／early／HTTP 通過 |
| N-36～38 scheduler/details | 資源控制與小矩陣待驗 | S-01 靜態結清＋本輪完整矩陣 |
| N-39 多 page FAIL | 舊失敗原件保存 | 不推斷唯一根因；新增資源准入後完整兩輪通過 |
| N-40 RAM admission | 新增待複核 | Pi terminal＋完整 resource receipt audit 通過 |
| N-41 OOM／deadline | native global OOM、握手中斷 | 等待資源與 bounded case 補修；43 tools guards＋完整矩陣通過 |
| N-42／Pi R-01 receipt | policy／browser／probe samples 缺口 | STATIC PASS terminal＋native audit 結清 |

N52～56：geometry、keyboard與fault probe共用自然IO DOM readiness；replay與near-point成功／失敗finally有界清理及雙錯診斷、README契約一致、default original timer正向guard皆由最新Claude獨立及Pi static terminal結清，再由full/native矩陣驗證。

已列入封存清單的舊逾時、FAIL、OOM、不完整受控中止產物有保留；N63有舊context log與兩份不採認resume3 JSON遺失，不能宣稱所有舊原件完整；未把同時記憶體不足推斷為所有失敗的唯一根因，未放寬操作 timeout／斷言，未以縮小矩陣代替完整驗收。

N43～51：舊原生RAF等待FAIL、Date-only／raster-cap隔離FAIL與不完整受控停止均有保留。互動測試使用原始timer tasks與兩次layout/hit/viewport穩定檢查，不當作paint；capture才用原始RAF與20秒總期限。近點以packet完整值及本次trusted寫入核對，null-value實際pair覆蓋見results。F3重播按其class/style寫入契約驗證，不要求它換DOM。Claude/Pi最新layout terminal及其receipt完整source SHA，43工具guards與後續完整本機/HTTPS矩陣共同結清新項目。

Pi 與 Codex 同模型，其 STATIC PASS 不當獨立跨模型簽字；Claude Code 的三引擎視覺第2輪及 N2 複審是獨立跨模型來源。詳見既有 Claude／Pi terminal 報告與 source SHA；本報提供原先欠缺的 Codex 第2輪功能/native證據。

N-57：第二輪Firefox heat-8 414的status.json取消已由500ms延遲原生追蹤定位為測試自行reload未完成status讀回。每次完整入站及刻意unload前等本頁正常狀態，原3000ms與network.failed斷言保留；新Claude/Pi delta、三引擎anchor smoke與本輪完整local/HTTPS兩輪共同結清。第一輪58797checks PASS與第二輪受控停止所有1043檔保全，不挪為最終兩輪驗收。詳見resume2-anchor-network報告及收據。

N58/Claude N1：缺status節點的失敗診斷取DOM snapshot保留null及原error，controlled403 native guard要求兩anchor仍FAIL且完整evidence；最新Claude/Pi結清後與完整local/HTTPS共驗。兩次早期fixture計數guard FAIL不採認、原件保存。

N59：候選模板只存固定tar與manifest，builder未取得展開1345檔而停止；原固定archive/manifest hash吻合後，以原deploy receive及complete manifest gate在獨立目錄重建，沒有改動e2e/renderer/engine/research來源。後續ignored續跑工作台漏shutil import於保存收據時停止，已保全並補正，由frozen finalizer重驗tar後續跑；失敗與復原收據保留；續跑沿用已驗source的完整本機兩輪，後續actual tar與HTTPS gate共同完成交付。

N60：實際early service以cp複製setgid seed遇EPERM；保留RestrictSUIDSGID，改private700/600內容複製。舊cp在真tiny沙箱重現，實際新function六guardPASS，Claude/Pi STATIC PASS；新版tools因已裝舊route觸發固定server preimage gate，改寫目標前拒絕的原件另存；先用前輪已知backup還原，未放寬updater，完成本輪新版tools apply/rollback/reapply與完整early service及HTTPS矩陣完成runtime驗收。source與失敗/native guard/新版tools receipts皆保留。root calculation/release marker inventory在續跑與最終native無缺失，不宣稱自動復原中斷import或同UID race防護。

N61：最初staging194/1080案例0FAIL，global load觸發原600s resource admission中止，272檔完整hash/archive保全，不採認完整PASS；沒有process CPU證據指定唯一壓力來源。staging重新跑single engine，上限4page、memory admission動態1/2/4page完整兩輪，source、20GiB、120/600s期限、checks均不變；此報只採新完整結果。

## 每項修正與斷言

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

## 證據位置

[可持久保存的收據索引](evidence/2026-10-10-v32/resume2-final/index.json)。完整 results/logs/screenshots 封存與清理後 .tmp 數字另見終局保存收據。前 48 個矩陣原件封存見 resume2-preservation.json；已驗封存的失敗證據保留；N63遺失項目與範圍另列sidecar。

從 WIP 38a5e1c 續作沒有修改 renderer／engine／research／模板／frozen 原件。本輪 commit 與 shared-context refresh/handoff/磁碟終局另補到此報告。

## 最終續作結清補充

N63/N65遺失範圍、N64測試機current cache修正、N66原生trace與負向fixture修正、三方各輪結清、六套新回歸及終局保存，以[最終交付報告](2026-10-11-v32-final-delivery.md)與provenance sidecar為準。沒有把舊PASS摘要或stage-final alone當作新完整驗收。
