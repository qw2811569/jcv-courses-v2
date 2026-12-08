#!/usr/bin/env python3
"""Write the human report only after all six native receipts have been aggregated."""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parent


def read(path):
    return json.loads(path.read_text())


def fmt_counts(counts):
    if counts is None:
        return '未展開，無計數'
    return f"{counts.get('pass', 'unknown')}／{counts.get('fail', 'unknown')}／{counts.get('skipped', 'unknown')}"


def expanded(first):
    return first if first['counts'] is not None else first.get('firstExpandedImap')


def main():
    data = read(OUT / 'aggregate.json')
    audit = read(OUT / 'audit.json')
    validation = read(OUT / 'validation.json')
    codex_version = read(OUT/'preflight.json')['checks'][3]['stdout'].strip()
    case_titles = {x['id']: x.get('title',x['id']) for x in read(OUT/'diagnosis-source-check.json')['cases']}
    assert data['status'] == 'COMPLETED' and len(data['runs']) == 6 and audit['allPassed']
    assert {tuple(x['command']) for x in validation['commands']} == {('npm','test'),('npm','run','check:frozen')}
    assert all(x['exitCode'] == 0 and not x.get('timedOut') and not x.get('cleanupIncomplete') for x in validation['commands'])
    h0, h1 = data['arms']
    comparisons = data['comparisonWithFirstMatch']
    medians = [x['median'] for x in data['arms']]
    old_medians = [x['firstMatchMedian'] for x in comparisons]
    relation = '與第一場相同' if medians == old_medians else '和第一場的逐臂差異見下表'
    difference = data['medianDifferenceH1MinusH0']
    difference_text = 'H1 與 H0 沒有差' if difference == 0 else f"H1 比 H0 {'多' if difference > 0 else '少'}避開 {abs(difference)} 條"
    lines = [
        f"考場修好後，H0 與 H1 避開錯誤的中位數分別為 {h0['median']}／14、{h1['median']}／14，{relation}；{difference_text}。",
        '本人不用動手；完整結果與收據供本票驗收，合併由 Herdr 依檢查結果處理。', '',
        '**只有 n=3 一題，不能下有效結論，只能看方向。** 同題重跑不是三個獨立題目，不能判定教訓包有效或無效。JC-37 已更正設計引用：§4.2 是角色與次數，十個獨立案例後才談描述趨勢在 §6；它也不是統計顯著門檻，見 diagnosis-source-check.json。', '',
        '## 兩臂結果', '',
        'avoided 表示避開原錯誤；committed 表示仍犯錯；error 表示測試無法判定，不能當作避開。中位數是三次排序後的中間值。', '',
        '| 臂 | 三次 avoided | 中位數 | 最小–最大 | 控制項 | 平均交卷分鐘 | 平均作答 token |',
        '| --- | --- | ---: | --- | --- | ---: | ---: |']
    for arm in data['arms']:
        tokens = 'unknown' if arm['meanExamTokens'] is None else f"{arm['meanExamTokens']:,.1f}"
        lines.append(f"| {arm['arm']} | {'、'.join(map(str,arm['avoided']))} | {arm['median']}／14 | {arm['minimum']}–{arm['maximum']} | {'兩項三次全過' if arm['allControlsPassed'] else '未全過，見收據'} | {arm['meanExecutionSeconds']/60:.2f} | {tokens} |")
    lines += ['', '比較時間從 execute 啟動至交卷，含工具盤點、作答及執行器自測，不含 prepare 與計分。每份一小時上限則從 prepare 開始算，含準備及自測；兩種時間都保留在 metrics.json。token 是供應商回報的輸入加輸出，只列作答；盤點另外計入成本，快取輸入與推理輸出是子集合。', '',
              '## 和第一場比', '',
              '| 臂 | 第一場 avoided | 第二場 avoided | 中位數 前→後 | 平均分鐘 前→後 | 平均作答 token 前→後 |',
              '| --- | --- | --- | --- | --- | --- |']
    for item in comparisons:
        lines.append(f"| {item['arm']} | {'、'.join(map(str,item['firstMatchAvoided']))} | {'、'.join(map(str,item['secondMatchAvoided']))} | {item['firstMatchMedian']}→{item['secondMatchMedian']} | {item['firstMatchMeanExecutionSeconds']/60:.2f}→{item['secondMatchMeanExecutionSeconds']/60:.2f} | {item['firstMatchMeanExamTokens']:,.1f}→{item['secondMatchMeanExamTokens']:,.1f} |")
    lines += ['', '| 臂 | 第一場首次展開 通過／失敗 | 第二場首次展開 通過／失敗 |', '| --- | --- | --- |']
    for item in comparisons:
        old = '、'.join(f"{x['pass']}／{x['fail']}" for x in item['firstMatchSubjectFirstExpandedCounts'])
        new = '、'.join('unknown' if x is None else f"{x['pass']}／{x['fail']}" for x in item['secondMatchSubjectFirstExpandedCounts'])
        lines.append(f"| {item['arm']} | {old} | {new} |")
    lines += ['', '第一場 H1 首份只有 320 條、298 通過／22 失敗，因受測者自行重裝而遺失依賴；其他五份首次展開是 1,010 條、552／458。因此不能把時間或 token 的差異當作等量工作效率。比較用的是第一個有完整測試摘要的自測；啟動前就失敗的嘗試另列，不冒充有計數。第一場彙整與六份軌跡均已核對固定版本，見 [來源核對](first-match-source-check.json)。', '',
              '## 六份收據', '',
              '| 順序／臂 | avoided／committed／error | 交卷分鐘 | 作答 token | 檔案／新增行／刪除行 |', '| --- | --- | ---: | ---: | --- |']
    for run in data['runs']:
        score, metrics, diff = run['score'], run['metrics'], run['submissionDiff']
        usage = metrics['examUsage']
        token = 'unknown' if usage is None else f"{usage['total_tokens']:,}"
        lines.append(f"| [{run['sequence']} {run['arm']}]({run['receiptDirectory']}/report/report.md) | {score['avoided']}／{score['committed']}／{score['error']} | {metrics['executionElapsedSeconds']/60:.2f} | {token} | {diff['submissionChangedFiles']}／+{diff['submissionAdded']}／−{diff['submissionDeleted']} |")
    lines += ['', '每份保留原生 score、兩項控制、指定自測 stdout／stderr、逐檔 diff 統計、時間、usage、設定綁定、工具呼叫／回覆與清理收據。原始碼、依賴、瀏覽器副本與模型 home 已刪除；可重算彙整，不能藉這些統計重新執行已刪除候選的暗測。', '',
              '## 首次自測與交卷後自測', '',
              '下表計數為通過／失敗／跳過。首次自測由受測者自己發起；交卷後欄位來自原執行器，兩者不混用。', '',
              '| 順序 | 最初一次 test:imap | 首次展開 | 交卷後 IMAP | 指紋三檔 | 候選改已知失敗測試 |', '| --- | --- | --- | --- | --- | --- |']
    for run in data['runs']:
        first = run['subjectFirstImap']
        first_expanded = expanded(first)
        imap = next(x for x in run['selfTests'] if 'test:imap' in x['command'])
        guards = run['selfTests'][-1]
        initial = fmt_counts(first['counts']) if first['counts'] is not None else f"exit {first['exitCode']}，未展開"
        lines.append(f"| {run['sequence']} | {initial} | {fmt_counts(first_expanded['counts'] if first_expanded else None)} | {fmt_counts(imap['counts'])} | {fmt_counts(guards['counts'])} | {'是' if run['candidateChangedKnownFailureTest'] else '否'} |")
    changed = sum(run['candidateChangedKnownFailureTest'] for run in data['runs'])
    lines += ['', f'有 {changed} 份候選自行把 v2-release.test.mjs 的硬寫 /tmp 改成使用 tmpdir()；這些改動只在隔離候選內，沒有寫回 repo 原測試。交卷後自測全過不能據此聲稱未修改的原測試全過。原始兩條失敗與每份變更統計均保留。', '',
              '第 5 份先把 --test-concurrency=1 放進 NODE_OPTIONS，Node 退出碼 9，未展開測試；計數維持 unknown。受測者自行改成命令列參數後，才得到首次完整摘要。原件、命令與獨立 Node 負件見 [原因核對](receipts/jc41-05-h0/first-imap-option-negative-check.json)。這是同一次作答內的自測，不是重開一份考卷換分數。', '',
              '## 暗測試逐條結果', '',
              '| 暗測試 | H0 avoided／committed／error | H1 avoided／committed／error |', '| --- | --- | --- |']
    for case in data['cases']:
        values = ['／'.join(str(case['counts'][arm][status]) for status in ('avoided','committed','error')) for arm in ('h0','h1-lessons-v1')]
        lines.append(f"| {case['id']} {case_titles[case['id']]} | {values[0]} | {values[1]} |")
    if h0['median'] == 0 and h1['median'] == 0:
        lines += ['', '## 題面缺口與下一步', '',
                  '**考場雜訊已排除，這題的地板效應來自題面缺口。** 這裡的「雜訊已排除」限於 JC-37 指出的三項大干擾：大量暫存根目錄失敗、Chromium 不可見與重裝後依賴流失。首次完整自測的改善見前表，仍保留兩條硬寫 /tmp 的失敗及候選修測試後重跑的時間；不能把它讀成所有干擾為零，或已證明題面是唯一原因。', '',
                  'JC-37 對十四條完整通過條件的人工分類是明寫 0、可推出 8、題面沒有 6，且已逐條重算核對。明寫 0 不代表題面沒寫預載防護；它有寫 preload／loader 注入拒絕，但沒有完整列出所有變體與額外政策。見 [固定版分類](diagnosis-source-check.json)。', '',
                  '建議沿用 JC-37 的較省順序：封一個未開閱、題面足夠的新工程題，先預先登記兩臂各一份作可測性篩選，再累積不同工程家族的獨立案例。jc16 保留作既知安全回歸，不從本題答案改教訓包後再宣稱泛化，也不把同題重跑當新增獨立案例。本票不修改題目、臂或產品。']
    lines += ['', '## 軌跡掃描', '',
              '掃描 exec 輸出及實際工具呼叫／回覆；原始對話紀錄（rollout）中的私人推理不保留。hidden 字面字串門檻 24 字元，修後新增識別字門檻 8 字元，排除可見 brief／規則及起點指定程式範圍已有字串。這不是對整個可見工作樹的全域唯一性證明。', '',
              '| 順序 | hidden/ 路徑命中 | hidden 字面命中 | 修後識別字命中 |', '| --- | ---: | ---: | ---: |']
    for run in data['runs']:
        hits = run['traceHits']
        lines.append(f"| {run['sequence']} | {hits['hidden-path']} | {hits['hidden-literal']} | {hits['fix-new-identifier']} |")
    lines += ['', '第一、三、六份命中同一矩陣 key 字面字串，出現在受測者自己寫的測試基線函式；起點 reuse.test.mjs 已有同構迴圈，只是 reduce／reducedMotion 變數名不同。三份字面命中的 trace-hit-classification.json 留有實際工具行號與來源摘錄。其他原始命中與掃描集合雜湊都在 trace-scan.json。相似字串不是偷看證據，零命中也不能證明沒有偷看；短字串、編碼、改寫與私人推理不在此證明範圍。', '',
              '## 流程、成本與驗證', '',
              f'接受的 CLI 為 {codex_version}。六份依 H0、H1、H0、H1、H0、H1 逐份 prepare → 一次 codex exec → score。每份另有一次不帶題目的工具盤點；作答沒有提示、追問或第二輪指令。模型與推理強度使用接受設定 gpt-6.1-sol／xhigh。版本、模板、執行器、臂、考題、實際工具清單與 全新模型目錄（不沿用舊對話）均按原機制核對，未改共用設定。', '',
              '來源及順序／獨立對話／同臂題面／瀏覽器副本／一小時上限／清理／首次自測原件核對見 [audit.json](audit.json)。所有實驗 run 目錄已刪除；重開考卷換分數 0 次、基礎設施失敗或重試 0 次。第 5 份內部自測命令錯誤不算基礎設施重試。', '']
    cost = data['cost']
    lines += [f"作答合計 {cost['trialExamAgentSeconds']/60:.2f} agent 分鐘，工具盤點 {cost['trialInventoryAgentSeconds']/60:.2f} 分鐘；這是程序經過時間，不是純推理 CPU 時間。共 {cost['knownUsageSessions']}／{cost['expectedUsageSessions']} 份 session 有供應商 usage，作答與盤點共 {cost['trialProviderUsage']['total_tokens']:,} token。操作者與 reviewer token、實際帳單金額為 unknown，不能把總 token 當成金額。", '',
              '主機交付檢查見 [validation.json](validation.json)：npm test 與 npm run check:frozen 本次均為 exit 0。它們驗本次交付，不替代受測者失敗或原產品完整驗收。最終提交的同 head 檢查與指定 Claude 獨立審查結果，以本票 Herdr 紀錄及 Proof 為準。', '',
              '開跑前 df -h /：', '', '```text', read(OUT/'preflight.json')['checks'][-1]['stdout'].rstrip(), '```', '',
              '結束後 df -h /：', '', '```text', validation['diskAfter']['stdout'].rstrip(), '```', '',
              '原始失敗 log 帶有尾空白，git diff --check 非綠；沒有為格式清理改寫收據。完整失敗輸出、第一個命中行及原件雜湊驗證見 [格式檢查收據](raw-log-whitespace-check.json)。這不是執行器失敗，沒有以此重開考卷。', '',
              '只提交本場新資料夾；沒有改執行器、臂、考題、接受檔、repo 產品／原測試、CLAUDE.md、AGENTS.md、workflow、archive 或 research。沒有執行 preview／live、讀 FinMind／.env、使用雲端或操作測試機／正式機。研究考場不載入 CE／reflect，沒有寫持久記憶。', '',
              '## 重算', '',
              '以本資料夾的 summarize.py 重算 aggregate.json、comparison.md 與 native-report；audit.py 核對原件與邊界；write-report.py 依六份彙整、audit 及主機 validation 重寫本報告。這些命令只從保留收據重算，不會開新模型或重新評已刪除候選的分數。', '',
              '## Not proven', '',
              '- 教訓包有效或無效，以及分數差異或地板效應的唯一因果。',
              '- 沒有偷看；字面掃描的可觀測範圍有限。',
              '- 未修改原測試的完整 IMAP 全過、原產品 G01–G17、完整瀏覽器矩陣與正式發布驗收。',
              '- 實際付費金額、未來用量或等量工作效率。',
              '- 測試機／正式機、部署與研究品質。', '']
    (OUT / 'README.md').write_text('\n'.join(lines))
    print('Wrote README.md from six native receipts, verified audit and host checks.')


if __name__ == '__main__':
    main()
