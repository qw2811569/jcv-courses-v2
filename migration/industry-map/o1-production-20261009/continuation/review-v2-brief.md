# IMAP R010 修正複審（候選封裝，尚未部署）
請真正 Claude 複審，但 bounded review：最多12次tools、輸出600字內；不要重讀初版資料/研究/全repo，不再派工，不修改檔、不SSH/gcloud/操作timer，只做local scope tests。cwd=/home/chenkuichen/app/jcv-courses，共用check後直接讀候選。
初審 claude-review-initial.md 的P1已修：
1 scripts/imap/run-production.sh/production-maintenance.mjs/site-permissions.py提供完整現場adapter来源；status現在回5adapters＋3services＋2timers完整sha。install-security-v2.py将组改jcv-imap，并用IPAddressDeny=169.254.169.254、InaccessiblePaths=/etc/nginx；metadata host check改trusted hostname＋root unit ConditionHost，runtime不用metadata。env仍依原工单600 ownerjcv-imap，但ProtectSystem=strict使service不能写它。
2 imap-admin的newfile比較不讀不存在old，更新完整manifest，candidate key绑定old manifest+完整tarsha；純資料sync接收新bundleId且驗signedapproval+filename/id。run-live新增選擇參數及CLI --judgment-bundle-id；只有這項程式改動，無其他引擎/數字更改，default仍2026b。新合法判斷包必須仍通過existing checkApproval，不能只靠名字；本輪不造新的研究簽核包。
3 root-owned approved-bundles.json只准原核准tar＋此次候選，uploaded自算SHA不能批准任何其他code；future每週判斷sync不需O1 login，future new code需O1 reviewed SHA。
P2修gzip（r:）、temp cleanup finally、unprivileged permission avoids root chmod races、shebang-I、restrict、programSwitched receipt。

讀 scripts/imap/imap-admin、imap-deploy-gate、run-production.sh、production-maintenance.mjs、site-permissions.py、test-deploy-scope.py；continuation/install-security-v2.py、runtime-selector-test.mjs及兩個local receipts archive-scope-tests-v2.json/runtime-selector-receipt.json；diff 原 payload/lecture/新手投資講座/industry-map/pipeline/run-live.mjs 對 continuation/runtime-v2-payload 同路徑。
新runtime bundle在 migration/industry-map/o1-production-20261009/continuation/runtime-v2-bundle.tar，SHA efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996，已凍結。可驗manifest/hash（不需要dump整包）。O1 patch metadata列o1Extension，不冒稱原commit全部bytes不變。

驗收gate仍AUTH_PENDING，正式timerinactive/開發timer保留；本輪允許補安全漏洞與機械selector，不擴研究內容。已解除的bootstrap為修正短暫恢復，完成再次移除；目前仍有管理入口可立即修正。
請判定此候選與roothelper是否PASS（可部署）/FAIL，僅列新的實質P0/P1，別因已明報auth pending稱production全部PASS。準確區分local candidate驗證與O1後續native驗證。
