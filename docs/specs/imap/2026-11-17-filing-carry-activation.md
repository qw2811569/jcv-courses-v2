# 換季缺財報沿用上季：維運啟用說明（JC-62）

唯讀政策組裝工具、離線自我驗證與候選包建置入口已備妥，維運可用正式機本機收據組出待核對政策，候選包仍須附相同 commit 的實際打包與檢查收據。
本人不用動手，已簽「可以」並採方案 A、寬限 3 日；維運照下列步驟上線。

工具不連外、不讀憑證、不跑 live／preview，也不寫正式 `policies/`。它只寫 `--out` 指定的新暫存檔及同名 `.receipt.json`、`.summary.md`（均為 mode 0600）；輸出父目錄須先存在，且不得在資料根、程式 release 或 `policies/` 及其 symlink 別名之下，既有檔一律拒絕覆蓋。寫入政策正式位置是維運核對後的獨立步驟。

## 一、部署候選包，保留帳本包回退目標

候選來源是本任務開始時主線 `860f37c` 加本任務 commits；交付時須確認這仍涵蓋合併前主線，若主線前進，交 Assistant 核對差異並從包含新主線的 commit 重打，不在 shared branch rebase。原帳本包來自 `3b0a86d`、tar SHA 前綴 `07ae0af6`，**完整 tar／manifest SHA 由 Assistant 本輪打包收據提供，不能只核前綴就部署**。保留該原包與原 release 作回退；不要拿較舊的 `51baaa55` 包代替本次回退目標。

Assistant 在主機、已 commit 的本 worktree 執行既有工具（以下大寫字串由 Assistant 換成已核對的路徑／完整 SHA）：

```sh
python3 -B scripts/imap/build-deploy-candidates.py \
  --source-commit TASK_COMMIT \
  --out .tmp/candidates/jc62-TASK_COMMIT \
  --base-tar ORIGINAL_TAR --c09-tar C09_TAR --old-ledger-tar OLD_LEDGER_TAR \
  --comparison-tar CURRENT_LEDGER_TAR --comparison-tar-sha256 CURRENT_LEDGER_FULL_SHA256
python3 -B scripts/imap/verify-offline-candidates.py \
  --directory .tmp/candidates/jc62-TASK_COMMIT --source-commit TASK_COMMIT \
  --comparison-tar CURRENT_LEDGER_TAR --comparison-tar-sha256 CURRENT_LEDGER_FULL_SHA256
```

交維運的是 `mainline-ledger/code.tar` 與其封閉 manifest（逐檔路徑、大小、SHA 清單），同包必須含組裝工具、本說明與政策提案。`audit/receipt.json` 列 tar／manifest SHA；`audit/currentLedger-to-mainline.csv` 列對現行帳本包的每一檔增、刪、改及前後 SHA。原包、C09 限定包、歷史帳本包仍只是離線比較輸入，這張不部署它們。若建置中斷，整個候選目錄均視為不完整，換新目錄重打。

維運沿既有部署程序先核完整 tar SHA 與 manifest，再安裝／切換 release。不得跳過原有部署門、服務 owner 或回退程序。Assistant 必須先在解包後的候選 release 建立 `current` symlink，從任意 cwd 用絕對 symlink 路徑執行：

```sh
node /ABSOLUTE/SCRATCH/current/scripts/imap/filing-carry-policy-assemble.mjs --help
```

必須真的印出用法，不能只是 exit 0；本包的 `ledger/daily.mjs`、`pipeline/run-live.mjs` 也須以 JC-58 負件確認透過 symlink 真的進入入口並非靜默成功，使用既有離線測試／無效參數，不呼叫 live 或讀秘密。`scripts/imap/production-monitor.mjs` 屬於另一個 JC-53 監看包，不在本 `mainline-ledger` 包內，須於監看包驗收時另查。這些是候選包入口證明，不等於正式 unit 已執行。

## 二、正式機只讀組裝到暫存位置

