# P4 同步：C 類 17 檔的 Claude 決定

- 日期：2026-10-15(Thu)
- 依據：`docs/specs/2026-10-15-p4-sync-report.md`「Claude 待決事項」

| 檔案 | 決定 | 理由 |
| --- | --- | --- |
| `migration/industry-map/o1-production-20261009/continuation/revoke-project-bootstrap.py` | 提交 | 逐行遮罩檢查：token 只在執行時由 `gcloud auth print-access-token` 取得，檔內沒有任何密碼、金鑰或 token 值 |
| `migration/industry-map/o1-production-20261009/login-500-fix/revoke-access.py` | 提交 | 同上；只有金鑰檔路徑與執行時取 token，沒有金鑰內容 |
| `migration/industry-map/o1-production-20261009/login-500-fix/repair-receipt.json` | 提交 | 命中的是 `authenticated: true` 等欄位名，沒有秘密值 |
| `lecture/新手投資講座/industry-map/render/*-review-*.png`（6 張，約 970 KB） | 提交 | 頁面／圖表複審的截圖證據；repo 為 private |
| `docs/specs/imap/reviews/2026-10-09-page-v3-claude-review.md` | 提交主工作區版本 | 是功能分支版本的超集（多了 v3.1 複審 PASS 一節）；日後合併功能分支時以此版為準 |
| `scripts/imap/{imap-admin,STAGING.md,staging-nginx-location.conf,staging-replay.mjs,staging.py,test-deploy-scope.py,verify-staging.py}` | 不提交 | 都是功能分支 `feat/imap-v33-continuous` 的舊版副本；`imap-admin` 是 77ede35a，已被正式 0e6de078 取代（/code-review #11）。權威版本隨功能分支合併進來；合併前不要從主工作區這份執行或重裝 |

另外新增 `docs/specs/valuation-rulers/peers-v1.json`：同業名單 v1 定稿（Claude 依 Codex 5 批 MOPS 業務核對採納，39 組、154 家，17 個使用對象資料不足）。
