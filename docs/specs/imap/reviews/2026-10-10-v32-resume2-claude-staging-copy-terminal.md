# IMAP v3.2 N60 窄 delta 複審（Claude，跨模型）

2026-10-10(Sat) 14:16:08 UTC。jcv-code-dev，execution root `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`，HEAD `80ee8c60636074545392e7e681d89b71e65038bb`，shared-context check PASS（revision 7）。只讀 source／證據，未跑 tests／browser／install／deploy，未改 source，未讀其他模型本次意見。

## 結論

**N60 STATIC PASS。** 沒有找到可重現 bug。修法對準根因，沒有放寬沙箱，複製契約比原本 `cp` 更嚴。
範圍只到「source 靜態正確＋tiny helper 沙箱契約」。完整 early service、HTTPS 矩陣、新版 tools apply／rollback／reapply 都**還沒證明**，這份複審不代替它們。

## 受審 source

| 檔案 | SHA256 | 狀態 |
|---|---|---|
| `scripts/imap/staging-replay.mjs` | `1a8c1f904ccac5db81d577fccba354d09e2999cb23e35a90530dd6e48e438e73` | 工作樹修改，與 guard receipt `sourceSha256` 相同 |
| before（`HEAD:scripts/imap/staging-replay.mjs`＝evidence `staging-replay-before.mjs`） | `de0b1cfaadb90f0527b61746ae28750ffcb8bc6c134abc5e22d763ad590022f8` | 兩者逐位元組相同 |
| `scripts/imap/staging-v32-tools.py`（updater） | `3c9355ce89154b82fc325d378cb639d4d010a0802b02887add35d061ec139e8d` | 未改；等於 frozen `updaterSha256` |
| `scripts/imap/jcv-imap-staging.service` | `8df55fb590934b93ccce6019f840224e1c6240c0fa220569147f9a27ef949aba` | 未改 |
| `scripts/imap/run-staging.sh` | `78dcee0f55d142e99d68bc8e1165b1e952240723a73e3c2c3def655645209fd9` | 未改 |
| `scripts/imap/staging-site-permissions.py` | `c5cad3f840129da5865571b3d9366e1ceebd390c2c656ffc673180f5f42dbb17` | 未改 |
| `scripts/imap/staging-admin.py` | `9b8e4e246d7a58891d04a8ed81aa991c90edc8b664f10153fd8753e6d6264b58` | 未改 |
| `scripts/imap/staging-bootstrap.sh` | `63503743dfd818953356b8520ca0ab8cebcb5e67aede35f7707b674713e0fb77` | 未改 |
| `pipeline/publish.mjs` | `2c978aa71e0cd4e4c949af3c2aa78455d1e5417085ca5b50dd11687d81b9cea8` | 未改；`verifyRelease` 不查 mode、只拒 symlink |

`git diff` 只有 staging-replay 三段：import 換掉 `cp`、新增 `copyReplayTree`、兩處 `cp(...)` 換成 `copyReplayTree(...)`。`verifyRelease`（seed 前、import 前後）、`siteLock`、site/releases 的 `wx`＋同 bytes 比對、`switchCurrent`／`writeRunStatus` 都逐字保留。pipeline 正式碼沒有 `cp(`／`chmod(`（只有 `live.test.mjs`）。

## 根因核對（native 證據對得上）

- bootstrap 把 `/srv/jcv-imap-staging/site` 建成 `2750`，`/var/lib/jcv-imap-staging/site` 是指過去的 symlink。所以 site 底下每個新目錄都由 kernel 自動繼承 setgid。`native-paths.log` 的 seed `site/releases/20261008-1830-49fc3a4c` 與 `data` 都是 `0o2750`、995:33，跟這條推論一致。
- Node `cp` 複製完目錄後會 `chmod(dest, 來源 mode)`，也就是想把 `02750` 寫到新目錄。unit 有 `RestrictSUIDSGID=yes`，這個 seccomp 規則會擋「mode 參數帶 S_ISUID／S_ISGID 的 chmod」，所以回 EPERM。
- journal 位置 `staging-replay.mjs:50:189`：before 第 50 行第 189 欄就是 seed 複製那個 `await cp(`（已用腳本核對）。錯誤路徑 `candidate-early/fee08f273dc6-8BdDVk/site/releases/20261008-1830-49fc3a4c/data`，`syscall: 'chmod'`。殘留的半成品目錄是 `0o750`，符合 `UMask=0027` 下的 mkdir 預設值。
- 判斷：「來源 `2750` 對上 `RestrictSUIDSGID=yes`」是精確的 native 根因。保留沙箱是對的。

## copyReplayTree 逐項判斷

