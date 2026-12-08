# 產業地圖站外備份提案

日期：2026-10-08(Thu)。狀態：**只提案，未建立 bucket、未上傳、未變更 IAM／保留設定**。

建議先用同 project 的 GCS Standard，建立私有、不可覆寫的來源快照。Bucket 名稱是候選，尚未查重或確認可建立；核准後由 O1 查 live project／IAM／配額，再執行。

## 備份範圍與容量

本輪逐檔 SHA256 清單：`retired-market-wide-manifest.json`。容量由該清單加總，未用 `du` 推估。

| 集合 | 檔數 | 原始 bytes | 處置 |
| --- | ---: | ---: | --- |
| SRC 根層 `raw/`、`raw-asic/`、`raw-counter/`、`raw-new/`、`derived/` | 471 | 164,770,899 | brief 最低備份集合；約 157.14 MiB |
| 整個 `market-wide/`，含 q4/proof-extension 原始 PDF、HTML、TXT、模型、程式、ignored/untracked | 1,412 | 374,636,788 | **建議整包備份**；約 357.28 MiB |
| SRC 外 R82 日月光模型 JSON＋factor-status-view.mjs | 2 | 30,224 | 列在輸入圖 `externalDependencies`；如核准完整來源備份，再另存 external bundle，保留来源 repo 相對路徑 |

`raw/ + derived/` 單獨是 124,843,793 bytes；brief 的「約 121 MB」沒有包含全部 `raw-*` 與 q4 原件。只備份根層 raw/derived 不能保全研究證據。備份原件與 P5 判斷凍結包是不同集合；SHA256 清單本身不是備份。

## 方案：同 project 私有 GCS Standard

- Project：`serious-courage-498515-g0`，候選 bucket `gs://jcv-imap-backup-serious-courage-498515-g0`，location `asia-east1`（台灣 regional，與 VM 磁碟分開）。同 region 不是跨國災備；若另有區域災難要求，日後另提跨 region／獨立帳戶備份。
- Object prefix：`industry-map/legacy-929/84e7cbdfbbe5c045e184841a3e41385f6236322b/`，每次快照使用另外的 archive SHA256 名稱，禁止覆寫原物件。
- 權限：Uniform bucket-level access；Public Access Prevention `enforced`；不加 `allUsers`／`allAuthenticatedUsers`、不發公開 URL。未來備份執行者僅授 bucket 級 `roles/storage.objectCreator`；還原人授 `roles/storage.objectViewer`；建立與保留設定由 Joyce/O1 使用現有該端授權。Project-level Owner 等繼承權限仍有效，不宣稱 bucket IAM 能隔離 project Owner。參考 [UBLA](https://cloud.google.com/storage/docs/uniform-bucket-level-access)、[Public Access Prevention](https://cloud.google.com/storage/docs/public-access-prevention)。
- 加密：傳輸使用 HTTPS；靜態採 GCS 預設 Google-managed encryption keys。這個小包不先增加 KMS 成本與金鑰遺失風險；若需要企業自管金鑰再另案選 CMEK。參考 [官方加密說明](https://cloud.google.com/storage/docs/encryption/default-keys)。
- 保留：來源凍結快照保留至少 365 天，之後由本人決定是否繼續保留，**本案不設定到期自動刪除**。建議 bucket retention policy 365 天、soft delete 30 天；不執行不可逆的 Bucket Lock。是否鎖定須另有明確裁示。參考 [Retention policies](https://cloud.google.com/storage/docs/using-bucket-lock)、[Soft delete](https://cloud.google.com/storage/docs/soft-delete)。
- 成本量級：整包未壓縮約 0.349 GiB，單份快照的 Standard 儲存估計每月數美分以下；先抓 **US$1/月監控預算**，不是精確報價、不是保證費用上限。規劃敏感度以 US$0.02–0.05/GiB-month 假設計：單份約 US$0.007–0.018/月；該區實際 SKU、請求、soft-deleted bytes、版本數與下載傳輸另算。上傳只包成少數 archive，降低大量小物件請求數；避免頻繁還原／多版本無界增長。核准執行時再以 [官方價格](https://cloud.google.com/storage/pricing) 與 billing currency SKU 試算，不把這個假設當作當日台灣區報價。Standard 沒有冷儲存最低保存期或取回費的限制；此容量不值得為降低幾美分先引入 Archive 的取回與最低期成本。

## 核准後才做的備份與驗收

所有本機封裝輸出寫在 SRC 外的任務目錄；來源仍唯讀。封裝前、後各跑一次 Node 驗證器，兩次都須 PASS；另產生 archive SHA256。Archive 必含完整 `market-wide/`、來源清單、還原驗證器與交付收據。來源的 symlinks 若日後增加，列入 manifest，tar 不 dereference。完成上傳後，記 GCS generation、size、CRC32C 與本機 archive SHA256，再下載到另一個乾淨目錄驗 archive SHA256，解包後逐檔驗原 manifest；只有這樣才可宣稱已具可還原備份。

以下是**未執行的還原指令範本**；`APPROVED_ARCHIVE_OBJECT`、`APPROVED_MANIFEST_OBJECT`、`EXPECTED_ARCHIVE_SHA256` 必須由核准後 native receipt 填入，不得猜。

```bash
RESTORE_DIR="$(mktemp -d /tmp/imap-restore.XXXXXX)"
gcloud storage cp "$APPROVED_ARCHIVE_OBJECT" "$RESTORE_DIR/market-wide.tar.gz" \
  --account=joyce.lee@cctech-support.com --project=serious-courage-498515-g0
gcloud storage cp "$APPROVED_MANIFEST_OBJECT" "$RESTORE_DIR/retired-market-wide-manifest.json" \
  --account=joyce.lee@cctech-support.com --project=serious-courage-498515-g0
printf '%s  %s\n' "$EXPECTED_ARCHIVE_SHA256" "$RESTORE_DIR/market-wide.tar.gz" | sha256sum --check
tar -tzf "$RESTORE_DIR/market-wide.tar.gz"
# 核對所有 archive member 都在 market-wide/ 內，無絕對路徑、.. 或未列明 link 後才解包。
tar --extract --gzip --file "$RESTORE_DIR/market-wide.tar.gz" \
  --directory "$RESTORE_DIR" --no-same-owner --no-same-permissions
python3 /home/chenkuichen/app/jcv-courses/migration/industry-map/verify-restored-content.py \
  "$RESTORE_DIR/retired-market-wide-manifest.json" "$RESTORE_DIR/market-wide"
```

還原到新目錄，禁止覆蓋 `.retired/`。純 archive 不含 `.git`，所以還原驗證只驗內容、inventory、bytes、symlink targets；原始 HEAD/gitTracked 以 manifest 保留，不冒充可在 archive 內重算。還原後是否作為研究或測試輸入，由後續任務定義，不自動切 canonical／部署。

## 本次核准點

本人選定 bucket/project/location、備份完整 SRC 或最低集合、是否納入 SRC 外兩檔、365 天保留與30天 soft delete 後，才執行建置與上傳。此提案未觸碰任何雲端資源。
