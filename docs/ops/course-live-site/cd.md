# 課程站接拉取式 CD（CD-2）

合併到 `migration/standalone-20261007`、CI 綠之後，jcv-ops 的 `cd_puller` 會自己把課程站程式換成新版。這頁寫 CD 怎麼換、HA 第一次切換怎麼做、出事怎麼退。

- 引擎與 registry 歸 jcv-ops（`macmini/cd-puller/DEPLOY.md`）。本 repo 只交 `deploy/cd.json` 與換版步驟 `scripts/course-live/site/cd-release.mjs`。
- 教材（`/invest-class/materials/` 等）仍走 Ops 連接器 publish，不歸 CD。

## 版型

| 路徑 | 內容 |
| --- | --- |
| `/Volumes/JCV-Projects/runtime/jcv-courses-v2/course-site/releases/<sha>` | 一版程式（`live_root.py prepare` 從乾淨匯出複製，和 JC-120 `install` 同一組路徑，npm ci，寫 `live-edit/runtime.json`） |
| `…/course-site/current` | 現役版。只有 `cd-release.mjs` 會換它 |
| `…/course-site/cd-activate.json` | 最近一次 activate／rollback 的紀錄（舊 pid、前後執行版），健檢用 |
| `…/course-site/cutover.json` | 第一次切換的紀錄（切換前的舊 `$CODE` 與執行版），`uncutover` 用；寫一次不覆寫 |
| `$LE/course-adapters/courses/current`（舊 `$CODE`） | 切換後改指 `…/course-site/current`。5 個 launchd plist 與 Ops 連接器都還寫這個路徑，所以不用改 |

## CD 一次換版做什麼

`cd_puller` 每 15 分鐘看一次 `migration/standalone-20261007`。有新 commit、`quick-checks` 與 `games-node20` 都綠、改到 `path_filters` 裡的檔、不在禁止窗內，才會換：

1. `preflight`（只讀）：舊 `$CODE` 已指 `current`、五個服務都在 launchd、執行版沒有半途切換。
2. `prepare_release`：建 `releases/<sha>`。
3. `activate`：先記五個服務的 pid，換 `current`，再用新程式重打包遊戲／翻頁執行版。盤面不相容就退回連結，不重啟服務。打包成功後 `kickstart -k` 五個服務（gateway 也重啟，換版時公開站會斷一兩秒）。重啟失敗就退回原執行版與原連結，再重啟一次。
4. `healthcheck`：`current` 自洽（`installed_from` 等於目錄名）；五個服務都換了新 pid，且只有這個 pid 在 `127.0.0.1` 聽它的埠；遊戲、翻頁、地圖登入、私稿 404 等探針都要對。oauth 頁屬教材發布，不在這組探針裡。
5. 健檢不過：`cd_puller` 叫前一版的 `rollback`，把程式與執行版都退回，再重啟。

`manual_gate_paths` 裡的檔（換版腳本、`live_root.py`、站台設定與帳密、`live-edit/**`、`deploy/cd.json` 本身）有改動時不會自動換，要人工核准。

## 禁止窗

`deploy/cd.json` 的 `once` 窗：2026-12-14 00:00 ～ 2026-12-21 00:00（+08:00）。期間有 JC-125 換版、12/18 彩排、12/19 上課、12/20 第一次切換，所以 CD 不換正式機。之後的上課日要另外加 `once` 窗：改 `deploy/cd.json` 會觸發人工閘門，合併後由 jcv-ops 核准新契約。

## 第一次切換（HA，12/19 上課後；暫定 12/20）

事前確認：

- 沒有課、沒有彩排。
- JC-125 已換版、讀回過。
- **W2-2 已完成**（`ops-app-w2-2-proposal.md`）。v2 的程式預設讀 SSD 上的 `/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json`、鎖在 `/Volumes/JCV-Projects/runtime/live-edit/state/locks/global.lock`。12/9 讀回時正式機兩者都還沒有：設定在內碟 `~/app/jcv-course-site/etc/`，plist 也指內碟。沒先做 W2-2 就切換，Ops 的 publish／qr 會回 `not_installed`／`not_via_ops_lock`。所以 W2-2（Ops 的 `JCV_COURSE_SITE_CONFIG`、SSD 設定與鎖、五個 plist 的 `--config`）要排在切換前。
- 正式機 `installed_from` 是舊私有庫的 SHA；切換後改跑 v2，會帶進 oauth 靜態頁（W2-8）。地圖服務程式（gateway 的 mapRoot）兩邊相同。

在同一個 shell 依序執行：

