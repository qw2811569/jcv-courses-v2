#!/usr/bin/env python3
"""JC-23 離線重算。只讀本機 Git objects、手填計數及明確指定的 JSON 匯出。

不呼叫 gh／Herdr／網路，不讀憑證；不輸出 brief 或 reviews 原文。
--snapshot-only：只讀交付 JSON 重算，不需要 Git／Herdr／封存原件。
無參數：加驗本機 Git 封存訊號。--tasks/--archived/--prs：再加驗原始匯出。
--write：首次整理時更新本任務的衍生計數；語意分類仍由人填寫。
"""

import argparse
import collections
import datetime as dt
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess

ROOT = next((p for p in Path(__file__).resolve().parents if (p / '.git').exists()), Path.cwd())
DATA = Path(__file__).resolve().parents[1] / 'data/2026-11-13-baseline.json'
TZ = dt.timezone(dt.timedelta(hours=8))
START = dt.datetime(2026, 10, 16, tzinfo=TZ)
SCOPES = ('migration/industry-map', 'docs/specs/imap/reviews/evidence',
          'lecture/新手投資講座/industry-map/archive')
RULINGS = 'lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl'


def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()


def time_value(value):
    if not isinstance(value, str):
        return None
    try:
        return dt.datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(TZ)
    except ValueError:
        match = re.match(r'(\d{4}-\d\d-\d\d)(?:\([A-Za-z]+\))? (\d\d:\d\d:\d\d(?:\.\d+)?)', value)
        return dt.datetime.fromisoformat('T'.join(match.groups())).replace(tzinfo=TZ) if match else None


def git(*args):
    # 呼叫點全為固定的 Git 唯讀子命令，沒有 shell 或網路入口。
    return subprocess.check_output(['git', *args], cwd=ROOT)


def paths(*args):
    return [p for p in git(*args).decode().split('\0') if p]


def documents(revision):
    names = paths('ls-tree', '-r', '-z', '--name-only', revision, '--', *SCOPES, RULINGS)
    names = sorted(p for p in names if p.endswith(('.json', '.jsonl')))
    query = ''.join(f'{revision}:{p}\n' for p in names).encode()
    result = subprocess.run(['git', 'cat-file', '--batch'], input=query, cwd=ROOT,
                            stdout=subprocess.PIPE, check=True).stdout
    stream = io.BytesIO(result)
    for p in names:
        header = stream.readline().split()
        if len(header) != 3 or header[1] != b'blob':
            raise ValueError(f'缺 Git blob: {p}')
        raw = stream.read(int(header[2]))
        assert stream.read(1) == b'\n'
        if p.endswith('.jsonl'):
            yield p, [json.loads(line) for line in raw.decode().splitlines() if line.strip()]
        else:
            try:
                yield p, json.loads(raw)
            except (ValueError, UnicodeError):
                # 非有效 JSON 的檔案不得被當成零事件；另回傳供缺測揭露。
                yield p, None


