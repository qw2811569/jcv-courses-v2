# IMAP v3.2 容量恢復後最終交付

定稿：2026-10-10(Sat) 20:27:12 UTC。

本工單的本機與測試機矩陣驗收完成。所有採認矩陣各兩輪 0 FAIL，各自完整 results.json 指紋相同；指定回歸通過。正式未操作。測試環境維持 private Basic Auth、自簽 TLS、獨立8443、timer disabled/inactive；P2 health200與基線一致。

## 矩陣結果

| 範圍 | 每輪組合／總case | 每輪檢查數 | FAIL／輪數 | 兩輪耗時（秒） |
| --- | --- | --- | --- | --- |
| 本機完整 | 540／543 | 58797／58797 | 0／2 | 10960 |
| 測試機 HTTPS fixtures完整 | 540／543 | 58797／58797 | 0／2 | 12482 |
| 測試機 current early | 30／30 | 3078／3078 | 0／2 | 458 |
| 測試機 current full | 30／30 | 3078／3078 | 0／2 | 511 |

完整矩陣：18情境×3引擎×（9寬度＋390 reduced-motion）=540組／輪，另有每引擎3個LOCAL_FAULT_PROBE。瀏覽器在開發VM執行並經HTTPS打指定staging；WebKit為Linux Playwright，非Safari實機。單引擎、page ceiling4，依原memory/load admission動態1/2/4；20GiB磁碟與原120秒case／600秒資源等待門檻未放寬。

本機沿用前輪完整兩輪，本輪逐檔重驗27份來源SHA及results bytes；沒有冒稱重跑。本輪完成HTTPS 540×2後，actual early原cache斷言發現N64；該失敗兩輪各60 FAIL不採認。修正staging current snippet後真apply→rollback→reapply，重跑early/full各30×2。fixture路徑與27份矩陣/renderer來源不變、其HTTP bytes重驗一致，故沿用已完整通過的HTTPS fixtures收據。

## 候選與原生驗收

- candidate code.tar SHA256：`fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`
- tar內bundle-manifest.json SHA256：`3083a57ff338757f6c67f5da9831286c9980274366914428e01d9460c371be7f`
- fixtures tar SHA256：`37caf65aeb382808893f5b838b5c7bde444650287ea641d10a816e6c8834d1eb`
- full：`20261009-1808-68032391`；early：`20261008-1520-123da95d`
- frozen raw/cache重播日期 `2026-10-08(Thu)`；已驗歷史replay log SHA後解析真回傳，FinMind0、networkFallback=false。這不是新行情研究。
- 工具／程式／payload rollback、early/full切換、最終HTTP bytes與三條current cache路徑、P2 PID/restart/unit SHA、timer、oldEarlyFiles、helper及full指標均有native收據。native只驗固定staging身份與sudo operator，未冒稱刷新GCP IAM/OAuth。

## 三方各輪發現與結清

