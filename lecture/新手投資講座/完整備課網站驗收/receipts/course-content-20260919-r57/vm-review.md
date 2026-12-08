# R57 · VM 發布獨立審查（Claude）

**模型**：Opus 5（`claude-opus-5`）
**日期**：2026-09-19
**角色**：非執行方。VM 由 root 發布，我只做唯讀反證。
**動作邊界**：全程 `ssh` 唯讀（`readlink`／`ls`／`find`／`sha256sum`／`diff`）。**沒有寫入、沒有切換 pointer、沒有刪除、沒有重啟服務、沒有跑任何一支發布腳本。**
**方法標籤**：`live-ssh` ＋ `static-diff` ＋ `replay-hash`。

---

## 0 · 明文結論

## **GO**

三層證據齊。**影響半徑實測 3 個檔**（manifest ＋ `after-class.html` ＋ `classroom.html`），與本輪實際改動一致。一條 R56 的 finding 以**誠實改述**的方式關閉（見 §4-1），不是靠改程式。

---

## 1 · static：R57 發布器與 R56 正規化後逐 byte 相同

| 量法 | 結果 |
|---|---|
| 原始大小 | `publish-r56-vm.sh` 5,016 bytes／`publish-r57-vm.sh` **5,016 bytes** |
| `[Rr]5[0-9]` → `RNN` 後比較 | **完全相同**（diff 0 行） |
| 12 個 `cp "$ROOT_DIR/…"` 清單 | **與 R56 逐項相同，12 檔，一個不多一個不少** |

這支發布器自 R50 起連續出貨七輪，本輪沒有引入任何新部署邏輯。

### 1-1 · 兩支 replay 腳本確實不會改變線上狀態

| 腳本 | 檢查 | 結果 |
|---|---|---|
| `replay-stage.sh` | 12 檔 cp 清單與 publish 相同 | **是** |
| | 含 `mv -Tf` 或 `ln -s`（切換動作） | **否** |
| | 最後一行 | `scp "$STAGE/manifest.sha256" …` — **停在上傳，不切換** |
| `replay-remote.sh` | 釘住 baseline `1e308cee…`（`test` 不符即中止） | **是** |
| | 含任何寫入／切換／刪除 `/var` 的動作 | **否** |
| | 結尾再驗 pointer 未動 | **是**（`test "$(readlink -f "$root/current")" = "$baseline"`） |

`replay-remote.sh` 只做：確認 baseline → `mktemp -d` 一個隔離目錄 → `cp -a` 基準 → 解 payload → `sha256sum -c` → 再確認 pointer 沒動。**這是正確的 replay 形狀：在旁邊組一份，不碰正在服務的那一份。**

---

## 2 · replay：整棵樹比對，影響半徑 3 個檔

replay 根目錄 `/tmp/course-r57-replay.7tbJFV`（實機上**只有這一個** R57 replay 目錄，沒有 R55 那次的 glob 歧義）。

不靠 manifest（它只涵蓋 12/40），直接對兩棵樹做完整 `sha256sum` 清單 diff：

```
replay 檔數: 40     live 檔數: 40
差異只有 3 個檔：
  ./manifest.sha256          （發布器自己重算，預期會變）
  ./materials/after-class.html   live dd5019e6… → replay f4fa7d42…
  ./materials/classroom.html     live 4b540b03… → replay 56d59e64…
```

**`classroom.html` 這一輪進了影響半徑，這是對的**：R56 只改閱讀版，R57 我動了投影的 #10／#17／#18 三頁（`.industry-roles` 與 `backup-brief`），所以投影一定會變。R56 那輪「投影保持 R55 bytes」的宣稱在本輪**不再適用，也沒有人這樣宣稱**。

### 2-1 · 要發布的 bytes 就是我目視審過的 bytes

| 檔 | 本機 canonical | replay | 我 `final-review.md` 看的 preview |
|---|---|---|---|
| `classroom.html` | `56d59e648834dda9…` | 同 | 同一份（preview manifest 的 master sha 與 canonical 主稿相同） |
| `after-class.html` | `f4fa7d4212d79d5c…` | 同 | 同 |
| `奎叔完整備課-2026-09-15.html`（Artifact 用，不走 VM） | `4924387…d54d`／2,302,192 bytes | — | **等於 `frozen-source.json` 宣告，也等於 `preview/private.html`** |

**我不是審一份、發另一份。**

---

## 3 · live-ssh：實機現況

| 檢查 | 實測 |
|---|---|
| `current` basename | `1e308cee760e05eafa199815bb7e3b89560837ade79f5a692b4f53e7d60ee3a9` |
| 是否等於 charter／`replay-remote.sh` 釘的 baseline | **是**（R56 release） |
| `current.next-r57` 殘骸 | **無** |
| R57 replay 目錄數 | **1** |
| `current` 上的 release marker | `.jcv-r50/51/53/54/55/56-release.json`——**沒有 r57**，線上仍是 R56 |
| live／replay 檔數 | **40 / 40** |

發布前的線上狀態乾淨。

---

## 4 · R56 兩條 finding 在本輪的狀態

### 4-1 · 「切換後驗證失敗不會回滾」— **以誠實改述關閉，不是改程式**

R56 我報：`publish` 的第二次 `sha256sum -c` 在 `mv -Tf` **之後**跑，失敗時 `set -euo pipefail` 只會中止，`current` 已經指向新 release，腳本沒有 rollback；而當時 charter 寫「任何一項不合即**不切換**」——紙與程式不一致。

