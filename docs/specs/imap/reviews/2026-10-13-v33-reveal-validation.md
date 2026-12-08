# IMAP v3.3 WebKit reveal 定因與續驗

**最新狀態 NO-GO；2026-10-13(Tue) 14:25:40 +0800。[登入恢復後遠端重驗交付](2026-10-13-v33-resumed-validation.md)。以下09:37段落保留為歷史原件判讀。**

**NO-GO。2026-10-13(Tue) 09:37:05 +0800。原 candidate tar 未重建，runtime／renderer 未改。**

前輪三個第一段 reveal 準備迴圈逾時仍未唯一定位。本輪完整對照在三個指定目標的第一段 reveal 都沒有重現，不能把後段或其他操作逾時當成原故障已重現。壓力組可證明此環境會出現 UI 操作及後段 reveal 的 3 秒逾時；不足以定稿 CPU 負載就是原三件的唯一根因。

| 對照 | 完整 cases | 指定 1440／768／1024 各次數 | CASE FAIL | 第一段目標 reveal FAIL | 全部 reveal FAIL |
| --- | ---: | --- | ---: | ---: | ---: |
| low | 80（60指定＋20陪跑1280） | 20／20／20 | 0 | 0 | 0 |
| stress | 80（60指定＋20陪跑1280） | 20／20／20 | 26 | 0 | 1 |

## 實際負載與判讀

low 僅保證每批准入前連續 60 秒 load1<8，不保證 case 內全程低負載；負載上升會停止准入下一批。80個頁面結果全PASS，但26個case內負載越過8，嚴格低負載合格只有54個；各指定尺寸尚未滿足全程低負載各20次條件（1440合格16次、768與1024各11次，詳[qualified-low-counts.json](evidence/2026-10-13-v33-reveal/qualified-low-counts.json)）。全部80結果與所有FAIL照實保留，不以資格分類抹掉任何原件。

- low: case 內 load1 0.77～9.38，runnable max 46，steal max 2.564%；PSI派生瞬時比率不採用；lowLoadInvalid 26。100ms 是取樣目標，最長實際間距 222.7ms。
- stress: case 內 load1 5.37～41.49，runnable max 136，steal max 2.542%；PSI派生瞬時比率不採用；lowLoadInvalid 0。100ms 是取樣目標，最長實際間距 1069.8ms。