def operations(data):
    cutoff = dt.datetime.fromtimestamp(data['cutoff_ms'] / 1000, TZ)
    finish, failures, watchdog, pairs = {}, {}, {}, {}
    invalid = []
    rulings = {}

    def inside(value):
        parsed = time_value(value)
        return parsed if parsed and START <= parsed <= cutoff else None

    def add(bucket, key, row, path):
        target = bucket.setdefault(key, row | {'source_paths': []})
        if path not in target['source_paths']:
            target['source_paths'].append(path)

    def walk(v, p, pointer='', outer=None):
        if isinstance(v, str):
            if pointer.endswith(('/message', '/stdout')):
                try:
                    walk(json.loads(v), p, pointer, outer)
                except ValueError:
                    pass
            return
        if isinstance(v, list):
            for i, child in enumerate(v):
                walk(child, p, f'{pointer}/{i}', outer)
            return
        if not isinstance(v, dict):
            return
        locator = p + '#' + pointer
        if v.get('schema') == 'imap.attempt/v1' and v.get('state') == 'finished':
            at = inside(v.get('finishedAt'))
            report = v.get('report', {})
            if at and v.get('attemptId') and report.get('status') in ('STOP', 'LOCAL_PUBLISHED'):
                reason = report.get('reasonCode')
                add(finish, sha(v['attemptId']), {
                    'at_ms': int(at.timestamp() * 1000),
                    'stopped': int(report['status'] == 'STOP'),
                    'published': int(report['status'] == 'LOCAL_PUBLISHED'),
                    'reasons': {reason: 1} if reason else {},
                }, locator)
        failure = v.get('lastFailure')
        if isinstance(failure, dict):
            at = inside(failure.get('attemptedAt'))
            reason = failure.get('reasonCode')
            if at and reason:
                add(failures, sha(at.isoformat() + reason), {
                    'at_ms': int(at.timestamp() * 1000), 'reasons': {reason: 1},
                }, locator + '/lastFailure')
        # 只用明確標示 watchdog 的 journal；命令成功不等於沒有告警。
        journal_key = 'journal' if isinstance(v.get('journal'), list) else 'entries'
        if 'watchdog' in (p + pointer).lower() and isinstance(v.get(journal_key), list):
            for i, event in enumerate(v[journal_key]):
                if not isinstance(event, dict):
                    continue
                message = event.get('message')
                if isinstance(message, str):
                    try:
                        message = json.loads(message)
                    except ValueError:
                        continue
                at = inside(event.get('at'))
                if not at or not isinstance(message, dict) or message.get('schema') != 'imap.status/v1':
                    continue
                reason = message.get('reasonCode')
                if not isinstance(reason, str):
                    continue
                add(watchdog, sha(at.isoformat() + reason), {
                    'at_ms': int(at.timestamp() * 1000),
                    'alert_signal': int(reason != 'OK'), 'reasons': {reason: 1},
                    'notification_pending': int(message.get('notificationPending') is True),
                }, f'{locator}/{journal_key}/{i}/message')
        cmp = v.get('earlyComparison')
        if isinstance(cmp, dict) and cmp.get('earlyReleaseId') and cmp.get('fullReleaseId'):
            closes, scores = cmp.get('closes', []), cmp.get('scores', [])
            dates = {x.get('dateLabel', '')[:10] for x in closes + scores if isinstance(x, dict)}
            if not dates:
                market_day = v.get('marketTradeDate') or v.get('release', {}).get('marketTradeDate')
                if market_day:
                    dates = {market_day}
            if len(dates) == 1:
                day = next(iter(dates))
                ncloses = len(closes) or cmp.get('closesChecked', 0)
                nscores = len(scores) or cmp.get('scoresChecked', 0)
                if START.date().isoformat() <= day <= cutoff.date().isoformat() and ncloses and nscores:
                    mismatch = cmp.get('state') == 'earlyMismatch' or any(x.get('match') is False for x in closes + scores)
                    confirmed = cmp.get('state') == 'earlyConfirmed' and not mismatch
                    key = sha(cmp['earlyReleaseId'] + '/' + cmp['fullReleaseId'])
                    add(pairs, key, {
                        'market_day_ms': int(dt.datetime.fromisoformat(day).replace(tzinfo=TZ).timestamp() * 1000),
                        'confirmed': int(confirmed), 'mismatch': int(mismatch),
                        'closes_checked': ncloses, 'scores_checked': nscores,
                    }, locator + '/earlyComparison')
        for key, child in v.items():
            if key not in ('closes', 'scores'):
                escaped = key.replace('~', '~0').replace('/', '~1')
                walk(child, p, pointer + '/' + escaped, v)

    for p, doc in documents(data['source_sha']):
        if doc is None:
            invalid.append(p)
        elif p == RULINGS:
            for i, ruling in enumerate(doc, 1):
                day = ruling.get('date', '')
                if START.date().isoformat() <= day <= cutoff.date().isoformat():
                    rulings[str(i)] = {'source_paths': [p],
                                      'supersedes_field': int('supersedes' in ruling),
                                      'supersedes_nonempty': int(bool(ruling.get('supersedes')))}
        # 測試／staging 的收據另屬驗收，不列正式日常運行分母。
        elif not any(word in p.lower() for word in ('staging', 'fixture', 'preview', 'legacy-929')):
            walk(doc, p)
    day_counts = calendar_counts(cutoff, finish, failures, watchdog, pairs)
    return dict(finished_runs=finish, status_last_failures=failures, watchdog=watchdog,
                paired_versions=pairs, owner_rulings_by_line=rulings,
                invalid_json_paths=invalid, days=day_counts)