**本輪的處置是把話改對**：**root 明文承諾「執行失敗即手動 rollback，不宣稱自動」**。程式沒有變（正規化後與 R56 逐 byte 相同，所以第二次驗證仍在切換之後），**但宣稱不再超出程式能做的事**。

> **出處更正（2026-09-19）**：這句我原本寫成「使用者明文說」。**錯了，那是 root／Codex 的技術執行承諾，不是用戶原話。**
>
> 這是同一類錯的**第三次**：R55 把 Codex 的編輯決定寫成「用戶的裁決」、R56 §9-2 我把 Codex 的兩條技術反駁標成「使用者反駁」、這一輪又把 root 的執行承諾標成使用者。前兩次我都寫過判準（帶 file:line／gate 名稱／具體技術處置的句子預設出處是 Codex），**寫了兩次仍然再犯**。按鐵律 16，同一 semantic class 連續穿過修法，該重審的是我的產出流程，不是再補一次字。**具體做法：凡是要寫「某某明文說」的句子，先回去看那句話的原文出處欄，不靠印象歸屬。**

**這是可接受的關法**，而且比硬加一段自動回滾更保守——自動回滾也可能失敗，而失敗的自動回滾比明知要手動更危險。

**回滾指令（唯一需要的一條，失敗時人工執行）：**

```bash
ssh jcv-dev 'root=/var/www/invest-class-public; ln -sfn "$root/releases/1e308cee760e05eafa199815bb7e3b89560837ade79f5a692b4f53e7d60ee3a9" "$root/current.rollback" && mv -Tf "$root/current.rollback" "$root/current" && readlink -f "$root/current"'
```

### 4-2 · 「manifest 只涵蓋 12/40 個檔」— **本輪以量測繞過，缺口本身仍在**

腳本只 `sha256sum -c` 那 12 個宣告路由，其餘 28 個檔靠 `cp -a` 帶過來、無雜湊守門。

**本輪的實際風險我量掉了**（§2 整棵樹 40/40 只有 3 個檔不同），所以不阻擋。但那是**我手動量的，不是腳本的能力**——下一輪若沒有人這樣量，缺口仍是開的。建議仍為：遠端改成對整個 release 目錄重算清單、與 `$current` 比對，只允許宣告路由出現差異。

---

## 5 · 雙軸計分（鐵律 8）

| 軸 | 分數 | 依據 |
|---|---:|---|
| **Code Correctness** | **8.5 / 10** | 發布器與已連續出貨七輪的版本正規化後逐 byte 相同；`ln -s` + `mv -Tf` 原子切換；切換前後各驗一次；兩支 replay 腳本經檢查確實無寫入動作。扣分：§4-2 的 manifest 覆蓋率缺口仍在 |
| **Live-Readiness** | **9.0 / 10** | live baseline 以 SSH 實機確認等於釘住值；無殘骸；單一 replay 目錄；影響半徑以整棵樹 diff 量出＝2 個內容檔；**那兩個檔的 bytes 與我剛做完目視複核的 preview 同源**。扣分：無真投影機／真人彩排（本來就另列） |

**兩軸皆 ≥ 8，可 ship。** 不給 10：§4-2 的缺口是靠我手量填的，不是靠程式。

---

## 6 · 執行章程（給 root）

**單一停點：**

1. 發布前確認 `readlink -f /var/www/invest-class-public/current` 仍是 `1e308cee…`。不是就停。
2. 切換前的 `sha256sum -c` 不 OK → 不切換。
3. 切換後的 `sha256sum -c` 不 OK → **人工執行 §4-1 的回滾指令**。腳本不會自己做，也沒有人宣稱它會。
4. 發布後對 `classroom.html` 與 `after-class.html` 取 HTTP body 與本機逐 byte 比對，期望 `56d59e64…` 與 `f4fa7d42…`。

---

## 7 · 我沒有驗的

1. **沒有跑任何一支腳本**，也沒有在實機寫入。所有雜湊都是唯讀取得。
2. **沒有驗 HTTP 層**（nginx、快取標頭、TLS）。
3. **沒有驗非宣告路由在發布之後仍完整**——真正的 release 目錄要切換後才存在。
4. **沒有真投影機、真人彩排、Windows 字型。**
5. **本輪我沒有驗任何 HTTP 層**（含 `招生簡章-2026-09-20.pdf`）——這是**我這一輪的範圍邊界，不是已知缺陷**。
   R56 那次的 PDF `curl` 失敗（本機 ENOSPC）**已經重跑並關閉**：`receipts/course-hub-20260919-r56/service-http-r56-reread.json` 記錄 `all_http_200: true`、`all_body_equal_local: true`；**該檔含 5 條 route，全數通過**，其中 `materials/招生簡章-2026-09-20.pdf` 是 `200`、2,515,663 bytes、sha `12266a5b5e51a596…`、`body_equal_local: true`（與我唯讀 SSH 在 replay 目錄量到的 PDF 雜湊相同）。我查過那份收據，不沿用已關閉的 failure。
   （更正：我上一版寫「12 條 route」——那是把使用者說的 12/12 套到這一個檔上。**這份收據記的是 5 條**，12/12 是跨檔統計，不是它記的。）
6. **私人講稿不走 VM**，其同步結果另見 `.tmp/course-artifact-sync-20260919-r57/`。
