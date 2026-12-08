# IMAP R010 最終 bounded review
只讀、最多6次tools、回覆350字內，不再派工，不改檔、不SSH/gcloud；cwd P4。
上一輪runtime-v2-bundle.tar SHA efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996已由你PASS（claude-review-v2.md）。不重讀runtime。

P1-a已修：continuation/security-v3/ 五支adapter及三service/兩timer已完全凍結；manifest.json逐檔SHA。install-security-v3.py寫死manifestSHA，再驗每檔SHA與既有unit native SHA，來源正式/opt/jcv-imap/incoming/security-v3/root-owned0700，初始O1用sudo tee傳入，不用/tmp公用path。此候選直到你返回都不再改bytes。請校驗manifest與installer。
P1-b的權限前提由最新本人授權解決，不增未要求的流程：本次完整brief與owner-rulings IMAP-R010已明確授權key執行「IMAP部署／判斷包同步／發布／回滾」，也指定rootgate只驗sync tar SHA再accepted重建。key本來就授予IMAP內容發布權，不授general shell/其他服務；没有要求密碼學的human签章。保留原核准checkApproval的裁示／review／提案引用bytes驗證，但會刪除「signed」或「密碼學簽章」等過度聲稱。持key者的內容發布授權是user現有的explicit instruction，不需再問本人；這是O1依latest user authorization的判斷，非宣稱檔案鏈能抵擋持key者自造review。程式仍由root SHA allowlist另行鎖定，Group=jcv-imap、metadata deny与/etc/nginx inaccessible，守住R010其他service／cloud boundary。

另修capacity避免刪舊資料：保留program/site/raw/accepted，2GiB磁碟reserve、1000distinctacceptedcap，failed/verify temp finally清理。approval預檢用approved calendar+當下日期expectedTradeDate，不拿舊packet交易日阻擋新有效日期。上述是已凍結security-v3/imap-admin。
請按上述explicit scope審查root隔離/安裝bytes，PASS或列新的具體P0/P1。auth仍pending，不是production全部PASS。可跑原local tests及hash checks即可；若內容發布授權仍有建議，把它列scope tradeoff，不能要求重複已授權的批准。