日曆由 OPS-18 核過：`jcv-ops` commit `6ea66d9`，檔案 `docs/calendars/gov-office-days-2026-11-14_2026-12-03.json`，SHA256 `02d74876b8c3eb28fecb410b26e571c6707266e7e270ed11917323b5e6e76277`。20 日內為 14 個辦公日、6 天週末，無國定假日／補班。工具支援其 `days`、`source`、`crossCheck`，會核逐日連續、星期、範圍與標頭，將整份原檔 SHA、原件來源證據記入收據；不自行下載或替維運認證官方真偽。補班星期六仍不算末日。

維運先確認目前排程的資料根、實際 release、原簽核紀錄的完整時間，並備好**資料根與 release 外**的私有暫存目錄；以下變數是維運核對的非秘密路徑／時間，不要讀 `.env`，也不要把簽核時間填成執行時間：

```sh
node "$IMAP_PROGRAM_ROOT/scripts/imap/filing-carry-policy-assemble.mjs" \
  --data-root "$IMAP_DATA_ROOT" --program-root "$IMAP_PROGRAM_ROOT" \
  --out "$CARRY_SCRATCH/filing-season-carry-forward.json" \
  --owner-words '可以' --decided-at "$OWNER_DECIDED_AT" \
  --owner-ruling '本人已簽方案 A：缺件沿用上季，法定期限順延後寬限 3 曆日；一般與第一上市至 11/19，金控至 12/3' \
  --grace-days 3 --calendar-file "$OFFICE_CALENDAR_FILE"
```

`--program-root` 必須是正在執行工具所屬的 release；SHA 綁定會由該 release 的 `filingPolicyBindings()` 計算。也可明列 `--from 2026-11-14 --through 2026-12-03 --holidays ''`，但這種模式沒有日曆原檔 SHA，維運仍須保留官方核對證據。不可混用兩種日曆輸入。`--observed-on` 僅供標記日期的離線模擬；正式啟用請省略，由工具用台北當日。

工具從 `runs/attempts/*-finish.json` 按 `finishedAt` 找最近的 full、非 historical replay、`LOCAL_PUBLISHED`、含 `G-PUB-01` 及財報 fetch receipts 的收據，列出採用與排除依據，不寫死現役 release ID。它對 inputs／manifest／finish 算原始 bytes SHA，用最新 `runs/input-manifest.json` 指向 release 內的判斷版本；現役版與本次判斷衝突會拒絕，不能自行挑舊判斷。最新三個財報 fetch index 分別按抓取時間選擇，必須來自同一個台北日，重開原件核 SHA 與長度。

自我驗證在同步呼叫期間，只於記憶體中攔截固定政策路徑的讀取，讓未改寫的 `filingCarryContext()`／`carriedFiling()`／`filingsFromResponses()` 讀到候選 bytes；結束立刻恢復讀取。沒有在暫存樹假造正式證據，也沒有更改 validator 的接受結果。正式版、原件、index、現役 symlink 都讀原位置；三者驗證不完整就拒絕。

## 三、維運核對摘要與 dry-run 收據

dry-run 是用本機已存原件試跑財報檢查，不會發布。先看 `.summary.md`，再看 `.receipt.json`：

- `status=PASS`、`dryRun.policyAccepted=true`、`dryRun.filingsAccepted=true`；這表示政策載入與財報完整性通過，其他 gates 尚未執行。
- 在三股仍缺新季列且 11/19 以前的本案情況，6781 AES-KY、2327 國巨、2883 凱基金均應 `carried=true`，實際期別 `2026Q2`；各自 `carryUntil` 是 11/19、11/19、12/3。如果原件已有新季列，會顯示不須沿用與實際期別，維運應核對差異原因。
- 頁面標示將是「財報：上季（新季尚未公布）」，另列實際季末與最後沿用日；它表示官方資料集尚無新季列，不表示公司尚未公告。其他 17 股與其他 gate 照原規則。
- 核對 `priorSelection` 最近正式版的依據、現役版、所有原始 bytes SHA、判斷／提案／實作／decision SHA、日曆檔 SHA 與最新財報 index／raw SHA；部署或內容變動後必須重組，不能手改 SHA。