def calendar_counts(cutoff, finish, failures, watchdog, pairs):
    day_counts = {}
    current = START.date()
    while current <= cutoff.date():
        day_counts[current.isoformat()] = {'finished_runs': 0, 'stops': 0, 'status_failure_observations': 0, 'watchdog_observations': 0,
                                          'watchdog_alert_signals': 0, 'paired_versions': 0}
        current += dt.timedelta(days=1)
    for bucket, field in ((finish, 'finished_runs'), (failures, 'status_failure_observations'),
                          (watchdog, 'watchdog_observations'), (pairs, 'paired_versions')):
        for row in bucket.values():
            day = dt.datetime.fromtimestamp(row.get('at_ms', row.get('market_day_ms')) / 1000, TZ).date().isoformat()
            day_counts[day][field] += 1
            if field == 'finished_runs':
                day_counts[day]['stops'] += row['stopped']
            if field == 'watchdog_observations':
                day_counts[day]['watchdog_alert_signals'] += row['alert_signal']
    return day_counts


def review_counts(data):
    tasks = data['tasks']
    reviews = [r for t in tasks for r in t['reviews']]
    versions = collections.defaultdict(list)
    for t in tasks:
        for r in t['reviews']:
            versions[(t['task_id'], r['head'])].append(r)
    clear = [min(r['round'] for r in t['reviews'] if r['major'] == 0)
             for t in tasks if any(r['major'] == 0 for r in t['reviews'])]
    repaired = [min(r['round'] for r in t['reviews'] if r['major'] == 0)
                for t in tasks if any((r['major'] or 0) > 0 for r in t['reviews'])
                and any(r['major'] == 0 for r in t['reviews'])]
    return dict(tasks=len(tasks), with_reviews=sum(t['reviews_present'] for t in tasks),
                unknown_tasks=sum(not t['reviews_present'] for t in tasks), rounds=len(reviews),
                reviewed_versions=len(versions),
                unknown_major_rounds=sum(r['major'] is None for r in reviews),
                major_positive_rounds=sum((r['major'] or 0) > 0 for r in reviews),
                major_positive_versions=sum(any((r['major'] or 0) > 0 for r in rs) for rs in versions.values()),
                major_known_versions=sum(any(r['major'] is not None for r in rs) for rs in versions.values()),
                first_clear_rounds_sum=sum(clear), first_clear_tasks=len(clear),
                repaired_rounds_sum=sum(repaired), repaired_tasks=len(repaired),
                major_findings_observed=sum(r['major'] or 0 for r in reviews),
                blocker_unknown_rounds=sum(r['blocker'] is None for r in reviews),
                minor_unknown_rounds=sum(r['minor'] is None for r in reviews),
                brief_CLAUDE_tasks=sum(bool(t['brief_CLAUDE_lines']) for t in tasks),
                brief_AGENTS_tasks=sum(bool(t['brief_AGENTS_lines']) for t in tasks),
                ready_tasks=sum(t['ready_present'] for t in tasks),
                ready_AGENTS_suggestions=sum(t['ready_AGENTS_suggestion'] for t in tasks))


