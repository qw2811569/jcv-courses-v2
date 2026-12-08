# Q7-B 與 R9 待簽附件草稿

沿用綁定的合成驗證門與本份待簽欄位已備妥，但正式沿用仍關閉；缺件沒有變成授權。
本人現在不用簽；草稿合併後，由 Assistant 轉研究層核對並補齊下表，再整理成一題白話選項請本人簽 Q7-B 的確定內容，R9 缺件同題說明。

**DRAFT／未簽。** 本文件與配套 JSON 都不能作為政策、批准收據或本人原話。JSON 放在本文件同目錄，因為它是簽核附件的欄位清單，放在 runtime 可讀的政策目錄容易被誤用。`null` 一律代表尚未提供，不能簽空白後由工程補值。工程檔案指紋與本附件各自計算，避免自身指紋引用自身。

需求正本是 [既定 U4 計畫](2026-11-17-rotation-engineering-plan.md) 的「U4 新增 Q7-B carry-binding 責任」「範圍已簽…exact bytes 待簽」「U4 必留負件」及附件表。研究草案只讀 jcv-self-media `b5c7005:research/docs/imap/rotation/Q7-B-DRAFT.md`。研究草案還寫範圍待簽；本票依較新的 brief／主線計畫記錄範圍已簽，不更動研究原件，也不把 11/17 續令回填成該 commit 已有的內容。

## 本人要核對的範圍與值

| 欄位 | 本次確定範圍或待填值 | 原件提供者 |
| --- | --- | --- |
| 用途與版本 | Q7-B 輪替沿用；本附件 DRAFT，正式版本、用途及 decision path 待填 | 工程提出，Assistant 轉本人 |
| 白名單 | directionId 1／3231 緯創／TWSE；3／3017 奇鋐／TWSE；11／3037 欣興／TWSE | brief 已簽範圍；RS 補研究層登記 |
| 股數 | 每方向最多 1 股、全圖最多 3 股 | 已簽範圍 |
| 季度 | 只顯示同股緊接上一季；每股 expectedQuarter／carriedFromQuarter 待填，不連續沿用兩季 | RS 提期別，工程驗 raw |
| 現任限制 | 只限附件逐一列出的 exact target judgment 現任；2382／3324／8046 沒有借用權限 | 已簽範圍及 U4 計畫 |
| 原定窗口 | 逐股法定公告期限翌日 00:00 起，第 3 曆日 23:59:59.999 止，Asia/Taipei，不能用交易日或首次缺列日起算 | RS 提官方原件與類別，工程驗 calendar |
| 實際起點 | max(完整新批准可用時間、原定起點、新批准 validFrom、父政策起點) | 本人批准收據及工程重算 |
| 實際終點 | min(第 3 曆日終點、新 carry 終點、父 R9／輪替政策終點、該股研究與逐欄證據／peer 效期、同事件舊 A 已簽終點) | 各原件 owner；工程重算 |
| 立即停止 | 新季資料可驗、其他失格、交集為空或過期時拒絕；重簽不追溯、不重開三日 | U4 計畫 |
| 展示及資格 | carried 現任 active=false；有效排名／現行分數／gap=null；另列 carried，不計 active X、不新當選或累積新勝日 | U3／U4；U5 消費同版資料 |
| 財報缺件條件 | 可信非空最新來源對該股零列；單股矛盾／多列、研究過期、缺當日價／必要 peer 都拒絕，全局壞件仍 STOP | 工程重新讀原件 |
| 同事件舊 A | 每股事件清冊、舊批准原件與更早終點待填；查不到歷史完整性即拒絕 | Assistant 協調維運／研究提供 |

三股的官方法定依據、公司類別／適用例外、目標季、calendar 版本、原定期限與絕對起迄，在 JSON 的 `stockWindows` 逐股列為 pending。repo 的既有 JC-60 計算與 calendar 不足以代替這次逐股 exact 依據；本票沒有查外部來源，也沒有自行填日期或宣稱這三股現在缺財報。

## 每個確定附件都要有的欄位

每份實際原件都要列 `repo`、完整 40 位 commit、`path`、完整 64 位 SHA256，不能用目錄、萬用字元或短 commit。SHA256 是檔案內容指紋，內容變一個位元組就要重出附件。

