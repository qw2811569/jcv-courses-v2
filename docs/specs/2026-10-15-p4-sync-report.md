# P4 主工作區同步交付報告

2026-10-15(Thu)。本人已授權 commit、push、新分支與 draft PR；合併須另獲本人同意。

## 範圍與基準

- physical cwd：`/home/chenkuichen/app/jcv-courses`；native metadata instance：`jcv-code-dev`。
- 共用來源 check：PASS，revision 28，SHA256 `45b28be28a5513c6564f5c1f43713f8c4560d39615636de0506d02231576a15a`。
- base/default branch：`migration/standalone-20261007` @ `2c542fac390f40705ba66ceb5c8424fc90ec78fa`；新分支 `chore/p4-sync-20261015`。
- 比對分支：`feat/imap-v33-continuous` @ `11318da8bc97e046c6e0c1ed20e6f4854b50239f`；GitHub ref 讀回與本機一致。逐檔計算 Git blob 並比對；SHA256／大小列於下表。
- 初始 status：3 個追蹤文件修改、507 個未追蹤，合計 **510**。原始盤點 A **299**／B **194**／C **17**；另新增 `.gitignore` 修改、workflow、本報告共 3 檔，預計總提交 **302** 檔。
- 所有原檔保留原 bytes，未搬移或刪除；沒有操作其他 worktree、功能分支、部署或測試／正式 VM。
- `owner-rulings.jsonl` 主工作區 **22 筆**是本次保留的 canonical；不以功能分支覆蓋。
- 三個追蹤文件 diff 為共用入口、研究權威／既有部署歷史更新，列 A；舊收據與 `.before.md` 為歷史證據，非本次 live 驗收。

## 分類政策

- A：主工作區獨有文字、既有文件 diff 與 canonical 裁示。
- B：>5 MB 封裝、解開的兩套 payload、其他 tar，以及功能分支逐 byte 相同的檔案。新增精確 ignore；功能分支已有的規格與程式不複製進本分支，因此本次不形成完整 IMAP runtime。
- C：與功能分支同路徑不同內容（8）、圖片需 owner 決定（6）、秘密 regex 待複核（3）。保持未追蹤，不加入 index；下表列給 Claude 決定。

## 秘密掃描

- 本機無 gitleaks，依授權使用嚴格 regex；全 A 檔案逐一掃描，涵蓋 token/key/password/secret 字面賦值、provider key、JWT、Bearer/Basic、私鑰區塊、URL/query credentials、curl user、env assignment、password hashes 與 SSH key。
- 初掃 302 個 A 候選，命中 **3 行／3 檔**，全移 C；定稿 A 299 檔掃描 **0 命中**。只記路徑、行號與規則，不記值；命中不等於已證實洩漏。
- 人工檢查 3 個 A 敏感檔名：`credential-group-boundary.txt` 是權限／容量讀回，`existing-auth-access-log-receipt.json` 是無憑證的請求摘要，`owner-auth-confirmation.json` 是本人驗收確認；均無密碼／token 欄位或值。
- `owner-auth.json`、`.env`／`.env.*`、私鑰／htpasswd 禁入提交；本次只引用路徑，不讀 repo 外的秘密。提交前另掃實際 staged blobs（含新增 workflow／ignore／報告）。

| 待複核檔名 | 行號 | 規則 | 處置 |
|---|---:|---|---|
| `migration/industry-map/o1-production-20261009/continuation/revoke-project-bootstrap.py` | 9 | `literal-credential` | C，不提交；Claude 判定 |
| `migration/industry-map/o1-production-20261009/login-500-fix/repair-receipt.json` | 174 | `literal-credential` | C，不提交；Claude 判定 |
| `migration/industry-map/o1-production-20261009/login-500-fix/revoke-access.py` | 35 | `literal-credential` | C，不提交；Claude 判定 |

- `git diff --cached --check` 檢出原文件／收據既有 whitespace（4 檔）；為保留證據 bytes 未改寫，未把該檢查稱為 PASS。新增 workflow／ignore／報告另驗格式。

## CI 與 GitHub 收據

