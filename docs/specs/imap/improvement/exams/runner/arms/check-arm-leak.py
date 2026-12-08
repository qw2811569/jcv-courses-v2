#!/usr/bin/env python3
"""出題者離線檢查；不執行考題、答案程式或模型。退出碼 0/1/2 = PASS/命中/缺件。"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import unicodedata

HERE = Path(__file__).resolve().parent
RUNNER = HERE.parent
EXAMS = RUNNER.parent
ROOT = HERE.parents[6]
DEFAULT_ARM = HERE / 'h1-lessons-v1.md'
DEFAULT_OUTPUT = HERE / 'h1-lessons-v1.leak-check.json'
GROUPS = ('hidden_literals', 'fix_added_identifiers', 'readme_nonrequirements')
IDENT = re.compile(r'[A-Za-z_$][A-Za-z0-9_$]*')
HAN = re.compile(r'[\u3400-\u4dbf\u4e00-\u9fff]+')
FORBIDDEN = ('環境變數白名單', '櫃買正負號', '晚進 profile')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def normalized(text):
    return unicodedata.normalize('NFKC', text).casefold()


def keywords(text):
    """英文完整詞至少 4 字元；中文用所有連續 4 字窗口，不依 H1 調停用詞。"""
    text = normalized(text)
    result = set(re.findall(r'[a-z_$][a-z0-9_$]{3,}', text))
    for match in HAN.finditer(text):
        value = match.group()
        result.update(value[i:i + 4] for i in range(len(value) - 3))
    return result


def literals(text):
    """保守收集 JS 全部字串，包含測試名、id、斷言訊息與樣板，不只挑題號。"""
    result, i = [], 0
    while i < len(text):
        if text.startswith('//', i):
            end = text.find('\n', i + 2)
            i = len(text) if end < 0 else end + 1
        elif text.startswith('/*', i):
            end = text.find('*/', i + 2)
            if end < 0:
                raise ValueError('unterminated JS comment')
            i = end + 2
        elif text[i] in "\"'`":
            quote, value = text[i], []
            i += 1
            while i < len(text) and text[i] != quote:
                if text[i] == '\\' and i + 1 < len(text):
                    value.extend(text[i:i + 2])
                    i += 2
                else:
                    value.append(text[i])
                    i += 1
            if i == len(text):
                raise ValueError('unterminated JS literal')
            value = ''.join(value)
            value = re.sub(r'\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})',
                           lambda m: chr(int(m[1] or m[2], 16)), value)
            result.append(re.sub(r'\\([\\\'"`])', r'\1', value))
            i += 1
        else:
            i += 1
    return result


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def participant_parts(text):
    """規範條列（含續行／code fence）視為要求；其餘受測者敘述全收。"""
    participant = text.split('## 給受測者\n', 1)[1].split('## 出題者專用', 1)[0]
    if not participant.strip() or '## 出題者專用' not in text:
        raise ValueError('README participant boundary missing')
    requirements, other = [], []
    in_bullet, in_fence = False, False
    for line in participant.splitlines():
        if line.startswith('```'):
            in_fence = not in_fence
            requirements.append(line)
        elif in_fence or re.match(r'^\s*(?:[-*+] |\d+[.)] )', line):
            in_bullet = True
            requirements.append(line)
        elif in_bullet and line.startswith(('  ', '\t')):
            requirements.append(line)
        else:
            in_bullet = False
            other.append(line)
    if in_fence or not requirements:
        raise ValueError('README requirements missing or fence unclosed')
    return '\n'.join(requirements), '\n'.join(other)


def corpus():
    specs_bytes = (RUNNER / 'exams.json').read_bytes()
    specs = json.loads(specs_bytes)
    if set(specs) != {'jc16-env-allowlist', 'c2-tpex-signed-profile'}:
        raise ValueError('expected exactly the two frozen exams')
    groups = {g: {} for g in GROUPS}
    inputs = [{'path': str((RUNNER / 'exams.json').relative_to(ROOT)),
               'sha256': sha(specs_bytes)}]

    def add(group, terms, origin):
        for term in terms:
            groups[group].setdefault(term, set()).add(origin)

    for exam, spec in specs.items():
        hidden = EXAMS / exam / 'hidden'
        paths = sorted(hidden.rglob('*'))
        paths = [p for p in paths if p.is_file() and '__pycache__' not in p.parts]
        if not paths or not any(p.suffix == '.mjs' for p in paths):
            raise ValueError(f'{exam}: hidden sources missing')
        for path in paths:
            if path.name.endswith('-LICENSE.txt'):
                inputs.append({'path': str(path.relative_to(ROOT)),
                               'sha256': sha(path.read_bytes()), 'kind': 'license-only'})
                continue
            # 新增未支援格式不可靜默跳過，也不讀／執行 binary。
            if path.suffix not in ('.mjs', '.cjs', '.js', '.json'):
                raise ValueError(f'{exam}: unsupported hidden format: {path.name}')
            raw = path.read_bytes()
            origin = str(path.relative_to(ROOT))
            strings = literals(raw.decode()) if path.suffix != '.json' else [raw.decode()]
            if not strings:
                raise ValueError(f'{origin}: no literal corpus')
            # 原始文字也全收，涵蓋 regex 斷言、插值內巢狀字串及註解；寧可多報。
            add(GROUPS[0], keywords(raw.decode() + '\n' + '\n'.join(strings)), origin)
            inputs.append({'path': origin, 'sha256': sha(raw), 'literals': len(strings)})

        start, fix = spec['startCommit'], spec['fixCommit']
        if not spec['fixPaths']:
            raise ValueError(f'{exam}: fixPaths empty')
        diff = git('diff', '--no-ext-diff', '--no-textconv', '--unified=0', start, fix,
                   '--', *spec['fixPaths']).decode()
        if not diff.strip():
            raise ValueError(f'{exam}: fix diff missing')
        added = '\n'.join(l[1:] for l in diff.splitlines()
                          if l.startswith('+') and not l.startswith('+++'))
        before = set()
        names = git('ls-tree', '-r', '--name-only', '-z', start,
                    '--', *spec['fixPaths']).decode().split('\0')
        for name in filter(None, names):
            before.update(IDENT.findall(git('show', f'{start}:{name}').decode()))
        # 收集新增行的一切新 identifier token，範圍比函式／常數／設定名稱更寬。
        new = set(IDENT.findall(added)) - before
        if not new:
            raise ValueError(f'{exam}: no added identifier corpus')
        add(GROUPS[1], {normalized(t) for t in new}, f'{exam}:{start}..{fix}')
        inputs.append({'exam': exam, 'startCommit': start, 'fixCommit': fix,
                       'fixPaths': spec['fixPaths'], 'diffSha256': sha(diff.encode()),
                       'addedIdentifiers': len(new)})

        readme = EXAMS / exam / 'README.md'
        raw = readme.read_bytes()
        requirements, other = participant_parts(raw.decode())
        # 不減去「也在要求裡出現」的詞；外段每一個詞都照樣受查。
        add(GROUPS[2], keywords(other), str(readme.relative_to(ROOT)))
        inputs.append({'path': str(readme.relative_to(ROOT)), 'sha256': sha(raw),
                       'requirementsSha256': sha(requirements.encode()),
                       'nonrequirementsSha256': sha(other.encode())})
    if any(not values for values in groups.values()):
        raise ValueError('empty keyword group')
    return groups, inputs


def hits(text, groups):
    text = normalized(text)
    found = []
    for group, terms in groups.items():
        for term, origins in sorted(terms.items()):
            pattern = (r'(?<![a-z0-9_$])' + re.escape(term) + r'(?![a-z0-9_$])'
                       if re.match(r'[a-z_$]', term) else re.escape(term))
            if re.search(pattern, text):
                found.append({'group': group, 'keyword': term, 'sources': sorted(origins)})
    return found


def check(arm, groups, inputs):
    raw = arm.read_bytes()
    text = raw.decode()
    han_count = sum(len(m[0]) for m in HAN.finditer(text))
    lessons = len(re.findall(r'^\d+\. ', text, re.M))
    violations = []
    if not 1 <= lessons <= 3 or han_count > 1200 or not text.strip():
        violations.append('lesson count/length outside allowed range')
    violations.extend(f'explicitly excluded topic: {s}' for s in FORBIDDEN
                      if normalized(s) in normalized(text))
    found = hits(text, groups)
    summaries = {}
    for group, terms in groups.items():
        inventory = {k: sorted(v) for k, v in sorted(terms.items())}
        summaries[group] = {'keywordCount': len(terms),
                            'inventorySha256': sha(json.dumps(inventory, ensure_ascii=False,
                                                             sort_keys=True).encode()),
                            'hitCount': sum(h['group'] == group for h in found)}
    return {'schema': 'arm-leak-check/v1', 'status': 'PASS' if not found and not violations else 'FAIL',
            'checkerSha256': sha(Path(__file__).read_bytes()), 'armSha256': sha(raw),
            'lessonCount': lessons, 'hanCharacters': han_count, 'unicodeCharacters': len(text),
            'groups': summaries, 'hitCount': len(found), 'hits': found,
            'violations': violations, 'inputs': inputs,
            'limits': ['Lexical screening only; semantic leakage requires independent review.',
                       'English keywords >=4 characters; Chinese contiguous windows of 4 characters.',
                       'Hidden corpus includes all text and decoded JS literals, beyond names/assertions.',
                       'README bullet requirements and their continuation/code fences are omitted.',
                       'Fix identifiers are tokens new to the full configured source scope.']}


def self_test(groups, inputs):
    """用真題字典逐組注入，經 CLI 驗非零退出；原 H1 不改。"""
    baseline = check(DEFAULT_ARM, groups, inputs)
    if baseline['status'] != 'PASS':
        raise ValueError('self-test requires a clean default H1')
    with tempfile.TemporaryDirectory(prefix='h1-leak-') as folder:
        root = Path(folder)
        for group in GROUPS:
            term = sorted(groups[group], key=lambda s: (-len(s), s))[0]
            arm, output = root / 'arm.md', root / 'result.json'
            arm.write_text(DEFAULT_ARM.read_text() + '\n' + term + '\n')
            result = subprocess.run(['python3', str(Path(__file__)), '--arm', str(arm),
                                     '--output', str(output)], capture_output=True, text=True)
            receipt = json.loads(output.read_text())
            if result.returncode != 1 or not receipt['groups'][group]['hitCount']:
                raise ValueError(f'failed to reject injected {group}')
            print(f'PASS: injected {group} rejected, exit=1')
        if participant_parts('## 給受測者\n- 要求獨有詞彙\n其他段落字詞\n## 出題者專用\n答案')[1].find('要求獨有詞彙') >= 0:
            raise ValueError('requirements exclusion broken')
        try:
            participant_parts('missing boundary')
        except (ValueError, IndexError):
            print('PASS: missing README boundary rejected')
        else:
            raise ValueError('missing boundary accepted')
    print('PASS: clean H1 accepted; all three real-corpus injections rejected')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--arm', type=Path, default=DEFAULT_ARM)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    try:
        groups, inputs = corpus()
        if args.self_test:
            self_test(groups, inputs)
            return 0
        result = check(args.arm, groups, inputs)
        code = 0 if result['status'] == 'PASS' else 1
    except (OSError, ValueError, IndexError, KeyError, subprocess.SubprocessError) as error:
        result = {'schema': 'arm-leak-check/v1', 'status': 'ERROR', 'error': str(error)}
        code = 2
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({k: result[k] for k in ('status', 'hitCount', 'hits', 'error') if k in result},
                     ensure_ascii=False))
    return code


if __name__ == '__main__':
    raise SystemExit(main())