| 附件組 | 必填欄位與值／待填處 |
| --- | --- |
| 新 carry decision | schema／version／purpose；ownerRef、批准原件、availableAt、validFrom、validUntil、manifestRef、r9Ref 均待本人及工程補齊。批准收據引用最後 manifest 的 SHA，不回填到 manifest 自身。 |
| 父鏈 | policy、R1 pool、父委任、seed、state、baseline、calendar、selection、implementation 的 exact refs；正式原件全待填。只有 R1 名單範圍批准不夠。 |
| 有限 target 清單 | 逐項 judgment bundleId／repo／commit／path／sha256／directionId／code／market／researchRef／reviewRefs；清單以外的新 judgment 必須另簽。沒有「所有衍生者」這種授權。 |
| 上季來源 | source judgment、未 carried 的 accepted full、packet、filings、逐股可重算 rawSources、來源日／季與原值。source 與 target 各自綁定，不能只驗一端。 |
| 逐股期限 | legalDeadlineRef 的官方規則／公司類別／例外／日曆；expectedQuarter、carriedFromQuarter、oldARef、effectiveFrom、effectiveUntil；全部待原件填齊。 |
| 工程 | 配套 JSON 的逐檔 SHA256／closureSha256、工程完整 commit；U5～U8 及外部 consumers 尚待交齊，不能把本次元件清單當最終 R9 全閉包。 |
| 驗收與復原 | 本票合成正負件與 U0 bytes；主機／CI 收據；U5～U8 提交重試、跨日到期、畫面、帳本拒收、監看、回退、備份與真影子收據仍待補。 |

## 工程內容指紋與計算方式

配套 `2026-11-18-q7b-r9-signing-draft.json` 記錄本張新元件及 U0～U4a 的實際依賴。`carryImplementation()` 從 admission、carry-binding、carry-state 及閉包計算器追本機相對 import，加入兩根的全部 schema、package.json／package-lock.json，逐檔 SHA256 後依 path 排序；`closureSha256` 是這份 files 陣列的 canonical JSON SHA256。canonical JSON 是鍵名排序、UTF-8、末尾一個 LF，陣列維持列序。這個計算器只讀本機工程檔，不查資料源。

`engineeringCommit` 固定為包含本票程式與測試的完整 commit；JSON 另於下一個只含附件的 commit 加入實際清單。這樣不會要求 commit 將自己的 SHA 放進自己。驗證時仍逐檔讀回當前內容，commit 名稱本身不代替內容檢查。本附件 Markdown 與 JSON 的自身 SHA 另外列在 proof，不能再寫回同一份 JSON 形成循環。工程修改後須重新計算、重新送簽。

```sh
node --input-type=module -e 'import {carryImplementation} from "./lecture/新手投資講座/industry-map-rotation/rotation/carry-implementation.mjs"; console.log(JSON.stringify(carryImplementation(), null, 2))'
sha256sum docs/specs/imap/2026-11-18-q7b-r9-signing-draft.md docs/specs/imap/2026-11-18-q7b-r9-signing-draft.json
```

這是 U4b 元件的閉包清單。U5 assemble／projector／publish、U6 renderer／資產、U7 ledger adapter／收件／備份、U8 run／commit／監看與回退尚未在本票交付，所以最終 R9 工程清單仍 pending。

## R9 現在還缺什麼

