# Monitor 部署前閉包（repo 候選）

本修正 base 為 R030 正式 source `6d09874ca91a5fb326236d14dd1997f5e2ae9dfe`，對應 tar `f87b42c5114e9f991b6bd64d077c82c902f4d10591987f8d1bb6885de37d9672`。只交 repo／draft PR，未安裝 unit、未改 UID/group/ACL、未連正式 socket、未送 Telegram。舊 STOP／R030 negative receipt 保留。下列是可驗 repo 契約，不是 native 安裝或 SLA ACCEPT。

## STOP 1：共用上限

`pipeline/finmind-policy.mjs` 是唯一 DAILY_LIMIT 定義；既有 finmind-budget 與 production-monitor 都 import/re-export，publisher 行為仍40。monitor 的 calls.limit、actualCalls（含 immutable finish.report）、預算剩額與新事故文字皆使用同一常數，不自行填20／40。超上限／不符 counter limit／非有限數／finmindCalls不符仍 fail closed；日期過舊只將今日用量視0，不改寫counter。舊 outbox 訊息與 ID 不改寫；新文字顯示建立事故時的上限。估計17含 quota，仍是模型估計。

## STOP 2：獨立封包與權限

`python3 scripts/imap/monitor-package.py build REPO --out OUTSIDE_REPO/program` 建立獨立 regular-file tar、逐bytes/SHA256 manifest、import edges、npm locked versions/integrities，並在隔離目錄清空 NODE_PATH 實際 import。每次 out 路徑須不存在；不讀 credentials、不啟 monitor CLI、不安裝。外部受審 `manifestSha256` 是 verify 信任根，不能從待驗 manifest 自算後當批准值。

`python3 scripts/imap/monitor-package.py verify EXTRACTED_PROGRAM --manifest-sha APPROVED_SHA` 拒絕缺件／額外檔／symlink／bytes drift／mode drift／hash drift；包內只有 monitor、readonly reader、entry、傳遞 imports、calendar／packet／calendar schema、Ajv等五個 npm 包閉包、三個units和contract。source import 圖列於生成 manifest.imports。新增動態 import直接拒絕；snapshot-validation動態schema在這個入口只用calendar，明列calendar schema。run-lock的可選recover-lock helper也封入；外部執行依賴為node/flock/sh/cat，部署先核絕對入口與版本。包內沒有 producer entry、env、raw/cache、研究全集或秘密。

資料與控制對照：

| 邊界 | 身分／路徑 | 權限與負控 |
| --- | --- | --- |
| 程式 | `/opt/jcv-imap-monitor/releases/<tar SHA>`，root owner；current只由部署owner切換 | dirs0555/files0444；monitor不得寫，獨立於pipeline current；root安裝時拒絕symlink/hardlink/traversal tar，外部批准manifest逐檔verify |
| monitor | 專用system UID `jcv-imap-monitor`、primary同名group；僅另有 `jcv-imap-readers`、`imap-alert-callers` | numeric UID/GID由安裝窗挑未使用值並存receipt，已有同名異用途帳號直接STOP；不加入既有pipeline/P3/sudo群組 |
| producer資料 | 原 `/var/lib/jcv-imap` | **零ACL／mode／owner變更**；monitor unit InaccessiblePaths遮蔽且namespace外也須不可讀／寫 |
| reader | 新root reader unit，group `jcv-imap-readers`；固定root、固定command白名單 | ProtectSystem=strict、producer只讀、僅新RuntimeDirectory可寫、CAP_DAC_READ_SEARCH、AF_UNIX only。root僅為讀既有0700/0600原件，無publisher或Telegram操作；讀取command拒絕路徑／任意檔／writer／鎖／credential。額外root服務是明列安全成本 |
| reader socket | `/run/jcv-imap-reader` root:readers0750；reader.sock root:readers0660 | monitor僅可連線，不可替換socket；既有socket不搶占／刪除。每請求≤256bytes、一請求一固定查詢，16連線／20s／12MiB回覆上限；不轉發raw error |
| sender socket | P3既有credential owner；`/run/jcv-imap-alert` owner:imap-alert-callers0750、sender.sock0660 | **外部依賴**；P4不安裝／改寫P3 broker、ledger、flags或credential。部署窗須由P3 owner交accepted source SHA與只讀check回覆。缺broker則STOP，不能換recipient/env或把秘密搬給P4 |
| state | `/var/lib/jcv-imap-monitor` monitor:monitor0700；outbox／flock0600 | 僅自有state寫入；不接producer lock；outbox/namespace/ID/不明結果與flock inode不得刪或重建 |
| timer | 新monitor十分鐘、unit180秒；原pipeline不動 | 安裝預設disabled sender、timer不enable；live啟用另核窗口，不能把source flags當授權 |