CPU 原值含全部八欄 ticks、procs_running、PSI some total；Δtotal=0 記 null，不當成 steal=0。load1 為平滑值，短時間排程觀測保留 runnable／ticks；CPU busy 定義含 steal、排除 idle/iowait。封存自檢發現100ms PSI派生比率low2／stress1238列超過[0,100]，整欄停止用於判因，全部原件不改寫、不把數值裁剪成100。raw PSI counter單調；CPU busy/steal沒有越界。官方[Linux PSI定義](https://docs.kernel.org/accounting/psi.html)的total是累計stall微秒；read完成時間不等於kernel快照時點，取樣偏移／counter更新批次可能造成短差分失真，但本次未唯一證實，不能用敘事把異常比率合理化。

- stress-6-early-snapshot-webkit-1280-normal：[{"chart": "B1", "startedMs": 106908.60019400017, "clockUTC": "2026-10-13T00:02:04.048Z(Tue)", "stage": "waitForFunction", "status": "FAIL", "elapsedMs": 3814.260493000038, "error": "page.waitForFunction: Timeout 3000ms exceeded."}]

## 受控範圍與複審

同一個 process／source，20 pairs 交錯 ABBA；early (1280,1440) 與 full (768,1024) 兩頁並行，與前輪 batch 對齊。stress 每批固定28個 Python busy workers、5秒預熱；先通過原 admission 再施壓，預熱在120秒case期限內，全部1120個child實際exit已讀回。Linux parent-death SIGKILL、TERM後2秒KILL備案；啟動／中途退出是harness fatal，不算成頁面壓力FAIL。

- Source `0d576fcf70959dc8355cf98cf8973eeaa12d9a9e`；Node `v24.13.1`、Playwright `1.59.1`、WebKit `26.4`、Ajv `8.20.0`。12個harness依賴與77個IMAP＋1個frozen score-engine逐檔開工／收尾SHA無drift；兩份fixture全部7檔hash無drift。
- Exact tar `/home/chenkuichen/.local/share/jcv-imap-v33-candidate-r2-20261013/code.tar`；SHA `b33c3e3745901f4b17ced2e782063fcc9663ae3c79b055de77275e09a0235b59`；manifest SHA `868980be590c7970e80674579dfa1515fc09b7c58bdc38c1c69b81144f47cf85`。
- 原3秒／120秒case／600秒admission、20GiB磁碟、3GiB記憶體、load1<2×CPU、engine串行／最多2pages保持。另加嚴low60秒准入與observation.valid；取樣錯誤即FAIL，新out/run-N才可寫，不重用原件。
- Claude真CLI三次複審：舊工具兩次FAIL均保留；`1fc0eb0`最終PASS。其建議的兩行證據保護自驗後為`0d576fc`，依review原文無需重審。事後PSI越界使整組因果資料不得宣稱全面通過；修正`5ca35dc`只增加範圍拒絕/null與raw差分，不補造舊數值，新guard已經Claude窄複審PASS，僅代表範圍檢查，psiRateValid=true不代表時間精準；原件附上，新guard未重跑160。22項新guard模組測試PASS（舊21項仍保留）。21項observation/pressure/workers測試PASS；diagnostic整條不是單元故障注入驗證。
- `c6c2341`整合smoke兩輪各9cases／913checks、0FAIL，完整JSON相同SHA `f8322e81f4fee2c58a9ab948ee487cbd4bd0e92b622a4e688003bdf2b1a05258`。
- 舊準備路徑校準low60與stress14（1個status逾時）全部原件保留；stress受控SIGTERM、completed=false。它們不是本輪完整對照，也不能把status逾時算成reveal逾時。

## 遠端與交付界線

遠端 current early 30×2／full30×2／HTTPS子集36×2尚未重跑。Joyce明確account/project的Describe要求reauthentication，另外兩個既有帳號缺compute.instances.get；既有pinned Linux operator status exit255、port22 Connection timed out，未取得native身份。沒有start測試VM、沒有候選部署／切換／回滾；不把最後已知TERMINATED快照說成當下native讀回。沒有正式操作、真Telegram、FinMind。

本機fixture經HTTP，沒有TLS／Basic Auth／staging網路；Linux WebKit不等於Safari實機。0/20不足以排除罕見問題。缺完整遠端0FAIL與兩輪相同JSON，這份不能排入10/15正式窗口。10/14(Wed)20:00前若仍無法完成必要證據，依本人brief改10/16(Fri)09:00備援、14:00前在位；週三16:00～18:00不跑重負載。

登入恢復後由同一任務續接：fresh native metadata/IAM/IP/quota→確認低負載→沿用同b33 tar與原tools→完整三組兩輪→回滾原program/tools/full/early並驗HTTP/raw/cache/P2→stop native TERMINATED→native receipt refresh/check。原三件準備根因尚未證實時不得單方把推論改成唯一結論。

## 原件

[summary.json](evidence/2026-10-13-v33-reveal/summary.json)、[paired-analysis.json](evidence/2026-10-13-v33-reveal/paired-analysis.json)、[index.json](evidence/2026-10-13-v33-reveal/index.json)、[archive-readback.json](evidence/2026-10-13-v33-reveal/archive-readback.json)。gzip解壓全部bytes與原件相同。

完整logs／JSON／telemetry／FAIL screenshots／控制腳本封存 `/home/chenkuichen/.local/share/jcv-imap-v33-reveal-validation-20261013T093705/evidence.tar.gz`，SHA `206b782596fb61aa44219d91652c04cef62009dc22280dac6a98f7496a5fdd89`；94檔逐檔讀回PASS、0400，原.tmp不刪。

## 登入恢復後完整重驗

NO-GO。current-early 的 admission 未能在 600 秒內取得連續 60 秒 load1<8，harness exit 2（TOOL_DEADLINE_EXCEEDED: resource admission）。三組兩輪未全部完成，沒有可採認的完整 repeatability；各組實際進度見表，不能把已完成部分 0 FAIL 當成 GO。 原三件未唯一重現照實保留；本人接受負載敏感性的工程依據，續驗不再要求追加stress／唯一根因。 完整數字、低負載gate、回滾與native TERMINATED、週四登入條件見[本輪交付](2026-10-13-v33-resumed-validation.md)。
