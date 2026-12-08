# IMAP 規則 v2 交付

2026-10-09(Fri)。**T1 第二輪 PASS；T2、T3、T4 完成。** 正式 native packet、程式 manifest、判斷 selector、簽核、日期與計分均實際讀回。

正式網址：https://34-80-207-76.sslip.io/industry-map/（既有帳密）。無帳密 HTTP 401；本輪沒有帳密 HTTP payload 讀回，正式內容驗收為 native bytes，不冒稱 HTTP SHA 驗收。

## 20 方向新表

全部來自正式 packet；沿用 2026-10-08(Thu) 已採用行情與判斷輸入，沒有另造行情或修改 EPS／倍數。20 檔代表股 G-DATA-04 官方／FinMind 對帳 match=true；本輪僅重算規則，不構成 Podcast 選題或當日新聞雙證。

| 行情日 | 名次 | 代表股 | 收盤 | 總分 | 估值分 | 估值空間 | 席位 | 工單期望 |
|---|---:|---|---:|---:|---:|---:|---|---|
| 2026-10-08(Thu) | 1 | 3231 緯創 | 188.5 | 54 | 20 | 42.76% | 優先 | 一致 |
| 2026-10-08(Thu) | 2 | 1303 南亞 | 310 | 47 | -12 | -22.50% | 條件追蹤 | 一致 |
| 2026-10-08(Thu) | 3 | 3017 奇鋐 | 3440 | 44 | 4 | 18.36% | 條件追蹤 | 一致 |
| 2026-10-08(Thu) | 4 | 6213 聯茂 | 806 | 39 | -8 | -14.49% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 5 | 2344 華邦電 | 177 | 37 | 12 | 33.01% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 6 | 6446 藥華藥 | 1195 | 34 | 0 | -4.28% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 7 | 6781 AES-KY | 1020 | 32 | 12 | 33.64% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 8 | 6442 光聖 | 1785 | 30 | 0 | 3.30% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 9 | 2345 智邦 | 2070 | 28 | 8 | 23.90% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 10 | 1560 中砂 | 1010 | 27 | -20 | -46.73% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 11 | 2883 凱基金 | 37.55 | 24 | 0 | 6.75% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 11 | 3491 昇達科 | 1685 | 24 | 0 | 不可比 | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 13 | 6782 視陽 | 230 | 14 | 4 | 14.05% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 14 | 3661 世芯-KY | 4345 | 12 | -8 | -11.92% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 15 | 2330 台積電 | 2550 | 10 | 0 | 8.95% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 15 | 3029 零壹 | 114.5 | 10 | 0 | 8.53% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 17 | 3037 欣興 | 1270 | 7 | -20 | -56.67% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 18 | 2327 國巨 | 635 | 5 | -12 | -24.33% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 19 | 1519 華城 | 692 | 2 | -16 | -38.14% | 暫不列入 | 一致 |
| 2026-10-08(Thu) | 19 | 2404 漢唐 | 1305 | 2 | -8 | -11.72% | 暫不列入 | 一致 |

## 緯創／南亞／奇鋐門檻

各列為股價嚴格高於門檻時的估值分變化；等於精確門檻仍屬較好一級。顯示價僅進位呈現，計分用有理數。

| 空間邊界 | 緯創門檻價／分數 | 南亞門檻價／分數 | 奇鋐門檻價／分數 |
|---:|---|---|---|
| 40% | 192.22 元；20 → 16 | 171.61 元；16 → 12 | 2908.21 元；16 → 12 |
| 30% | 207.01 元；16 → 12 | 184.81 元；12 → 8 | 3131.92 元；12 → 8 |
| 20% | 224.26 元；12 → 8 | 200.21 元；8 → 4 | 3392.91 元；8 → 4 |
| 10% | 244.64 元；8 → 0 | 218.42 元；4 → 0 | 3701.36 元；4 → 0 |
| -10% | 299.01 元；0 → -8 | 266.95 元；0 → -8 | 4523.88 元；0 → -8 |
| -20% | 336.39 元；-8 → -12 | 300.32 元；-8 → -12 | 5089.37 元；-8 → -12 |
| -30% | 384.44 元；-12 → -16 | 343.23 元；-12 → -16 | 5816.42 元；-12 → -16 |
| -40% | 448.52 元；-16 → -20 | 400.43 元；-16 → -20 | 6785.82 元；-16 → -20 |

## 正式與回滾