| 模型／輪次 | 發現 | 最終結清依據 |
| --- | --- | --- |
| Claude R1 | C-01～13，數字格式、圖例、字級、碰撞、讀值及文案 | R2 視覺覆核＋followup＋N2 報告；最終 renderer SHA 一致 |
| Claude R2 | N-01～16，點名對應、刻度文案、觸控範圍、對比、空狀態與 fixture | `2026-10-10-v32-audit-r2-claude-followup.md` 逐項已結 |
| Claude R2 followup | N2-01～04，零基線遮擋、近點讀值、短股名及零席位圖例 | `2026-10-10-v32-audit-r2-claude-n2.md`；63組三引擎獨立視覺／讀值 PASS，未結0 |
| Claude 工具 delta | 原生 frame、layout／paint 界線、fresh近點讀值、自然繪圖與 observer cleanup | `resume2-claude-final-layout-terminal.md` STATIC PASS，來源與 accepted receipt 一致 |
| Claude anchor delta | N57 status fetch 被測試 reload 取消；N58 缺 status 節點時失去原始錯誤 | anchor-network／anchor-readback terminal STATIC PASS；原生 guard與最終矩陣 |
| Claude staging delta | N60 setgid 複製 EPERM | staging-copy terminal STATIC PASS＋真 helper六guards＋early service／HTTP |
| Pi R1 | P-01～16，負值／跨零、鍵盤、容錯、安全序列化、中文口徑、重算 fixtures | R2與後續逐項補修；完整矩陣及回歸 |
| Pi R2 | R2-01～07，A3 SSR隔離／重播、第一名、技術附註、手機 anchor、登入noscript、remote情境 | R2 followup 靜態已結；最終 runtime收據 |
| Pi R2 followup／final | F01 receipt 範圍、F02 clock、F03合併點文案 | `audit-r2-pi-pass.md` 已結；保留其新增F04/F05，不誤稱該檔PASS |
| Pi R2 pass／closed／terminal | F04 abort／cleanup與F05 capture故障被catch降級 | `audit-r2-pi-terminal.md` STATIC PASS／未結0＋真一次性故障exit2 guards |
| Pi staging複核 | S01固定nginx preimage、S02交易／復原、S03完整fixture inventory、S02-F01 receipt寫失敗 | staging-code-review-pi-terminal STATIC PASS＋13交易回歸與真apply/rollback/reapply |
| Pi keyboard／anchor／scheduler | D1/K1～K3、A1/A2、S-01 launch前gate、RAM admission、R-01 policy與samples | 各terminal STATIC PASS＋完整矩陣／resource receipt audits |
| Pi layout／native frame | near-point R1/R2、N51失敗cleanup、N52及後續L1～L3 | resume2-pi-final-layout-terminal STATIC PASS；來源與accepted receipt一致 |
| Pi N57／N58／N60 | status讀回、診斷保留、private複製 | anchor-network／anchor-readback／staging-copy terminal STATIC PASS＋原生證據 |
| Codex R1 | X-01～08；每輪832 FAIL，7情境210矩陣組 | v3.2完整18情境矩陣、原始FAIL與修正對照保留 |
| Codex R2＋續作 | N31～62，route、anchor、keyboard、資源准入、layout工具、候選模板、early重播與中止 | 本機完整兩輪、HTTPS完整兩輪／current early＋full、指定回歸及native readback；N61/N62 partial不採認 |
| Codex 本次續作 | N63：續跑helper覆寫同名context-check log導致歷史SHA gate中止，瀏覽器未啟動 | N63 sidecar逐列揭露遺失／排除失敗、固定input/final/output SHA、readonly replay/timer/context post-check PASS；新完整fixtures540×2通過，舊context bytes不冒稱還原 |
| Claude N63窄複審 | F1 skipped歷史列未入收據、F2輸出覆寫；F3寫死摘要、F4revision標籤 | sidecar+固定原件+原生post-check；歷史缺口明列，必需closure完成 |
| Pi N63窄複審 | 靜態PASS；archive/output/regression runtime待驗 | archive72檔readback、最終outputSHA與指定回歸PASS，由Codex整合結清 |
| Claude N64 cache delta | F0舊rollback無復原；Low F1～11及G1～G6 | 新rollback STATIC PASS＋10tests；root-owned -I工具、真三交易/正負HTTP、最終current矩陣。Low界線依runbook明列，非冒稱全部code修復 |
| Pi N64 R1→followup | F1 rollback失敗無復原 STATIC HOLD→STATIC PASS | 入口bytes復原、分類錯誤及receipt＋四新增fault tests；真三交易通過 |
| Claude/Pi N66 fixture delta | RAF moving情境不能保證task採樣間有位移；拒絕/zero-input契約保留 | 實際原生trace、12項未instrument standalone及指定535回歸；checks.mjs與27份矩陣來源未變，獨立窄複審見新report |
| Claude最終窄結清 | N63 F1–F4、N64 G4/G5、N66六套新回歸及原件揭露 | `PASS_EVIDENCE_CLOSURE`，20檔／8份results／27來源／6log SHA重算相符；獨立審收據，沒有另跑遠端runtime |
| Codex本輪整合 | N63/N65歷史證據缺口；N64 cache FAIL；N66回歸fixture FAIL | 完整HTTPS／current矩陣、readonly證據post-check、6指定回歸套件＋最終報告 |

