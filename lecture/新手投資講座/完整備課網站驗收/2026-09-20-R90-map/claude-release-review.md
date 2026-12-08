# R90-map 單頁發布前複核｜claude-opus-5

2026-09-20 · **方法標記：`live-ssh`**（我自己 SSH 進 jcv-dev 唯讀查證，非 static-diff、非 stale-tree）。
**未發布、未部署、未對 production 做任何寫入、未改教材／VM／manifest，未 commit／push。**

---

## 裁決：**GO**（僅限本次 map 單頁發布）

雙軸評分（鐵律 8）：

| 軸 | 分數 | 依據 |
|---|---:|---|
| **Code Correctness** | **9 / 10** | 邊界、釘樁、原子換版都正確；扣 1 分在四個殘留韌性項（見 §6），皆不影響本次 |
| **Live-Readiness** | **9 / 10** | 我在 VM 上親自讀到 stage manifest、payload 清單、replay 產物、baseline symlink、nginx 設定；扣 1 分在公開目錄有既存夾帶檔（見 §5），非本輪造成 |

**沒有阻擋項。** §5 與 §6 是要排進下一輪的實際缺陷，不擋這一次。

---

## 一、我在 VM 上親自讀到的（不是讀腳本宣稱）

```
$ ssh jcv-dev
current symlink → /var/www/invest-class-public/releases/4970180119668460e5722e5eb6240971fe8a24c1b1c7188b84b6cb2db4985fef
baseline basename = 4970180119668460…   ← 與 charter 及 publish-r90-map-vm.sh:53 的釘樁相同 ✓

stage /tmp/course-r90-map-hub-public-stage
  manifest.sha256 內容 = ab338692112f8558b8f083cfc1536ba9b5c2e7e4d8abd763dbefd800da043429  materials/market-observer.html
  sha256(manifest)     = 6d8c0b2bc6ad6247953d259996f9d94eef92c190ebbe9c59ba201e2de30cde87   ← 等於 replay-approved-manifest.sha256 ✓
  payload.tar 清單     = materials/market-observer.html  (2,048,598 bytes)  ← 只有這一個條目 ✓
  payload sha          = 0f184672ff5ea614…

replay /tmp/course-r90-map-hub-replay.k0w2v5
  內含 market-observer.html sha = ab338692…                ← replay 服務的就是核准的那份 bytes ✓
  nginx-replay.conf: user www-data; listen 127.0.0.1:18981  ← production worker、隔離埠 ✓
  nginx 1.18.0 (Ubuntu)，/etc/nginx/nginx.conf 的 user 也是 www-data ✓
```

`replay.log` 的 `REPLAY_PASS … corrupt_copy_rejected=true current_unchanged=true` 與
`nginx -t syntax is ok` 我都對照過，路徑 `k0w2v5`、manifest `6d8c0b2b…`、baseline `497018…` 三者一致。

**本機來源 SHA 我也重算：`分享教材/market-observer.html` = `ab338692…`**，
與 charter 的 approved-source、`browser.json` 的 `html_sha256` 三者相同 ✓

---

## 二、challenge 1：除了 map，還有沒有別的課程資產會變？**不會。**

四道互相獨立的防線，我逐一查過：

```
1 tar 只打單一路徑          publish:39  tar -C "$STAGE" -cf - materials/market-observer.html
                            我在 VM 上 tar -tvf 實際確認：只有 1 個條目  ✓
2 manifest 只宣告一個檔      VM 上 cat 出來就是單行                      ✓
3 換版前 path+hash 全樹盤點  publish:80-89，聯集比對，== 精確集合相等：
                            {materials/market-observer.html, .jcv-r90-map-release.json}  ✓
4 換版後再驗一次 manifest    publish:94                                  ✓
```

第 3 道是關鍵，它在 `ln -s`／`mv -Tf` **之前**跑，所以擋得住而不是事後才發現。

