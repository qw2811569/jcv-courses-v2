# R031 monitor 部署閉包：Pi 獨立工程審查

## 結論：NO（repo 候選）

兩個可由原始碼重現的契約驗證缺口須先修正並補負控；不是因尚未取得 native 收據而否決。未修改 source、未操作正式／staging／Telegram、未讀秘密、未派工，亦未執行任何測試。

已 task_read 全部 21 個允許讀取路徑：19 個現存輸入完整讀取，review 與 PI-BLOCKED 原先不存在。以下行號以收到的檔案首行為 1；未取得 Git/native metadata，不能據此宣稱工作樹 HEAD 或主機身分已驗。

### 審查檔案綁定（task_read SHA256）

| 檔案 | SHA256 |
| --- | --- |
| `scripts/imap/production-monitor.mjs` | `fd917ba4f1f0bd8e3466c849ab1eeb5e9c468529c1e01eb0b84b6ea51d91b88a` |
| `scripts/imap/monitor-reader.mjs` | `7a402404aad45376bbf1509439cde47637ad48ab2339c9fa34ecfdebc1c4b6de` |
| `scripts/imap/monitor-package.py` | `8e271b9749fb6f92a6856bade0a7d40b60fdf28707cd3fe41d3447f4f2e3cbaf` |
| `scripts/imap/monitor-permissions.py` | `3e7e064c6bf795b2253de281a5f7cd9402abdd93211b9cf794267b1fc081331a` |
| `scripts/imap/monitor-deploy/contract.json` | `d4d5270bc5d8b635161e76c8c481c1b3e2a94889eff1b50c3db51d2ecdbf97b8` |

## 必修發現

### B1／P2：package verify 漏驗 manifest 自身 mode，會接受可寫封包檔

位置：`scripts/imap/monitor-package.py:117–138`，尤其 122–129 與 132–138。

`manifest.json` 被放入 `expected_paths`，但不在 `manifest['files']` 逐檔 mode 檢查內；後面的目錄巡覽對 regular file 只收集名稱。故不改任何 bytes／批准 SHA，僅把 manifest 改成 `0666`，`verify` 仍可成功。這違反文件「files0444／拒絕 mode drift」的 repo 契約，也表示核驗通過的封包可以包含 monitor 可寫的檔案。這不是未安裝造成的 native 缺證。

可重現反例（主責於 repo 根目錄、已有 npm 依賴的離線環境執行；本審查未執行）：

```sh
python3 - <<'PY'
from pathlib import Path
import runpy, tempfile
p = runpy.run_path('scripts/imap/monitor-package.py')
with tempfile.TemporaryDirectory(prefix='imap-review-') as d:
    root = Path(d) / 'program'
    try:
        approved = p['build'](Path.cwd().resolve(), root)
        (root / 'manifest.json').chmod(0o666)
        p['verify'](root, approved)
        print('BUG: writable manifest accepted')
    finally:
        if root.exists():
            for path in root.rglob('*'):
                if path.is_dir(): path.chmod(0o755)
            root.chmod(0o755)
PY
```

依程式可推得會印出 BUG；正確結果應拒絕。請對 manifest 本身也套用精確 regular-file/mode 檢查，補 `0644`、`0666` 負控；保留原批准 SHA 錯誤、內容漂移及缺件負控。

### B2／P2：permission readback 不驗 reader root 身分，外來 UID 的 socket 也會 PASS

位置：`scripts/imap/monitor-permissions.py:18–23`。對照 `scripts/imap/units/jcv-imap-reader.service:7–8` 與 contract 的 reader=root 契約。

目前 reader 與 sender 都只檢查 socket／目錄 owner「不是 monitor UID」。因此 reader socket 由其他任意 UID 擁有，仍可通過。此工具宣稱核對精確 owner，但沒有把 root reader 與外部 P3 sender 的不同身分規則分開；現有 Python 負控只測 owner 等於 monitor，漏掉其他非 root owner。

可重現反例（僅合成 facts，不建立帳號、不連 socket）：

```sh
python3 - <<'PY'
import runpy
p = runpy.run_path('scripts/imap/monitor-permissions.py')
def sock(group):
    return dict(socket=True, symlink=False, mode=0o660, group=group,
                owner=0, directoryOwner=0, directoryMode=0o750,
                directoryWritable=False)
f = dict(user='jcv-imap-monitor', uid=1234,
         primaryGroup='jcv-imap-monitor',
         groups=['jcv-imap-monitor', 'jcv-imap-readers', 'imap-alert-callers'],
         producerReadable=False, producerWritable=False, programWritable=False,
         stateOwner=1234, stateMode=0o700, stateWritable=True,
         reader=sock('jcv-imap-readers'), sender=sock('imap-alert-callers'))
f['reader']['owner'] = 5678
p['validate'](f)
print('BUG: non-root reader socket accepted')
PY
```

