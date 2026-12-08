# R56 · VM 發布獨立審查（Claude）

**模型**：Opus 5（`claude-opus-5`）
**日期**：2026-09-19
**角色**：非執行方。VM 由 Codex 發布，我只做唯讀反證。
**動作邊界**：全程 `ssh` 唯讀（`readlink` / `ls` / `find` / `sha256sum` / `cat`），**沒有寫入、沒有切換 pointer、沒有刪除、沒有重啟服務**。本機沒有 commit / push / 改教材來源。

**方法標籤**：`live-ssh`（實機唯讀）＋ `static-diff`（發布器正規化比對）＋ `replay-hash`（隔離 replay 逐檔雜湊）。**不是 stale-tree。**

---

## 0 · 明文結論

## **GO**

三層證據齊，雙軸都在門檻之上。**兩條非阻擋 finding 寫在 §4，其中 §4-1 建議在按下發布前先讀一次**——它不影響本輪是否該發，但影響「失敗時會發生什麼」。

---

## 1 · 第一層 static：發布器與 R55 正規化後逐 byte 相同

| 量法 | 結果 |
|---|---|
| 原始大小 | `publish-r55-vm.sh` 5,016 bytes／`publish-r56-vm.sh` **5,016 bytes** |
| 把 `[Rr]5[0-9]` 全部正規化成 `RNN` 後比較 | **完全相同**（`normalized equal: True`，diff 0 行） |

charter 寫「發布器與 R55 相同，僅批次標籤不同」——**這句被證實，不是宣稱**。差異只有輪次 token，連空白與換行都一致。

這條的價值在於：R50–R55 這支發布器已經連續出貨五輪，本輪沒有引入任何新的部署邏輯，所以 static 層的風險等同於一支已經被多輪實戰驗過的腳本。

## 2 · 第二層 replay：隔離副本逐檔雜湊，並量出真正的影響半徑

replay 根目錄 `/tmp/course-r56-replay.QfQrPZ`（**實機上只有這一個** replay 目錄——R55 final-review 的 R-6 曾記過「兩個 replay 目錄會讓下一輪 glob 拿到兩個答案」，本輪沒有這個歧義）。

### 2-1 · 12 個宣告路由，replay vs live 逐檔比對

| 路由 | 結果 |
|---|---|
| `materials/after-class.html` | **CHANGED**  live `02fa9ad6605cc0ef…` → replay `dd5019e6479bb013…` |
| 其餘 11 個宣告路由（course-hub／classroom／arrival／market-observer／pen-market-game／valuation-ai-ccl／招生簡章 PDF／course／signup／host／dashboard） | **全部 SAME** |

### 2-2 · 整棵樹比對（不只 12 個宣告路由）

這一條是關鍵，因為 manifest 只涵蓋 12 個檔，其餘 27 個是 `cp -a` 複製過來的、manifest 管不到。我不靠 manifest，直接對兩棵樹做完整 `sha256sum` 清單 diff：

```
replay files: 39     live files: 39
diff 結果：只有 2 行不同
  ./manifest.sha256        （發布器自己重算的，預期會變）
  ./materials/after-class.html
```

**影響半徑 = 1 個內容檔。** charter 說「本輪只更新私人講稿與課後閱讀版」——私人講稿走 Artifact 不走 VM，所以 VM 這一側應該只有 `after-class.html` 會動。**實測與宣稱完全吻合，而且是用整棵樹量出來的，不是相信 manifest。**

### 2-3 · 「投影保持 R55 bytes」三方相符

| 來源 | `classroom.html` sha256 |
|---|---|
| 本機 canonical | `4b540b036ee17c2f725f778680897cbd30f9e33502fc925362cab39e9e75a05e` |
| replay 隔離副本 | 同上 |
| **live current（R55）** | 同上 |
| R55 final-review 的 provenance 表（另一份文件，另一個時間寫的） | `4b540b036ee17c2f…` |

四個獨立來源同一個雜湊。charter 的「投影主簡報與研究數值保持 R55 bytes」**成立**。

