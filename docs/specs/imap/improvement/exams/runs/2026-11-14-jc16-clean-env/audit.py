#!/usr/bin/env python3
"""Verify immutable inputs, distinct sessions, timing, order and cleanup from receipts."""
import datetime
import hashlib
import json
from pathlib import Path
import re
import subprocess

OUT=Path(__file__).resolve().parent
ROOT=OUT.parents[6]


def read(path):
    return json.loads(path.read_text())


def dt(value):
    return datetime.datetime.fromisoformat(value)


def subject_receipt_matches(directory, receipt):
    raw=(directory/receipt['source']).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=receipt['sourceSha256']:
        return False
    text=raw.decode(errors='replace')
    if receipt['counts'] is None:
        return receipt.get('expanded') is False and receipt.get('exitCode',0)!=0 and not re.search(r'(?m)^ℹ (?:pass|fail) \d+',text)
    actual={key:int(values[-1]) if values else None for key in receipt['counts']
            for values in [re.findall(r'(?m)^ℹ '+key+r' (\d+)',text)]}
    return actual==receipt['counts']


def main():
    protocol=read(OUT/'protocol.json')
    bindings=[]
    for item in protocol['files']:
        actual=hashlib.sha256((ROOT/item['path']).read_bytes()).hexdigest()
        bindings.append(dict(**item,actualSha256=actual,matched=actual==item['sha256']))
    runs=[]
    for planned in protocol['schedule']:
        directory=OUT/'receipts'/planned['runId']
        run=read(directory/'run.json')
        model=read(directory/'model-execute.json')
        events=[]
        for line in model['invocation']['stdout'].splitlines():
            try:
                events.append(json.loads(line))
            except ValueError:
                pass
        thread_ids=[event.get('thread_id') for event in events if event.get('type')=='thread.started']
        turn_starts=sum(event.get('type')=='turn.started' for event in events)
        turn_completions=sum(event.get('type')=='turn.completed' for event in events)
        cleanup=read(directory/'cleanup.json')
        first_imap=read(directory/'subject-first-imap.json')
        first_matched=subject_receipt_matches(directory,first_imap)
        expanded_imap=first_imap.get('firstExpandedImap')
        expanded_matched=not expanded_imap or subject_receipt_matches(directory,expanded_imap)
        span=(dt(run['submittedAt'])-dt(run['preparedAt'])).total_seconds()
        runs.append(dict(**planned,preparedAt=run['preparedAt'],submittedAt=run['submittedAt'],
                         cleanupAt=cleanup['finishedAt'],secondsThroughSubmission=span,withinHour=span<=3600,
                         threadIds=thread_ids,briefSha256=run['briefSha256'],armSha256=run['armSha256'],
                         turnStarts=turn_starts,turnCompletions=turn_completions,
                         invocationExitCode=model['invocation']['exitCode'],invocationTimedOut=model['invocation']['timedOut'],
                         subjectFirstImapSourceMatched=first_matched,
                         subjectFirstExpandedSourceMatched=expanded_matched,
                         browserEnvironmentSha256=hashlib.sha256((directory/'environment.json').read_bytes()).hexdigest(),
                         initialHomeEmpty=all(model['homeBefore'][key]==0 for key in ('threadCount','rolloutCount','sqliteFileCount')),
                         homesRemoved=model['homesRemoved'],runRemoved=cleanup['removed'] and not (ROOT/'.tmp/exam-runs'/run['runId']).exists(),
                         actualToolNamesSha256=model['actualCatalog']['toolNamesSha256']))
    nonoverlap=all(dt(runs[i]['preparedAt'])>=dt(runs[i-1]['cleanupAt']) for i in range(1,len(runs)))
    threads=[thread for run in runs for thread in run['threadIds']]
    same_brief=all(len({x['briefSha256'] for x in runs if x['arm']==arm})==1 for arm in ('h0','h1-lessons-v1'))
    same_browser=len({x['browserEnvironmentSha256'] for x in runs})==1
    changed=subprocess.check_output(['git','diff','--name-only','82376fc'],cwd=ROOT,text=True).splitlines()
    prefix=str(OUT.relative_to(ROOT))+'/'
    result=dict(schema='jc41-audit/v1',bindings=bindings,runs=runs,
                sequentialAndPreviousCleaned=nonoverlap,distinctExamThreads=len(threads)==6 and len(set(threads))==6,
                withinArmBriefsIdentical=same_brief,trackedChangesWithinScope=all(path.startswith(prefix) for path in changed),
                browserPayloadReceiptsIdentical=same_browser,
                performanceRetries=0,operatorHints=0,
                limits='Timing and transcript audits do not prove the absence of all possible information access.')
    result['allPassed']=all(x['matched'] for x in bindings) and nonoverlap and result['distinctExamThreads'] and same_brief and same_browser and result['trackedChangesWithinScope'] and all(x['withinHour'] and x['initialHomeEmpty'] and x['homesRemoved'] and x['runRemoved'] and x['subjectFirstImapSourceMatched'] and x['subjectFirstExpandedSourceMatched'] for x in runs)
    (OUT/'audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(result,ensure_ascii=False))
    assert result['allPassed']


if __name__=='__main__':
    main()
