# R64 最終小範圍獨立複核

2026-09-20(Sun)。只讀、不發布、不重抓行情、不改來源。

## 發布腳本

R64 腳本對 R62b 完整 diff 已讀，另將 R62b/R62b 小寫輪次與 baseline 正規化後，全文 byte-for-byte 相同。僅改輪次命名及 baseline `700e6a...` → `a9805c...`；12 檔清單、tar串流、payload雜湊、逐檔manifest驗證、既有release複製及 current 原子切換均未改。`bash -n` exit 0。

結論：此輪沒有引入新的發布邏輯，可以沿用既有流程。live baseline由root先前回讀提供，我本輪未自行連線重驗；遠端腳本仍會即時比較 baseline，若已變動會停止。這是程式審查，不是成功部署證據。

## val-pe 八项回查

來源 SHA256：`e8e6d0ae514326ccbbdd3f563c7c80fe510ee69550f5b635b70af7ebad78920f`。

| 項目 | 結果 | 實際狀態 |
|---|---|---|
| 四季橋少相加 | 已解 | quarter-sum 以159.69＋172.46＋327.68加總659.83，再÷36.78≈17.94；H1明標2027上半年兩季，全部預估。|
| 基數誤稱單位變更 | 已解 | 說明76%從稅前、58.6%從稅後算，金額單位仍每100營收留下幾元。|
| stage說圖不存在 | 已解 | 改跟著第五步三段加總圖；三段全虛線，不再說只有兩格。|
| 閱讀缺橋圖 | 已解 | readingDiagramSlides增至3張，第2張實際包含quarter-sum與相同三段數字。|
| 歸母等同現金先後分配、業外一律扣 | 已解 | 私人與公開stage均改為分出子公司其他股東應占部分；業外改加減且本例淨損。|
| 已捨入值用精確等號 | 已解 | 第四/五步改≈；價格尺加EPS顯示兩位、價格用未捨入值，215.28/215.29差別已交代。|
| 第二步标题含未發生稅步驟 | 已解 | 標題只剩費用與業外，稅留第三步。|
| 7/8實績模糊為獲利 | 已解 | 投影第四/五步、reading及兩版stage均限定為營收已公告，三段歸母皆研究預估。|

底層模型算式與上輪一致：歸母率1.402884%；三段合计659.83113714億元；分母36.7786125億股；四季EPS17.94062071；×15=269.10931067，相對183為47.054268%。沒有把4.34×4當17.94，亦未把三段當一路相乘。

範圍內無未解阻擋項。reading圖語義已補齊，但其實際渲染由root另驗；此報告不取代desktop/mobile回讀、gate、VM或原生Artifact同步。

## replay-remote.sh 靜態審查（未執行）

`bash -n` exit 0。修改點限定mktemp回放目錄；沒有改current symlink、live檔或reload正式nginx。先驗manifest，再篡改classroom副本驗負例，還原後再驗，邏輯成立。nginx使用獨立config/pid與localhost18964，退出trap只向該pid送quit；啟動失敗時set -e退出不會誤對正式nginx送指令。

可沿用此回放。證據限於正式location片段換alias後，在VM相同nginx及worker UID可讀classroom且byte相同，缺檔回404；它不驗TLS、正式server headers/MIME include、全部12檔HTTP內容，也不是live current發布結果。

一項小改善：`current_unchanged=true`目前的test在HTTP回放前，宜在最後printf前再比較一次current，讓收據敘述對應結束時點。腳本本身未寫current，因此此項不是破壞性風險；是證據時點更精確。無需為此改動正式nginx。

## 233b05 最新源補驗

重新通讀 val-pe 所有 html、8 slides、stageHtml、publicStageHtml、3 readingDiagramSlides。主稿 SHA256 `233b05c095a3952e912156a202cd26e3399d9f8a07e7de3dfaedfe5ba733be97`，八項已解結論不變。第五步caption縮短但仍保留營收實績限定、各季利潤率假設、三段加總、單季/四季區別。

check-flow-layout.mjs 在此次讀取時仍固定 EXPECT 7/7/5、querySelectorAll('.flow')，尚未見新gate落盤；不能以它通過宣稱quarter-sum實際尺寸已驗。待新gate或root獨立渲染確認。