**唯一能讓它靜默失效的路徑是 `PYTHONOPTIMIZE`**（assert 被剝掉，但下一行 `print('...PASS')` 照印）。
**我到 VM 上實測了：**

```
env PYTHONOPTIMIZE = unset
python3 -c "print(__debug__, sys.flags.optimize)" → True 0
```

**assert 會真的執行，這條路本輪不成立。** 保護仍然脆弱（沒有任何東西釘住這個環境變數），
但它不是本次的阻擋項——我把它降級成 §6 的韌性項。

---

## 三、challenge 2：replay 之後來源漂移會不會靜默出貨？**不會，而且我驗過方向是對的。**

`publish-r90-map-vm.sh:23-35` 在**任何遠端寫入之前**用**當下的來源檔**重算 manifest，
再與 replay 核准值比對，不等就 `exit 1`。

我獨立推導確認核准值指向的就是現行檔案：

```
sha256("ab338692…  materials/market-observer.html\n") = 6d8c0b2bc6ad6247953d259996f9d94eef92c190ebbe9c59ba201e2de30cde87
replay-approved-manifest.sha256                        = 6d8c0b2bc6ad6247953d259996f9d94eef92c190ebbe9c59ba201e2de30cde87
VM 上 stage/manifest.sha256 實算                        = 同上
```

**三處一致，且 replay 晚於來源。**（R89-map 那次我抓到的「核准的是修正前版本」在這裡不存在——
當時是內容與 mtime 兩邊都指向舊檔，這次兩邊都指向現行檔。）

---

## 四、challenge 3：metadata 會不會累積互相矛盾的入口註記？**不會，這一點做得很好。**

`register-single-asset.py` 我逐行看過：

```
:14  assert m[field]=='R88'                      ← 內容版本鎖死 R88
:15  assert m['private_artifact']['version']=='Version 94'  ← 原生 Artifact 鎖死 V94
:35  m['asset_revisions']['market_observer']={...'revision':'R90-map'...}
     ← dict 鍵指派＝取代，不是 append，不會累積
:42-44  re.sub(r'(?m)^> 單頁修訂：.*\n','',s) 先刪舊行，再插新行
     ← 入口註記是「換」不是「疊」，這正是 challenge 問的那一點
:47  head.replace('R89-map','R90-map')           ← 舊標籤就地改寫，不會兩個並存
:36  release_note 明寫「課堂簡報與私人講稿凍結 R88／Version 94」
```

**凍結宣稱我也實際驗了，不是讀宣告：**

```
本機 teaching-freeze.json 三個檔      課堂主稿.json / 奎叔完整備課-2026-09-15.html / 分享教材/classroom.html   3/3 相符
VM 上 materials/classroom.html sha    df0ab5d9206fbf72714e1edd407633a5e7627cead668bae514f7eecd6664739a
本機 分享教材/classroom.html sha       df0ab5d9206fbf72714e1edd407633a5e7627cead668bae514f7eecd6664739a   ← 逐 byte 相同 ✓
```

**R88／Version 94 的凍結在本機與 VM 兩側都成立。**

---

## 五、發現（Live-Readiness 扣 1 分）：公開目錄有 46 個夾帶檔，**全部可由網路讀取**

這是我這次 live-ssh 才看得到的東西，`static-diff` 看不出來。

```
current release 共 68 個檔：21 個真正的資產 ＋ 38 個 .jcv-*.json 進場註記 ＋ 8 個 macOS AppleDouble ＋ manifest.sha256
```

**我用 HTTPS 實測，三類都回 200：**

```
materials/market-observer.html      HTTP 200  2,044,719 bytes   （正常資產）
materials/._classroom.html          HTTP 200        163 bytes   ← macOS 資源分支，內容開頭是 "Mac OS X"
manifest.sha256                     HTTP 200      1,098 bytes   ← 舊版多檔 manifest，列出路徑與雜湊
.jcv-r89-map-release.json           HTTP 200        403 bytes   ← 發布註記
```

