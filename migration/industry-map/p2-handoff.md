# IMAP P2 實作交付，待 Claude 跨模型複審

- execution root：`/home/chenkuichen/app/jcv-courses.worktrees/imap-p2`；分支 `feat/imap-p2-judgment-v2`，起點 `79694b3ca98ee42099d4aead361ad1c060850a52`。
- 依據：`docs/specs/imap/p2-migration-policy.md`、規格 v1.3、IMAP-R006。此檔是實作與驗證收據摘要，未代替 Claude 審查或本人簽核。

## T0–T5

| 工作 | 已交付內容／證據 |
| --- | --- |
| T0 | 主工作樹 21 檔 byte-identical 帶入；`p2-import-receipt.json` 記來源與匯入 SHA256。收尾時只同步了主工作樹規格附錄 B 的 Pi 升級現況，收據保留初始 SHA256。 |
| T1 | `research/rubric/2026-09-27-legacy929.json`：R76 權重／級距／催化／重大缺口／同分規則，9/27 轉定義，R119 seatRule、有效期及 Q1→Q2 期間；`schema/rubric-v1.schema.json` 驗證凍結規則實例。 |
| T2 | `research/judgment/2026-10-08-legacy929.json`：20 方向；38 個 EPS／倍數／淨值數字來源與 21 筆收盤來源見 `p2-value-provenance.json`。可重跑離線 `python3 migration/industry-map/migrate-p2.py`；未解析 basis 數字。 |
| T3 | `lib/to-legacy-score-input.mjs`：經 schema 驗證後，用既有 valuation-math 精確算合理價／空間、conditional→pe、PB 同日 peer 收盤、none→false/null。`lib/judgment-validation.mjs` 驗 schema、calendar dates、來源有效期父子關係及重複 id。 |
| T4 | `test/p2-judgment-v2.test.mjs` 已由既有 `test:imap` glob 納入：20 方向 total、score、max、六分項、rank、majorGaps、factorGaps、deductions 深度相同。價日為 2026-09-18(Fri)，期望檔未改；逐方向收據 `p2-recompute-receipt.json`。 |
| T5 | `npm run test:imap` 151/151；`npm test` 64/64；`npm run check:frozen` 105 檔 PASS；`npm run verify:build` PASS。完整命令／退出碼見 `p2-regression-receipt.json`；本機日誌 `.tmp/imap-p2/`。 |

席位：優先 3231、6213；條件追蹤 1303、1560、3017。所有估值空間同級距；最大絕對差 **0.016643550624131365 個百分點**（1519）。1519／2330／3037 的原模型 JSON EPS 與 target 分別已進位；v2 使用原 JSON EPS×倍數而 legacy 使用原 target，差異沒有跨級距。其餘差異是十進位精確計算與舊浮點運算的末位差；3491 仍為 null。

## manual-items 與待判

`p2-manual-items.json` 共 **14 筆**，全是 headlineTemplate：12 句沒有可機械替換的同空間百分比（多數是固定敘述），另 2 句為 6782 的營益率／40%敏感度及 3491 的35倍／現價敘述。依「換不了」規則保留原句，交 Claude 決定模板；沒有補猜 EPS、倍數或行情。6 句已替換為 `{upsidePct}`。

## 規格落差與實作選擇

- v1.3 §4.3 範例仍示範 number、multiple.quality；§5.1 與 brief 也寫 multiple.quality。凍結 schema 要十進位字串、quality 位於 valuation。依本任務指定 schema：`valuation.quality` → `multipleQuality`，`multiple.sourceTier` → `multipleSourceTier`。未改規格或 schema。
- 附錄 C「16 筆 PE」含 3491，且舊分類將視陽／南亞列 none。依遷移規則與 IMAP-R006：3491 assembled input 已不可比，保留 none；視陽／南亞用核准 conditional；華邦 fully-diluted PE、凱基金 peer-same-day PB；合計 16 pe＋1 pb＋2 conditional＋1 none。
- 特殊估值表 EPS 20.9847／16.0172 是文字顯示精度；依 §1 原模型來源使用 20.984739084132055／16.01717628088236。華邦用已採用 CB 全轉低緣 29.427812334894355；世芯 EPS 191.36、已採用 20 倍來源讀回收據，沒有用舊 25 倍 headline。
- Ajv **8.20.0** 固定精確 devDependency，更新 lockfile；只驗本機 schema，沒有外部 schema fetch。最終 npm audit 0 vulnerabilities。
- 兩參數轉接器不取 live 時鐘；到期日只驗格式與來源父子關係，未新增每日有效期／公告窗口判斷管線。R119 重現用歷史 2026-09-18(Fri)，未把今日套入歷史快照；每日 expiry/epsWindowStale 評估不在本次 P2 brief 範圍。

## 保存與下一步

archive、research/legacy-929、frozen-inputs、計分引擎、CLAUDE.md、AGENTS.md、readiness 均未改；valuation-math 只照 T0 byte-identical 匯入 Claude 已 PASS 的 A2 版本，未作自有修改。未呼叫 Pi，未開 PR、合併、發布、排程或部署。

下一步：Claude 讀分支及三份收據，跨模型複審並逐筆處理 14 筆文字待判。本實作者不能自審放行。