native權限收據：安裝owner先核帳號及可信祖先root owner/no write；用 `runuser -u jcv-imap-monitor -- python3 APPROVED_SOURCE/scripts/imap/monitor-permissions.py`（不是root執行）檢查精確groups、獨立state、producer不可讀寫、program不可寫、兩socket的type/owner/group/mode/dir；只讀stat/os.access，不讀秘密、不送訊息。sandbox內另以相同User/Group/SupplementaryGroups測producer路徑禁止、fixed reader成功、自有state可寫，需保留原生正負收據。此readback工具在repo供owner使用，不是runtime依賴。

ACL核對：部署owner對publisher樹只取getfacl metadata前後hash，不讀內容；必須逐bytes相同。不得setfacl/chmod/chown既有producer、P3、正式web或其他路徑。只建立本次新program/state/socket/user/groups；既有新名字若collision，不接管、不遞迴修權限。sender既有group若缺或不符交P3 owner另案處理。

rollback依contract.json固定八步：先停本輪新timer未來觸發，等當輪收尾；停本輪新monitor/reader，還原本輪unit與monitor pointer，不碰pipeline tar/current/release/timer或P3。保留outbox/namespace/ID/結果/monitor.flock inode；不刪UID/GID/state，socket只在本輪broker正常退出後由它清理。既有socket／外來state一律不刪。前後核producer ACL、reader/release、P2與P3基線；不重跑full、不回滾pipeline。

## 驗證與尚待native證據

repo tests涵蓋40上限邊界、actualCalls21–40、非法counter/run、訊息與午夜；真暫存AF_UNIX fake broker、白名單拒任意路徑、socket0660／foreign socket拒絕；獨立包實際import、刪Ajv/calendar/schema、修改source、額外env、symlink、批准SHA錯誤負控。權限驗證器有逐欄位正負facts測試；它不等於真專用UID/ACL/sandbox已驗。

完整 `npm test`、`npm run test:imap`（含browser）與monitor/package測試須在同一HEAD的jcv-ci-1 P4 lane完成；開發機只跑離線非browser定向測試。CI VM的P4 service持久上限30min，workflow保留原15min，不為本任務改CI VM。Pi需對同一code subject YES。

這份文件不消除外部P3 sender先決條件、不宣稱native STOP已過。deployment brief只可在Pi YES＋CI綠後定稿，必含單一Telegram真送、本人≤1小時實收、任何未知結果不重送及回退。

Pi R1兩個反例已由主責在原code subject `7b02bfd`重現並保留：manifest mode0666仍PASS、reader owner或directoryOwner5678仍PASS。修正後manifest自身也須0444，reader與直接socket目錄owner都須root；sender owner仍交P3 accepted identity單獨核對，不改既有P3權限。新增負控覆蓋0644/0666與非root foreign UID。

隔離entry現在只接受空參數（disabled）或完整一對 `--enable-live-socket --deployment-approved`；單旗標／重複／未知參數拒絕。新unit仍不帶flags；新窗口Pi/CI/本人批准後才可加本輪monitor專用drop-in，live仍走同一readonly reader，不繞回producer直接讀。reader另限制in-flight reads最多16，即使client中斷也不釋放尚未完成工作的名額；RuntimeDirectoryPreserve=yes避免systemd stop遞迴清socket目錄，回退只憑本輪建立收據處理空目錄。