8 個 AppleDouble：`course/._index.html`、`host/._index.html`、`signup/._index.html`、
`materials/._after-class.html`、`._classroom.html`、`._course-hub.html`、`._pen-market-game.html`、`._招生簡章-2026-09-20.pdf`。

**沒有機密**（雜湊、發布編號、資源分支中繼資料），但它們是**公開可讀的範圍外產物**，
而且 `.jcv-*.json` 累到 38 個，等於把整部發布史攤在公開路徑上。

**這不是 R90 造成的**：`manifest.sha256` 是我在 R89-map 抓到的那個夾帶（tar 已修，但舊檔透過
`cp -a "$current/."` 一路複製下來）；AppleDouble 來自更早期沒有 `COPYFILE_DISABLE` 的打包。
**現行腳本已經 `COPYFILE_DISABLE=1 --no-xattrs`，不會再新增。**

**為什麼不擋這次**：R90 只改一個檔，這些在 old／new 兩側都存在因此不進 `changed` 集合，
邊界斷言照樣成立。拿既有髒東西去擋一個已核實的單檔更新，就是我上一輪自己反對過的那種擋法。
**建議排一次獨立的 housekeeping release** 清掉 AppleDouble 與 `manifest.sha256`，
並決定 `.jcv-*.json` 要不要改放非公開路徑或只留最新一份。

---

## 六、韌性殘留（Code Correctness 扣 1 分，四項皆非本次阻擋）

我在 R89-map 提過、這一輪仍未處理：

```
1 publish 腳本沒有 trap rollback ERR        grep -c trap = 0
  :92 換版後若失敗，current 已指向新 release，set -e 只會停不會復原
  （charter 有寫 rollback 程序，但是人工步驟不是腳本保障）
2 assert 無 __debug__ 防護                  遠端邊界、verify-live.py、register-single-asset.py 皆是
  本輪 VM 實測 PYTHONOPTIMIZE unset，不成立；但沒有任何東西釘住它
3 RELEASE_FILE_BOUNDARY_PASS 未進收據        :104 splitlines()[-1] 只取最後一行 JSON，PASS 那行丟掉
  → remote-publish.json 事後看不到邊界檢查跑過
4 verify-live.py:30 硬寫 "1 changed, 11 unchanged"   現行 7+5=12 routes 剛好對，route 數一變就說謊
```

第 3 項最值得先修：**這一輪最強的防線，恰好是收據上唯一看不到的那一道。**

---

## 七、其他已核對項

```
map <title> = 「全市場觀察表｜課後產業研究室」    ← 正式標題，無 local-preview／草稿字樣 ✓
placeholder 掃描（preview/localhost/TODO/未發布/互審中的獨立研究）  全部 0 ✓
R90 wrapper 生效：研究順序 ×1、進場再看籌碼 ×0、未作勝率校準 ×1、Q4催化證據覆蓋列存在 ✓
南亞故事整合：離型膜／軟質膠布／南亞科 皆在 ✓
版面：20 列 score-table ＋ 27 張 card（20 方向 ＋ 7 覆蓋卡） ✓
browser.json：html_sha256 = ab338692… 與來源相符、搜尋 6213 → 36.47%、390px scroll=390、errors [] ✓
12 routes：live-http 7（course_hub/classroom/after_class/arrival/market_observer/game_projection/valuation_ai_ccl）
           service-http 5（course/signup/host/dashboard/ad-pdf） ✓
live 現況 map sha = ec1038e8…（R89 版），發布後應變成 ab338692… ← 這就是本次唯一該變的東西
```

---

## 八、GO 的條件與停點

**GO**，但執行時請守住 charter 已寫的停點，另加一條我要求的：

