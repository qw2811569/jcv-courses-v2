# Claude 原生 Artifact R123 同步與互審

請用 Claude Opus 5 原生 Artifact 能力完成：
1. 讀取本機最新來源：`docs/self-media/lecture/新手投資講座/奎叔完整備課-2026-09-15.html`。
2. 以同一份現有私人 Artifact 更新來源，保留原本兩條 URL。
3. 回讀長網址與短網址，確認 bytes/SHA 與本機來源完全一致。
4. 檢查凱基金口徑：9/16 教學例題 41.00；9/18 同日 PB 比較 40.27／+2.46%；不得再出現目前教材中的舊 40.99 尾差。
5. 產生 `docs/self-media/lecture/新手投資講座/完整備課網站驗收/2026-09-21-R123/native/native-receipt.json`，記錄實際版本、版本 ID、來源 bytes/SHA、兩網址回讀與模型。

不要改 VM；VM 已由 R123 公開回讀完成。若原生 Artifact 工具不可用，請明確回報 BLOCKED，不要用舊收據冒充。