1. **目錄**：`mkdir(to,{mode:0o700})`，不 recursive，之後也不 chmod。新目錄的 mode 只走 mkdir 參數，所以不會碰到 seccomp。目的地已存在就 EEXIST，比舊 `cp`（遇到既有目錄會合併）更嚴。
2. **檔案**：先 `lstat` 確認是 regular file 而且沒有 `0o7000` 位元，才 `copyFile(..., COPYFILE_EXCL)` 再 `chmod 0600`。這個前置檢查有實際作用：依 libuv `uv__fs_copyfile` 的實作，copyFile 會用來源 mode 開目的檔並 `fchmod`（這點是讀實作得知，本機沒重跑）。如果來源帶 setgid，不檢查的話會變成同一種 EPERM；有檢查就改成明確的 `EARLY_COPY_UNSAFE_TYPE_OR_MODE`。兩種都是擋住（fail-closed），沒有繞過沙箱的路。
3. **symlink／socket／FIFO／device**：一律丟錯。舊 `cp` 預設會把 symlink 原樣複製，新版更嚴，而且跟 `verifyRelease` 的 G-PROV-01 一致。
4. **中間路徑 symlink**：seed 來源 `root/site/...` 的 `site` 是 symlink。`lstat` 只對最後一段不跟隨，中間段照常解析，所以不會誤擋，正好對上「拒 symlink 只針對被複製的節點」。
5. **目的地都在非 setgid 父目錄**：`candidate-early` 是 `0o750`、mkdtemp 是 `0700`、`/var/lib/jcv-imap-staging` 由 bootstrap 建成 `0700`。所以 0700／0600 的說法成立。就算父目錄有 setgid，kernel 繼承也不經過 chmod，不會產生 EPERM 路徑。
6. **模式改變對下游的影響**：executionRoot 裡的 seed release 變成 0700／0600，只有同一個 service user 會讀（runLive、`verifyRelease`、`retainRecentReleases`）。`verifyRelease` 不查 mode。import 回 root 的 calculations／manifests 也是 0700／0600，跟 `native-sandbox.log` 既有的 root 項（`0o700`／`0o600`）一致，nginx 不服務這兩處。對外的 site/releases 仍走原本的 `writeFile wx 0600`＋`site-permissions.py`，沒有改。

## 原生 guard 證據核對

- guard 裡的 `copyReplayTree`（第 4–13 行）跟 source 第 18–27 行 `diff` 完全相同。`native-copy-guard-remote.py` 的 `GUARD` 字串 SHA256 等於 `native-copy-guard.mjs`：`e77b5168a3f2ed38c4eed936233186181e36c945b672d7f0c8e77646cb6d5014`，也等於 receipt 的 `guardScriptSha256`。
- unit `jcv-imap-v32-copy-guard-4104f20357`：`exit 0`，結果 `success`，`--collect`。六項斷言都在 log 裡：舊 `cp` 必須 `EPERM`／`chmod`、新複本 0700／0700／0600 且 bytes 相同、seed 維持 `0o2750`、symlink 拒、`02640` 檔拒、既有目的地 EEXIST。
- 沙箱屬性跟正式 unit 對上的有：User、Group、RestrictSUIDSGID、NoNewPrivileges、ProtectSystem。少了 `UMask=0027`／PrivateTmp／ProtectHome 等。少掉的這些不影響結論，因為目標 mode 是 0700／0600，umask 0022 或 0027 結果都一樣，而舊 cp 的 EPERM 跟 umask 無關。N60 文件只宣稱「相同 User/Group/RestrictSUIDSGID/NoNewPrivileges/ProtectSystem/ReadWritePaths」，跟實際相符。
- 最早那次 driver 在 preflight 就 SyntaxError，沒有啟動 unit。同意不採認。

## 證據界線（尚未證明）

- guard 用的是 tiny 自建 seed，**沒有**複製真正的 `20261008-1830-49fc3a4c` 樹。真樹裡的檔案預期沒有特殊位元：setgid 目錄裡新建的 regular file 不會繼承 S_ISGID，`site-permissions.py` 又固定 chmod 0640。但這只能等完整 early service 實跑才算證明。
- `staging-tools-frozen.json` 的 `files/0/sha256` 仍是舊的 `de0b1cfa…`（tar `03b4522c…`）。progress 顯示 tools-apply-2 裝上的也是舊 bin。所以 staging 上現在跑 early **一定還會 EPERM**，要先重建 tools tar 和 frozen 清單、複審，再 apply → rollback → reapply，才算真的上線。
- `tools-tests.log`（13 項）證明的是 updater 交易邏輯，沒有碰到 `copyReplayTree`。本機兩輪 58797 checks 有 hostname gate（`STAGING_ONLY`），不會執行這支檔案，所以它的結果仍然有效，但也不能拿來當 N60 的證據。
- 完整 early service、HTTPS、rollback 之後 early 早版 bytes 是否一致，都由主責實跑驗收。

## 非阻擋觀察（不是 N60 造成的退化）

- **import 中途失敗會留下半成品**（原本的 `cp` 也一樣）：`siteLock` 裡的順序是先寫 `site/releases/<id>`，再複製 calculations，最後才是 manifest。如果中間丟錯，會留下沒有 manifest 的 release 目錄，或缺 `inputs.json` 的 calculations 目錄。之後 `retainRecentReleases` 讀 manifest，或 early seed 掃描讀 `inputs.json`，都會 ENOENT。正常流程的 releaseId 每輪都不同、pipeline 也不產 symlink，所以實際很難觸發。建議主責在失敗收據裡加一條人工檢查項目，不要求這次修。
- **檢查跟動手之間的空隙**：`lstat` 之後才 `copyFile`／`chmod`（會跟隨 symlink），中間有一小段時間差。只有同一個 service user 或 root 能利用，在 staging 的威脅模型裡可以接受。
- N60 文件寫「原件另存」，但沒附那次失敗 driver 的路徑。它沒有啟動 unit，不影響結論，建議在交接寫上路徑。
