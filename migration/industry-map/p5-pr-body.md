將 2026-09-29(Tue) 課後產業地圖的 91 份判斷輸入（5,629,389 bytes；SRC 90 份＋外部 1 份）凍結到 P5 `docs/research/industry-map/legacy-929/`，保留退役 `market-wide` 相對路徑與原始 bytes。加入來源 SHA256 manifest、canonical 說明，以及 scoped Git／Prettier 保護，避免 commit／checkout 改寫歷史證據。

這是 P0 待 Claude 跨模型複審的候選。未合併、未部署，既有 `test-research` 工作樹與其未提交變更保留。

## Authorized scope

- `.prettierignore` — 防止 staged formatter 重排 SHA256-pinned 判斷輸入
- `docs/research/industry-map/README.md` — D1 canonical、legacy 與 v2 位置、P4 規格入口及完整性界線
- `docs/research/industry-map/legacy-929/**` — 90 份 byte-identical 判斷 JSON/MD、manifest 與 scoped `.gitattributes`

## 驗證

- P4 原件清單：1,412 檔、374,636,788 bytes、1,122 untracked；完整 40-hex HEAD `84e7cbdfbbe5c045e184841a3e41385f6236322b`。
- P4 Node 原件驗證器實跑 PASS；11 個變異／symlink／inventory／Git metadata 測試全綠。
- 預設 build 的靜態 import closure＋隔離路徑副本 trace 完成；SRC 內輸入圖共 154 檔（判斷 90、程式 30、行情／衍生／原始證據 34），另列兩個 SRC 外依賴。
- 91 份判斷輸入逐檔 source／working file／Git commit blob SHA256 相符；無程式或 raw/derived 原件進本 PR。
- 候選 content-boundary、doc-link-targets、parseable、append-only-prettier-stable 與 repo pre-commit checks 通過；完整 `npm run verify:local:static` exit 0（既有 144 lint warnings、0 errors）。

## CI 與未完成界線

`origin/main` 的 `CI / verify-local` 指定 `[self-hosted, jcv-dev]`；GitHub runner 列表亦回報 `jcv-dev-runner` online。共用 revision 2 只確認開發／測試／正式 VM 職責，尚未證明替代 CI runner。本輪明令禁止碰正式主機，因此 commit 明示 `[skip ci]`，不触發該正式 runner，也不改 workflow／ruleset；**遠端 CI 尚未執行或通過，不能 merge**。後續先由 O1 處理 runner 與授權界線，再以正常 CI 驗收。GitHub skip 指令行為：[官方文件](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs)。

依工作期間更新的 v1.1 規格 §13 P0，SRC 外 R82 日月光判斷模型 JSON 已原樣遷入 `legacy-929/_external/lecture/新手投資講座/完整備課網站驗收/2026-09-20-R82/research/ase/ase-model-output.json`，29,242 bytes，SHA256 `2b4eb943594ff8042ecb1db81c5d300c6915d6700b7479e28ae3b70c43e68840`。`_external/` 後保留來源 repo 相對路徑；P4 T1 的 `externalFiles` 另列兩個外部檔，不混入 SRC totals，並由原件驗證器重驗。程式仍未遷入 P5。判斷檔歷史路徑未改寫，完整程式／證據仍留在保全區，因此不聲稱 P4 已能獨立重建或 P1 重現已验收。

`score-rubric.json`、`factor-status-data.json` 依規格 §13 P0 補入；它們不是預設 929 builder 實讀檔。歷史來源字串、日期與判斷值均未改寫。

## Backlog impact

- **Backlog-IDs:** none
- UI／runtime 變更：無；程式與原始行情／衍生資料未遷入 P5。

## 來源

本人 2026-10-08(Thu) 裁示 D1–D5 與 P4 規格：`/home/chenkuichen/app/jcv-courses/docs/specs/2026-10-08-industry-map-autoupdate.md` §3、§13、§15。
P4 清單、輸入圖、驗證輸出、站外備份提案與交接：`/home/chenkuichen/app/jcv-courses/migration/industry-map/`。本 PR 作者沒有獨立跨模型簽字；Claude 複審待辦。