依程式可推得會正常返回並印出 BUG；正確結果應拒絕。另將 `directoryOwner` 改成 5678 也會通過。請固定檢查 reader socket 與直接目錄 owner 均為 root，補其他 UID 負控。sender 的既有 owner 應依 P3 owner 批准的身分收據另核，不能為修此項而強制改 P3 owner、ACL 或 group。

此處未宣稱已發生 socket 冒充或完整安裝流程必然放行；部署 owner 的獨立祖先查核可能擋住。但 readback 函式自身存在可證明的 false PASS，不能把它當成精確身分驗證。

## 其餘審查結果與界線

- **共用 limit：** publisher 與 monitor import/re-export 同一 `finmind-policy.mjs` 的 40。counter limit、run 的 actualCalls、immutable finish.report（經 validateRun）、剩額門檻與新事故文字均沿用；未見這次更改放寬 publisher 額度。舊文字／事故 ID 不被改寫。新增測試直接覆蓋 run actualCalls 的 21/39/40 與非法值；尚未直接新增 finish.report 的同組邊界測試，但實作共用 validator。
- **封包閉包：** builder 走相對 import、literal URL、Ajv npm 遞迴依賴；calendar JSON、packet/calendar schemas 與可選 recover-lock helper 有納入機制。外部批准 manifest SHA 是信任根，verify 先驗 bytes 再 import production-monitor，沒有啟動 CLI。未收到實際產出的 manifest/tar；allowlist 也未含 timer、core-data/run-mode/recover-lock、schema/JSON/npm bodies，因此不冒充逐份產物與所有傳遞內容都已獨立實驗證明。這些由主責同 subject 封包測試及 CI 補證。
- **root broker：** 固定 root、固定指令 grammar，沒有 shell／任意 path／writer／credential 命令；本機 reader 使用固定相對路徑、拒絕 symlink，current 僅容許受限 releases 指標。錯誤不轉發原文；socket 不搶占既有檔；有 256-byte request、16 connections、回覆大小及 socket inactivity timeout。仍依賴可信祖先與 producer 目錄信任，不是 openat sandbox。20 秒是 socket idle timeout，不是所有底層 reader 工作的硬終止期限；慢速／中斷／併發壓力測試可再補，不能把目前三個測試等同完整 root 服務攻擊面驗證。
- **權限／state：** monitor 與 root reader 分離；monitor unit 遮蔽 producer、自有 state 是唯一持久寫區，AF_UNIX 限制，未見本次 source 對既有 publisher ACL 施工。CAP_DAC_READ_SEARCH 的額外 root 服務成本已明列。namespace、outbox、未知結果不盲重送、持久 monitor.flock 的設計保留。readback 目前只摘要檢查 producer/program 根路徑的 os.access，不能替代文件另要求的祖先、逐檔 mode/ACL 與 sandbox 正負驗收。
- **rollback：** contract 八步限定本輪 timer/service/unit/current；保留 UID/GID/state/outbox/ID/flock inode，不動 pipeline/P3。這是可審契約，不是已執行 rollback operator 或已驗收收據。部署時仍須拒絕名稱／socket collision，tar 解包拒絕 traversal/symlink/hardlink，核對 publisher ACL 前後 bytes 完全相同。
- **disabled 邊界：** `run-monitor-isolated.mjs` 現在不接受參數，使用 disabled sender；不是可直接啟用 live 的入口。本審查不把這個明列邊界當 source bug，也不批准以其他 CLI 繞過隔離 reader／producer 權限。後續真送入口與 deployment brief 須受審且取得新窗口授權。

## 測試與再審條件

主責提供原 monitor47／修後48、reader3 與 Python 三套綠燈的敘述；本 worker 無 shell，未核對執行收據，不能聲稱實跑。現有測試未覆蓋 B1/B2 的反例，故既有綠燈不足以消除兩項缺口。

修正後由主責執行定向驗收：

```sh
node --test --test-concurrency=1 scripts/imap/monitor.test.mjs scripts/imap/production-monitor.test.mjs scripts/imap/monitor-reader.test.mjs
python3 scripts/imap/monitor-package.test.py
```

同一 HEAD／code subject 再於真正 `jcv-ci-1` P4 lane 跑 workflow（包含 `npm test`、`npm run test:imap` 的 browser 與上述 monitor/package tests），保留 runner/source provenance、完整結果及新封包外部批准 manifest SHA；本地不要代跑 browser 或調整 CI VM 上限。

即使後續 repo YES，也只限 repo 候選。專用 UID/GID、真 groups/ACL、sandbox、socket ownership、state/readback/rollback、外部 P3 broker accepted source/check 仍待 native；不得放寬既有權限。單一 Telegram 真送、本人一小時內實收、未知結果不重送，均須新窗授權及獨立收據，目前未驗。
