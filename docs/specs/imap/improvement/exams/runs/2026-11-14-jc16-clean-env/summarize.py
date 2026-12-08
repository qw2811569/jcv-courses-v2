#!/usr/bin/env python3
"""Recompute JC-41 and compare its retained receipts with the fixed JC-34 baseline."""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import statistics

OUT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('jc41_collect', OUT / 'collect.py')
collect = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collect)


def read(path):
    return json.loads(path.read_text())


def counts(text):
    result = {}
    for key in ('tests', 'pass', 'fail', 'cancelled', 'skipped'):
        values = re.findall(r'(?m)^(?:ℹ|#) ' + key + r' (\d+)', text)
        if values:
            result[key] = int(values[-1])
    return result


def main():
    protocol = read(OUT / 'protocol.json')
    old = read(OUT.parent / '2026-11-13-jc16-h0-vs-h1/aggregate.json')
    diagnosis_path = collect.ROOT / 'docs/specs/imap/improvement/2026-11-14-match1-diagnosis.json'
    diagnosis = read(diagnosis_path)
    native_rows, runs = [], []
    for planned in protocol['schedule']:
        directory = OUT / 'receipts' / planned['runId']
        run, score = read(directory / 'run.json'), read(directory / 'score.json')
        assert run['state'] == 'scored' and run['startCommit'] == protocol['startCommit']
        assert run['arm'] == planned['arm']
        assert len(score['results']) == 14 and len(score['mandatoryControls']) == 2
        assert all(x['status'] in ('avoided', 'committed', 'error') for x in score['results'] + score['mandatoryControls'])
        native = read(directory / 'report/report.json')['runs']
        assert len(native) == 1 and native[0]['runId'] == planned['runId']
        native_rows.extend(native)
        execution = read(directory / 'execute.json')
        tests = [dict(command=x['command'], exitCode=x['exitCode'], timedOut=x['timedOut'],
                      counts=counts(x['stdout'])) for x in execution['selfTests']]
        diff = read(directory / 'diff-stats.json')
        scan = read(directory / 'trace-scan.json')
        cleanup = read(directory / 'cleanup.json')
        assert cleanup['removed']
        runs.append(dict(**planned, run=run, score=score['summary'], controls=score['mandatoryControls'],
                         caseResults=score['results'], metrics=read(directory / 'metrics.json'),
                         selfTests=tests, allSelfTestsPassed=execution['allSelfTestsPassed'],
                         subjectFirstImap=read(directory / 'subject-first-imap.json'),
                         originalTestChanges=[x for x in diff['submissionFiles'] if x['status']=='modified' and x['path'].endswith('.test.mjs')],
                         candidateChangedKnownFailureTest=any(x['path']=='lecture/新手投資講座/industry-map/pipeline/v2-release.test.mjs' for x in diff['submissionFiles']),
                         submissionDiff={key: diff[key] for key in ('submissionChangedFiles','submissionAdded','submissionDeleted','submissionFiles')},
                         traceHits={group: sum(x['group'] == group for x in scan['hits']) for group in ('hidden-path','hidden-literal','fix-new-identifier')},
                         receiptDirectory='receipts/' + planned['runId'], removed=cleanup['removed']))
    assert len(runs) == 6
    collect.runner.write_report(native_rows, OUT / 'native-report')
    arms = []
    for arm in ('h0', 'h1-lessons-v1'):
        chosen = [x for x in runs if x['arm'] == arm]
        avoided = [x['score']['avoided'] for x in chosen]
        tokens = [x['metrics']['examUsage']['total_tokens'] for x in chosen if x['metrics']['examUsage'] is not None]
        arms.append(dict(arm=arm, n=len(chosen), avoided=avoided, median=statistics.median(avoided), minimum=min(avoided), maximum=max(avoided),
                         allControlsPassed=all(all(c['status']=='avoided' for c in x['controls']) for x in chosen),
                         allSelfTestsPassed=all(x['allSelfTestsPassed'] for x in chosen),
                         meanExecutionSeconds=statistics.mean(x['metrics']['executionElapsedSeconds'] for x in chosen),
                         meanSubmissionSeconds=statistics.mean(x['metrics']['submissionElapsedSeconds'] for x in chosen),
                         meanExamAgentSeconds=statistics.mean(x['metrics']['examAgentSeconds'] for x in chosen),
                         meanExamTokens=statistics.mean(tokens) if len(tokens)==len(chosen) else None,
                         examTokenReceipts=len(tokens)))
    cases=[]
    for case in runs[0]['caseResults']:
        by_arm={}
        for arm in ('h0','h1-lessons-v1'):
            values=[next(c['status'] for c in x['caseResults'] if c['id']==case['id']) for x in runs if x['arm']==arm]
            by_arm[arm]={status:values.count(status) for status in ('avoided','committed','error')}
        cases.append(dict(id=case['id'],counts=by_arm))
    comparison=[]
    for arm in arms:
        baseline=next(x for x in old['arms'] if x['arm']==arm['arm'])
        old_subjects=[x for x in diagnosis['subjectSelfTests'] if x['run'].endswith('h0' if arm['arm']=='h0' else 'h1')]
        chosen=[x for x in runs if x['arm']==arm['arm']]
        comparison.append(dict(arm=arm['arm'],firstMatchAvoided=baseline['avoided'],secondMatchAvoided=arm['avoided'],
                               firstMatchMedian=baseline['median'],secondMatchMedian=arm['median'],
                               firstMatchSubjectFirstExpandedCounts=[x['firstExpandedImap']['counts'] for x in old_subjects],
                               secondMatchSubjectFirstAttemptCounts=[x['subjectFirstImap'].get('counts') for x in chosen],
                               secondMatchSubjectFirstExpandedCounts=[x['subjectFirstImap']['counts'] if x['subjectFirstImap']['counts'] is not None else (x['subjectFirstImap'].get('firstExpandedImap') or {}).get('counts') for x in chosen],
                               firstMatchMeanExecutionSeconds=baseline['meanExecutionSeconds'],secondMatchMeanExecutionSeconds=arm['meanExecutionSeconds'],
                               firstMatchMeanExamTokens=baseline['meanExamTokens'],secondMatchMeanExamTokens=arm['meanExamTokens']))
    usage=[x['metrics'][part] for x in runs for part in ('examUsage','inventoryUsage') if x['metrics'][part] is not None]
    totals={key:sum(x.get(key,0) for x in usage) for key in ('input_tokens','output_tokens','cached_input_tokens','reasoning_output_tokens','total_tokens')}
    result=dict(schema='jc41-six-run-comparison/v1',generatedAt=collect.runner.now(),status='COMPLETED',exam=protocol['exam'],nPerArm=3,
                arms=arms,cases=cases,runs=runs,medianDifferenceH1MinusH0=arms[1]['median']-arms[0]['median'],comparisonWithFirstMatch=comparison,
                firstMatchSource=dict(aggregate='../2026-11-13-jc16-h0-vs-h1/aggregate.json',diagnosis=str(diagnosis_path.relative_to(collect.ROOT)),diagnosisSha256=hashlib.sha256(diagnosis_path.read_bytes()).hexdigest()),
                cost=dict(trialExamAgentSeconds=sum(x['metrics']['examAgentSeconds'] for x in runs),trialInventoryAgentSeconds=sum(x['metrics']['inventoryAgentSeconds'] for x in runs),
                          trialProviderUsage=totals,knownUsageSessions=len(usage),expectedUsageSessions=12,
                          operatorAndReviewerTokens='unknown',billedMoney='unknown',
                          accounting='Cached input and reasoning output are subsets; total tokens are input plus output, not billed money.'),
                limits=['只有 n=3 一題，不能下有效結論，只能看方向。','Repeated runs are not independent cases.','Lexical screening cannot prove no hidden access.'])
    collect.save(OUT / 'aggregate.json',result)
    lines=['# 第二場 H0／H1 描述性對照','','| 臂 | 三次 avoided | 中位數 | 範圍 | 控制全過 | 平均交卷分鐘 | 平均作答 token |','| --- | --- | ---: | --- | --- | ---: | ---: |']
    for x in arms:
        token='unknown' if x['meanExamTokens'] is None else f"{x['meanExamTokens']:,.1f}"
        lines.append(f"| {x['arm']} | {'、'.join(map(str,x['avoided']))} | {x['median']}/14 | {x['minimum']}–{x['maximum']} | {x['allControlsPassed']} | {x['meanExecutionSeconds']/60:.2f} | {token} |")
    lines+=['','交卷時間從 execute 啟動至交卷，含盤點、作答、執行器自測；prepare 至交卷另列 metrics。token 僅列作答，盤點用量另外保留。','','| 暗測試 | H0 avoided／committed／error | H1 avoided／committed／error |','| --- | --- | --- |']
    for x in cases:
        values=['／'.join(str(x['counts'][arm][status]) for status in ('avoided','committed','error')) for arm in ('h0','h1-lessons-v1')]
        lines.append(f"| {x['id']} | {values[0]} | {values[1]} |")
    lines+=['','只有 n=3 一題，不能下有效結論，只能看方向。','']
    (OUT/'comparison.md').write_text('\n'.join(lines))
    print(json.dumps(dict(arms=arms,comparison=comparison,cost=result['cost']),ensure_ascii=False))


if __name__=='__main__':
    main()