```
既有停點：baseline 非 497018… / payload 或 hash 漂移 / 範圍外檔案變動 / rollback 失敗 / 併發發布
我加一條：遠端若沒有印出 RELEASE_FILE_BOUNDARY_PASS，即使腳本 exit 0 也要停
          （因為第六節第 3 項，那行不會進收據，只能在當下的 stdout 看到）
```

發布後最小驗收集合：12 routes 回讀全部 byte-identical、`single-asset-boundary.json` 顯示
1 changed / 11 unchanged、凍結三檔 SHA 不變、live map sha 等於 `ab338692…`。

---

## 九、correctness 與 live-readiness 的方法分離（鐵律 8）

```
Code Correctness   來源：閱讀 stage/publish/replay/verify/register 五支腳本原始碼
                   結論不依賴任何 VM 狀態，可被 static-diff 複現
Live-Readiness     來源：我自己 ssh jcv-dev 唯讀執行
                   baseline symlink、stage manifest 與 payload 清單、replay 目錄與 nginx 設定、
                   PYTHONOPTIMIZE 實測、HTTPS 實際回應碼與位元組數
                   → 這些結論 static-diff 做不到，我標記為 live-ssh
```

**兩軸我沒有互相代替**：第二節第 4 道防線的 PYTHONOPTIMIZE 問題是靜態讀出來的疑慮，
但「本輪不成立」這個結論只能靠 live 實測；第五節的夾帶檔也只有 live 才看得到。

## 十、邊界

- **未發布、未部署、未對 production 做任何寫入**；所有 VM 操作皆為讀取（`ls`/`cat`/`sha256sum`/`tar -t`/`find`/`curl`）。
- **未執行** `publish-r90-map-vm.sh`、`register-single-asset.py`、`verify-live.py`。
- browser.json 的 390px 與搜尋結果是 root 跑的；**我核了它綁的 `html_sha256` 與來源相符，但沒有自己再跑一次瀏覽器**。
- **我沒有開瀏覽器看 map 的實際渲染**；版面數字是從 HTML 原始碼數的。
- replay 的 corrupt-copy 反例與 404 測試我**讀 log 與設定檔，沒有自己重跑**。
- `.jcv-*.json` 我只數數量與抽驗一份，**沒有逐份讀內容確認彼此不矛盾**。

---

# 附加覆核：BOUNDARY_PASS 收據補強｜2026-09-20 · claude-opus-5
方法標記 `static-diff` ＋ 本機行為見證（本節未再連 VM）。只審這一個小變更。未發布、未改教學檔。

## 裁決：**GO 維持**。補強有牙，而且沒有動到真正的閘門。

## 一、我最在意的那件事：pre-switch gate 有沒有被動到？**沒有，逐行相同。**

```
:80  python3 - "$current" "$release" <<'BOUNDARY'
:88  assert changed=={'materials/market-observer.html','.jcv-r90-map-release.json'},changed
:89  print('RELEASE_FILE_BOUNDARY_PASS')
:90  BOUNDARY
:91  ln -s "$release" "$next"
:92  mv -Tf "$next" "$root/current"
```

**斷言仍然在 `ln -s`／`mv -Tf` 之前**，內容與我上一輪讀到的完全一樣（path+hash 全樹盤點、聯集、精確集合相等）。
root 說「remote pre-switch boundary gate 完全沒動」——**屬實**。

`bash -n` 語法檢查通過；`set -euo pipefail` 在第 2 行，所以下面那個 grep 失敗會中止而不是被忽略。

## 二、新增的三段，我用行為見證確認它真的會擋

新增內容：

```
:100  printf '%s\n' "$remote_json" > "$OUT_DIR/remote-publish.log"
:101  printf '%s\n' "$remote_json" | grep -Fx 'RELEASE_FILE_BOUNDARY_PASS'
:109  data['release_file_boundary_pass'] = 'RELEASE_FILE_BOUNDARY_PASS' in <full output>.splitlines()
:110  assert data['release_file_boundary_pass']
```

**我在本機用同一段邏輯跑了三個案例**（沒有連 VM、沒有碰任何正式檔）：

