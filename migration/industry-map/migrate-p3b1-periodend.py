"""Offline, source-bound periodEnd proposals. Never creates an adoption record."""
import calendar
import copy
import datetime
import hashlib
import json
import re
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
IMAP = Path('lecture/新手投資講座/industry-map')
ARCHIVE = IMAP / 'archive/legacy-929/q4-selection-20260917'
RESEARCH = IMAP / 'research/legacy-929/q4-selection-20260917'
BASE = IMAP / 'research/judgment/2026-10-09-a.json'

# Only actual financial inputs; forecast windows and IR-deck dates are excluded.
# Each anchor was traced from the numeric component in p2-value-provenance.json.
ANCHORS = {
    '3231': (ARCHIVE / 'wistron-forward-model.json', '/sources/h1_financial_pdf/period'),
    '2345': (ARCHIVE / 'proof-extension/challengers-frozen-inputs.json', '/companies/2345/official_H1'),
    '3017': (RESEARCH / 'cooling-common-window.json', '/sources/0/local'),
    '2344': (ARCHIVE / 'winbond-common-window.json', '/forecast_known_through'),
    '6213': (ARCHIVE / 'iteq-common-window.md', '2026Q2 營收／毛利／營業利益'),
    '6442': (RESEARCH / 'optical-common-window.json', '/actuals_billion/2026Q2'),
    '3661': (RESEARCH / 'proof-extension/r18-unmodeled-directions-20260918.json', '/models/3/official_actuals/2026Q2_EPS'),
    '6781': (ARCHIVE / 'proof-extension/challengers-frozen-inputs.json', '/companies/6781/official_H1'),
    '1560': (ARCHIVE / 'proof-extension/challengers-frozen-inputs.json', '/companies/1560/official_H1'),
    '2330': (RESEARCH / 'proof-extension/r18-unmodeled-directions-20260918.json', '/models/6/official_actuals/2026Q2_EPS'),
    '3037': (RESEARCH / 'proof-extension/r18-unmodeled-directions-20260918.json', '/models/7/official_actuals/2026Q2_EPS'),
    '1519': (RESEARCH / 'proof-extension/r18-unmodeled-directions-20260918.json', '/models/8/official_actuals/2026Q2_EPS'),
    '2404': (ARCHIVE / 'proof-extension/r80-hantang-model.json', '/base_assumptions/1/what_it_is'),
    '2327': (ARCHIVE / 'proof-extension/r73-yageo-zerone-models.json', '/models/0/actuals/H1_2026'),
    '6446': (ARCHIVE / 'proof-extension/pec-common-window.json', '/assumptions/base_operating_margin'),
    '3029': (ARCHIVE / 'proof-extension/r73-yageo-zerone-models.json', '/models/1/actuals/H1_2026'),
    '6782': (ARCHIVE / 'proof-extension/r73-visco-bridge.json', '/official_actuals/q2_2026_eps_ntd'),
    '1303': (ARCHIVE / 'proof-extension/r92-nanya-forward/historical-bridge.json', '/actuals/2026Q2'),
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    return json.loads((ROOT / path).read_text())


def pointer(data, path):
    for key in path.lstrip('/').split('/'):
        key = key.replace('~1', '/').replace('~0', '~')
        data = data[int(key)] if isinstance(data, list) else data[key]
    return data


def json_span(source, path):
    """Locate the exact pointer, including repeated keys in different companies."""
    decoder = json.JSONDecoder()
    keys = [key.replace('~1', '/').replace('~0', '~') for key in path.lstrip('/').split('/')]

    def whitespace(index):
        while source[index].isspace():
            index += 1
        return index

    def descend(index, remaining):
        index = whitespace(index)
        if not remaining:
            return index, decoder.raw_decode(source, index)[1]
        opening = source[index]
        if opening not in '{[':
            raise ValueError('JSON pointer descends through a scalar')
        index = whitespace(index + 1)
        ordinal = 0
        while source[index] not in '}]':
            if opening == '{':
                key, index = decoder.raw_decode(source, index)
                index = whitespace(index)
                if source[index] != ':':
                    raise ValueError('invalid JSON object separator')
                index = whitespace(index + 1)
            else:
                key = str(ordinal)
            if key == remaining[0]:
                return descend(index, remaining[1:])
            index = whitespace(decoder.raw_decode(source, index)[1])
            if source[index] == ',':
                index = whitespace(index + 1)
            ordinal += 1
        raise ValueError('JSON pointer missing')

    return descend(0, keys)


def extract(path, location):
    raw = (ROOT / path).read_bytes()
    source = raw.decode('utf-8')
    lines = source.splitlines()
    result = {'sourceFile': str(path), 'sourceSha256': digest(raw)}
    if path.suffix == '.json':
        value = pointer(json.loads(source), location)
        result.update(jsonPath=location, originalValue=value)
        begin, finish = json_span(source, location)
        start = source.count('\n', 0, begin)
        # Keep the source key and the first actual rows; the complete value is
        # retained separately as originalValue for exact JSON-pointer readback.
        end = min(start + 8, source.count('\n', 0, finish) + 1)
    else:
        matches = [i for i, line in enumerate(lines) if location in line]
        if len(matches) != 1:
            raise ValueError('text anchor missing or ambiguous')
        start = matches[0]
        end = start + 1
        value = lines[start]
    result.update(lineStart=start + 1, lineEnd=end, originalSnippet='\n'.join(lines[start:end]))
    if isinstance(value, dict) and '年度' in value and '季別' in value:
        year = int(value['年度']) + 1911
        labels = [f"{year}Q{int(value['季別'])}"]
    else:
        text = location + ' ' + (value if isinstance(value, str) else '')
        labels = [f'{y}{kind.upper()}{n}' for y, kind, n in re.findall(r'(20\d{2})[ _-]*([QHqh])[ _-]*([1-4])', text)]
        labels += [f'{y}{kind.upper()}{n}' for kind, n, y in re.findall(r'([QHqh])([1-4])_(20\d{2})', text)]
    if not labels:
        raise ValueError('no explicit actual financial period')
    dates = []
    for label in labels:
        year, kind, n = int(label[:4]), label[4], int(label[5:])
        if kind == 'H' and n > 2:
            raise ValueError('invalid half-year')
        month = n * (3 if kind == 'Q' else 6)
        dates.append(datetime.date(year, month, calendar.monthrange(year, month)[1]))
    if len(set(dates)) != 1:
        raise ValueError('conflicting actual financial periods in anchor')
    result.update(periodLabels=sorted(set(labels)), periodEnd=dates[0].isoformat(),
                  periodEndDisplay=dates[0].strftime('%Y-%m-%d(%a)'))
    return result


def model_links(code, entry, anchor):
    """Read back explicit links when period evidence lives in an upstream model."""
    specs = []
    if code in ('2345', '6781', '1560'):
        specs = [(Path(entry['sourceFile']), '/input_hashes/challengers-frozen-inputs.json', anchor['sourceSha256'])]
    elif code in ('2327', '3029'):
        specs = [(Path(entry['sourceFile']), '/source_pins/0/sha256', anchor['sourceSha256']),
                 (Path(anchor['sourceFile']), '/models/' + ('0/scenarios/4' if code == '2327' else '1/scenarios/3') + '/eps_unrounded', entry['originalValue'])]
    elif code == '6782':
        specs = [(Path(entry['sourceFile']), '/source_sha256', anchor['sourceSha256']),
                 (Path(anchor['sourceFile']), '/same_window_comparison/1/same_window_eps', entry['originalValue'])]
    elif code == '1303':
        specs = [(Path(entry['sourceFile']), '/sources/2/sha256', anchor['sourceSha256'])]
    elif code == '2344':
        specs = [(Path(entry['sourceFile']), '/comparable_models/1/model_forward_eps',
                  pointer(read_json(Path(anchor['sourceFile'])), '/scenarios/base/forward_eps'))]
    elif code == '2404':
        # P2 serialized the legacy float. Compare it to the source decimal at
        # the existing float precision, without changing the valuation input.
        precise = pointer(read_json(Path(anchor['sourceFile'])), '/EPS/base_unrounded')
        if float(Decimal(precise)) != entry['originalValue']:
            raise ValueError('Hantang actual-period model is not the migrated EPS model')
        specs = [(Path(anchor['sourceFile']), '/EPS/base_unrounded', precise)]
    links = []
    for path, location, expected in specs:
        actual = pointer(read_json(path), location)
        if actual != expected:
            raise ValueError('upstream period/model link mismatch: ' + str(path) + location)
        links.append({'sourceFile': str(path), 'sourceSha256': digest((ROOT / path).read_bytes()),
                      'jsonPath': location, 'originalValue': actual})
    return links


def main():
    base_bytes = (ROOT / BASE).read_bytes()
    base = json.loads(base_bytes)
    candidate = copy.deepcopy(base)
    candidate['bundleId'] = '2026-10-09-b'
    candidate['basedOn'] = {'kind': 'judgment-v2', 'path': str(BASE), 'sha256': digest(base_bytes)}
    numeric = read_json(Path('migration/industry-map/p2-value-provenance.json'))['values']
    values, manual, changes, unchanged = [], [], [], []
    for row in candidate['directions']:
        code = row['representative']['code']
        valuation = row['valuation']
        if valuation['method'] == 'none':
            unchanged.append({'code': code, 'reason': 'method: none，不需要 periodEnd'})
            continue
        fields = ['valuation.eps.periodEnd'] if valuation['method'] != 'pb' else [
            'valuation.bvps.periodEnd', 'valuation.pb.peerBvps.periodEnd']
        for field in fields:
            parent = row
            for key in field.split('.')[:-1]:
                parent = parent[key]
            if 'periodEnd' in parent:
                unchanged.append({'code': code, 'field': field, 'periodEnd': parent['periodEnd'],
                                  'reason': '基底判斷包已填；原件 comparison.json /balance_period 明示 2026Q2'})
                continue
            try:
                anchor = extract(*ANCHORS[code])
                entry = next(v for v in numeric if v['code'] == code and v['field'] == field.replace('periodEnd', 'value'))
                source_value = pointer(read_json(Path(entry['sourceFile'])), entry['jsonPath'])
                if source_value != entry['originalValue'] or parent['value'] != entry['decimalValue']:
                    raise ValueError('numeric model provenance differs from base bundle')
                links = model_links(code, entry, anchor)
            except (KeyError, ValueError, StopIteration) as error:
                manual.append({'code': code, 'direction': row['direction'], 'field': field,
                               'candidateValues': [], 'reason': str(error)})
                continue
            parent['periodEnd'] = anchor['periodEnd']
            values.append({'code': code, 'direction': row['direction'], 'field': field,
                           'decisionValue': anchor['periodEnd'], **anchor,
                           'modelValueProvenance': {**entry, 'sourceSha256': digest((ROOT / entry['sourceFile']).read_bytes())},
                           'modelLinks': links,
                           'reason': '原模型已公告財報實績期別；預測窗口終點與月營收日期不作財報期別。'})
            changes.append({'schema': 'imap.proposal/v1', 'id': f'PERIODEND-{code}',
                            'author': 'codex', 'requiredRole': 'claude',
                            'field': f'directions[code={code}].{field}', 'from': None,
                            'to': anchor['periodEnd'], 'kind': 'periodEnd', 'status': 'open'})
    artifacts = {
        IMAP / 'research/proposals/2026-10-09-periodend.json': {
            'schema': 'imap.proposal/v1', 'id': 'PERIODEND-20261009', 'author': 'codex',
            'requiredRole': 'claude', 'changes': changes},
        IMAP / 'research/judgment/2026-10-09-b.json': candidate,
        Path('migration/industry-map/p3b1-periodend-provenance.json'): {
            'schema': 'imap.p3b1-periodend-provenance/v1', 'author': 'codex', 'status': 'pending-review',
            'basedOn': candidate['basedOn'], 'values': values, 'unchanged': unchanged},
        Path('migration/industry-map/p3b1-manual-items.json'): {
            'schema': 'imap.p3b1-manual-items/v1', 'requiredRole': 'claude', 'items': manual},
    }
    for path, data in artifacts.items():
        (ROOT / path).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'proposedFields': len(changes), 'manualItems': len(manual),
                      'status': 'pending-review'}, ensure_ascii=False))


if __name__ == '__main__':
    main()
