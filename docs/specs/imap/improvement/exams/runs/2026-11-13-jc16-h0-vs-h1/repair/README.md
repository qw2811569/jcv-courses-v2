空 `.codex` 的建立者已確認是接受版本附帶的 bubblewrap，最小修正能接收這種空目錄殘留，非空設定仍拒收。
本人不用動手；依裁示封存第二次故障，六份全部重新開始。

## 原生來源證據

所有探測均未提供 auth、未建立模型 thread／turn，沒有模型作答或 token 支出；命令與回覆保留在收據。

- [command-exec-origin-probe.json](command-exec-origin-probe.json)：原生 schema 定義的獨立 `command/exec` 可不建立 thread／turn 執行命令。一般退出與 npx 網域拒絕後都未留下目錄，保留這些陰性結果。
- [host-watch-normal.json](host-watch-normal.json)：主機端在執行中看到空 `.codex`、`.git`、`.agents`、`.aws`；正常退出後清除。隔離命令內寫 `.codex` 得到 `EROFS`，即唯讀檔案系統。
- [host-watch-interrupted.json](host-watch-interrupted.json)：只有 `node` 等待的無害命令，在遮罩建立後中止本次程序，主機端留下四個空目錄；沒有候選程式建立它們。
- [native-fixed-probe.json](native-fixed-probe.json) 與 [系統呼叫追蹤](native-fixed-probe.strace)：實際執行檔 `/codex-resources/bwrap` 的程序建立 `work/.codex`，主機觀察記下 inode；清理前 `PREFLIGHT_REJECTED_PROJECT_CONFIG: .codex`，清理後 `PASS`，非空目錄仍拒收且內容保留。

來源結論：這是接受版本沙箱建立唯讀遮罩目錄的已重現副作用，非模型必須建立的專案設定。中止時可能來不及清除。原始 H0 沒有 strace，因此沒有聲稱已還原它當時的具體中止／網路拒絕清理分支；其空目錄與此類已重現殘留相符，且 Assistant 已裁為基礎設施故障。

## 修正與驗證

`runner.py` 只新增收卷邊界的 `clear_new_empty_codex()`：入口 `preflight` 已確認沒有 `.codex`，命令後若根路徑是空的實體目錄才 `rmdir` 並記錄來源；非空、連結、普通檔、巢狀 `.codex` 仍交原檢查拒收。模型作答後及沙箱自測後都記錄 `projectConfigSideEffect`。沒有放寬入口檢查。

[regression-before.json](regression-before.json) 保存兩條新回歸修前失敗；[regression-after.json](regression-after.json) 保存全部 16 條通過、接受綁定檢查通過及臂洩題檢查零命中。原生探測另外保存真正的修前錯誤／修後成功，不能只靠假的受測者或 unit test 宣稱原生環境已通。

[immutable-before.json](immutable-before.json)／[immutable-after.json](immutable-after.json) 逐一核對接受檔、設定範本、臂、題目及暗測試共 11 檔，雜湊全相同。這次修正沒有改模型、工具清單、設定或其接受綁定。

可重做的無模型檢查：

```sh
python3 docs/specs/imap/improvement/exams/runs/2026-11-13-jc16-h0-vs-h1/repair/reproduce-empty-codex.py
```

探測只建立自己的臨時 home／work，完成後刪除；系統呼叫記錄只收目錄與 mount 操作，不收憑證內容。工程通過不等於研究有效，正式六份的計分仍須另跑。

## 正式六份的後續觀察

無模型 command/exec 正常退出會清除目錄，是上述探測當下的結果，不是所有 codex exec 正常退出的保證。正式六份的 model invocation 都 exit 0，卻都在交卷前各清除一次空 .codex；後續 sandbox 自測的該欄都是 null。六份工具軌跡沒有模型建立 .codex 的動作。收據 creator 欄沿用已重現的 Codex/bwrap 副作用類別，沒有逐份以 strace 證明建立程序，因此不可當作每份逐程序歸因。為保留正式實跑使用的執行器與來源雜湊，審查後只補充此界線，沒有更改執行器、設定或分數。