def check_tasks(data, filenames):
    found = {}
    for name in filenames:
        for t in json.loads(Path(name).read_text())['tasks']:
            if t['key'].startswith('app-jcv-courses#') and START.timestamp()*1000 <= t['created'] <= data['cutoff_ms']:
                found[t['key']] = t
    assert set(found) == {t['task_id'] for t in data['tasks']}, '任務母體變動'
    for row in data['tasks']:
        raw = found[row['task_id']]
        assert sha(raw['prompt']) == row['prompt_sha256'], f"brief 已變動: {row['task_id']}"
        lines = raw['prompt'].splitlines()
        assert row['brief_CLAUDE_lines'] == [i for i, line in enumerate(lines, 1) if 'CLAUDE.md' in line]
        assert row['brief_AGENTS_lines'] == [i for i, line in enumerate(lines, 1) if 'AGENTS.md' in line]
        ready_at_cutoff = bool(raw.get('ready_at') and raw['ready_at'] <= data['cutoff_ms'])
        assert row['ready_present'] == int(ready_at_cutoff), f"ready 時點已變動: {row['task_id']}"
        if ready_at_cutoff:
            assert row['ready_AGENTS_suggestion'] == int(bool(raw.get('agents_md'))), '建議欄位已變動'
        original = [r for r in raw.get('reviews', []) if r['at'] <= data['cutoff_ms']]
        assert len(original) == len(row['reviews']), f"reviews 已變動: {row['task_id']}"
        for expected, actual in zip(row['reviews'], original):
            assert (expected['head'], expected['round'], expected['text_sha256']) == (actual['head'], actual['round'], sha(actual['text']))


def postmerge(data, filename):
    prs = json.loads(Path(filename).read_text())
    fp = git('rev-list', '--first-parent', '--reverse', data['source_sha']).decode().splitlines()
    cutoff = dt.datetime.fromtimestamp(data['cutoff_ms']/1000, TZ)
    commits = []
    for line in git('log', '--no-merges', '--format=%H%x09%cI%x09%s', data['source_sha']).decode().splitlines():
        head, when, title = line.split('\t', 2)
        at = time_value(when)
        if START <= at <= cutoff and re.search(r'(?i)(\bfix(?:es|ed)?\b|\brevert\b|修正|修復|回滾)', title):
            commits.append((head, at, set(paths('diff-tree', '--no-commit-id', '--name-only', '-r', '-z', head))))
    result = []
    for pr in sorted(prs, key=lambda p: p['number']):
        merged = time_value(pr['mergedAt'])
        if pr['baseRefName'] != 'migration/standalone-20261007' or not START <= merged <= cutoff:
            continue
        head = pr['mergeCommit']['oid']
        entry = next(s for s in fp if subprocess.run(['git', 'merge-base', '--is-ancestor', head, s], cwd=ROOT).returncode == 0)
        parent = git('rev-parse', entry+'^1').decode().strip()
        ancestor = git('merge-base', parent, head).decode().strip()
        # gh 的 files 連線最多 100 筆；以首次進預設分支時的本機 ancestry 補足。
        local = paths('diff', '--name-only', '-z', ancestor, head)
        scope = sorted(set(local) | {f['path'] for f in pr['files']})
        candidates = []
        for commit, at, changed in commits:
            if merged < at <= min(cutoff, merged + dt.timedelta(days=30)) and changed.intersection(scope):
                if subprocess.run(['git', 'merge-base', '--is-ancestor', commit, entry], cwd=ROOT).returncode != 0:
                    candidates.append({'sha': commit, 'overlap_paths': sorted(changed.intersection(scope))})
        result.append(dict(pr=pr['number'], merge_sha=head, entry_sha=entry,
                           merged_ms=int(merged.timestamp()*1000),
                           github_files_count=len(pr['files']), scope_paths=scope,
                           candidates=candidates, observation_complete=int(merged + dt.timedelta(days=30) <= cutoff)))
    return result