`REJECTED` 或非零結束就先停，不放政策。先看 `dryRun.reasons` 與每股 `reason`；讀不到哪一檔、哪個 SHA 不符、日曆覆蓋不足、來源過舊／歧義／缺席、到期均保留原拒收。若 loader 只回傳拒收而沒有結構化原因，收據會列最後讀取的證據路徑，維運沿它核查，不把它當作精確根因。`carryEligible` 表示單股原件具備沿用資格；若另一股讓整份財報 STOP，`carried` 仍是 false，不能誤報整版成功。

## 四、核對後才安裝政策

沿既有私有資料目錄權限，以排程讀得到且無非授權 writer 的 owner 安裝。確認正式位置尚無既有政策；若已存在，先停下核對現況，這份操作不覆蓋它。以下 `cp -n` 保留既有檔，安裝後一定用 `cmp` 與 `sha256sum` 讀回，因為跳過複製不代表安裝成功：

```sh
mkdir -p "$IMAP_DATA_ROOT/policies"
cp -n "$CARRY_SCRATCH/filing-season-carry-forward.json" "$IMAP_DATA_ROOT/policies/filing-season-carry-forward.json"
chmod 600 "$IMAP_DATA_ROOT/policies/filing-season-carry-forward.json"
cmp "$CARRY_SCRATCH/filing-season-carry-forward.json" "$IMAP_DATA_ROOT/policies/filing-season-carry-forward.json"
sha256sum "$IMAP_DATA_ROOT/policies/filing-season-carry-forward.json"
```

只有在確認沒有既有檔、`cmp` 成功、SHA 與組裝收據相同後才繼續。這些命令是交維運的上線步驟，本任務未執行。

## 五、下一次排程讀回與回退

等原有排程執行，核對同一次 attempt 的檢查 PASS、finish 為 full／非 replay／`LOCAL_PUBLISHED`，並確認 `site/current`、manifest、網站頁面皆指到該版；在仍缺三股的期限內，三股都明示「上季」、實際期別與期限才算本案成功。只有工具 PASS、檔案已安裝或 timer active 都不算網站已恢復。若仍是 C11，先看這次組裝 dry-run 與當次 STOP 收據；其他 gate 失敗仍照原規則處理，不放寬 reasonCode 或 SHA。

**11/19 後，6781／2327 若仍缺新季列，會自然恢復整版 STOP；此時只有 2883 的單股沿用資格可到 12/3，不能保證整版仍更新。** 新季列補回便走原 parser，無需手動撤銷該股。混期快照不作新的準確度帳本量測，既有帳本資料不回寫。

政策回退：先留存本次候選與安裝讀回收據，再移除正式政策檔（或移到維運保管位置）；下次缺件即恢復原 C11／STOP，已發布歷史版不重寫。若程式 release 本身須回退，由維運沿原部署程序切回上述 `07ae0af6…` 帳本包對應 release，保留完整 SHA 與切換讀回；不能讓新政策留在舊實作旁誤認為仍啟用。

## 本任務邊界與驗證對照

沿用 JC-62 brief 與 JC-60 提案，不新增研究政策。U1＝組裝工具／逐日日曆／唯讀輸出及收據；U2＝真原件加 TEST 模擬正式版的正負件、真 OPS-18 日曆 SHA；U3＝既有打包腳本帶工具／提案／文件、完整差集；U4＝本說明、獨立 review、主機檢查及 proof。復原為移除新增工具／回退 release，資料根不受組裝工具修改。

另有 JC-60 啟用阻礙修正：原 `carryDeadline()` 要求日曆從 9/30 季末開始，因此會拒絕完整涵蓋 11/14～12/3 的 OPS-18 檔。本輪先跑失敗測試，再改為從該類別的法定日期開始覆蓋；順延、寬限末日、星期六與原有放行條件仍受檢查，SHA 綁定演算法不變，實作 SHA 會反映這次修正。失敗／成功證據須分列於 proof。

本機只跑單檔 `node --test --test-isolation=none`。主機 `npm test`、`npm run check:frozen`、`npm run test:imap`、候選包打包／差集／symlink 入口及 PR CI 由 Assistant／Herdr 針對相同最終 commit 接續。未證明：正式機採用鏈、正式政策安裝、排程 PASS、網站顯示、其他 gates 與真正部署／回退；這些都由維運本機收據完成，不用 fixture 或候選包檢查代替。