```sh
NODE=/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node
CFG=/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json
RT=/Volumes/JCV-Projects/runtime/jcv-courses-v2/course-site
LEGACY=/Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current
V2=/Volumes/JCV-Projects/app/jcv-courses                 # 主 checkout（v2）；只讀
SHA=<v2 已合併、CI 綠的 40 碼 SHA>
BOOT="$RT/releases/bootstrap-$(printf %.12s "$SHA")"

git -C "$V2" fetch origin migration/standalone-20261007 &&
git -C "$V2" merge-base --is-ancestor "$SHA" origin/migration/standalone-20261007 || echo "STOP：$SHA 不在正式分支上"
SRC=$(mktemp -d /Volumes/JCV-Projects/tmp/cd2-bootstrap-XXXXXX)
git -C "$V2" archive --format=tar "$SHA" | tar -x -C "$SRC"
/usr/bin/python3 -I -B "$SRC/scripts/course-live/content/live_root.py" prepare \
  --source-dir "$SRC" --release-dir "$BOOT" --sha "$SHA" --node "$NODE"          # 要回 "ok": true
"$NODE" "$BOOT/scripts/course-live/site/cd-release.mjs" cutover \
  --config "$CFG" --release-dir "$BOOT" --link "$RT/current" --legacy-link "$LEGACY"   # 要回 "ok": true
"$NODE" "$RT/current/scripts/course-live/site/cd-release.mjs" healthcheck \
  --config "$CFG" --link "$RT/current" --legacy-link "$LEGACY"                         # 要回 "ok": true
rm -rf "$SRC"
```

`bootstrap-<sha12>` 這個名字故意不用 40 碼（同 CD-1），所以日後 CD 第一次換版時，不會撞到已存在的 `releases/<sha>`。`cutover` 失敗時會自己退回：舊 `$CODE` 指回原版、刪掉 `current`、執行版回原版。

健檢通過後，再照 `ha-runbook.md`「服務重新載入與讀回」的 `course_readback` 讀回一次。手機開玩家頁看得到大廳，才算完成。

### 切換後要退回舊庫版

```sh
"$NODE" "$RT/current/scripts/course-live/site/cd-release.mjs" uncutover \
  --config "$CFG" --link "$RT/current" --legacy-link "$LEGACY"
```

做的事：

1. 舊 `$CODE` 指回 `cutover.json` 記的原版。
2. 執行版回切換前那一版：用原版的 `site-tool rollback` 做，盤面不相容會拒絕。
3. 重啟五個服務。

退回後先把 registry 關掉，再照 `ha-runbook.md` 讀回。

## 人工換版（CD 暫停或要指定版本時）

切換後不要再跑 JC-120 的 `course_install`：它會把舊 `$CODE` 換回舊目錄。改用同一套步驟，變數沿用上一節：

```sh
SRC=$(mktemp -d /Volumes/JCV-Projects/tmp/cd2-manual-XXXXXX)
git -C "$V2" archive --format=tar "$SHA" | tar -x -C "$SRC"
/usr/bin/python3 -I -B "$SRC/scripts/course-live/content/live_root.py" prepare \
  --source-dir "$SRC" --release-dir "$RT/releases/$SHA" --sha "$SHA" --node "$NODE"
"$NODE" "$RT/releases/$SHA/scripts/course-live/site/cd-release.mjs" activate \
  --config "$CFG" --release-dir "$RT/releases/$SHA" --link "$RT/current" --legacy-link "$LEGACY"
"$NODE" "$RT/current/scripts/course-live/site/cd-release.mjs" healthcheck \
  --config "$CFG" --link "$RT/current" --legacy-link "$LEGACY"
rm -rf "$SRC"
```

人工裝的 `releases/<sha>` 會讓 CD 之後遇到同一個 SHA 時回 `RELEASE_EXISTS_REFUSED`。人工換版後，請 jcv-ops 用 `approve-gate` 把基準推到這個 SHA。

## 開 registry（jcv-ops／t8）

切換、健檢都通過以後才把 `qw2811569/jcv-courses-v2` 設 `enabled: true`。禁止窗結束前 CD 只會回 `WAIT_WINDOW`。

`approve-gate` 的基準 SHA 建議用 bootstrap 那個 SHA。第一次自動換版會把同一份程式裝成 `releases/<sha>`，五個服務重啟一次。

## 出事時

- `cd_puller ... status` 看 `paused`／`pause_reason`；收據在 `/Volumes/JCV-Projects/runtime/_cd/receipts/`。
- 前版還在時，可以手動退回：

  ```sh
  "$NODE" "$RT/releases/<前版>/scripts/course-live/site/cd-release.mjs" rollback \
    --config "$CFG" --target "$RT/releases/<前版>" --link "$RT/current" --legacy-link "$LEGACY"
  ```

- `rollback` 回 `runtime_rollback_failed`：程式已指回前版，但執行版沒退。照 `ha-runbook.md`「盤面不相容」處理，不要清盤。
- 第一次 CD 換版沒有前版可退（`cd_puller` 回 `ROLLBACK_UNAVAILABLE`）。用上面的 `rollback`，`--target` 指 `bootstrap-<sha12>`。