- release：`20261008-0000-d5024cee`；packet SHA256：`6be166798e40a95300cb2120da29e4d7ce2c932f5988349fb78e2e0b0a4db2bb`。
- 程式 bundle SHA256：`c78bf19260b89f626003f050931b251854823b4756a4997de9f4596f166caee2`；manifest SHA256：`c21e9f85014575d017ff004add0d6dbaaa22893450be75806ce4b5090fd554b9`；1314 個檔案逐檔 native hash/bytes 一致。
- 判斷包：`2026-10-09-c`；規則：`2026-10-09-negval`；runDate＝2026-10-09(Fri)，evaluationDate／marketTradeDate＝2026-10-08(Thu)。
- 正式 `jcv-imap.timer`、`jcv-imap-watchdog.timer` 均 active；開發兩 timer disabled/inactive。原 systemd unit bytes 未修改。
- 正式 siteStatus normal／OK，publisher Result=success／ExecMainStatus=0；兩次重建與回滾恢復皆沿用正式 cache，FinMind 新呼叫 0。
- 舊 release `20261008-0000-c661f994` 保留；實測回滾 1.8365 秒回到 v1，隨後 c 重建恢復原 packet SHA。
- root helper 僅增加 research/reviews 純 Markdown allowlist、從核准 bundle 選 rubric，以及 status 規則讀回；forced command 白名單不變。新增程式只以固定 SHA 追加 approved-bundles。備份在 `/opt/jcv-imap/adapter-backups/rubric-v2-20261009T171658/`。
- 首次部署在 root helper／程式 pin 安裝完成前被拒，attempt-1 收據保留；完成安裝後以專用 key DEPLOY_ACCEPTED／SYNC_ACCEPTED_REBUILT。
- 本輪臨時管理 key 已從 project metadata／native authorized_keys 精確撤銷，native 其他 4 行保留，instance metadata 沒有本 key；一般管理登入 exit255，本機生成 key pair 刪除，專用 IMAP key status OK。

## 程式、審查與驗證

- T1：`research/reviews/2026-10-09-rubric-v2-codex-review-r2.md` PASS；第一輪檔案 sha 保留。修正規則 byte-identical 匯入，收據採追加。
- `score-engine-v2.mjs` 透過轉接器接收 computeValuation(..., RUBRIC_V2) 的精確結果；因子、催化、deductions、同分名次保留，負分總分下限 −20。
- assembler 依 rubricVersion 選引擎；負門檻文案與 rankingSensitivity 支援 0→−8 及負級距；遷移以 owner R011＋hash-bound Codex PASS＋既有 b 簽核鏈控制，diff 歸因 rule。
- 判斷包 c 的 directions 與 b JSON 完全相同，僅新 ID、basedOn 與 rubricVersion；owner 簽核 decidedAt=2026-10-09(Fri)、validFrom=2026-10-08(Thu)。
- `npm run test:imap`：407／407 PASS；涵蓋 v2 fixtures、20 方向標準答案、精確負邊界、−20總分、簽核拒絕、規則遷移、legacy 逐格重現。
- 本機部署邊界：17 項 archive／manifest／selector＋7 項 forced-command 拒絕 PASS；正式 4 項拒絕與發布狀態不變 PASS。
- Pi valuation-math／測試／contract 與 oracle 皆為主樹匯入，未由本輪改寫；lib 與 test 的原指定 SHA 校驗一致。凍結引擎、archive、legacy 不改。
- graph MCP 本輪不可呼叫，使用來源直接核對；不宣稱 graph coverage 已通過。
- 程式 commit：`21e3411894ea8f9cbc36480c47222a9f1027a2b4`；分支 `feat/imap-rubric-v2`，不開 PR。交付收據 commit 另見 Git log。
- 推送前第二次已核對 0 webhook。沿用 imap-rubric-v2，本輪未回收其他 worktree；第一輪曾回收 clean／無程序使用的 imap-p3c0，分支保留，見 import 收據。
- 開發 VM `df -h /`：本輪開工 242G／Used 210G／Avail 32G／88%；完成見 `rubric-v2-disk-after.txt`（31G）。未低於工單針對開發工作樹的 20G 停點；正式 VM 安裝收據另記 Avail 18G（2GiB runtime reserve 通過），未進行清理。
- 共享 context 完成後 check PASS revision 3；未改共享 VM facts，故未重建 state。

## 證據

全部位於 `migration/industry-map/rubric-v2-*`：local-verification、test-imap、bundle-receipt、helper-install、deploy/sync、native-readback-final、production-final、rollback/restore、native-denial-tests、bootstrap-revocation-final。