### 2-4 · 要發布的那個檔，就是我實際驗過的那個檔

| 來源 | sha256 | bytes |
|---|---|---|
| 本機 `分享教材/after-class.html` | `dd5019e6479bb013…` | — |
| replay `materials/after-class.html` | `dd5019e6479bb013…` | — |
| 我 renderer 複驗用的 `renderer-probe/after-class.pristine.html` | `dd5019e6479bb013…` | — |

同樣地，`奎叔完整備課-2026-09-15.html`（私人稿，Artifact 用）本機 = `frozen-source.json` 宣告 = 我 mutation 與可讀性量測的副本，三者都是 `b9b5bc90eba9773dfd8c368506843bd55bbf39a06543c7d5e3f65371568dc92d` / 2,296,479 bytes。

**這一條關掉了我上一輪的那個洞**：第一輪 renderer 審查時 preview 比主稿舊三批編輯，我只能說「驗的是 gate 的鑑別力，不是最終文字」。現在要發布的 bytes 與我跑過 10 支 mutant、量過 3 個斷點字級的 bytes 是同一份。

## 3 · 第三層 live-ssh：實機現況

| 檢查 | 實測 |
|---|---|
| `current` 指向 | `/var/www/invest-class-public/releases/31b5288246e7f526af70f2eac0d814cf16421762e359201b8a3be281da5f2f7e` |
| 是否等於 charter 宣告的基準 | **是**，charter 寫的正式基準就是 `31b5288246e7f526…`（R55） |
| `current` 上有沒有 r56 marker | **沒有** → live 仍是 R55，尚未發布 |
| 有沒有殘留的 `current.next-r56` | **沒有**（不存在半完成的切換） |
| `/tmp` 的 replay 目錄數 | **1 個**（不是 R55 那次的 2 個） |
| live 與 replay 檔數 | **39 / 39** |

pointer 未動、無殘骸、基準相符。**發布前的 live 狀態乾淨。**

## 4 · Finding（都不阻擋本輪，但要知道）

### 4-1 · 切換後的驗證失敗，不會回滾 ⭐

`publish-r56-vm.sh` 的遠端段落順序是：

```
mkdir "$release"; cp -a "$current/." "$release/"; tar -xf …
(cd "$release" && sha256sum -c "$stage/manifest.sha256")   # ① 切換前驗
ln -s "$release" "$next"; mv -Tf "$next" "$root/current"    # ② 原子切換
test "$(readlink -f "$root/current")" = "$release"
(cd "$release" && sha256sum -c "$stage/manifest.sha256")   # ③ 切換後再驗
```

charter 的單一停點寫的是「來源 SHA、live baseline、隔離 replay 比對或獨立內容複驗任何一項不合即**不切換**」。

**但 ③ 是在切換之後跑的。** 它若失敗，`set -euo pipefail` 會讓腳本中止——而此時 `current` **已經指向新 release**，腳本沒有任何 rollback 指令。也就是說：③ 的失敗模式是「已經切過去了，然後才報錯」，不是「不切換」。

實務上 ③ 失敗的機率很低（①剛驗過、中間只做了 symlink 操作），所以這不是阻擋。但 charter 那句話目前**描述不到 ③**，而 charter 正是事故時要照著做的東西。

**建議**（root 決定）：要嘛把 ③ 的失敗接上明文回滾——

```bash
ln -sfn "$current" "$root/current.rollback" && mv -Tf "$root/current.rollback" "$root/current"
```

要嘛把 charter 改成「①②之間不合即不切換；③ 不合即立刻回滾指回 `31b5288246e7f526…`」。**兩種都可以，重點是紙上寫的跟腳本會做的要是同一件事。**

### 4-2 · manifest 只涵蓋 12/39 個檔

`manifest.sha256` 由本機那 12 個 staged 檔產生，遠端 `sha256sum -c` 也只驗那 12 個。另外 27 個檔是 `cp -a "$current/." "$release/"` 帶過來的，**沒有任何雜湊守門**。如果 `cp -a` 在遠端磁碟吃緊時截斷了某個未宣告的檔，這支腳本不會發現。