U8 接續交付狀態見 [新入口與啟用交接](2026-11-18-rotation-u8-handoff.md#r9-現在還缺什麼逐項更新) 及配套完整工程清單。U5～U8 的合成接線、監看／回退文件與影子離線工具已補；真日期、研究、資料額度、OPS-11、真影子與 R9 正式簽核仍 pending。下表保留原附件責任，不把工程完成改成授權完成。

| 缺項 | 誰補、何時才能解除 |
| --- | --- |
| 真池與 policy 的 exact bytes、R1／本人範圍原件、正式批准時間及委任 | RS／Assistant／本人；不能把本次 pending TEST policy 轉成 approved |
| 每股完整研究、獨立 review、有效期、availableAt、必要 peer | RS；需同版 exact refs，舊摘要不代原件 |
| seed、初始 state、baseline 及原代表生效日／市場 | 本人指定，工程驗可重建；名單批准不代 seed |
| 逐股法定依據、例外類別、calendar 與季度期限 | RS／維運提供官方原件，工程重算；本票各欄 null |
| 資料源使用與額度授權、request／cost cap | 本人／資料源 owner；本票未打真資料 |
| R5 from/to 確定修訂與 U5～U8 consumer／監看／回退完整清單 | U8 已交確定工程清單及回退文件，六列 from/to 提案沿用；待 R9 簽，正式 wrapper／reader 另票 |
| 固定 60 日暖身／20 交易日影子日期、分母、缺件與退回門、真實收據 | U8 已交固定分母、離線工具及失敗恢復格式；日期、比率門檻批准、同版原件與真收據仍 pending |
| OPS-11 adapter 等價確認、帳本收件／備份讀回 | U7／維運；任何 carry 仍整份拒收新預測／觀察 |
| 主機必跑檢查、同 HEAD 獨立審查、PR CI | 本 space Assistant／Herdr；本票 sandbox 只跑指定單檔 |
| 本人最後 R9 exact 簽核、原 2027 兩步採用、O1～O6 與部署／啟用 | 各原 owner 另案驗收；本票不能代替 |

## 簽了會發生什麼、不簽會怎樣

等附件填齊且本人簽了 Q7-B，該簽核只允許日後在列明的有限 judgment、三股、三日及原件交集內驗證沿用。R9、正式入口與部署門都通過後，才可能顯示有來源的上季原值；不會提高 active 數，也不會延長研究效期。Q7-B 與 R9 可以同題核對，但各自批准不同內容，缺一門就不能正式沿用。

不簽、填不齊、改過內容或已過期時，正式 carry 一律拒絕。現任缺件仍待補，合格新人依既定補位規則計勝日。JC-60 舊 A 的政策、白名單、期限、檔案與行為完全沿原路處理。

## 本票工程執行與驗收邊界

沿用 U4 的四個工作單位：新根 reader／schema 重驗原件；接 U4a 的 verifiedCarry 介面；一個新測試檔覆蓋計畫正負件與 U0 四組；本文件與 JSON 交付待簽欄位。沒有修改原 industry-map 根、研究／封存、凍結資料、package.json、workflow 或規則檔。回退只移除未接正式入口的新元件。

正式路徑在開檔前拒絕。合成路徑保留 pending policy 與 ownerRuling=null，另用獨立 TEST evidence 模擬 Q7-B／R9；TEST receipt 沒有真實簽核效力。U3 先用原始 U2 缺列資料計算選擇與 replacement，U4 產出 judgment，再驗 finite target 清單，最後附 `carryView`。這個展示結果不改 selection／state／judgment 指紋；carried 舊值不送進 baseline 當本季計算。U3 純選擇引擎不新增讀檔，U5 後續須消費同版 `carryView`，不能讀 U2 carry 診斷當批准。採用時會再次讀回原件與 TEST 授權，拒絕時不回傳新採用、也不寫入 state。

最新財報還須有當日的受控取得收據，核對 URL、raw 指紋、取得時間與原 bytes，並選截止時間前同端點最新的一筆；今天的 snapshot 日期或自行重填 fetchedAt 都不能讓昨日零列原件變新。上季 source 的公司代號、年度、季別、出表日期，中文與英文欄位同時出現時必須相同。必要 peer 除了日期效期及當日價，還須在截止時間前可用、且尚未失效。這些檢查都在新 reader，JC-60 舊 parser 不改。

缺列不會解除研究資格檢查：原件重播後的研究狀態必須仍有效；切片含 EPS 時，EPS 窗口要與該份已審上季期別相同。即使研究、review、池與 source 的全部指紋都一致，夾帶下一季或更舊 EPS 仍拒絕，不能靠上季 raw 重播補救。

本票單檔驗證命令如下；實跑輸出與正負件名稱保留在 Herdr proof。主機全套及 CI 由 Assistant／Herdr 跑，未收到收據前不宣稱通過。

```sh
node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/carry-binding.test.mjs
node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/rotation-admission.test.mjs
```