```
A 輸出含 PASS          → 印出該行、跑到結尾、exit 0        ✓ 會通過
B 輸出缺 PASS          → exit 1，結尾那行沒印出            ✓ 會中止
C 誘餌 XRELEASE_..._PASSX → exit 1                        ✓ -Fx 真的是整行比對，不是 substring
D python 端 in splitlines() 同樣是整行：
    'RELEASE_FILE_BOUNDARY_PASS'  → True
    'XRELEASE_FILE_BOUNDARY_PASSX' → False
```

**兩層都是整行比對、兩層都有牙。** 這正是我在 §8 要求的那條停點，現在從「靠人記得看」變成「腳本自己會停」。

三個設計細節做對了：

```
順序：log 先寫、grep 後跑     → 即使中止，remote-publish.log 仍留著可供診斷
grep 不加 -q                  → 匹配到的那行會印在操作者終端，符合 brief 說的「且印出」
JSON 欄位 ＋ assert 雙保險      → 就算 assert 被剝掉，release_file_boundary_pass:false 仍會寫進收據
```

最後一點值得特別講：**這一處的 assert 不是唯一防線**，`:101` 的 grep 在它之前就會擋下來，
所以我先前提的 PYTHONOPTIMIZE 顧慮**在這個位置不成立**。
（本機實測也是 `__debug__ True / optimize 0 / PYTHONOPTIMIZE unset`。）

## 三、兩點要如實說清楚（不改變 GO）

**1｜這道新檢查是 post-switch，保護的是收據不是切換。**
`:101` 在 `REMOTE_SCRIPT` 結束之後才跑，那時遠端的 `mv -Tf` 已經完成。
真正擋住錯誤切換的仍是 `:88` 的遠端 assert。
**所以新檢查的正確描述是「不接受一個沒有 PASS 的 exit 0」，不是「防止錯誤上線」。**
兩者都需要，但別把後者的功勞記到它頭上。

**2｜它現在是最可能的中止點，而腳本仍沒有 `trap rollback ERR`。**
若 `:101` 中止，狀態會是「production 已切換、收據未寫完」。
charter 有人工 rollback 程序，但腳本不會自動復原。
**這不是新問題**（我上一輪列為韌性殘留第 1 項），但補強之後中止機率上升，值得在執行時預先備妥回滾指令。

**小記**：`$(ssh ...)` 只捕捉 stdout，所以 `remote-publish.log` 是「遠端 stdout 全文」而非「全部輸出」，
stderr（例如 nginx 或 sudo 的訊息）不在裡面。檔名叫 `.log` 略微高估了範圍，建議在檔頭或 JSON 註明。

## 四、韌性殘留更新

```
1 沒有 trap rollback ERR                    仍未處理（且因本次補強而更相關）
2 assert 無 __debug__ 防護                  此處已不再是唯一防線 → 降級為非關鍵
3 BOUNDARY_PASS 未進收據                    ✅ 已修：log ＋ grep ＋ JSON 欄位 ＋ assert
4 verify-live.py:30 硬寫 "1 changed, 11 unchanged"   仍未處理
```

## 五、結論

**GO 維持，雙軸分數上修：Code Correctness 9 → 9.5**
（第 3 項殘留關閉；扣分只剩沒有 rollback trap 與那句硬寫字串）。
**Live-Readiness 維持 9**（本節未重跑 VM 查證，§5 的公開目錄夾帶檔仍在）。

**§8 的那條人工停點現在可以刪掉**——腳本自己會做。其餘停點與最小驗收集合不變。

## 六、本節邊界

- **未連 VM**；第一、二節是讀腳本原始碼 ＋ 在本機 scratchpad 跑等價邏輯的行為見證。
- **未執行** `publish-r90-map-vm.sh` 本身，也沒有任何遠端寫入。
- 未改教學檔、未改 VM、未 commit／push。
