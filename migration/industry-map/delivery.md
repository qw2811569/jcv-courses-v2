# P0 交付與複審入口

日期：2026-10-08(Thu)。狀態：**實作與本機驗證已交付；遠端 CI 與 Claude 跨模型複審未完成，不放行／不合併**。

PR：[portfolio-dashboard #1273](https://github.com/qw2811569/portfolio-dashboard/pull/1273)，Draft／OPEN。最終 head `7d9c1fc54f7907557f8744506b983617a1852e07`，branch `research/industry-map-p0`，從 `origin/main` 的 `96b7ddece` 建立獨立 worktree `/home/chenkuichen/app/test.worktrees/industry-map-p0`。P4 沒有 commit；沒有 SSH／部署／正式主機操作。

| 任務 | 檔案與結果 |
| --- | --- |
| T1 | `retired-market-wide-manifest.json`：SRC 全部 1,412 個一般檔、374,636,788 bytes，untracked 1,122，symlink 0。source HEAD `84e7cbdfbbe5c045e184841a3e41385f6236322b`；`externalFiles` 另列 SRC 外 2 檔、30,224 bytes，不混入 SRC totals。`verify-retired-manifest.mjs` 只用 Node built-ins，實跑 exit 0，重驗 inventory／SHA256／Git HEAD／gitTracked／symlink targets／外部 SHA256；11 個正反例測試全綠。 |
| T2 | `observer-929-input-graph.json`：SRC 154 檔、29,142,685 bytes，另有外部 2 檔、30,224 bytes。合計判斷 91 檔、5,629,389 bytes；程式 31 檔、262,326 bytes；行情／衍生／原始證據 34 檔、23,281,194 bytes。每檔 SHA256 與 T1 files／externalFiles 相符，附 readBy；26 個入口靜態 import edges。完整判斷清單 `judgment-file-list.md`；缺檔表 `missing-and-disposition.json`，missingSourceFiles 為空。 |
| T3 | P5 候選 `docs/research/industry-map/legacy-929/`：91 份判斷資料 byte-identical，5,629,389 bytes。SRC 內保留相對路徑；外部 R82 JSON 用 `_external/`＋來源 repo 相對路徑。另有 MANIFEST、中文 README、scoped `.gitattributes` 與 root `.prettierignore` 保護，共 95 個 PR changed files。`p5-copy-receipt.json` 證明 91 份 final Git commit blob SHA256 全符來源。程式、原始官方行情 JSON、raw／derived 沒進 P5。 |
| T4 | `offsite-backup-proposal.md`：提出同 project 私有 GCS Standard、加密、保留期、IAM、成本敏感度與還原指令。最低 root raw*＋derived 471 檔、164,770,899 bytes；推薦完整 SRC 1,412 檔、374,636,788 bytes，另包外部依賴。沒有建立 bucket、上傳、改 IAM 或 retention。`verify-restored-content.py` 在隔離鏡像通過；這不冒充真 GCS 下載還原。 |

## 驗證輸出

原件驗證器最後四行（`verify-retired-manifest-final.log`）：

```text
PASS 2026-10-08(Thu) source HEAD 84e7cbdfbbe5c045e184841a3e41385f6236322b
PASS SHA256/inventory/gitTracked: 1412 files; 374636788 bytes; 1122 untracked
PASS external dependencies: 2 files; 30224 bytes; excluded from SRC totals
PASS symlinks: 0; no symlinks followed; source was read only
```

- `verify-retired-manifest-tests.log`：tests 11、pass 11、fail 0。
- `p5-local-static.log`：完整 `npm run verify:local:static` exit 0；lint 0 errors／144 既有 warnings。最後是 30 個 corporate-action provenance fixtures 通過。該 run 開始時 legacy 資料尚未 staged；最終 commit 後補跑受影響的 doc-freshness、content-boundary、doc-link-targets、owner-decision-refs、dead-invocations，均 exit 0；parseable／append-only gates 也通過。這是累積本機證據，沒有聲稱第二次凍結全量 CI。
- `p5-pr-scope.log`：95 個 changed files、3 個 scope declarations，0 uncovered／invalid。repo pre-commit checks 真跑通過；最初直接 hook 路徑因來源檔未設 executable 被 Git 忽略，隨後改用臨時 executable wrapper 呼叫原 repo `.husky/pre-commit` 完成 amend 與最終 commit，未改共享 Git config／原 hook。
- `verification-receipt.json`／`verification-environment.json`／`p5-npm-environment.json`：保存驗證與環境。`npm ci` 成功；`npm ls --all --json` 有完整 freeze 輸出但 exit 1，報原 lockfile dependency tree 的 `esbuild@0.21.5` invalid；本輪沒有改依賴。
- `workspace-preservation-after.json`：P5 原 branch `chore/research-playbook-and-studies` 的 77 份既有 dirty/untracked 檔 hashes 無漂移；P4 原 AGENTS／CLAUDE 等沒改。唯規格在工作期間由 v1.0 更新為 v1.1，本任務沒有寫入或還原它。

## 衝突與處置

1. **容量與 brief 的約 121 MB 不同**：root raw/＋derived/ 是 124,843,793 bytes；含其他 raw-* 後為 164,770,899 bytes，完整 market-wide 為 374,636,788 bytes。備份提案採逐檔清單實值，另納 q4 nested 證據。
2. **入口有 SRC 外依賴**：R82 日月光模型 JSON 29,242 bytes、factor-status-view.mjs 982 bytes。初始 brief 的「全部 SHA 符 T1、相對 SRC」無法直接容納它們；後讀到 v1.1 §13 P0 明文要求完整閉包包含講座驗收路徑，因此 T1 另加 externalFiles、判斷 JSON 以安全 `_external/` 命名空間遷入，程式不進 P5。不是缺檔，也沒用 `../` 寫出凍結目錄。
3. **兩個指定補充檔不是預設 builder 實讀資料**：score-rubric、factor-status-data 依規格要求遷入，圖中 inclusion=spec-required-supplemental、readBy 留空；不偽造 consumer。
4. **退役後硬編碼路徑失效，且 Python 檢查器會寫 .tmp**：只在 SRC 外 disposable mirror 重建歷史 docs/self-media 路徑。原 module bytes 不改；Python negative witnesses 只寫隔離副本，final HTML 寫入截取不落原件。`observer-929-trace-receipt.json` 記 303 次讀取、成功退出與一次輸出攔截；`trace-observer-inputs.mjs` 可重跑。這是 frozen default 輸入追查，不等於未來分支窮盡、P4 已可重建或 P1 重現驗收。
5. **CI 與正式環境界線衝突**：當前 origin/main 的 verify-local 指定 `[self-hosted, jcv-dev]`；GitHub 唯一 runner readback 是 online `jcv-dev-runner`。這是 labels 證據，不是本輪 SSH 到該 runner 核對 physical host。尚無已驗收開發 runner；本輪禁正式操作，所以 commits 明示 `[skip ci]`。native PR readback checks=[]、runs=[]；不是 CI 綠燈。沒有擅改 workflow／ruleset 或啟動正式 runner。
6. **規格當輪更新**：初讀 v1.0 SHA256 `ea84d329fcfee6e58609701e6f75be03aec3a3d10cdc8461c90acb5844202f9c`；交付前 v1.1 SHA256 `28404ef1749d3783b70f96f45cef8579b9716053b4873604bb6ceb3f2bf8de5e`。§13 外部依賴要求已照新實況處理；沒有做本階段以外的 v1.1 可行性／數值複審。

## 尚未完成與下一步

- Claude 對 P0 原件清單、讀取圖、外部 namespace、Git blob 保全及 PR 的跨模型複審。`pi-semantic-check.json` 只是同模型唯讀語意檢查，沒有獨立簽字资格。
- 遠端 CI：先由 O1 解決 runner identity／開發驗證路由與正式操作界線，再移除 skip marker、正常跑 CI。PR 保持 Draft，不 merge。
- 本人核准站外備份方案後，才另案建 bucket／上傳／真下載還原；本輪沒有可還原的雲端備份證據。
- 後續 P1 階段才做程式移植、歷史 path adapters 與重現 A／B。本輪沒有改 legacy 判斷、重算研究數字或更動頁面。

交接：`/home/chenkuichen/app/test/.tmp/codex-handoffs/2026-10-industry-map-p0.md`。
