**結論：runtime bundle 在本機驗證 PASS。root helper 加 installer 判 FAIL，現在還不能部署。** 有 2 個新的 P1，下面分開講。另外，auth 仍是 pending，所以這不代表 production 全部 PASS。

### 本機實際驗證過的
- `runtime-v2-bundle.tar` 的 SHA 是 `efe32531…a996`，跟凍結值一致。manifest 列了 1307 個檔，SHA 全部對得上，也沒有 manifest 沒列的檔。程式只改了 `run-live.mjs` 一支，跟 payload 逐 byte 相同。`o1Extension` 有寫明 base 是 `59c1cc…`，沒有冒稱原 commit 全部 bytes 沒變。
- `run-live.mjs` 的 diff 只多了 selector，也就是讓程式能指定用哪一份判斷包：檢查 id 格式、檢查檔名和 `bundleId` 一致、加 CLI flag，預設值仍是 `2026-10-09-b`。
- `test-deploy-scope.py` 12/12 PASS，`runtime-selector-test.mjs` 4/4 PASS，20 個方向的分數沒有跑掉。
- 有一點要先講：selector test 跑的時候會在 payload 裡暫時寫一個測試用判斷檔，跑完由 `finally` 刪掉。除此之外沒有改任何檔。
- `deploy-bundle` 會在收資料之前先比對 root 鎖定的 SHA 清單，所以上傳者自己算的 SHA 不能放行新程式。gzip 炸彈、路徑穿越、symlink、`programSwitched` 這幾項都修好了。

### 新的 P1

**P1-a：installer 沒有鎖定 root helper 的內容，而且 `imap-admin` 在我複審途中又被改了。**
- `install-security-v2.py` 用 root 身分從 `/tmp/imap-v2-*` 複製 5 個 adapter，複製前不比對預期 SHA。`/tmp` 人人都能寫，誰先把同名檔放進去，root 就會照裝。
- `scripts/imap/imap-admin` 在 12:11:19 被修改，`retain_receipts` 換成了 `capacity`。也就是說，「這次審過的 bytes」本身就沒有凍結。
- 修法：先把 5 支 adapter 凍結並記下 SHA，installer 寫死這些 SHA，不一致就拒絕安裝；暫存目錄改用 root 專屬的 `mktemp -d`。

**P1-b：判斷包同步用的 approval 其實沒有簽章，持 deploy key 的人可以自己核准自己。**
- `checkApproval` 拿來判斷「有沒有被核准」的依據，全部是一般檔案：`approvals/*.json`、`decisions/owner-rulings.jsonl`、`rubric/`、`docs/specs/imap/reviews/*.md`。
- 問題是這些路徑全都在 `judgment_path` 允許上傳的範圍裡。拿到 deploy key 的人可以一起上傳新判斷、假的 approval、內容含「結論：PASS」的 review，再加一條本人裁示，gate 會照樣通過，不需要 O1 介入就上線。
- 所以 brief 寫的「驗 signed approval」說得太滿。這不是這次 patch 才造成的退步，但這次加的 selector 讓「每週同步不必 O1 登入」變成實際能用的路徑。
- 兩個做法選一個：
  1. 我建議這個：比照 `approved-bundles.json`，由 root 鎖定每個新判斷包的 SHA，加新的判斷包要經 O1 釘選。
  2. 由本人書面接受「deploy key 等於內容發布權」，並寫進 `p4-release-readiness.md`。

### P2（不擋部署）
- 同步完成後的收據沒有回頭確認實際用的是哪個判斷包。另外 `59c1cc` 還留在核准清單裡，它的舊 parser 會直接忽略 `--judgment-bundle-id`；萬一退回 `59c1cc`，selector 和收據會寫新 id，實際發布的卻還是 b 版。修法：服務啟動後比對 `runs/input-manifest.json` 裡的 `judgmentBundleId`。
- metadata 只擋了 IPv4 位址。VM 如果是雙協定（dual-stack），還要另外擋 IPv6 metadata 位址；這個位址我是憑記憶寫的，沒有實際查證。
- `site-permissions.py` 一旦對某個目錄 chmod `0o750`，該目錄的 setgid 會被清掉，之後在裡面新建的檔就會變成 `jcv-imap` 群組，nginx 讀不到。平常的目錄不會觸發，只在缺 group r-x 時才會發生。

### 只能等 O1 上機驗證的（本機沒辦法證明）
- 新增的兩行是直接接在 unit 檔最尾端。rollback unit 最後一段是 `[Service]`，所以沒問題；另外兩個 service 的檔本機看不到，要跑 `systemctl show -p IPAddressDeny -p InaccessiblePaths` 確認設定真的生效。
- 群組改成 `jcv-imap` 之後，nginx 要用帳密實際讀一次檔確認。site 根目錄有 setgid 2750，理論上新檔仍是 `www-data` 群組。
- 確認裝上去的 5 支 adapter SHA 和凍結值一樣、`restrict,` 前綴後 SSH 強制指令還能正常執行，並且再次移除 bootstrap。

這次用了 12 次 tool：沒有 SSH／gcloud、沒有動 timer，也沒有再派工。
