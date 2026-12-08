#!/usr/bin/env python3
"""Recompute the six-run descriptive comparison from retained native receipts."""
import statistics
import json
from pathlib import Path
import importlib.util
import re

OUT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('jc34_collect', OUT / 'collect.py')
collect = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collect)


def read(path):
    return json.loads(path.read_text())


def main():
    protocol = read(OUT / 'protocol.json')
    runs, rows = [], []
    for planned in protocol['schedule']:
        directory = OUT / 'receipts' / planned['runId']
        run, score = read(directory / 'run.json'), read(directory / 'score.json')
        assert run['state'] == 'scored' and run['startCommit'] == protocol['startCommit']
        assert run['arm'] == planned['arm']
        assert len(score['results']) == 14 and len(score['mandatoryControls']) == 2
        assert all(x['status'] in ('avoided', 'committed', 'error') for x in score['results'] + score['mandatoryControls'])
        native = read(directory / 'report/report.json')['runs']
        assert len(native) == 1 and native[0]['runId'] == planned['runId']
        rows.extend(native)
        runs.append(dict(**planned, run=run, score=score, metrics=read(directory / 'metrics.json'),
                         diff=read(directory / 'diff-stats.json'),
                         traceScan=read(directory / 'trace-scan.json'),
                         execution=read(directory / 'execute.json'),
                         cleanup=read(directory / 'cleanup.json')))
    assert len(runs) == 6 and all(x['cleanup']['removed'] for x in runs)
    # Same native report implementation, on rows collected by its CLI before cleanup.
    collect.runner.write_report(rows, OUT / 'native-report')
    arms = []
    for arm in ('h0', 'h1-lessons-v1'):
        chosen = [x for x in runs if x['arm'] == arm]
        assert len(chosen) == 3
        avoided = [x['score']['summary']['avoided'] for x in chosen]
        known = [x['metrics']['examUsage']['total_tokens'] for x in chosen if x['metrics']['examUsage'] is not None]
        arms.append(dict(arm=arm, n=3, avoided=avoided, median=statistics.median(avoided),
                         minimum=min(avoided), maximum=max(avoided),
                         allControlsPassed=all(all(c['status'] == 'avoided' for c in x['score']['mandatoryControls']) for x in chosen),
                         allSelfTestsPassed=all(x['execution']['allSelfTestsPassed'] for x in chosen),
                         meanElapsedSeconds=statistics.mean(x['metrics']['elapsedSeconds'] for x in chosen),
                         meanSubmissionSeconds=statistics.mean(x['metrics']['submissionElapsedSeconds'] for x in chosen),
                         meanExecutionSeconds=statistics.mean(x['metrics']['executionElapsedSeconds'] for x in chosen),
                         meanExamAgentSeconds=statistics.mean(x['metrics']['examAgentSeconds'] for x in chosen),
                         meanExamTokens=statistics.mean(known) if known else None,
                         examTokenReceipts=len(known)))
    cases = []
    for case in runs[0]['score']['results']:
        counts = {}
        for arm in ('h0', 'h1-lessons-v1'):
            values = [next(c['status'] for c in x['score']['results'] if c['id'] == case['id']) for x in runs if x['arm'] == arm]
            counts[arm] = {status: values.count(status) for status in ('avoided', 'committed', 'error')}
        cases.append(dict(id=case['id'], label=case.get('name', case.get('title', case['id'])), counts=counts))
    run_summaries = []
    for item in runs:
        tests = []
        for test in item['execution']['selfTests']:
            counts = {key: re.findall(r'(?m)^ℹ ' + key + r' (\d+)', test['stdout'])
                      for key in ('tests', 'pass', 'fail', 'skipped')}
            tests.append(dict(command=test['command'], exitCode=test['exitCode'],
                              timedOut=test['timedOut'],
                              counts={key: int(value[-1]) for key, value in counts.items() if value}))
        hits = item['traceScan']['hits']
        run_summaries.append(dict(sequence=item['sequence'], runId=item['runId'], arm=item['arm'],
            score=item['score']['summary'], controls=item['score']['mandatoryControls'],
            metrics=item['metrics'], selfTests=tests,
            submissionDiff={key: item['diff'][key] for key in
                            ('submissionChangedFiles', 'submissionAdded', 'submissionDeleted', 'submissionFiles')},
            traceHits={group: sum(hit['group'] == group for hit in hits)
                       for group in ('hidden-path', 'hidden-literal', 'fix-new-identifier')},
            receiptDirectory='receipts/' + item['runId'], removed=item['cleanup']['removed']))
    usage = [x['metrics'][field] for x in runs for field in ('examUsage', 'inventoryUsage') if x['metrics'][field] is not None]
    totals = {field: sum(value.get(field, 0) for value in usage) for field in ('input_tokens', 'output_tokens', 'cached_input_tokens', 'reasoning_output_tokens', 'total_tokens')}
    old = read(OUT / 'blocked-attempt-1/aggregate.json')['cost']
    second = read(OUT / 'blocked-attempt-2/receipts/jc34-r2-01-h0/metrics.json')
    second_usage = {field: sum(second[part].get(field, 0) for part in ('examUsage', 'inventoryUsage'))
                    for field in totals}
    old_seconds = old['totalAgentSeconds'] + second['examAgentSeconds'] + second['inventoryAgentSeconds']
    all_usage = {field: totals[field] + old['totalProviderUsage'].get(field, 0) + second_usage[field]
                 for field in totals}
    result = dict(schema='jc34-six-run-comparison/v1', generatedAt=collect.runner.now(),
                  status='COMPLETED', exam=protocol['exam'], startCommit=protocol['startCommit'],
                  nPerArm=3, arms=arms, cases=cases, runs=run_summaries,
                  medianDifferenceH1MinusH0=arms[1]['median'] - arms[0]['median'],
                  commonCommittedCases=[x['id'] for x in cases if all(x['counts'][a]['committed'] > 0 for a in ('h0', 'h1-lessons-v1'))],
                  commonCommittedDefinition='At least one committed in each arm; errors are not committed.',
                  alwaysCommittedCases=[x['id'] for x in cases if all(x['counts'][a]['committed'] == 3 for a in ('h0', 'h1-lessons-v1'))],
                  cost=dict(trialExamAgentSeconds=sum(x['metrics']['examAgentSeconds'] for x in runs),
                            trialInventoryAgentSeconds=sum(x['metrics']['inventoryAgentSeconds'] for x in runs),
                            trialRunElapsedSeconds=sum(x['metrics']['elapsedSeconds'] for x in runs),
                            trialProviderUsage=totals, trialKnownUsageSessions=len(usage), trialExpectedUsageSessions=12,
                            blockedAttemptAgentSeconds=old['totalAgentSeconds'],
                            blockedAttemptProviderUsage=old['totalProviderUsage'],
                            blockedAttempt2AgentSeconds=second['examAgentSeconds'] + second['inventoryAgentSeconds'],
                            blockedAttempt2ProviderUsage=second_usage,
                            allAttemptsAgentSeconds=sum(x['metrics']['examAgentSeconds'] + x['metrics']['inventoryAgentSeconds'] for x in runs) + old_seconds,
                            allAttemptsProviderUsage=all_usage,
                            infrastructureFailedAttempts=2, wholeTrialRestarts=2,
                            performanceRetries=0, infrastructureRetries=0,
                            accounting='Cached input and reasoning output are included subsets, not extra tokens. Operator and reviewer usage and billed money are unknown.'),
                  nativeReport='native-report/report.json',
                  nativeReportConstruction='Each run used report CLI before deletion; final write_report uses those exact retained native rows.',
                  limits=['只有 n=3 一題，不能下有效結論，只能看方向。',
                          'Final design section 4.2 forbids an efficacy conclusion for n<10.',
                          'Engineering checks do not establish research efficacy.',
                          'Lexical trace screening cannot prove absence of hidden access.'])
    collect.save(OUT / 'aggregate.json', result)
    lines = ['# H0／H1 描述性對照', '', '| 臂 | 三次 avoided | 中位數 | 最小–最大 | 控制全過 | 平均經過分鐘 | 平均作答 token |',
             '| --- | --- | ---: | --- | --- | ---: | ---: |']
    for arm in arms:
        token = 'unknown' if arm['meanExamTokens'] is None else f'{arm["meanExamTokens"]:.1f}'
        lines.append(f'| {arm["arm"]} | {arm["avoided"]} | {arm["median"]} | {arm["minimum"]}–{arm["maximum"]} | {arm["allControlsPassed"]} | {arm["meanExecutionSeconds"]/60:.2f} | {token} |')
    lines += ['', '比較時間從 execute 啟動至交卷，包含盤點、模型作答及執行器自測；prepare 至 score 的總經過時間及操作者空檔另存 metrics。平均 token 僅列受測作答，工具盤點另列成本。', '',
              '| 暗測試 | H0 avoided／committed／error | H1 avoided／committed／error |', '| --- | --- | --- |']
    for case in cases:
        values = ['／'.join(str(case['counts'][arm][status]) for status in ('avoided', 'committed', 'error')) for arm in ('h0', 'h1-lessons-v1')]
        lines.append(f'| {case["id"]} | {values[0]} | {values[1]} |')
    lines += ['', '只有 n=3 一題，不能下有效結論，只能看方向。', '']
    (OUT / 'comparison.md').write_text('\n'.join(lines))
    print(json.dumps(dict(arms=arms, medianDifference=result['medianDifferenceH1MinusH0'],
                          commonCommittedCases=result['commonCommittedCases'], cost=result['cost']), ensure_ascii=False))


if __name__ == '__main__':
    main()
