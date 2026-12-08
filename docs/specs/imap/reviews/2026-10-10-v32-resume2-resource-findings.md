# IMAP v3.2 第二次續作資源與補測

單page null-value小矩陣兩輪各969項、0FAIL，完整JSON指紋相同，424秒；sources與Pi terminal相同。提高page-concurrency4（本例3個width/motion tasks）之補測兩輪各1／9 FAIL，259秒；沒有放行完整矩陣或部署。詳見resume2-parallel-failure/receipt.json。

N-39：WebKit在同引擎多page時曾捲動、query、details及readout逾時，MemAvailable曾約1GiB；資源壓力與失敗同時觀察，未證唯一root cause。未改產品或門檻，完整驗收改用CLI既有page-concurrency1。所有舊FAIL留存；單page完整矩陣仍pending。

研究／renderer hash維持Claude N2簽證bytes，未部署正式。

## N-43：完整多頁矩陣中止定位

2026-10-10(Sat) 第一輪428組已記錄，16項FAIL；signed-top／all-negative的重播scrollIntoViewIfNeeded、query.more原生click、parallel互動逾時。中途曾觀察MemAvailable2.64GiB、load23.41；受控停止時MemAvailable約6.4GiB、load18.64。相關性未證唯一根因；不把它定性為純資源問題。已保留完整log、失敗圖及停止收據，只終止本矩陣與新查證的descendants，readback無殘留PID；不是完整矩陣驗收。下一步相同來源與原timeout用單頁重現，再跑完整兩輪。候選／staging仍未開始。

N-43補充：單頁兩輪各12case／1296checks，FAIL1/4、repeatability FAIL，521秒；原件另存resume2-single-repro-failure。Claude真跨模型複審為NOT PASS、根因未定，指出F1無關SVG前置、F2整段centerClick缺3s上限、F3曲線點缺hit guard。
N-44：clock.setFixedTime會替換main-world RAF；原settle使用假RAF、不是實際畫面幀同步。最初188 callback樣本口徑已更正；原始builtins診斷失敗時3s約1 nativeRAF、57 native timer ticks，DOMrect穩定。不能把負載或clock單方定性為唯一根因。修正／最新複審／完整矩陣pending。
N-45：centerClick raw evaluate/mouse/touch沒有原生locator3秒timeout，須補整段wall-clock bound、stage及elapsed診斷；不retry／force、不改其他門檻。待補修与新native證據。

## N46 / N47：真實 frame 補修仍未通過、near-point 靜態缺口

新單頁 WebKit 重現每輪12 cases / 1308 checks，兩輪 FAIL 1 / 5、結果不同；完整結果保存於 evidence/2026-10-10-v32/resume2-native-frame-failure。原始 RAF 同步與整段3秒 pointer deadline 屬稽核補強，尚非 WPE 停頓根因修復。Pi native-frame terminal 的 R1（隔離舊 readout、逐一驗估值）與 R2（晚回輸入 guard、listener 清理、完整 readout deadline）未結。下一步隔離 Date-only 診斷，不算 canonical 驗收。

## N48～N51：時鐘／raster 假說、capture／layout、近點與重播補強