Claude Code為實際獨立跨模型；Pi觀測模型為openai-codex/gpt-6.1-sol，與Codex同模型，不能當獨立跨模型簽字。既有視覺簽署的6 renderer SHA本輪讀回一致，沒有冒稱本輪重做遠端視覺。必要產品／驗收修正無未結阻擋；N64低優先hardening及crash／並行root／全failure-branch覆蓋界線在runbook逐項承認。

## N66回歸情境修正與驗收界線

指定535回歸曾有1FAIL，該job已完整保存、不採認。原RAF診斷12次有1次兩次rect x及moves相同，說明同類failure機制，不宣稱未instrument舊failure唯一根因。moving fixture由RAF循環換成原始timer單調實際DOM位移；assert.rejects、zero-click、原3秒及工具checks.mjs不變。新native trace12次真rect不同且input前拒絕；未instrument standalone12tests與完整535回歸各執行同一組測試一次。被替換的是moving RAF情境，其他RAF/paint契約測試與舊原件保留。1ms是排程請求，不保證所有負載都無flaky；不冒稱trace代替真回歸。

## 必須保留的證據缺口

N63：兩個歷史context row指向同一log，其原SHA bytes在限定封存搜尋範圍找不到，已被revision8的新check覆寫，無法還原。續跑helper是「省略＋driver log記錄」，並非原steps結構標記。另兩份不採認resume3 JSON（native-resource-preflight／fixtures-http）未入37-case partial封存，後來遭覆寫。N65另有一份舊imap-charts-tools回歸log在新回歸啟動前未固定而遭同名覆寫，八個限定task archive未找到原bytes；舊五套摘要與其餘四log已固定，新六套回歸另行完整驗收。這四個實體檔缺口不冒稱原件全部保全。歷史失敗matrix log原件則已從封存驗SHA保住；本輪最終證據獨立固定。

[Provenance sidecar](evidence/2026-10-10-v32/resume2-final/resume4-provenance-review-provenance-sidecar.json)；[N64 transaction實證](evidence/2026-10-10-v32/resume2-final/cache-delta-transaction-final.json)；[操作界線與Low處置](evidence/2026-10-10-v32/resume2-final/cache-delta-runbook.md)。

## 回歸及保存

- imap-charts-tools：exit0；tests 535，耗時164.55秒。
- npm-test：exit0；tests 64，耗時15.41秒。
- deploy-scope：exit0；tests 原log各段，耗時0.1秒。
- staging-tools：exit0；tests 13，耗時0.65秒。
- native-identity：exit0；tests 3，耗時0.08秒。
- current-cache：exit0；tests 10，耗時0.31秒。

npm test內含games與frozen，精確分段數字見原log；未宣稱repo-wide check:all。

[詳細Codex功能/native報告](2026-10-10-v32-audit-r2-codex-final.md)；[可持久保存收據索引](evidence/2026-10-10-v32/resume2-final/index.json)。完整results/logs/screenshots在本機私有封存；只清理本任務owned暫存，未刪共用快取。終局封存／磁碟／shared-context refresh另列cleanup.json及shared-context-refresh.json。

[Claude 最終證據結清報告](evidence/2026-10-10-v32/resume2-final/final-closure-claude-report.md)。本輪回歸生成的五份舊boundary收據已保存到evidence並恢復Git原件，沒有把它們混入候選。

## 終局讀回

2026-10-10(Sat) 20:38:44 UTC。Claude最終`PASS_EVIDENCE_CLOSURE`；private repo、push hooks0已查。

封存4286個entry，逐檔hash／type／symlink讀回後才移除本任務舊暫存；archive及完整inventory已0444。archive SHA256 `3ba4994c012b974574b2874e93638e7c1565b20f892421c99c95acf11bc2ff0d`；[清理收據](evidence/2026-10-10-v32/resume2-final/cleanup.json)。`.tmp` 691M → 629M；不把df變動歸因為本任務回收。

shared-context revision 8 → 9，native receipt refresh與check PASS；舊cloud/IAM/正式快照時鐘保留。[refresh收據](evidence/2026-10-10-v32/resume2-final/shared-context-refresh.json)。精簡交接 `/home/chenkuichen/app/test/.tmp/codex-handoffs/2026-10-imap-v32.md`，最終commit於push讀回後追加。

```text
Filesystem      Size  Used Avail Use% Mounted on
/dev/root       242G  216G   26G  90% /
```
