# IMAP P0.5 實作候選

本分支由 Codex 實作；原件秘密審查依 Claude 清單放行。工程跨模型複審仍待 Claude，不自行宣告 review PASS。

- T1：已建 `lecture/新手投資講座/industry-map/README.md`、research、archive；未建立 `research/decisions/` 或後續 engine/lib。
- T2：91 份判斷資料、5,629,389 bytes，從 `.retired` 原件讀取並比對 P0 manifest；`research/legacy-929/MANIFEST.json` 沿用 P0 成果，byte-identical。
- T3：1,412 份 SRC 原件與外部 2 份依賴，共 374,667,012 bytes，封存原樣。完整重掃 1,076 命中／118 檔，命中位置與舊掃描完全相同，每檔 SHA256 與各規則次數完全符合 Claude 豁免清單。`SECRET-TRIAGE.json` SHA256 為 `e1c56a3c7de21d4aaac92fd7740cf59c7b46facb99ead96c34f38b6ac777d14c`。原 `p05-secret-scan-receipt.json` 保留前輪阻斷事實；本輪放行依 `p05-secret-gate-receipt.json`。
- T4：新增 clone-only `archive/verify-restore.mjs` 與相對路徑 `RESTORE-MANIFEST.json`；17/17 測試 PASS，包含變更一個 byte、多一檔、少一檔、symlink、不安全路徑、triage 變更與外部映射重複等負向控制。P0 provenance manifests 原樣保留，provenance 的 HEAD/絕對路徑不作還原條件。
- T5：已推送 `feat/imap-p0.5-archive`。內容 commit `be6b93bd27f4284503cd05fbec9ca4e6f022324e`，GitHub 乾淨 clone `/tmp/imap-p05-github-restore-t2ne11am/repo` 還原 PASS：archive 1,414 原件／374,667,012 bytes、research 91 檔／5,629,389 bytes、triage 固定雜湊一致，驗證器測試 17/17。required checks 與 1,508 個 staged blobs 逐檔 bytes／SHA256 均 PASS。收據 `p05-restore-receipt.json` 綁定內容 commit；後續證據 commit 僅補收據與交付說明，再驗最終分支 clone，最終回執留 worktree `.tmp/p05/final-restore-receipt.json` 與指定交接檔。

## 排除與驗收

既有 scripts、package、發布清單與 ignore 檔均未修改。新增 root `.prettierignore` 排除 immutable archive 與 legacy research，新增 scoped `industry-map/.gitattributes` 以 `-text -filter -ident` 避免 EOL/filter/ident 漂移；實際 attributes 與 staged blobs 均驗過。repo 無 active commit hooks，沒有既有 lint/prettier script。教材 build 採既有明確 lesson/frozen imports、assets/industry-ink；遊戲測試採明確六個 server test entrypoints，frozen 檢查只走 frozenRoot。網站發布採逐頁 allowlist，遊戲 deploy tar 範圍只在 game subtree。詳 `p05-isolation-receipt.json`。

`npm ci` PASS；`npm test` 64/64＋105 frozen files PASS；`npm run check:frozen` PASS（build 後再驗亦 PASS）；`npm run verify:build` 六產物 PASS；驗證器測試 17/17 PASS。`check-tracked-validation-assets.mjs` PASS，156 檔 closure；run-all `--list` 維持 49 steps。未跑完整 `check:all`，不聲稱所有 check 綠；既有 18 紅見 `migration/claude-p4-result.md`。來源與 discovery 邊界檢查未發現 archive 被當教材入口，後續工程 review 仍須區分這個範圍與全 runner 驗收。

## 範圍與限制

- `.retired` 全程唯讀，未刪除任何原保全；主工作樹未改、未 commit；P1/P5 未改（僅讀 P0 已交付的判斷 manifest）。
- 沒有開 PR、merge、關 PR #1273、SSH 或正式主機操作。
- 本輪最新使用者指示覆蓋原 brief 的 Co-Authored-By 要求；commit 不加 Claude Co-Authored-By，秘密審查可註記 secret triage by Claude。
- bytes 還原 PASS 不等於舊 engine 可執行、歷史輸出重現、部署或全站發布 PASS。