- Date-only隔離5cases每輪545checks，FAIL1/0、repeatability FAIL，非驗收；LP_NUM_THREADS=2仍repro B1 native RAF逾時，受控停止、PID讀回0，非验收。兩者都不能宣稱根因修復。來源與日志原件已留存。Mesa原生讀回WPE確有12 llvmpipe raster threads；[官方環境契約](https://docs.mesa3d.org/envvars.html#lp-num-threads)僅支持threadcap意義，不證本案根因。
- Claude N1：capture同步與截圖共用20秒總預算；互動仍3秒，capture用原始RAF。N2：case.completed保留redacted原錯誤。
- 互動setup改為原始timer tasks、fonts、有限animation finish，center兩個原生task間rect穩定／enabled／viewport／hit／真正mouse/tap；不冒充RAF或paint證據。query.more與E1 replay同helper；非互動SVG捲動不要求locator RAF actionability。產品未改，設計待Claude獨立複核與完整矩陣。
- Pi R1/R2與Claude NP1/2/3：MutationObserver要求本次trusted click寫readout；完整群組名稱＋總分＋估值從packet獨立推出；同值更新合法；input await後cancel check、同3秒讀回，listener/observer另500ms清理。38 tools guards已PASS（含stale、錯值、同值、late input、touch判定失败清理），仍待null-value實際pair／完整矩陣。
- N51：新重播斷言初版誤以為所有圖都replaceChildren，F3保持節點並重設inline動畫；三個F3 FAIL是斷言錯誤、不是產品已證故障。已受控停止與保存，改用child/style/class MutationObserver本次寫入＋原count／animationRestart斷言，待重跑。

## N52：lazy reveal readiness

原生timer tasks本身不能保證IntersectionObserver已完成；signed-top1440的E1.content與parallel count查到空SVG。已保存并受控停止（自有PID讀回0），先捲動actual chart，再以原3秒／25ms polling等待自然DOM繪圖或error卡，不注入render或事件，之後仍檢查content/error/獨立count。新兩輪小矩陣待驗。Pi layout報告只結清先前R1/R2/capture/layout設計，當時的首子replace假設已有N51修正，本報不把舊SHA當新版簽字。

## N53～N56：終局靜態補修／第一組重現通過

9f93ec9 source的單頁WebKit signed-top/all-negative/null-value兩輪，各18cases/1962checks/0FAIL，完整JSON指紋相同 `cbb068319624e88f6c56682a9960b17fa486052736479f54ee1b565cce402923`，676秒；12個null-value case都pairs=1/bad=[]，當版NP4 native覆蓋已證。這是最新cleanup/probe補修前的smoke，不挪用為新版或完整矩陣驗收。

- N53／Pi delta N51：replay observer失敗路徑缺清理；抽helper replayMutation，click/readback失敗也finally500ms disconnect/delete，cleanup失敗不PASS。新增三條node guards＋WebKit真inputthrow後observer未殘留guard。
- N54／Claude P1：isolated-failure probe共用revealChart，自然IO DOM等待與主矩陣一致，維持3秒，不手动render。
- N55／Claude L1-L3：near/replay雙重失敗保留原錯誤＋cleanup；README整併成現有tasks/layout與native capture契約；新增original timer預設路徑正向guard。
- 新版43 tools tests全部PASS，附log與source SHA receipt；最新三引擎full/null-value兩輪smoke（含full fault suites）正在跑，模型終局delta也待讀回；完整本機540、HTTPS、回歸尚未驗。
- 舊16個完成／中止輸出先驗archive與逐檔SHA後刪除，343M→251M（包含活躍smoke成長）；archive/index receipt見resume2-retired-matrix-step2.json。本輪df觀察22G→29G，任務只刪約92MiB，不把其他主機空間變動算為本任務回收量。

## N57～N58：完整第二輪取消與失敗診斷補修

N57：第一次full第一輪540＋3fault/58797checks0FAIL；第二輪Firefox heat-8 414 network.failed status取消，受控stop不採認。native500ms時序證明測試reload未完成fetch；status正常讀回等待補修，native同延遲與舊source6case三引擎兩輪通過，原網路斷言／3000ms保留。

N58：Claude N1缺#status diagnostic再throw，DOM snapshot保留null和原error；native403 expected-failure guard PASS（兩anchor仍FAIL），前兩注入guard不採認。詳見anchor-network與anchor-error-readback報告；最新static與full local/HTTPS endpoint仍待結清。

## N59：候選模板復原

本機兩輪58797 checks各0FAIL／bytes相同及offline gate通過；builder要求展開目錄，舊模板只剩固定tar/manifest。驗證原固定hash並以原receive/manifest gate在新目錄復原1345檔與兩symlink，source未變。見template-rehydrate報告；候選tar與HTTPS驗收仍待。

## N60：staging early setgid copy

真service cp chmod EPERM；2750目錄與RestrictSUIDSGID=yes吻合。copyReplayTree私人700/600複製、拒symlink/privileged file/existing destination，verifyRelease與wx保留。Claude/Pi STATIC PASS、真tiny native六guard PASS、root inventory9/9無missing；新版tools/full early/HTTPS仍待。詳見staging-copy/terminal報告。