def summary(data, ops):
    result = review_counts(data)
    result.update(merged_prs=len(data['prs']),
                  mature_30_day_prs=sum(p['observation_complete'] for p in data['prs']),
                  postmerge_candidate_commits=len({c['sha'] for p in data['prs'] for c in p['candidates']}),
                  postmerge_candidate_pairs=sum(len(p['candidates']) for p in data['prs']),
                  attributable_defect_commits=len(data['postmerge_classification']['defect']),
                  new_requirement_commits=len(data['postmerge_classification']['new_requirement']),
                  undetermined_commits=len(data['postmerge_classification']['undetermined']),
                  confirmed_pairs=sum(p['confirmed'] for p in ops['paired_versions'].values()),
                  mismatch_pairs=sum(p['mismatch'] for p in ops['paired_versions'].values()),
                  owner_rulings=len(ops['owner_rulings_by_line']),
                  supersedes_unknown=sum(not r['supersedes_field'] for r in ops['owner_rulings_by_line'].values()),
                  supersedes_nonempty=sum(r['supersedes_nonempty'] for r in ops['owner_rulings_by_line'].values()),
                  calendar_days=len(ops['days']), paired_days=sum(d['paired_versions'] > 0 for d in ops['days'].values()),
                  paired_missing_days=sum(d['paired_versions'] == 0 for d in ops['days'].values()),
                  finished_runs=len(ops['finished_runs']), stopped_runs=sum(r['stopped'] for r in ops['finished_runs'].values()),
                  watchdog_observations=len(ops['watchdog']), watchdog_alert_signals=sum(r['alert_signal'] for r in ops['watchdog'].values()),
                  operation_missing_days=sum(not(d['finished_runs'] or d['watchdog_observations'] or d['status_failure_observations']) for d in ops['days'].values()))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tasks')
    parser.add_argument('--archived')
    parser.add_argument('--prs')
    parser.add_argument('--snapshot-only', action='store_true', help='只從 JSON 快照重算；不呼叫 Git 或 Herdr')
    parser.add_argument('--data', type=Path, default=DATA, help='交付 JSON 的路徑')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    if args.snapshot_only and (args.tasks or args.archived or args.prs or args.write):
        parser.error('--snapshot-only 不與原始來源驗證或 --write 混用')
    data = json.loads(args.data.read_text())
    if args.tasks:
        check_tasks(data, [p for p in (args.tasks, args.archived) if p])
    if args.prs:
        extracted = postmerge(data, args.prs)
        # PR → Herdr 任務連結是人工核對，重算只保全，不依標題猜。
        links = {p['pr']: p.get('task_ids', []) for p in data.get('prs', [])}
        for pr in extracted:
            pr['task_ids'] = links.get(pr['pr'], [])
        if args.write:
            data['prs'] = extracted
        else:
            assert data['prs'] == extracted, 'PR／修補候選不同'
    if args.snapshot_only:
        ops = data['operations']
        cutoff = dt.datetime.fromtimestamp(data['cutoff_ms']/1000, TZ)
        assert ops['days'] == calendar_counts(cutoff, ops['finished_runs'], ops['status_last_failures'],
                                              ops['watchdog'], ops['paired_versions']), '每日觀測計數不同'
    else:
        ops = operations(data)
    if not args.write:
        assert data['operations'] == ops, '封存訊號與手填表不同'
    data['operations'] = ops
    candidates = {c['sha'] for p in data['prs'] for c in p['candidates']}
    classified = [s for values in data['postmerge_classification'].values() for s in values]
    assert set(classified) == candidates and len(classified) == len(candidates), '人工分類缺漏或重複'
    counts = summary(data, ops)
    if args.write:
        data['counts'] = counts
        args.data.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    else:
        assert data['counts'] == counts, '摘要計數不同'
    print(json.dumps(counts, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
