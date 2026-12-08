# IMAP v3.2 中斷續作對照

日期：2026-10-10(Sat)。唯一工單、研究與正式界線依原 brief；WIP 38a5e1c 已保存並推送，GitHub hooks live readback 0。

| 範圍 | 中斷時 | 續作時確認 | 尚需驗證 |
| --- | --- | --- | --- |
| 原 C/P/X 清單 | 實作／斷言已完成 | fix-mapping 與原規格 SHA 一致 | 完整本機、測試機兩輪與全部測試 |
| Claude N-01～N-16、N2-01～04 | 視覺已結 | N2 報告與 renderer SHA 完整留存 | 最終候選相同 bytes |
| Pi anchor entry/reload | 靜態已結 | 分階段 ID、精確 URL 與原 timeout 保留 | 完整矩陣 |
| Pi keyboard D1/K1/K2/K3 | terminal 產物尚未帶回；small7 中斷 | 驗 SHA 帶回 terminal STATIC PASS，0 未結 | 所有 controls 覆蓋、兩輪相同 |
| details 舊逾時 | 診斷與實際中心點擊已補 | 不把舊 generic timeout 推斷成產品根因 | 完整矩陣，保留失敗原件 |
| Pi staging 工具與 native preflight | 靜態已結 | 保留固定 metadata／known-host／backup controls | 實際 apply／rollback／重裝、部署、full／early、HTTP |
| 資源控制 | 舊 runner 三引擎並行 | 改為引擎依序、單引擎最多四 page，門檻不變 | scheduler tests、Pi delta、實跑 |

N-36：恢復時發現舊 runner 三引擎並行與最新資源上限不符。deferred taskGroup 限引擎 concurrency=1，寬度 page concurrency 可選1～4、預設1，失敗等所有已啟動工作／cleanup 完成才離開；引擎 launch 前先查 20GiB 磁碟 gate。未變動產品 renderer 與研究。

所有 PASS 在本表均限定來源範圍；最終 native 與完整矩陣 pending，不推論正式驗收。

N-37：續作 null-value/WebKit1920 的 B1.replay 曾1 FAIL；原FAIL JSON／圖保留。原generic timeout根因不推論；後續四page定位在共用memory available1GiB時出現scroll/click逾時、CaptureError exit2，保留原始例外。重播按鈕用實際enabled、可見、無遮擋中心hit guard與真mouse/touch輸入，原圖元／動畫斷言不變；沒有force、dispatchEvent、retry或延長timeout。後續單page完整兩輪仍待驗。
N-38：Pi scheduler S-01指出iteration gate不能代表逐engine launch gate；現每個deferred launch都先gatedLaunch(checkDisk)，first/next engine拒絕與server cleanup納入9個workers tests。待Pi複核。

第二次續作：2026-10-10(Sat)，shared-context revision6 PASS；13項dirty已存1e34157並推送，hooks0。Pi resume2 scheduler terminal STATIC PASS，S-01結清；功能矩陣仍在跑，未升格整體PASS。48份舊矩陣收據／results／FAIL截圖已封存（resume2-preservation.json），暫存514M→241M。
