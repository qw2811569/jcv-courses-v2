# Frozen teaching inputs — 不是 canonical

這裡是課程（P4）build／check 會讀到的 P5 研究檔與 P3 Podcast 檔的**凍結副本**，從 self-media `84e7cbdfbbe5c045e184841a3e41385f6236322b` 的工作樹 bytes 擷取（含當時未提交的修改）。

- canonical 仍在原 self-media：研究結論、估值、模型歸 P5；Podcast 交接檔、週三系列狀態、開獎 ledger 歸 P3。這裡的檔案不得當研究來源引用，也不得在這裡改研究內容。
- 逐檔原路徑、SHA256、owner、用途：`migration/frozen-inputs.json`。`npm run check:frozen` 驗 bytes、清單外檔案、symlink 與 root 推導。
- 為什麼保留 `docs/self-media/` 這層：P5 模組自己推 root（往上找 `docs/self-media`，或往上數 7 層）。保留原形狀，推導就停在本目錄，不會走到外層工作區或原來源。
- `docs/self-media/lecture` 是指回 repo `lecture/` 的 symlink：P5 sync 會更新 `research-model-manifest.json`（P4 檔），寫入走這條路。
- 要換新版研究：在 P5 canonical 更新後，重新擷取最小閉包並重寫 manifest；不要在這裡手改。