- workflow：`.github/workflows/p4-ci.yml`；PR 到 base 與本分支 push 觸發，按同 ref 取消前一 run。Ubuntu hosted／Node 24（符合 package engines >=22）、contents read-only，job timeout 5 分鐘。
- `npm ci --ignore-scripts --no-audit --no-fund`；`npm test` 包含 `test:games` 與 `check:frozen`。不安裝或啟動瀏覽器，不執行 IMAP 收據內操作腳本；測試只用 fixture 與本機 loopback，無外部 API／secrets。依賴安裝使用 npm registry。
- GitHub private=true；push 前 webhooks=0；既有唯一 workflow 為獨立分支的 IMAP hosted pilot，base 無 workflow。
- 本機乾淨 staged checkout：`npm ci` PASS（3.837 秒）、`npm test` PASS（45.834 秒）：64 server tests 通過、105 frozen files hash／symlink 通過。
- PR：[draft #1](https://github.com/qw2811569/jcv-courses/pull/1)，base `migration/standalone-20261007`；尚未合併。
- push 後 webhooks **0**、GitHub deployments **0**；只有本次輕量測試 workflow 觸發。
- 首輪 code commit `6518a8cb2f88b8accf5795a0db6158e5874c6ed1` 的 push 與 PR run 都 **SUCCESS**，每輪 64 server tests／105 frozen files 通過。

| 觸發 | run | job | 開始（台北） | job 牆鐘秒 | 向上取整預算分鐘 | 結果 |
|---|---|---|---|---:|---:|---|
| push | [38614010303](https://github.com/qw2811569/jcv-courses/actions/runs/38614010303) | 116024304732 | 2026-10-15(Thu) 02:18:21 +0800 | 32 | 1 | SUCCESS |
| pull_request | [38614093395](https://github.com/qw2811569/jcv-courses/actions/runs/38614093395) | 116024588077 | 2026-10-15(Thu) 02:18:57 +0800 | 28 | 1 | SUCCESS |

首輪合計 job 牆鐘 **60 秒**；逐 job 向上取整的預算估計 **2 分鐘**。Native timing 回 `UBUNTU.total_ms=0`（job duration_ms 也為0），不能當作真實0分鐘，**實際計費 UNKNOWN**。已追加共用帳本 `/home/chenkuichen/app/test/.tmp/ci-free-research/github-free-minutes-ledger.md`。

本報告的 CI 數字凍結於首輪收據；補收據 commit 仍照相同 workflow 跑 push／PR，結果在 PR Checks 與共用帳本追加，不反覆改本報告觸發無限 CI。提交檔案總數維持302。

## 逐檔清單（初始 510）

### A（299）

| 檔案 | bytes | SHA256 | 分類原因 |
|---|---:|---|---|
| `AGENTS.md` | 1127 | `4d90e537a11600b3acd490d88d08ed93218ffa5b07cd13b88f853d0a0439115c` | 正常文件 diff |
| `CLAUDE.md` | 3524 | `7b479d712cee85b0e9c4e97f6bc482f988b59e1d557aed73262d0106a2d2b4b8` | 正常文件 diff |
| `migration/p4-release-readiness.md` | 16155 | `ec37ca06d2fb0f89d36f2d286f85535a0c44ae36a15967f597224b80541fc0de` | 正常文件 diff |
| `.agents/skills/course-chart-editorial/SKILL.md` | 546 | `da73f8e947470725b3f1974b3ae2735aeaf1d5ee6550de850af10584f7d83cf3` | 主工作區獨有文字 |
| `.claude/skills/course-chart-editorial/SKILL.md` | 4374 | `84096719a1b5bd0dc7e923123e777d7ff4729103be71a73ab180f61dd1c60211` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-12-backlog-final-synthesis.md` | 3214 | `f866227f10c594ea689028bb0e4f8568b0202197e532b160054f96aeecbfbb5b` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-12-backlog-r1-claude.md` | 4864 | `cfec8f99c1512625209934586ad1b9bb69192c1b22b4a631f32543c0b998f1a1` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-12-backlog-r1-codex.md` | 21537 | `a900b9c6073934fed3ef45a52b42ed29c55903da570ec3ab127aa14cbc08901b` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-12-backlog-r1-pi.md` | 18285 | `372191c2aedc6cd1a4f688c0123c43cadc24bde398e3547ed3b5cc14ab54216b` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-methods-r1-claude.md` | 3996 | `b3d4b9465a2129ef1b2fd63d1d6d4817d2f31f61d9ad71e42249603fcf51245c` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-methods-r1-codex.md` | 22208 | `d5a27c6dba14dc2851374ee10add48b15afdbcafcbba329e699a32f8b81317f0` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-methods-r1-pi.md` | 14000 | `dc8b93ec69b39deb95d843fe6c1dea3faad71561a50c46111b330fe3a22a6e61` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-strategy-final-synthesis.md` | 5363 | `83995d0d0ebc8f03e0c73eb35d75a40177fca4aad3039173e27003277f671db9` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-strategy-r1-claude.md` | 3848 | `89a6ad1928988b8af84afd9b3ab9ba0c556a8efacf93527f80f404ef9a214b16` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-strategy-r1-codex.md` | 22391 | `60fe9675dc0183f66f38343fa6c0a3649a334f658d32810a739d9f444b5bf50a` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-strategy-r1-pi.md` | 14888 | `df46aac58407591d88243c53bf875d5eee79bcb7fa4063379a53834d89a0d9e1` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-strategy-r2-claude.md` | 5563 | `c3e5b40be1a4f1a7fcc1a0b0003948fc7c75c120f03d2c3135196aa4978c9e80` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-strategy-r2-codex.md` | 29534 | `dedaaedc26fe8218405a01c73499602311fbd248fdd6b32469310dc413d532ea` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-strategy-r2-pi.md` | 18540 | `30cc97fa916c18655935c11139765b23468e89862140c949a895a2d41d84f81d` | 主工作區獨有文字 |
| `docs/specs/imap/discussion/2026-10-13-strategy-r2-synthesis.md` | 3936 | `9f27a13b9d5d785269e5dfdb027ac2c9e15bcdef393faade4f209630ce15df95` | 主工作區獨有文字 |
| `docs/specs/imap/earnings-2026q3-plan.md` | 29337 | `f7903555ae422fd0656d7f45aaba42bb880952b5d2efec190ccb8c50a0b365f5` | 主工作區獨有文字 |
| `docs/specs/imap/page-s2-evidence-copy.md` | 8109 | `e9890d293f96a6b6c9d9b1db6b362c7c958140b82dbf9408518636165d4b63fa` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-09-p3c-claude-review.md` | 1854 | `c121c398fb64cb813684ec3f3ae6806be3565827185bea312e53d0d5828eb64b` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-09-rubric-v2-claude-review.md` | 1259 | `8ff993bbea27cd44fc52acaad3c87150f4aa85a591058cb074fac9f8a70476bd` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-09-v2-release-claude-review.md` | 3143 | `4fe526ae21eb0c5fc2476c2a0d3d7419d3baede699897de592976143cf7ea495` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-11-v32-claude-final-review.md` | 2114 | `9a434e437d29ffa53c29ecf2a10dedcbc624f2949373f5c09d72cb6ab2466adb` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-13-earnings-plan-claude-review.md` | 3448 | `44e0ab4cf25b7366fff9790cdfcb8f8e3d0489c6ca3728956b872630c3b3bb6c` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-13-p3-interface-notes.md` | 1952 | `072c8b49ef9eef9b460c8ee38119a1680b45f086c90c6d8abcd0fa45ae54317d` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-13-package1-claude-review.md` | 4626 | `cb4abf10508ad2d97386af62d286bcf447ba2d406a281476066fe87d10559b7a` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-13-preregistration-pi-review.md` | 24209 | `37b4bcf91f6ae4f7be00d1e02329350d668ce0b75006901c2bc55228089507b8` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-14-s2-copy-pi-review.md` | 18410 | `d1d5ef6f1349121107466b17141338c13b57f596b5ad4ee4074348198557b360` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/2026-10-14-v33-go-claude-review.md` | 3549 | `440b856ea70cb528ad6f01fd9244b8454bef13ff265ffa9c6a2afb5693f817a9` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/package1-inputs/2026-10-backtest-preregistration.md` | 20026 | `711fb44bb5ad3e882d5824cf90c04ff64f67602e39a3cc5a7f4d6a6f03a23c51` | 主工作區獨有文字 |
| `docs/specs/imap/reviews/package1-inputs/2026-10-package1-report.md` | 13312 | `f3d1330cb5aa0efd0207f3e8a3693479d2e93678c71433c760bdea0306eddc19` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/2026-10-13-r1-claude.md` | 4918 | `5ee9becd37577a581d0c052cea93f075a5d6422dbd4c11c6f2b9ef272c64077d` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/2026-10-13-r1-codex.md` | 27114 | `9b6ecc3453b523330a8acd799403a8fee95e23b26892a2fd84c01b9ca377ab24` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/2026-10-13-r1-pi.md` | 12312 | `7a69f14c4920b451b8a26f92f4969763af4650cc85b71cf10c66e9798b8c59e6` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/2026-10-13-synthesis.md` | 5992 | `f3edf8317f73306986ae7ab6fe3f504b140c73b0b69c5df3a450255a6b666db2` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/STANDARD-v1.md` | 6612 | `0fd8995f00937042dbe2b59390cbdcf6e27d3211a2b7fe1cd2eba902ded277c2` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/SHA256SUMS` | 5570 | `e45c4141ad3ffa0b1c8b4e2d2a4b337086dd440570c57123a8e4a6d906f7bdca` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202110.json` | 1337 | `299e02ea872bff8cc4683185f2b306a52737a960f296b4fe87e133ac9eb03355` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202111.json` | 1463 | `bd820a3ca8bd2f277fb7157042923ea2d6a2024cf32b5ac390c6c2055700acb5` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202112.json` | 1467 | `bf85da8b2241b57788c01cf3e115cef917ed8b636954e0a9cd9ed45726c0dace` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202201.json` | 1247 | `0a26df6bb7af75b9f4bed4b0818625b268fc95a110968e7caee5c198b690bc3f` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202202.json` | 1082 | `d3cc124893cc9e21db840b2da5546e7259cf2d01ecec29e2539bff850751384d` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202203.json` | 1511 | `54fc822ff7219bfcd774fe83ef26630c6a982ef1ed701aee3863455d68a7eeb6` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202204.json` | 1283 | `305e769163061ba7ad92abc49539a7195f00756f9770cd08ba0d4e1947218941` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202205.json` | 1391 | `62b75c104da3f6ab87f48df0fdcfc6ade4498ab8dfbf8be85b9fc612edc420d4` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202206.json` | 1391 | `2385c58355eaf01f43351c9b0c4f92ab38dcbe423393bbb55a6d3360c818e99a` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202207.json` | 1391 | `772dc3dc45ea7e9ef91b6d24be2df4ba735c10c19cb3ba58c7372d562ebf8ab2` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202208.json` | 1499 | `d899a39f2b5f2c2793cb7e1a214fe78efa705664ee412ddd83c5fa77a006a398` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202209.json` | 1391 | `2b7a7a5515894618cd91fa2ac4770ca5a495de1905c7bca2e75a10cfa960f8c1` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202210.json` | 1337 | `b3c627b7ed57cac83298330f1180c9859c1d822f9190c3b6b83ddbc8fabf0847` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202211.json` | 1445 | `ae617d1884b5b01eacfd702b6b3a03d3bd1ddc38c4be75d838adc35ed5b7a1f9` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202212.json` | 1445 | `9cba2caf26adf62a9820adc46be493f93bf4aefc78ed9db774f1ec0543d3515a` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202301.json` | 959 | `018768cd9c1c0c10e0c49714f8adbbcae3b3a56235016a06c6cc6691bf42191b` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202302.json` | 1229 | `d929a7960112b90f6ffc208a4244103be4c770828701da99ee2325c8aafb9fbd` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202303.json` | 1506 | `a3e2e0b005ca33139306947b937a90691c129eaf07dd321933b452416de3c9fc` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202304.json` | 1192 | `43db8ba0212468c1e98abb0c2d5b6d319962fa40d281d0d6027b1b57d8eb9024` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202305.json` | 1467 | `23e72047d0cae29b9d0ccf18d7a49deb438eadb61ddeb5e643923aa9a96ee48c` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202306.json` | 1357 | `51a8e51e906f1f46f942886f4cf143323641fd7007a4fe53012f189041044923` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202307.json` | 1412 | `489e9622bc827f8174886835aed90eeb4002c9c6d7ffbd4b34859bb40bcae998` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202308.json` | 1467 | `04be02f52261478734e58bbd0ff489f1a798ba6a781f5ac50332ed1953b3c95a` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202309.json` | 1357 | `6a872b4975e03728362b44e04fc4cf5b3d9c8723e638c2a8eeb030ca8b7fe939` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202310.json` | 1357 | `43851a5f90632961ea83b991002e2d01bca47ef4af9a814b0f725010d45c7e58` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202311.json` | 1467 | `a1209ae66f184f75c93e91e902c4a0234e64cead08eb027ded10b722aaef7ee5` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202312.json` | 1412 | `795a569389949ff8600eb7dcf3a4216c82ad3a03f9006b9ebf942dca9247eb66` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202401.json` | 1467 | `51b64d5f62677a0c2efaae1f5c71910bca161d5a6ad94be78594a86b4cf25f1d` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202402.json` | 972 | `951a6fc4b4258be32f0c7bf91a5cf87b15f8cbd816142870f63a57eaea8305cc` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202403.json` | 1412 | `2cb970556199f32434985bf0ec2002ed0d5518f4b366475b5f9608a563ba076a` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202404.json` | 1357 | `f262262224b5c7684239987e62d06f5ed448010634ccf8cfbf8c45e39afd5f08` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202405.json` | 1467 | `d8cb8c72540982b5e0d407a5b8b60c00a547618cb2777280070dc74532ce4d1a` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202406.json` | 1302 | `0919eecc1ed2d978b4e10be423c99a2ad144880824ad7ca4a3edecc14bcb2763` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202407.json` | 1412 | `9c42f9d4ac9651d4f5cfec0430c73a4d582e9af3884455fdf6baa9a4a20fbc11` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202408.json` | 1467 | `c1d65d11b980943eed52efbeabcd7fafdafcc8666ef0bb76a07ffd268514be14` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202409.json` | 1357 | `d1bf366d1cc7be39a59d7f6747fdf9cd82d708edef4793c9b0a8d01f9b0d3595` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202410.json` | 1302 | `ef08355d5696eff6cd74d15339f22a49ddd6a564feca0b9a4148f18064fed402` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202411.json` | 1412 | `5436a915552778487651c480b671a172ee42872d0148b934660c1f58baa3bf12` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202412.json` | 1467 | `68363e456b2df69d234957a738d323610172c5a850811229aa1167445e706c04` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202501.json` | 1082 | `b68eb473328a452de797abc972a2583ca4dee9243ed9ab0375ca9db8023ae0cc` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202502.json` | 1302 | `93782e7b6915382c8daea0475c44ded5a5967c38ee1bbb0c29a9b57236295337` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202503.json` | 1412 | `d05c9f402617757399eec380d31fa695db8ba5c6026169238c8bc231f71f6fa0` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202504.json` | 1357 | `ef86454a1f47e59ad085f188e490bbc6ae5739d2d6936644d605d70b4f191b20` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202505.json` | 1357 | `646405917d6577ffacf0bc7d22680d2df027909a14bf9805b07a84f9ba4cdfd4` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202506.json` | 1412 | `bfad153fde88284e2f8949a44b8a09d9a5a111c829659d8c9604bef70227f0fd` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202507.json` | 1522 | `5d14c053a09aeae1bea2a53dfb073ef167b433c474bdf45b8098357fb79e0f17` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202508.json` | 1412 | `3428c491852ddb69e3832e3c28e6cdf6b140eea22f34ae0f4ebe629a030c1b22` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202509.json` | 1412 | `0e4575e10a61cbd805f7ad33b545acc38a979dd0b6d20a7ee9dac49a01c1a451` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202510.json` | 1357 | `788655a46242c837d39034e40d872ad200a3e062b2e0d75da0765ccf77197c46` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202511.json` | 1357 | `4e81b404452f96145981ba7fae4b678462e15e254fde5026e2904a061f4b204a` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202512.json` | 1467 | `486777723598980366d0288c636c1a77f311869363b34adc9d647f3ed5cb1a9e` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202601.json` | 1412 | `275d5f442f3f87edde04b957938171392fe3f9ed44c24b9e0261e04d1a52e1bb` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202602.json` | 917 | `02da5d4407cfa0b6a4fb59a4836b98e059d4419e8e33a5cb7f318061600a4b80` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202603.json` | 1467 | `3c2bbb9fd0f032536b503ca22e33a1b8e398b7aca64628cae644cc369bf39f1f` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202604.json` | 1357 | `bcfdbd95ec3bcbf455f5a2b2431e9c4e227be1faaa02dcd680036da584bf6212` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202605.json` | 1357 | `5d2452042a7d3bf219bef035cb3a44f43a4343ac4c68e8665bf86f55910bfd5f` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202606.json` | 1412 | `8d4a8ac3cf1d0f96903fb03561ef9d63c3a7b292cf2964221c3ac26bea8d5e6d` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202607.json` | 1467 | `3a723a77ef8ca0f9164771fcb36032208bf85f862ef596177175d7025414d8f7` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202608.json` | 1412 | `42fa3db4285c5dacb07c2b658e426e0d5295ed140ebf38116ef510329d53bd25` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu-3231/202609.json` | 1357 | `980c9985c2f439ae5757fbcac1a43dc867729f6b1ad6d1051ce718f12a6828d4` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/bwibbu_d-20260916-all.json` | 66205 | `a4e8e85d2a32425872c722aa3dc1de951ba30e937dcee60c17b30773837cf9d1` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/evidence/2026-10-14-wistron/compute.py` | 1612 | `1436af1f9b9582a74e67b0a057275e779b3e0f07e225921a560b8ef1c3a567bd` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/peers-v1-codex-review-part1.md` | 18470 | `acd050154d2258306835c143e39fbdf7e3f72410a0a82a685b133fe3c676da74` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/peers-v1-codex-review-part2.md` | 21120 | `f65dd102291c82fb5c8c3bf4327befb5273db2fc7c01c8e15b3b00a1d4a6f7aa` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/peers-v1-codex-review-part3a.md` | 14572 | `357028612c7ac335b8cddda296aef3b690f24ad65f024ee5f69f8510491f7be1` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/peers-v1-codex-review-part3b.md` | 12842 | `30c2302a07278360cdba0dd0846c774f6fc609fab7d709c2744e2f8fed4c70d5` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/peers-v1-codex-review-part4.md` | 25126 | `12b843c3000d8452b12b693fb12ae904ad5aba59202396f4697de3291fb58f21` | 主工作區獨有文字 |
| `docs/specs/valuation-rulers/peers-v1-draft.json` | 18441 | `e77891cde5cd7e36332561519b7c30cc47e49421c531baa6c172fedd48930142` | 主工作區獨有文字 |
| `lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl` | 24517 | `f5f576e3470751a7ca24d61117ee17cf73ba2943f82dac9efa6651db84ce584e` | 主工作區 canonical 裁示 |
| `migration/industry-map/build-observer-input-graph.py` | 7405 | `9d5d1f81514cd99ebe0813cf17f9270387f86a17a312ce2589009906f83b5fae` | 主工作區獨有文字 |
| `migration/industry-map/delivery.md` | 7131 | `d68398ff199898d56663258d1b0c3a0d6d535e00824d4ab5de4087a1973a9b2a` | 主工作區獨有文字 |
| `migration/industry-map/graph-coverage-receipt.json` | 16655 | `7f9b82e167e16052f45eb0b6a3aa7dd3bd6840ed8efad5a1ebabff451078d54e` | 主工作區獨有文字 |
| `migration/industry-map/missing-and-disposition.json` | 799 | `6305bf1c494031e37977cd5e1a46260d5fce8ad26a3dcfe559dc7872eacd40c5` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/access-blocker-receipt.json` | 616 | `e0790c4bcfbd612ddf0f5940260e9f22a664311527bcbe8b0e3732b82bf7ca4e` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/build-bundle.py` | 3121 | `6495855c966b3f89b3c5b437df1d51fbe60f35e311d4a25ec066e06bc1084888` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/bundle-receipt.json` | 266 | `ce2dd2b10b728e9f005ed2d93fbd5e372efb2f28adbac12182e5889a973a6d90` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/20-direction-comparison.json` | 451 | `605797a91d703721d3e59bbd006a59a0fd3812a90b028fab0f49de054193c7a2` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/20-directions.md` | 2435 | `f239ea01c8af6726eb09b5c5e7e959e6921df3a89f79f19ebd0e3b3aa231ab1c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/adapter-readback-comparison.json` | 1085 | `324ffda47b6b53654223c51f1ab7739dd5db324610f50b398c33298fb2035474` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/adapter-unit-readback-final.json` | 2441 | `75c361aef82fd365329fdddea4bf28ed9c0500392db159369c70eb9ef887477a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/adapter-unit-readback-v3.json` | 3081 | `50ad00256eceeec9043ad0fadd23e103fb33ad7e17c51972beb6edc01c5919e9` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/after-bootstrap-revocation-final.json` | 1887 | `7684b1d4013a403544ceff146e3a2cf393849e8b9d1c371d776ff4c63191f5de` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/after-bootstrap-revocation-status.json` | 673 | `d3ae22dbd62b46d0ecf134b640b005c7b474ca5731071263d56d566f6c226f21` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/archive-scope-tests-v2.json` | 816 | `e7a80ceee2094c0bca4673d917ee102fbc3f8aeedd29b4979f62714857d70084` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/archive-scope-tests-v4.json` | 978 | `efaadbbac4c75a660dbfca212b8032ef49f8465736155a1561508e73d5315916` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/archive-scope-tests.json` | 630 | `347374e272b3acc4df36edee4c590627cf0738792535b2f462097d90805bd510` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/bootstrap-native-key-removal-final.json` | 163 | `dad4073f65dc572e8e0426bd29b7b4d6d17e03f7c94c10d27d41c77efb295f66` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/bootstrap-native-key-removal.json` | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/bootstrap-project-removal-final.json` | 269 | `88c7904a67318318f98b620dbb3de062a477329c2e42e69634fda637c81aa7c6` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/bootstrap-revocation-final.json` | 667 | `834c708c470ff39fc890af75cef784fe6e74c2ae4d95edab1ad651e654b4acf3` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/boundary-probe.py` | 804 | `96b176bde0ce69eb7591794e5443ea424b385ae4f8d0e7cb99a8fed7ff028eb5` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/claude-review-initial.md` | 11292 | `7653612fb77a34223950a8d7751a24e19ef9814999af4dea650ea3d994741c50` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/claude-review-output.json` | 14205 | `e356f8c15dd98a5323c9e07be4cf5594c481a4afc6d7037ee33cae5038f7f985` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/claude-review-v2-output.json` | 7306 | `64f373d1099e54e4f8cd795be65a3a3fa183fd9a90a080534f37c5074534edda` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/claude-review-v2.md` | 4470 | `908847fe955bd20b06bec47741a22fa204c19de18fceceb706337dca11bbf06b` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/claude-review-v3-output.json` | 4667 | `dde97f5d038652d1ea37ea43bbd4be44fa86de9fe66b628891110de847b96b46` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/claude-review-v3.md` | 1841 | `df4a73c8bd10a49028fecde4237a6916307d964767f588c0b29342d854d9614a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/claude-review-v4-output.json` | 3671 | `5dab5721585ff61510edb85739e36bed8216620ef1d00f585ee38cce2ae7470c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/claude-review-v4.md` | 886 | `ebd38ff913ec6f609083a127145421c85e8dfd1185e5576c55db55c87772bf9e` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/credential-group-boundary.txt` | 162 | `3b14a19c50caa33e23d0ea78da3a7e31587b71fa53a5ccec1cb01bd870ce0b4d` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/current-packet.json` | 68203 | `33b4fa0f73a0613126fb6443e57533018aa23b5ec94b845105137a73a9bd52d6` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/current-release.json` | 929 | `13a52ea6f91609f0858a3d65ecbbf89a73f3d1575dd19b075d71376b7fd4dcf1` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/current-run.json` | 28638 | `90ce0fe867f24dca4a5d33c6a56def685fd9da01be024d6ad794556066a831f8` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/current-status-final.json` | 1887 | `7684b1d4013a403544ceff146e3a2cf393849e8b9d1c371d776ff4c63191f5de` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/current-status-v3.json` | 1887 | `a25914878eb23909210350318ae2fb00f4ccd7942d8eb2022f663cb27d18ae0b` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/current-status.json` | 673 | `d3ae22dbd62b46d0ecf134b640b005c7b474ca5731071263d56d566f6c226f21` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/deploy-key-replay.json` | 764 | `a78a4c14445b325cd8773652d5ec3d4ef330e9174a2b68d5fd9e0f99cc008075` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/development-address-reservation.json` | 3 | `37517e5f3dc66819f61f5a7bb8ace1921282415f10551d2defa5c3eb0985b570` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/development-timers-active-final.txt` | 14 | `54233fea09439225592caba48eaef86204f35acbd98a0a8b8672f03f9ddc8cce` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/development-timers-enabled-final.txt` | 16 | `7fbdf9200d60f23d3a414b1f7b3e081c6ee890161be17e0dcd283add41a8f361` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/existing-auth-access-log-receipt.json` | 196 | `3f7f7ab9744e9a06ec4bf67ce7cc4b176b76045887f3aaf8d2bfb3826bc716b6` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/final-adapter-timer-readback.txt` | 570 | `38de721f18ceb05765006b9a2b5c119b44455eab16344606cc1fa4952f8d467a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/final-evidence-manifest.json` | 2279 | `eeb95d49260c525681a6e20873b3c289be4af675e6c3d7d024e78caf689fa053` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/final-key-tests.py` | 2194 | `96dd080e45c80bf52ce7addcd93a3660dd81aad944805b679c985b14fd7d937d` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/final-runtime-readback.txt` | 28980 | `ebe1bb01e891325d5f7c999d7f259511740bd6459878364b8fc7ed403675fcbf` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/finmind-day-counter.json` | 91 | `01783a963a99ebd7624a893c4fdc85ad704d8299a424674843521fc6beb36399` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/first-fetch-receipt.json` | 28691 | `33ac076bba3f3c1e0e05ed4f994b99e6aa50e5d91ed91c1bf76ff3f285d94c10` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/first-packet.json` | 66449 | `57740f5b6a44f2e36141824383daf9c2101beb190062025e566677b5bc0dc253` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/first-publisher-ownership.txt` | 1458 | `aa6189f33dd894dfb6e63db091acd8768d989d6a96563ee6ef64fe78d7a78b70` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/first-run-output.txt` | 4926 | `96ddd947ad1273ce1b8476cce86ce2b1aaa050381291236a05b404666b309cc5` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/http-rollback-receipt.json` | 2052 | `96497c13bb483929ccd5d043ba75c8364f82ab2777423cca7ded7e16b56f8e5c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/http-rollback.py` | 2562 | `55f2549ec6c19cf3108ed314ff840b8e499d201659c4f79b63b480419f7a44db` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/install-initial.py` | 3336 | `fa05c779a8eff4b5e1348baf9a60674ccac8058c8d9afc7a1a78dcceceb59e78` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/install-key.py` | 3182 | `13a6b915260797ee95517fad853d709d2b6161645e9e16add5a5d562e3fbf5b0` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/install-route.py` | 1643 | `f5a918f5588cdd9e01a89646e29c756e2cffbdb12a0fdd4427bf0f408ec1fdac` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/install-security-v2.py` | 2353 | `f8e194635aa6bbc902886473959758b5da591d38f0790e998b35ea3e87990db5` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/install-security-v3.py` | 2263 | `dae940c966ef46b22af69fd365d16a9b4eb4679cac3fe31983f63ccc239c6dbb` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/install-security-v4.py` | 2263 | `5120b918126c7a7a3dc0bf94714c04cd333c5aa02e9a6979af94b9fe5cda10c9` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/judgment-bundle-receipt.json` | 919 | `71b220c5ac462c56f4b95f17922f72c26ec6b2585b3ca7dd3a965c9e3ba457e4` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/key-denial-final.json` | 1287 | `4be76c71dce6650c5120054287267dd5b352e53d85ac61051322661e9128bafd` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/key-denial-receipt.json` | 1426 | `0c4cd70b852009daf03558389e8bb37b29960b3d20def652f21436bb87277c66` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/key-rollback-final.json` | 2245 | `7e3e698849ccdd38b56d7ba5922d1243d476056a34500336b78a01b5ee4aa982` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/key-rollback-receipt.json` | 959 | `e5f86669c1b37300fd5f1f3baa5427a1157f99d55b2d27d5927b74f595e7f01c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/key-status-first.json` | 653 | `5763c310b9c57dbf7e32c38a19d589a115c785d0f3e066080f8e780378fe3da5` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/native-adapter-shas.txt` | 409 | `262990aae65a8ae25b5b43d75d1fa920d8e2da4a92a78b1ad6d37e274b9b5d70` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/native-permission-sudo-receipt.json` | 456 | `bf2891cfd319b54384a2369f8361fbdfb9064bc995c44731b3b5cfe96d0ecb38` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/nginx-user-payload-receipt.json` | 1242 | `a5e1aa4620ca9fdbaf31bff9f4ac175615cec90db472aff09c98b6feed35bac4` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/nginx-user-payload-v3.json` | 531 | `854b7f5d76a16813720c5c13073b4abc5d24f05676c2711aad4f40ddbbd4ed20` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/production-publish-readback.txt` | 1940 | `0049d0ae337ca705a91262bee16eacd01e9c109b47cb89de939d24ce0432f623` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/production-receipt.json` | 1674 | `2fe3e69ea0f7fc1beec538a37b59e315553c4a296bfe1efae311afbd48afbcf9` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/production-report.md` | 17185 | `e7e4dffe7236c50bfba6d4a973fd3681dea24a0b53973f0eadcdfdd79b4cac37` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/production-systemd-before-v2.txt` | 2131 | `b53b41b3e0137c531b896cf9e8bf4f617d62820b89928ba20148b1aefd694c9c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/production-systemd-final.txt` | 2591 | `9b5e111a9c1fc41811d1bfb9ebe33fbbfce46ed869407d791cd517ed60f57ca8` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/production-systemd-v3.txt` | 2475 | `c6bb14edd7187a579c1a7482c91e1770680efd1a0af99df3089036c9984834ab` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/restore-after-key-rollback.json` | 823 | `c1bb72e8153f0a83d3b493bcbe1281ffa5822140fbf088d814b251e60451f7ef` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/restore-after-rollback-final.json` | 2063 | `3ff251ee07bf8c8e901ab1d25f9df48126af14dc28d67935aae3709cff995e50` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/review-brief.md` | 2820 | `f0be8c93454fe83911463a58e2512776a0c8103da4103e803d8da48b80d00c14` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/review-v2-brief.md` | 2792 | `5a7484028180752a325c6d3a281b1601ea99b71697ccba0e302b8ffda6bb64f2` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/review-v3-brief.md` | 2118 | `7feb499caa132130719591f01c9b5a97edf4f29380b2fa28247a3dfaba8f7b18` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/review-v4-brief.md` | 905 | `7f79bd7334ce306c9a0172d6e7d4483af9ea27bab202ad4dd48b46734aa3b849` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/revoke-bootstrap-native.py` | 588 | `5a55d7c2210f0bc6c2fdeea397eb0fa8ab8aecfb61915d117ef46082179e519e` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-boundary-receipt.json` | 126 | `48fec91569607d1c0292160aed56fbaa1f57a6e6d8430ac6d0842ff4cf64107a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-receipt.json` | 182 | `2153bac58be9b56f01101f2c03ced957e43db941553f1bded179cf8624f5f8f6` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-selector-receipt.json` | 556 | `26947b8a1a9b25356029cb6b7f93f8af3a73531d92fc51212ac4e40c12654c80` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-selector-test.mjs` | 2233 | `b6bfd0b5f281d14f2811358c03cbddce7cec4cf2859b90b914b7cbf00396ac16` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-bundle-receipt.json` | 549 | `52780aae1b5ca70f0d83c6532dfc3c02cd5acc502a2e99ad993a53245c67f297` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-deploy-receipt.json` | 2003 | `1014e63f2c40a1e2892baeb4dc963fdd3d677611c702cc9c8fa0b019c3a21d71` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3-install-preflight.txt` | 597 | `0eaf26cf61cccabc4ad36878bbe393bea5855a4815cffae971c19bd9955c2770` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3-install-receipt.json` | 1182 | `f855e2b86d5cbaac1bc53de103d280610313a87d4d5abe6c06538c8207cc9d2c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/imap-admin` | 11613 | `d48c1ba9d8ad8f3eea719abd2bece001ad0cb3e53418503eb8a4495524e05388` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/imap-deploy-gate` | 912 | `bf8332bac43cab8dd5cd6592cdd9ece3606aff4f2d25661a09fd7a53c2c423c7` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/jcv-imap-rollback.service` | 496 | `8bd8d7a985985c5e7b75444dac835d8dcba080027233ce445fa17271ab02217a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/jcv-imap-watchdog.service` | 502 | `7eb92da7f196c4aa4194d3a6841e175f202437e772019ce70935b4b314aa8d10` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/jcv-imap-watchdog.timer` | 201 | `24d87dc3dc38f760afa421166e81eb980dccaa3e363ca4f43aca3e296671e89e` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/jcv-imap.service` | 578 | `39dcf1bf88e9dff0e4776967fe707859b9da1c0ca28356f0626de5c07fa0f19b` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/jcv-imap.timer` | 332 | `8ed9dbb92370c5c4871d77dc2949d63872534b1a1a564bc596280324b9a64f7c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/manifest.json` | 1624 | `69df777a382ec14a445eac51858c583b4006c4f5aab5c1eade7d4782ee9f893a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/production-maintenance.mjs` | 940 | `201e53f4978cbdd87645ebdb0ce5b5bfec08acf40609e422169f2b79c662e542` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/run-production.sh` | 1097 | `468947ede9902894537b2d50e0b78031f6f4cb97282ecf4cf6ae8a9d72def17f` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v3/site-permissions.py` | 412 | `ded76dd470e27cda6b95e703dace3625cfc76220a0ac536d94c262ffb4111957` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4-install-receipt.json` | 1182 | `5d6db4b8a71223959801d05a6f92a147ccc56cbaacc607a5a32c21dc4496fccf` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/imap-admin` | 12292 | `77ede35a30a55bfeef5f69f6dd06c1e3ec0b759343b410052855a457583c3f1e` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/imap-deploy-gate` | 912 | `bf8332bac43cab8dd5cd6592cdd9ece3606aff4f2d25661a09fd7a53c2c423c7` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/jcv-imap-rollback.service` | 516 | `0c482b3aef0881edb46bd75254c9fe7fd74f3bb1e31357e628630a8fda30f25c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/jcv-imap-watchdog.service` | 502 | `7eb92da7f196c4aa4194d3a6841e175f202437e772019ce70935b4b314aa8d10` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/jcv-imap-watchdog.timer` | 201 | `24d87dc3dc38f760afa421166e81eb980dccaa3e363ca4f43aca3e296671e89e` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/jcv-imap.service` | 578 | `39dcf1bf88e9dff0e4776967fe707859b9da1c0ca28356f0626de5c07fa0f19b` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/jcv-imap.timer` | 332 | `8ed9dbb92370c5c4871d77dc2949d63872534b1a1a564bc596280324b9a64f7c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/manifest.json` | 1624 | `424a896f9e3db655cad7b384d2057a5bb7813ba70db6e33aba10c4410a5cd751` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/production-maintenance.mjs` | 940 | `201e53f4978cbdd87645ebdb0ce5b5bfec08acf40609e422169f2b79c662e542` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/run-production.sh` | 1097 | `468947ede9902894537b2d50e0b78031f6f4cb97282ecf4cf6ae8a9d72def17f` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/security-v4/site-permissions.py` | 412 | `ded76dd470e27cda6b95e703dace3625cfc76220a0ac536d94c262ffb4111957` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/ssh-admin.sh` | 273 | `c756034b0de715d5194616816063e8eecc96727100fa774adb796ea8efc203c7` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/status-no-gcloud-v3.json` | 1887 | `a25914878eb23909210350318ae2fb00f4ccd7942d8eb2022f663cb27d18ae0b` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/status-no-gcloud.json` | 673 | `048883f814fbaa9dc368d0bcc6e090033f42d25e2b06d266eb4567f17c0c8625` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/sync-no-gcloud-final.json` | 2063 | `3e4b10b15cc051c4b41ebc011cbbaac2d3ce0f32ee9ed47d93713e28f940450c` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/sync-no-gcloud-v3.json` | 2063 | `7469e9fc2fb42709713d9b841ff7f74d3dc230b1b06f8425b1951ffa595a8eac` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/sync-no-gcloud.json` | 823 | `2800fb690bf2bcea6a1db00a44648266ef4c248ff056770fe918f15d23ba733f` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/development-disabled.json` | 1727 | `03f0c7d28d51893d5ffd16034b4b05fc1795a601518bb2f8cee9ebd877948dc5` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/documentation-check.json` | 510 | `22b52af533c3fb93468307315deaab058e56c472f394583ee1aa1ddad06ed857` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/final-status.json` | 2367 | `9af9dc3523a524f62a7ab056d34ba5407e5982ad0ba810acea5d7f76e2aee3da` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/owner-auth-confirmation.json` | 299 | `a4c773a681bda6849097ee9ebe6603a05947666e34070ee52597517d68700171` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/p4-release-readiness.before.md` | 15073 | `5635e61fafe23d824ef7910791419213fec809f911901e88791f217cee451f88` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/preflight.json` | 3971 | `d7b87d0ceab667793ee83f7185bf80ae4bd7c8a034cdde7d5f60882557c4304b` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/production-enable-output.txt` | 614 | `81363b04bc4f6da31494bf5ec4596c7f08b8bf7ec352aed423e5107149d383b7` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/production-enable.json` | 2486 | `3ab35732bfd491f2131eb5673a8cd024cf6b6f84fbc59a2b18f780f4f11aa67a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/production-report.before.md` | 14530 | `435cb97ed53c929627a929ecea7b62c26f67b14b701d916d7e15b686bd2bb859` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/production-status-active.json` | 2001 | `4e23939cad5872ebf8631ac1e9032aba6be144b27316adef83b24a5f2282f6d7` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/continuation/timer-cutover/temporary-management-key-revoked.json` | 486 | `0bc41468fa7d2df9e4b8cc091e5eb7db146cb272258e3b6798719e4b2171062a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/deployment-status.md` | 5501 | `fcb7923b03c74390d36efa0d9e4830227de2332e9418d91d23968c7f240df345` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/expected-scores.json` | 4787 | `710377c3e66964744aa140bd5602d33863464b98207620fd55b315472d46ea26` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/first-release.mjs` | 2467 | `5d0db2bab3aca566662c4e8c5e909c968a645dcaf6da052f44a0ac09ff0c6aef` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/jcv-imap-watchdog.service` | 451 | `d4a1351e5d64f93206e188d3868adae1b0bff68157bdd4e7c0bc7aa88ee60c19` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/jcv-imap-watchdog.timer` | 201 | `24d87dc3dc38f760afa421166e81eb980dccaa3e363ca4f43aca3e296671e89e` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/jcv-imap.service` | 527 | `1e2c716fe23a45de9f5583c0fe931aac63168777a8da8acbfd1b6cb50670d33a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/jcv-imap.timer` | 332 | `c00a9a4bf3e2c7726f4c7bb39e949a1556945816735d837888f78d4cb5d0ccfc` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/local-closure-receipt.json` | 1017 | `798dc11224c34eb41cb720b23fff328e6626bb8a6dbe7a8b89ae997471509b72` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/login-500-fix/attempt-receipt.json` | 2792 | `86cf2e71cb60e33c5baf6dd86592cbf73ed70a4b2bca9bfe5a3f508928878f17` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/login-500-fix/cleanup-receipt.json` | 773 | `f711d1d74e81af25df21c476c5b03dad62002737e6c29e91a19281bbf987947a` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/login-500-fix/external-after.json` | 413 | `23aca7ef5521766b4df8d30dc48a1d331a530cc4f55729ea8247655f019cb0df` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/login-500-fix/preflight.json` | 2453 | `c3351dd2b869fd09bcdfd057d78e7d3f7879fa59b24c3c48d04c7969b92c56ed` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/login-500-fix/repair.py` | 8473 | `de72a4ef542ddb30bf960c85b1ea0233ac77927b749252cd3d56cc19ca70d300` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/login-500-fix/report.md` | 2937 | `78fd5338eac33b47a55894d96f0dcbff3830ad36f26a7f2fa0089f38a48c8c9d` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/nginx-location.conf.template` | 1565 | `fa8f59d8b2604673d6dd497a578c8abfcbf8a08d47c0dae34e5485aabd2f68d2` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/payload-verify.mjs` | 2310 | `1875b835671bbcf022ad6325add5b1e30c7f8d91c38fe4cf4934d1e40b6eec63` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/predeploy-public-http.json` | 680 | `38c68f83e252bb1f83d258ff27bd53910317817392bee6c3b9d3dca268dfc6b8` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/run-production.sh` | 1437 | `4874f988ed8a8b05abfda1854d83147cd818340793a762d7e21a4fd35b8cc97d` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/source-files.json` | 8803 | `7807ba181af6036853f2d222f651bb39f2d6ab12d859632f469162adaf129661` | 主工作區獨有文字 |
| `migration/industry-map/o1-production-20261009/verification-summary.json` | 378 | `8c09c3bc2d4bf8848a4ce1bcd051ce462d0cd2cfab9ab7553dc2f74706a673c6` | 主工作區獨有文字 |
| `migration/industry-map/offsite-backup-proposal.md` | 6223 | `ae018702129b1de29ab44d21eed2272b2cf7caa826668bab26834c77e9660800` | 主工作區獨有文字 |
| `migration/industry-map/p5-commit-with-hook.log` | 13098 | `7a3ac712f8bdf1b1b881a8ac01e314ab4a05a1106412f38f6f29fda46bf24ac0` | 主工作區獨有文字 |
| `migration/industry-map/p5-commit.log` | 12455 | `1294609d01118c3ad4edf4eb51fdb56b335a0cee4c9e91e77f8978edb2b12ba8` | 主工作區獨有文字 |
| `migration/industry-map/p5-copy-receipt.json` | 354 | `6586268a1e247526f8ca4ce56a56bd3d2e983ff6b6c7c62dc8d4d3672dff34cc` | 主工作區獨有文字 |
| `migration/industry-map/p5-doc-link-check.log` | 105 | `a6ee0d12778b2ce392e6cc2deb9315f6adec039e3996cb6a0e9ac67a61ac64ec` | 主工作區獨有文字 |
| `migration/industry-map/p5-external-commit.log` | 1815 | `47907519349fc47c8d8103a3d920afd5ecb29fbd87ebbe8c37583a9b5d79a6f9` | 主工作區獨有文字 |
| `migration/industry-map/p5-local-static.log` | 83043 | `aeb753051d75759afe935ac532f5d0a03ccd3cd134e4d354ca61e9c5c705686b` | 主工作區獨有文字 |
| `migration/industry-map/p5-npm-environment.json` | 197794 | `b243817e51657ada790ef8b2f9ea3b0c8696e6c3e5b107bf1034539da64a6172` | 主工作區獨有文字 |
| `migration/industry-map/p5-pr-body.md` | 3567 | `09a3ef51e0362106bd9387f03f67e4e67fb1773dcd2c0e8ff21d553fca961a24` | 主工作區獨有文字 |
| `migration/industry-map/p5-pr-ci-receipt.json` | 729 | `f9c1ec602986d7dfa8867c17c2447df4b7f12be0c1f87a8b4d66c8975d15f805` | 主工作區獨有文字 |
| `migration/industry-map/p5-pr-scope.log` | 1428 | `60d436f603b0484c646ece6d2d2ce01a1434982a60db0116943e5f61eb2a71a6` | 主工作區獨有文字 |
| `migration/industry-map/p5-pre-commit-checks.log` | 768 | `d67d69d341175208cb3897032058e6d960e8f36de4627868726d5dfa53fa46ac` | 主工作區獨有文字 |
| `migration/industry-map/pi-semantic-check.json` | 973 | `46d70f80aadcd9e62bb2b62d3c9d8aa379b7f298874bb600ee9dbd6f908c61cb` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/before.txt` | 929 | `549e0edd277c69046be1b8556bccb7626abc7bc2aa5ea8f498201fc9f49b1517` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/firewall.json` | 358 | `ee3991bd8f30b4dbebb3b01c8e717b3aa5797e5805c218bbfeceb722a79b5c17` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/http-early.json` | 5791 | `ca669055339136fcbb49f9152139c9ae83b3d4ca3f8cad66a1b9a073d229accd` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/http-final.json` | 5784 | `d1498c4cd10f86a15b0c6aed86c42946449c90a2ccabb276f6e15422e1076d44` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/http-full-initial.json` | 5781 | `fe96579d8616d85a01b0a83ddd5c4ffe3bbbf5a41338fae6c04727a7245a7b89` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/http-program-drill.json` | 5784 | `e6f571b997d477cfa296dc0c3a1f043394b1ed5013e1c7edcd2677ded2a0797c` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/http-rollback-full.json` | 5781 | `adf1bf7940b28b9c37b8e0337a1af1844c0cae048ccdd3c209dda7f2b4686f59` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/http-switch-early.json` | 5791 | `ca669055339136fcbb49f9152139c9ae83b3d4ca3f8cad66a1b9a073d229accd` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/live-staging-metadata.json` | 925 | `73a1e91a8e368c97da77be26649b3c8aaf4514e8c378160883c89df48993f1bf` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/native-final.json` | 42451 | `90e8a569bbb8c5a649b535603c09c3995390985b3235db2f66d9f42bd96a379a` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/negative-gates.json` | 231 | `470910bc181894250315aef630e8ad25899d534568ae863f893c8754d67a3b7c` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/p2-before-final-deploy.json` | 70 | `f28d0d3343f4bcf7e782e062d3940ad10c399e7b722256cc89ce567744af3eb9` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/program-rollback-drill-input.json` | 281 | `edc564b2d2ef90c840343db012a21d6f24f789b7d9429a6f16141a49f5e3fd73` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/receipt.json` | 6491 | `e35eff63850bec61f92303ec32dd04c9ef7b93697680c68a6c9998cd7d904209` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/report.md` | 2920 | `5a7b4ce1f21e289716cb5a021156ee47454b1f1b3db62725c240d26dabdf2ec4` | 主工作區獨有文字 |
| `migration/industry-map/staging-20261010/shared-context-test.json` | 132 | `0bce1088efcbda173d08cd9840136578aacb3dffa72b0b4e307ec4d31ad96ac0` | 主工作區獨有文字 |
| `migration/industry-map/trace-observer-inputs.mjs` | 7843 | `909574cfa8c29d173f27e9b48f376a82734d695bd9b5e79c50592a00cd6b26af` | 主工作區獨有文字 |
| `migration/industry-map/verification-environment.json` | 716 | `576ff00be977f5bf8b887f56099837452a4b2fc9d42779cc72c2dea8229d6fcf` | 主工作區獨有文字 |
| `migration/industry-map/verification-receipt.json` | 947 | `ee8c593c41c4b253a864af02e593595bef5bc5b8ab37d29d4a6a65415f0a5346` | 主工作區獨有文字 |
| `migration/industry-map/verify-restored-content.py` | 1810 | `c5fe0c74228da324b53279e6a87442b80839f3a573ab58534a500374543654f7` | 主工作區獨有文字 |
| `migration/industry-map/verify-retired-manifest-final.log` | 288 | `6410bf2beb5f93bbb8bb4bebab2da630dbaddaf859d05db1d579b34b83e7082f` | 主工作區獨有文字 |
| `migration/industry-map/verify-retired-manifest-tests.log` | 798 | `23c6c33f82c9532dd636d1ce3d60dacd65d5526211a9f6d81baa120e685d1038` | 主工作區獨有文字 |
| `migration/industry-map/verify-retired-manifest.log` | 213 | `3cacc477bce7502e802c526e859fb30cfe42881306df9aca776f8f7a8d5db2eb` | 主工作區獨有文字 |
| `migration/industry-map/verify-retired-manifest.mjs` | 6282 | `af3e819c8a56bab61b91d0f94aa1e70477cf232d8a19aaa679a330e9da70fcef` | 主工作區獨有文字 |
| `migration/industry-map/verify-retired-manifest.test.mjs` | 4331 | `f13e4bee8e1b54226c638e4945dd9336999ff49be9f1b643d9e7d6437e696225` | 主工作區獨有文字 |
| `migration/industry-map/workspace-preservation-after.json` | 701 | `fcd2ff397ce36e25c06f6291aa2de5df3ffd44404c68604dda327ae12b70096f` | 主工作區獨有文字 |
| `migration/industry-map/workspace-preservation-before.json` | 10514 | `c26b44b20fdd0fb8ad41c88daff2b431ad931fb98d4ca132c58aba275830d703` | 主工作區獨有文字 |

### B（194）

| 檔案 | bytes | SHA256 | 分類原因 |
|---|---:|---|---|
| `docs/specs/2026-10-08-industry-map-autoupdate.md` | 67958 | `901bfcd7f6931b196c8d4ae17ade278335a1e1ab220d3a7f83abbbd86d96fcc4` | 功能分支逐 byte 相同 |
| `docs/specs/2026-10-08-industry-map-autoupdate.pi-review.md` | 35004 | `a4abaccf780971a8d7f103a97c167dc850de9f4801962aff62fa5ea3619d2809` | 功能分支逐 byte 相同 |
| `docs/specs/imap/discussion/2026-10-08-final-consensus.md` | 3586 | `1dc6307236ef804908df447d6b4ee50d1eb303327f5528368ccec520ca0ba198` | 功能分支逐 byte 相同 |
| `docs/specs/imap/discussion/2026-10-08-r1-claude-proposal.md` | 7415 | `3679264bc5194676bad222cf753173c4548b53d3846009f050503ed776ff67e4` | 功能分支逐 byte 相同 |
| `docs/specs/imap/discussion/2026-10-08-r1-codex.md` | 29158 | `ed9e0d85690adbaec2e462ad027ba9d3c91363f23bc24303f255568aacb46db7` | 功能分支逐 byte 相同 |
| `docs/specs/imap/discussion/2026-10-08-r1-pi.md` | 28891 | `38ac9113c3315d8f265d777a779f3ab099ea400cc2772ab52cfd5c16a81e8f70` | 功能分支逐 byte 相同 |
| `docs/specs/imap/discussion/2026-10-08-r2-claude-synthesis.md` | 8059 | `db2971fa218969ea87bb32cc6f5f69d9692823eb7f56577c0178426754cfa629` | 功能分支逐 byte 相同 |
| `docs/specs/imap/discussion/2026-10-08-r2-codex.md` | 9757 | `456658047d8c0bbee1b0532445144704b5352453b5259457b9bb425a76dea0bb` | 功能分支逐 byte 相同 |
| `docs/specs/imap/discussion/2026-10-08-r2-pi.md` | 13786 | `ff0fc5edf13bd34ddc9c745b4fb9ca209a11f2abe16643e902edd23c6a53feb0` | 功能分支逐 byte 相同 |
| `docs/specs/imap/discussion/2026-10-13-methods-final-synthesis.md` | 3209 | `703b7c2614bc82bb2449339626b1fb54806ae944ce458e6335a2f0dcbd29dba4` | 功能分支逐 byte 相同 |
| `docs/specs/imap/p2-migration-policy.md` | 5287 | `8cb8f43516713f00e3389093c15e1369d5981145f7456d003ab7fad11b90f990` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-08-p0-claude-review.md` | 4126 | `5ff8a4f090f0a0b2e2b451b95ceb1a1d9a18286da23ddc8f6fb06096aedd002b` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-08-p05-claude-review.md` | 2041 | `9b91300868ebc46b064d7fdf884dd16c95fe6b098b066dd3ac02b206f16e5f8c` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-08-p05-secret-triage.json` | 52646 | `e1c56a3c7de21d4aaac92fd7740cf59c7b46facb99ead96c34f38b6ac777d14c` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-08-p1-claude-review.md` | 3098 | `3702737f7850afda7e9fec20448965700eb5755a43cfdc71f4a8d9eb79ec48c2` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-08-pi-a-claude-review.md` | 4357 | `ac576c1a2e5bbb3cd1b6e3a48d3f17a92d6516a58ce82860d4dad719b8700c69` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-early-run-claude-review.md` | 1835 | `d331fa0f30cada899ee17028f4d840f1ed409d2e19365d215a54a541d8be18cc` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-p2-claude-review.md` | 4529 | `da352dd1d736a20f7232eea27d4846a009c694753059db320b4fb3bd2179ed31` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-p3a-claude-review.md` | 2355 | `948c02779be021b9a4421d85bcd282de36a94cf6243a9b882357b3d4d3a43836` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-p3b2-claude-review.md` | 2059 | `21fc27eac380f2753292947bc8bbf46f0696da96827699f4ca90d242866099cb` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-page-v2-r2-claude-review.md` | 2192 | `507ba45b27eec75fa5b0067f48f8a84bda8c48826c0e255f948fc6405f6ffabe` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-page-v2-r3-claude-review.md` | 1282 | `06ecef077a5cc4c7ce8b26e7513ab1048e09b3fef7ae183911bc40897c614177` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-periodend-claude-review.md` | 1632 | `062e8df34dea339dec748d38077db9c15e7a76866f0a76564ac40768b30055cc` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-pi-b-claude-review.md` | 2340 | `cff15c9d418ce3aabb595badcb9f6c9f0b25927db8ce10a8827c836ed1ce7c88` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-pi-c-claude-review.md` | 1887 | `9864b86b09dc881ac3f8442fe9fe1bf7812fa903afe01a5db4d22ba3813c8713` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-pi-d-claude-review.md` | 1334 | `7c4d92942010f57ec63bfe086d3b137048737e0a84588610c185d9210f5280b1` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-09-pi-d3-claude-review.md` | 2428 | `09b9821bab0cb0fe0770a3c3b8345fc50734644c1b5d0842bf1e24e75d8c6137` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-10-v31-audit-r1-claude.md` | 3588 | `43850586205e631087e79417c9d0931c53876437ac1fbfd0ec14ef8ff4375cd3` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-10-v31-audit-r1-pi.md` | 27405 | `8e14b1ee860a65fe102914cd2de68dab401df8c2be07c04000d00e838ff8f4bf` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-10-v31-fixlist-r1.md` | 7228 | `53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-13-p0-b14-pb3-claude-decision.md` | 1981 | `0cb5d4ae158903b231482760ea734979cb9705c738e040fd3343ce16a2e77a41` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-13-p0-b14-pb3-receipt.json` | 9599 | `916db032482db97a38c24326ece0c038b39f13fe01c207bdc4c94abc33230e5e` | 功能分支逐 byte 相同 |
| `docs/specs/imap/reviews/2026-10-13-p0-b14-pb3.md` | 7760 | `4c7be5bbab0f44a817e28fa84281b73e1a972879fd5a08496f9b91b896e3bd1d` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/lib/packet-projector.mjs` | 9363 | `9d2798811fa591ed0b11a59f823721593ee2cd435c1f4c3f417fb2297c4d4005` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/lib/packet-projector.test.mjs` | 14627 | `b1d8a7a0c3d252104ca4ac5f0ba46c7ace3dd62334add51705d1b43ead3a6ee0` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/lib/valuation-math.mjs` | 15372 | `7ffb1dcc711369c0d68c1655c0220e6effd81ae6bd4894b98caf0cb1bf2b440e` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/lib/valuation-math.test.mjs` | 40458 | `833139d79d40abe61f087adc519b8bfbafce454835021ce0e293dc95716af4b0` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/charts.mjs` | 29191 | `e42cf1ecdca730ea53d0624a50fbf156f5ef6cc3f615d04de7fb046ef5085405` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/charts.test.mjs` | 41975 | `ddfcebef1ea3a6d0c2c9d390b4721380cdec90cbfebe0598a4430b8856e0a2d5` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/LICENSE-PolyForm-Noncommercial-1.0.0.txt` | 4563 | `ffcca38841adb694b6f380647e15f17c446a4d1656fed51a1e2041d064c94cc8` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/README.md` | 687 | `6e83562e1ffba2279695fcc71084613ed8309c81f78d6af58de5fee9441872d5` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/SOURCE-COMMIT.txt` | 41 | `b38aa6f6eb50418efcfbc93f6b897b3a1381d638af495a6b7f5959af97737c30` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/basics-gallery.html` | 49417 | `1d01c8695b6b8e921de142cef0de66c10802a7a3ef38112b049c0c2f1eb35fd6` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/catalog.md` | 13776 | `40f361ade4b40896a52884296cd3d5753c896f6412bc240f7a3718f49a1be7ce` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/color-presets.js` | 9888 | `6ea2503665c85d0e49b51a09aae69c2cd062653f9050c16e317b3447fe85726e` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/lupi-gallery.html` | 58153 | `158f9258a111f299f18774dc0b2d48834f0c3c49bf77aafbbf57380cdc407bac` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/mono-tokens.js` | 10427 | `fc44eb4c24c56bb42514c4572db8d8883cc26eddae1556b5629e74855205f837` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/render/vendor/lieflat/report-09.zh.html` | 23095 | `49dde207c8c16231e261f25703c734b6580df47ff5f470035bf4a4ab3bda54b7` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/research/rubric/2026-10-09-negval.json` | 6067 | `a8dedafa389b69bcbd1ef42ac447cb53c6d47ad6c929b8d7f28a77dddd78e633` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/schema/charts.contract.md` | 7668 | `311ecaee14da76cf6c3e7b0065185a29de12b32e51ac21f509922094c5252a7a` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/schema/import-plan-v1.contract.md` | 5650 | `2150b5e4c14e5eaf02d6bfb40699e27bd2831bfd4d586140ffb4b6dd6d07d1ac` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/schema/judgment-v2.schema.json` | 10909 | `9d63863b7086e8cc51da581e16b0ee5c4d6e9cc82cd6a7763e620c2a8ffebaea` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/schema/packet-v1.contract.md` | 7223 | `3f85dea4b0a4e62e29a1656da14f4b706f72382ad273eae6f77af67666ae01e8` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/schema/page-v2-design.md` | 7240 | `5ccbf56301fa64d4bfee1a4528c4c507284398ef4aa391e62f2ec80d8f707db7` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/schema/page-v3-design.md` | 4935 | `c7e41287062300cd705df3eecf2fd1d1f2ed7f13c32cf2308ca67bcfbad3a7a7` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/schema/valuation-math.contract.md` | 9572 | `5853dcf8e3ead48a124c554f822ab5df8bb9673a3e3c9df12b2736a8630129e6` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/test/fixtures/charts-cases.json` | 10207 | `6a8d4ca1efc37de7e69b3ad4687f21e574b8bd560b6a8a44d8606f3656aea31c` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/test/fixtures/import-plan-cases.json` | 42152 | `bc3933e6f3a358fef9c3ac65967bcbf2dfdddbfd6ac6a84b1cc924c9656ee3c4` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/test/fixtures/packet-cases.json` | 123716 | `7d819b18dfb0bcf5bc95f29bef6cee82fbfd88451d4188d2502df824df78784f` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/test/fixtures/valuation-cases-v2.json` | 79749 | `41c9991018a6dcd226b3ac608549ce3186af4ce944646238b7315703b50d6b45` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/test/fixtures/valuation-cases.json` | 37702 | `1f7158e926bb623f118796de601069db71b6f39b9b9cadc3cd545ceaa2576d01` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/test/oracle/import_plan_oracle.py` | 9120 | `c2bfa42091195f008151b830b27d0364f5610d6093a5e3c612aed662c8b30c9f` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/test/oracle/packet_oracle.py` | 11002 | `06bbe249e46efd2aea64e4acbdd7deea92934b80c7daecb1b86da242738d2d05` | 功能分支逐 byte 相同 |
| `lecture/新手投資講座/industry-map/test/oracle/valuation_oracle.py` | 10517 | `b0d32bd8089653130b7d849ce85643979ddfc7c4798397086bb2b94c47efc053` | 功能分支逐 byte 相同 |
| `migration/industry-map/judgment-file-list.md` | 8240 | `969d0fb401cfd9f4fcc97eea6e886139692c8c77df462f2bee7f914410ba24c0` | 功能分支逐 byte 相同 |
| `migration/industry-map/o1-production-20261009/continuation/judgment-2026-10-09-b.tar` | 327680 | `e415caa1051d4d6f7d9d7a767e69e6757a1f92c0f6c9d40b9538c88e2fa12476` | 封裝／快取 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-browsers.tar.gz` | 151282382 | `a80c1c9d140c5862492973d79fa394c25c46bca4756f2f7f011c3f1d33ac3d1f` | >5 MB |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-bundle.tar` | 17838080 | `efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996` | >5 MB |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/bundle-manifest.json` | 247210 | `0fb5ca5c7449c112eff020389cf3c63973b6a431e075e88c238c8cc5bcca17e1` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/docs/specs/imap/reviews/2026-10-09-periodend-claude-review.md` | 1632 | `062e8df34dea339dec748d38077db9c15e7a76866f0a76564ac40768b30055cc` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/first-release.mjs` | 2467 | `5d0db2bab3aca566662c4e8c5e909c968a645dcaf6da052f44a0ac09ff0c6aef` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs` | 6281 | `52d9e92a8fb2f0c2aae229f8d1f55e05083ade030787e6885666412b2bedee8f` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/lib/core-data.mjs` | 947 | `53eab8aa87eab4858681e3086c6a96574fdf09d69e0c7648d58ab1856662bba5` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/lib/judgment-validation.mjs` | 2101 | `a02a603bd91567cef324c6a5e5023355c671fac599474182b634e09e0570aa99` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/lib/packet-projector.mjs` | 9363 | `9d2798811fa591ed0b11a59f823721593ee2cd435c1f4c3f417fb2297c4d4005` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/lib/packet-validation.mjs` | 656 | `836c2fcf36f860f1563534add65a9e0b7fda98d7a0cd76845f4bb140eab5b3c8` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/lib/snapshot-validation.mjs` | 544 | `8c5c396991fb229686f0f576f337a935a4736754575333ab8ea6a271766aeb6b` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/lib/to-legacy-score-input.mjs` | 2305 | `159f2c9bc4cc65510a6ece3d5d9245b91c0a7dd66a5348867c4d921ed0807fa0` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/lib/valuation-math.mjs` | 12462 | `eb64333d3644d72982888d2c3ec369fb912cdaa1ed0c802eddb62c4956031aaf` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/approval-gate.mjs` | 7469 | `c1e397ccf239ebcb517fd25d3f502ab726e21c5402ce6f2bc5334e7b2f800b25` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/assemble.mjs` | 15641 | `4c020065d63675cda99a8173484b3c091f17c8284efceffe0c38ece7cdba84d8` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/calendar.mjs` | 3483 | `343268af3d3901821917787c853a0f5828c89d442e3fa38917a8eb2377432df9` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/filings.mjs` | 3520 | `e01001f4a5d9877c20d791dbd1a5ce813281c3ddbacaa3e2c2d18ffbb34d93d8` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs` | 6465 | `3bf0f931ff6d4030f1527ed5c2066df6ad3a2a04b00a60f6680906fd31a4c3ba` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/finmind-credential.mjs` | 1576 | `08513b89d873f9590f80a02b4431b68031692ef844192ba47a4357206a263071` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs` | 23347 | `382032c009296e840ad1212602d87795e5e0727523e3ec036a1fce9019bdbba7` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/publish.mjs` | 12339 | `a2550b82cf867115d2b2b6ec7c4c5fa1056061e9f93585163f76225de3a8c8b2` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/raw-store.mjs` | 6107 | `175d7ed1a7c136b8e93c77369bb4ea74a22df409095edd67b69ef6e66da325ab` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/rollback.mjs` | 1549 | `696e345df52b9a9339dc71681a7efa2c70dd9ffb1a72c1c86f05a5abe07f967a` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/run-live.mjs` | 8493 | `19230a66ada3459c30456e8a3f7b4c62e592da19f8a663f26fd9c1452c839343` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/run-lock.mjs` | 1270 | `22e2941de06f8dcb325e17816b89d6bff82058e6afab92159f2b8ed3f9abff4e` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/watchdog.mjs` | 1597 | `6aebe448efc92da4ea84004c2afb75facc34b4fe00f06fd6d18bcc0f6b25c0c2` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/render/candidate-page.mjs` | 5338 | `d634a2c65b7716ed88b2ba8665b865eb2d71d2a8dcfa6dbe232b03a0a48663aa` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/render/output-gates.mjs` | 4153 | `ec1a9f73282fdab756190f9377acb7213aee3f0d01b2091cca221c4b3aa44f83` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/research/approvals/2026-10-09-b-dates-v2.json` | 3855 | `459eed2a941c0fc6bc0782a36053fba4ce932baaa67c71ebca5f94b4d922ee48` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/research/approvals/2026-10-09-b.json` | 3659 | `23916497c08fee96d116cdac80b0002bc5a24ecdbb26bdcab80b57aed4d1edd0` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/research/calendar/2026.json` | 6106 | `98206f7280b95a7e468123b449de6288948586186281824ba3c88dba7286181b` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl` | 9313 | `76ba1129739ddeed71fd8b3855296b32255a5707cf8aa632ff48428bb76f015e` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/research/judgment/2026-10-09-a.json` | 135295 | `9d627e527a60d6d48f5852c60f9a319773d7b93a26ba38689c7b7c66969cf6bc` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/research/judgment/2026-10-09-b.json` | 135953 | `149df2172374c78361d32e574218a2eb4851a3d5a8e9dbd2c930c2d72bfe36c7` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/research/proposals/2026-10-09-periodend-adopted.json` | 5515 | `510f2ebeff5626c28b62a4e1d11c67e864b5f06133e9f5a07714a08c4217d064` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/research/rubric/2026-09-27-legacy929.json` | 3118 | `00a522e7c6a0027e2346e49ee4153b605114b3056354d9066d8ff75b90314ad5` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/approval-v1.schema.json` | 3279 | `2578f55cb7369b3b45ce0ed3f4c1bde34fc147fcbb8763d38411b363bb760f10` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/assembled-v1.schema.json` | 15935 | `349e3a4d97f6b64fcb6e1a98e5d8a0ef7f772244843d8a9d6c3d2bf60d0ef1ab` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/calendar-v1.schema.json` | 1539 | `d3ac592fa178bd312886ab03175a37c2c3dab788c4fcfaec3c1ae32f1f3b507c` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/filings-v1.schema.json` | 2597 | `b274132f32c5b27bfa66bd53c54eb2337e25b1431c1cef1ad908cb9c5d4e0920` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/judgment-v2.schema.json` | 10909 | `9d63863b7086e8cc51da581e16b0ee5c4d6e9cc82cd6a7763e620c2a8ffebaea` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/market-v1.schema.json` | 29840 | `d0a2e16672028cf9bd7a09f0ef2178a7dca5e8afca2ea4a3036503199ab18da8` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/packet-v1.schema.json` | 15995 | `dfd4d851de5ead637bc6aed20010a79b6481f5e6ef4d690efd07323217c1f307` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/proposal-v1.schema.json` | 1349 | `766b8f8e3c19e129182780a93e7a7569a962624e3f52f846f8bbe0f753e64e0a` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/lecture/新手投資講座/industry-map/schema/rubric-v1.schema.json` | 4750 | `0ca369381ae21276263f8908073a435cbf6f293c86e2acdbd7494f770ab54cfa` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/ops/jcv-imap-watchdog.service` | 451 | `d4a1351e5d64f93206e188d3868adae1b0bff68157bdd4e7c0bc7aa88ee60c19` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/ops/jcv-imap-watchdog.timer` | 201 | `24d87dc3dc38f760afa421166e81eb980dccaa3e363ca4f43aca3e296671e89e` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/ops/jcv-imap.service` | 527 | `1e2c716fe23a45de9f5583c0fe931aac63168777a8da8acbfd1b6cb50670d33a` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/ops/jcv-imap.timer` | 332 | `c00a9a4bf3e2c7726f4c7bb39e949a1556945816735d837888f78d4cb5d0ccfc` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/ops/nginx-location.conf.template` | 1565 | `fa8f59d8b2604673d6dd497a578c8abfcbf8a08d47c0dae34e5485aabd2f68d2` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/ops/run-production.sh` | 1437 | `4874f988ed8a8b05abfda1854d83147cd818340793a762d7e21a4fd35b8cc97d` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/package-lock.json` | 4737 | `cda600d11009efda0b63d6f1631d21d094d5c7b354a548964bc6a3ceb6687334` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/package.json` | 209 | `b8947fc2d3351701db35e2d411a4efc8907e1fad8cba6467e9adae7ffc864108` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/source-metadata/package-lock.json` | 22126 | `f19d0701d1a09ddd46813aa7d106999e8377759c98a52eb32dd7fdf020142af1` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/continuation/runtime-v2-payload/source-metadata/package.json` | 2759 | `be52aae698e6a449a6dc5ee0c50c899190d0e219eb86683406efc7255df24386` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/bundle-manifest.json` | 246926 | `6d1d6e42da6dab5108636f4babf3ca2101a06ab63d4174b13d440a7a42e8f77c` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/docs/specs/imap/reviews/2026-10-09-periodend-claude-review.md` | 1632 | `062e8df34dea339dec748d38077db9c15e7a76866f0a76564ac40768b30055cc` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/first-release.mjs` | 2467 | `5d0db2bab3aca566662c4e8c5e909c968a645dcaf6da052f44a0ac09ff0c6aef` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs` | 6281 | `52d9e92a8fb2f0c2aae229f8d1f55e05083ade030787e6885666412b2bedee8f` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/lib/core-data.mjs` | 947 | `53eab8aa87eab4858681e3086c6a96574fdf09d69e0c7648d58ab1856662bba5` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/lib/judgment-validation.mjs` | 2101 | `a02a603bd91567cef324c6a5e5023355c671fac599474182b634e09e0570aa99` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/lib/packet-projector.mjs` | 9363 | `9d2798811fa591ed0b11a59f823721593ee2cd435c1f4c3f417fb2297c4d4005` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/lib/packet-validation.mjs` | 656 | `836c2fcf36f860f1563534add65a9e0b7fda98d7a0cd76845f4bb140eab5b3c8` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/lib/snapshot-validation.mjs` | 544 | `8c5c396991fb229686f0f576f337a935a4736754575333ab8ea6a271766aeb6b` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/lib/to-legacy-score-input.mjs` | 2305 | `159f2c9bc4cc65510a6ece3d5d9245b91c0a7dd66a5348867c4d921ed0807fa0` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/lib/valuation-math.mjs` | 12462 | `eb64333d3644d72982888d2c3ec369fb912cdaa1ed0c802eddb62c4956031aaf` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/approval-gate.mjs` | 7469 | `c1e397ccf239ebcb517fd25d3f502ab726e21c5402ce6f2bc5334e7b2f800b25` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/assemble.mjs` | 15641 | `4c020065d63675cda99a8173484b3c091f17c8284efceffe0c38ece7cdba84d8` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/calendar.mjs` | 3483 | `343268af3d3901821917787c853a0f5828c89d442e3fa38917a8eb2377432df9` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/filings.mjs` | 3520 | `e01001f4a5d9877c20d791dbd1a5ce813281c3ddbacaa3e2c2d18ffbb34d93d8` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs` | 6465 | `3bf0f931ff6d4030f1527ed5c2066df6ad3a2a04b00a60f6680906fd31a4c3ba` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/finmind-credential.mjs` | 1576 | `08513b89d873f9590f80a02b4431b68031692ef844192ba47a4357206a263071` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs` | 23347 | `382032c009296e840ad1212602d87795e5e0727523e3ec036a1fce9019bdbba7` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/publish.mjs` | 12339 | `a2550b82cf867115d2b2b6ec7c4c5fa1056061e9f93585163f76225de3a8c8b2` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/raw-store.mjs` | 6107 | `175d7ed1a7c136b8e93c77369bb4ea74a22df409095edd67b69ef6e66da325ab` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/rollback.mjs` | 1549 | `696e345df52b9a9339dc71681a7efa2c70dd9ffb1a72c1c86f05a5abe07f967a` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/run-live.mjs` | 8185 | `5de819f31a1c1779395cea279144606f012e796ce501c902b814ec15cb09457e` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/run-lock.mjs` | 1270 | `22e2941de06f8dcb325e17816b89d6bff82058e6afab92159f2b8ed3f9abff4e` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/pipeline/watchdog.mjs` | 1597 | `6aebe448efc92da4ea84004c2afb75facc34b4fe00f06fd6d18bcc0f6b25c0c2` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/render/candidate-page.mjs` | 5338 | `d634a2c65b7716ed88b2ba8665b865eb2d71d2a8dcfa6dbe232b03a0a48663aa` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/render/output-gates.mjs` | 4153 | `ec1a9f73282fdab756190f9377acb7213aee3f0d01b2091cca221c4b3aa44f83` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/research/approvals/2026-10-09-b-dates-v2.json` | 3855 | `459eed2a941c0fc6bc0782a36053fba4ce932baaa67c71ebca5f94b4d922ee48` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/research/approvals/2026-10-09-b.json` | 3659 | `23916497c08fee96d116cdac80b0002bc5a24ecdbb26bdcab80b57aed4d1edd0` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/research/calendar/2026.json` | 6106 | `98206f7280b95a7e468123b449de6288948586186281824ba3c88dba7286181b` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl` | 9313 | `76ba1129739ddeed71fd8b3855296b32255a5707cf8aa632ff48428bb76f015e` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/research/judgment/2026-10-09-a.json` | 135295 | `9d627e527a60d6d48f5852c60f9a319773d7b93a26ba38689c7b7c66969cf6bc` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/research/judgment/2026-10-09-b.json` | 135953 | `149df2172374c78361d32e574218a2eb4851a3d5a8e9dbd2c930c2d72bfe36c7` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/research/proposals/2026-10-09-periodend-adopted.json` | 5515 | `510f2ebeff5626c28b62a4e1d11c67e864b5f06133e9f5a07714a08c4217d064` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/research/rubric/2026-09-27-legacy929.json` | 3118 | `00a522e7c6a0027e2346e49ee4153b605114b3056354d9066d8ff75b90314ad5` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/approval-v1.schema.json` | 3279 | `2578f55cb7369b3b45ce0ed3f4c1bde34fc147fcbb8763d38411b363bb760f10` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/assembled-v1.schema.json` | 15935 | `349e3a4d97f6b64fcb6e1a98e5d8a0ef7f772244843d8a9d6c3d2bf60d0ef1ab` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/calendar-v1.schema.json` | 1539 | `d3ac592fa178bd312886ab03175a37c2c3dab788c4fcfaec3c1ae32f1f3b507c` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/filings-v1.schema.json` | 2597 | `b274132f32c5b27bfa66bd53c54eb2337e25b1431c1cef1ad908cb9c5d4e0920` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/judgment-v2.schema.json` | 10909 | `9d63863b7086e8cc51da581e16b0ee5c4d6e9cc82cd6a7763e620c2a8ffebaea` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/market-v1.schema.json` | 29840 | `d0a2e16672028cf9bd7a09f0ef2178a7dca5e8afca2ea4a3036503199ab18da8` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/packet-v1.schema.json` | 15995 | `dfd4d851de5ead637bc6aed20010a79b6481f5e6ef4d690efd07323217c1f307` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/proposal-v1.schema.json` | 1349 | `766b8f8e3c19e129182780a93e7a7569a962624e3f52f846f8bbe0f753e64e0a` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/lecture/新手投資講座/industry-map/schema/rubric-v1.schema.json` | 4750 | `0ca369381ae21276263f8908073a435cbf6f293c86e2acdbd7494f770ab54cfa` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/ops/jcv-imap-watchdog.service` | 451 | `d4a1351e5d64f93206e188d3868adae1b0bff68157bdd4e7c0bc7aa88ee60c19` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/ops/jcv-imap-watchdog.timer` | 201 | `24d87dc3dc38f760afa421166e81eb980dccaa3e363ca4f43aca3e296671e89e` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/ops/jcv-imap.service` | 527 | `1e2c716fe23a45de9f5583c0fe931aac63168777a8da8acbfd1b6cb50670d33a` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/ops/jcv-imap.timer` | 332 | `c00a9a4bf3e2c7726f4c7bb39e949a1556945816735d837888f78d4cb5d0ccfc` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/ops/nginx-location.conf.template` | 1565 | `fa8f59d8b2604673d6dd497a578c8abfcbf8a08d47c0dae34e5485aabd2f68d2` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/ops/run-production.sh` | 1437 | `4874f988ed8a8b05abfda1854d83147cd818340793a762d7e21a4fd35b8cc97d` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/package-lock.json` | 4737 | `cda600d11009efda0b63d6f1631d21d094d5c7b354a548964bc6a3ceb6687334` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/package.json` | 209 | `b8947fc2d3351701db35e2d411a4efc8907e1fad8cba6467e9adae7ffc864108` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/source-metadata/package-lock.json` | 22126 | `f19d0701d1a09ddd46813aa7d106999e8377759c98a52eb32dd7fdf020142af1` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/payload/source-metadata/package.json` | 2759 | `be52aae698e6a449a6dc5ee0c50c899190d0e219eb86683406efc7255df24386` | 已解開 payload 複本 |
| `migration/industry-map/o1-production-20261009/release-bundle.tar` | 17940480 | `59c1cc25d36aaaa87943e4eac892d916958c59c19d34369b2f0b20150920dedf` | >5 MB |
| `migration/industry-map/observer-929-input-graph.json` | 116349 | `f83dd34a5d2ce274aa509b966a9138d1d2927bcffa8209c4318b8804015757d1` | 功能分支逐 byte 相同 |
| `migration/industry-map/observer-929-trace-receipt.json` | 209192 | `ec27fdecdf93030c545fefe718e67066df4eb6353705bb0a85def6f44e7c2944` | 功能分支逐 byte 相同 |
| `migration/industry-map/retired-market-wide-manifest.json` | 312015 | `d8b4dc752a75652a674276c0d4688eacde0250588c2786b57f1f01f0fc664dce` | 功能分支逐 byte 相同 |
| `scripts/imap/imap-deploy-gate` | 912 | `bf8332bac43cab8dd5cd6592cdd9ece3606aff4f2d25661a09fd7a53c2c423c7` | 功能分支逐 byte 相同 |
| `scripts/imap/jcv-imap-staging.service` | 612 | `8df55fb590934b93ccce6019f840224e1c6240c0fa220569147f9a27ef949aba` | 功能分支逐 byte 相同 |
| `scripts/imap/jcv-imap-staging.timer` | 214 | `5020f3cc8f6431781b5d06b32c8f708b3f8d1f438e959ce52253391e7bfc4c24` | 功能分支逐 byte 相同 |
| `scripts/imap/production-maintenance.mjs` | 940 | `201e53f4978cbdd87645ebdb0ce5b5bfec08acf40609e422169f2b79c662e542` | 功能分支逐 byte 相同 |
| `scripts/imap/remote-common.sh` | 435 | `65d89269e9b8f16dbd8802095678a4d6b01ee5dc00e2d41544db129ffe63536a` | 功能分支逐 byte 相同 |
| `scripts/imap/remote-deploy.sh` | 379 | `44f6c6d34dd390e80244772568f2e36b201abd54df5a00c0d9d76182a56e85c5` | 功能分支逐 byte 相同 |
| `scripts/imap/remote-status.sh` | 139 | `38316916b5e7cf29cb947173a7a8f954a4924b603a7b1d03928083d922067daa` | 功能分支逐 byte 相同 |
| `scripts/imap/remote-sync-judgment.sh` | 361 | `8fa9dd998037a2639ef74dc8f0c6b2adc0f2a531cc0228f75748a02e7f37a003` | 功能分支逐 byte 相同 |
| `scripts/imap/run-production.sh` | 1097 | `468947ede9902894537b2d50e0b78031f6f4cb97282ecf4cf6ae8a9d72def17f` | 功能分支逐 byte 相同 |
| `scripts/imap/run-staging.sh` | 503 | `78dcee0f55d142e99d68bc8e1165b1e952240723a73e3c2c3def655645209fd9` | 功能分支逐 byte 相同 |
| `scripts/imap/site-permissions.py` | 412 | `ded76dd470e27cda6b95e703dace3625cfc76220a0ac536d94c262ffb4111957` | 功能分支逐 byte 相同 |
| `scripts/imap/staging-admin.py` | 8092 | `9b8e4e246d7a58891d04a8ed81aa991c90edc8b664f10153fd8753e6d6264b58` | 功能分支逐 byte 相同 |
| `scripts/imap/staging-bootstrap.sh` | 3453 | `0495300d698a8cf409ea66b9b3c0e131edb203617e32bc80d53ff319bda68a21` | 功能分支逐 byte 相同 |
| `scripts/imap/staging-nginx-server.conf` | 392 | `1ad33ce9e79cac8c37cfedcad45d06dbd356cdc625f4585159b76dfbaa0506f6` | 功能分支逐 byte 相同 |
| `scripts/imap/staging-site-permissions.py` | 420 | `c5cad3f840129da5865571b3d9366e1ceebd390c2c656ffc673180f5f42dbb17` | 功能分支逐 byte 相同 |
| `scripts/imap/verify-authenticated.py` | 3095 | `e5c988ebbee5dbaa1e872e5335ebda42d466c5a88f1fe2a66493325eb3b67b50` | 功能分支逐 byte 相同 |

### C（17）

| 檔案 | bytes | SHA256 | 分類原因 |
|---|---:|---|---|
| `docs/specs/imap/reviews/2026-10-09-page-v3-claude-review.md` | 2794 | `ca1f769344780d17d0ffcf16d2208012aa8e5c9cc9e6460eab0cd8fe981dafc5` | 與功能分支內容不同，Claude 決定 |
| `lecture/新手投資講座/industry-map/render/charts-review-d1.png` | 195777 | `03a3f9f89263c8ef78324c4d3edbfb8e2280c6f7d63057c51275a6ce1b56b9a2` | 圖片，Claude 決定 |
| `lecture/新手投資講座/industry-map/render/charts-review-d2.png` | 67701 | `0e3e25127bf82061c3bf014e193a4070ce7fa436ecb93829951d6e723ac64adc` | 圖片，Claude 決定 |
| `lecture/新手投資講座/industry-map/render/charts-review-d3-desktop.png` | 169671 | `4f97656db8e4ff7c4437f1670ddde20dee6aa8187fa8e9b9bf2dfc559977f952` | 圖片，Claude 決定 |
| `lecture/新手投資講座/industry-map/render/charts-review-d3-mobile.png` | 234022 | `56cc110971fbe32469e81fad4895b69dc9b5fcf2320e713ab852d8f0e90c346a` | 圖片，Claude 決定 |
| `lecture/新手投資講座/industry-map/render/page-review-r2-desktop.png` | 167995 | `297ededc43c456d00ba7fdd4650d16320bfde3abff2a35b04399a41e74e862c5` | 圖片，Claude 決定 |
| `lecture/新手投資講座/industry-map/render/page-review-r2-mobile.png` | 136746 | `2fbec0e579715ad0d2941515726e189b1c05dd3ad306150a73f9ad966be74ba0` | 圖片，Claude 決定 |
| `migration/industry-map/o1-production-20261009/continuation/revoke-project-bootstrap.py` | 2634 | `b634cc09fc367bbc1d609d3e0c3e6803355572354096367fab753f1c54efde2a` | 秘密 regex 待 Claude 複核 |
| `migration/industry-map/o1-production-20261009/login-500-fix/repair-receipt.json` | 4701 | `f8345e6dee4aba69dca674fe13c3d919af23fda7dea6b60d5f9265f003eac0c5` | 秘密 regex 待 Claude 複核 |
| `migration/industry-map/o1-production-20261009/login-500-fix/revoke-access.py` | 4917 | `2c22611abe1ec7682755c7664fc4268e80cd74d272f2e1058c9e0c1cb15f7430` | 秘密 regex 待 Claude 複核 |
| `scripts/imap/STAGING.md` | 5098 | `7dd78882075c7026c0b93aa68a3af72d130ec5f9579474c74d8a566b79ada8d3` | 與功能分支內容不同，Claude 決定 |
| `scripts/imap/imap-admin` | 12292 | `77ede35a30a55bfeef5f69f6dd06c1e3ec0b759343b410052855a457583c3f1e` | 與功能分支內容不同，Claude 決定 |
| `scripts/imap/staging-nginx-location.conf` | 2078 | `cab285ab5aa1b38db2d5fc729c3f52154c8fbcd87c9634704cbe3ddc1e7f2f85` | 與功能分支內容不同，Claude 決定 |
| `scripts/imap/staging-replay.mjs` | 3058 | `b637259200032e8e996f83d3c06e3fac0d0d8db00a7015baca20126d75acdf26` | 與功能分支內容不同，Claude 決定 |
| `scripts/imap/staging.py` | 4343 | `3c85ec1358f8a598ec47099ea0851a4e72d95151e6bfd8385c3580b631dd82b7` | 與功能分支內容不同，Claude 決定 |
| `scripts/imap/test-deploy-scope.py` | 4383 | `3ebcccff5888a83cec9aa06ee21b870cc94a7f3d8cfc9cceeceaa172d8a63c27` | 與功能分支內容不同，Claude 決定 |
| `scripts/imap/verify-staging.py` | 4497 | `1c2759d09e98a5225c1a99be4974c5312fc7c2a806d5962833eb2d2dc24d6b48` | 與功能分支內容不同，Claude 決定 |

## Claude 待決事項

1. 8 個與功能分支不同的檔案：判斷是否保留歷史版本／併入功能分支。`scripts/imap/imap-admin` 本機 blob `d5292ac92f05178b5b5fcefcecaeba38e35055a9` 與功能分支 blob `ce7c840d032acc32d694de842fb80c16d6bc559f` 不一致，不提交到 default base 形成權威假象。
2. 6 張 review 圖片：決定是否另行封存或提交；本次只列路徑與 hash。
3. 3 個秘密 regex 候選：先複核、必要時去敏，再決定提交；本次不改寫原件。

C 完整清單見上表；本任務交付止於 draft PR＋輕量 CI 收據，不合併。