**本輪的實際風險我量掉了**（§2-2：整棵樹 39/39 只有 2 個檔不同），所以**這次不阻擋**。但那是我手動量的，不是腳本的能力——下一輪沒有人這樣量的話，這個缺口就是開的。

建議：把遠端驗證改成對**整個 release 目錄**重算一份清單，與 `$current` 的清單比對，只允許宣告路由出現差異。

### 4-3 · 兩個低嚴重度

- **重跑不安全**：`release_id` 由 `baseline + payload_sha + manifest_sha` 決定，是內容定址的。若第一次跑在 `mkdir "$release"` 之後、`mv -Tf` 之前失敗，重跑會在 `test ! -e "$release"` 直接中止，必須人工清掉那個目錄才能再跑。fail-closed，但事故現場會卡住。
- **死碼讀整包 tar 進記憶體**：本機 python 段有 `data['local_payload_sha256'] = pathlib.Path(sys.argv[4]).read_bytes()`，下一行立刻被 hexdigest 覆蓋。功能無誤（沒被序列化），但它把整個 payload tar 讀進記憶體一次，沒有任何用途。

## 5 · 雙軸計分（鐵律 8）

| 軸 | 分數 | 依據 |
|---|---:|---|
| **Code Correctness** | **8.5 / 10** | 發布器與已連續出貨五輪的 R55 版本正規化後逐 byte 相同；`ln -s` + `mv -Tf` 是正確的原子切換；切換前後各驗一次。扣分：§4-1 切換後驗證無回滾、§4-2 manifest 只覆蓋 12/39。 |
| **Live-Readiness** | **9.0 / 10** | live baseline 以 SSH 實機確認等於 charter 宣告值；無殘留 next pointer；replay 為單一目錄（無 R55 的 glob 歧義）；影響半徑以整棵樹 diff 量出＝1 個內容檔；該檔 bytes 與我跑過 mutation 與三斷點字級量測的 bytes 相同。扣分：無真投影機／真人彩排（本來就另列）。 |

**兩軸皆 ≥ 8，依鐵律 8 可 ship。** 這個 10/10 我不給，因為 §4-1 是紙與腳本不一致，那正是事故時最貴的那種不一致。

## 6 · 執行章程補充（給 Codex 發布時照做）

**單一停點**（沿用 charter，補上 §4-1 的缺口）：

1. 發布前再確認 `readlink -f /var/www/invest-class-public/current` 仍是 `31b5288246e7f526…`。**不是就停。**
2. 切換前的 `sha256sum -c` 不 OK → **不切換**。
3. 切換後的 `sha256sum -c` 不 OK → **立刻回滾**指回 `31b5288246e7f526…`，不要只是中止。
4. 發布後對 `https://34-80-207-76.sslip.io/invest-class/materials/after-class.html` 取 HTTP body，與本機 `分享教材/after-class.html` 逐 byte 比對，期望 `dd5019e6479bb013…`。

**回滾指令**（唯一需要的一條）：

```bash
ssh jcv-dev 'root=/var/www/invest-class-public; ln -sfn "$root/releases/31b5288246e7f526af70f2eac0d814cf16421762e359201b8a3be281da5f2f7e" "$root/current.rollback" && mv -Tf "$root/current.rollback" "$root/current" && readlink -f "$root/current"'
```

## 7 · 我沒有驗的（別當成已驗）

1. **沒有跑發布器**，也沒有在實機上寫任何東西。上面每個雜湊都是唯讀取得。
2. **沒有驗 HTTP 層**（nginx 設定、快取標頭、TLS）。本輪只比對檔案系統上的 bytes。
3. **沒有驗非宣告路由在發布*之後*仍然完整**——我驗的是 replay 現在的狀態；真正的 release 目錄要等切換後才存在。
4. **沒有真投影機、沒有真人彩排、沒有 Windows 字型。**
5. **`current` 的 39 個檔我沒有逐檔看內容**，只比雜湊。
6. **沒有驗 bigstock**（2026-05-21 起擱置，本輪不 mirror，符合 CLAUDE.md）。
