"""本批人工選欄、人工撰寫 to；僅序列化及依 gate 的 leaf/array 語意列 diff。

不是財報事件產生器，不寫 research/、approval/、runtime 或 formal bundle。
"""
import copy
import datetime
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
IMAP = ROOT / 'lecture/新手投資講座/industry-map'
PREFIX = str(HERE.relative_to(ROOT))
BASE_PATH = 'lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json'

def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def save(name, obj):
    (HERE / name).write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')

def date_label(s):
    return datetime.date.fromisoformat(s).strftime('%Y-%m-%d(%a)')

def source(name, label):
    record = next(x for x in receipts if x.get('file') == 'raw/' + name)
    return {'label': label, 'url': record['url']}

def refs(code, *items):
    return [source(*item) for item in items] + [
        {'label': f'{code} 本批私有證據索引（非已簽核）', 'internalRef': PREFIX + f'/evidence-{code}.json'}]

def append_sources(target, extra):
    target['sources'] = target['sources'] + extra

def refresh_factor(row, key, reason, observed, extra):
    obj = row['factors'][key]
    obj['reason'] = reason
    obj['observedAt'] = observed
    append_sources(obj, extra)

receipts = json.loads((HERE / 'http-receipts.json').read_text())
base = json.loads((HERE / 'base-2026-10-09-c.json').read_text())
base_hash = digest(HERE / 'base-2026-10-09-c.json')
if digest(ROOT / BASE_PATH) != base_hash:
    raise RuntimeError('Base drift')
candidate = copy.deepcopy(base)
candidate['bundleId'] = '2026-10-20-earnings-batch1-candidate'
candidate['basedOn'] = {'kind': 'judgment-v2', 'path': BASE_PATH, 'sha256': base_hash}
rows = {r['representative']['code']: r for r in candidate['directions']}

# 1303：自結可更新「漲／缺／轉」證據；不把 Q3 EPS 年化，不把 H1 重刊當 Q3。
n = rows['1303']
n_refs = refs('1303', ('1303-mops.html', '南亞 Q3 自結公告（合併，未核閱）'),
              ('1303-second-source.html', 'MoneyDJ當日公告轉載；細項逐數核對，非獨立查核'),
              ('nanya-cna.html', '中央社公告當日報導'))
refresh_factor(n, '漲', 'Q3自結稱電子材料陸續調漲售價，仍同時有高階產品放量及銷售組合變動；未拆同規格成交價與成本轉嫁，維持原部分證據等級。', '2026-10-12', n_refs)
refresh_factor(n, '缺', 'Q3自結稱電子材料產能利用率接近滿載、交期長及供給增速落後需求；未量化南亞自身未交訂單或交期天數，維持展望等級。', '2026-10-12', n_refs)
refresh_factor(n, '轉', 'Q3自結揭露電子材料營收占比58.1%、該產品營業利益季增96.1%，支持電子材料獲利結構轉變；南亞科權益法投資收益與本業分開，不以其挹注當成電子材料獲利。', '2026-10-12', n_refs)
n['valuation']['comparable'] = False
n['valuation']['eps']['note'] = 'Q3自結EPS4.90元是單季、合併歸母自結口徑，非原2026H2–2027H1情境EPS。原模型Q3營收持平假設待依新原件重作本業／投資收益／稅與股數橋接；暫保留舊value、window、periodEnd與multiple作追溯，不代表窗口已更新，候選暫停comparable，交Claude審。'
append_sources(n['valuation'], n_refs)
n['catalyst']['reason'] = '本次上架的公司簡報仍為2026年上半年營運概況，列2026年10月離型膜第5、6套及美國軟質膠布預計投產；並非已投產或新增獲利驗收，event／dated維持、profitLink仍false，不以重新上架展延有效期。'
append_sources(n['catalyst'], refs('1303', ('1303-mops-deck.pdf', 'MOPS本次上架H1簡報，PDF第14頁／印刷頁12；非Q3財報')))
n['headlineTemplate'] = 'Q3自結已公告；電子材料與投資收益分開，原情境估值窗口待更新。'

# 2330：公司 Q3 實績、Q4 指引均已取原件；完整 normalized 橋接仍缺法定明細。
t = rows['2330']
t_refs = refs('2330', ('2330-mops.html', '台積電Q3業績及Q4指引公司公告'),
              ('2330-mops-deck.pdf', 'MOPS官方Q3法說簡報，PDF第4、9頁'),
              ('tsmc-cna-udn.html', '中央社當日報導／經濟日報轉載'))
refresh_factor(t, '漲', 'Q3公告揭露製程組合與強勁需求，未提供同規格晶圓成交價調漲拆分；製程升級及組合改善不能直接當成同品漲價，維持缺證。', '2026-10-15', t_refs)
refresh_factor(t, '缺', 'Q3公告及本批簡報描述先進製程需求與2奈米產能提升，但所採原件未量化當期未交訂單、缺口量或交期；本欄維持待補。', '2026-10-15', t_refs)
refresh_factor(t, '轉', 'Q3製程升級與需求成長不等於本方向新增獲利引擎已被拆分驗收；本批所採公告與簡報未提供先進封裝新增業務的獨立獲利拆分，維持待補。', '2026-10-15', t_refs)
t['valuation']['comparable'] = False
t['valuation']['eps']['note'] = 'Q3公司公布稀釋單季EPS29.43元，不是原normalized同窗EPS111.13元。需核對新季業外、稅／非控制權益、稀釋股數，延續原去除Q2一次性利益方法並重作Q4與2027H1假設及敏感度。候選保留舊value／window／periodEnd／25倍，只暫停comparable，尚未完成估值窗口更新，交Claude審。'
append_sources(t['valuation'], t_refs)
t['catalyst']['reason'] = 'Q3實際法說已完成，Q4營收及利潤率屬公司業績指引；所採原件未交具名Q4先進封裝新事件的日期與新增獲利傳導。例行現金股利不作催化，event／dated／profitLink維持false。'
append_sources(t['catalyst'], t_refs)
t['headlineTemplate'] = 'Q3實績及Q4指引已公布；正常化估值窗口與先進封裝獲利拆分待補。'

# 6446：原預計11月事件已在10月實現；收證與核准不同日，不憑藥證升profitLink。
p = rows['6446']
p_refs = refs('6446', ('6446-china-mops.html', '公司公告中國ET核准及收證'),
              ('6446-cna.html', '中央社公告當日採訪報導'))
refresh_factor(p, '轉', '中國ET適應症已核准並收證，新增銷售及行銷啟動；尚無中國ET新增銷售與獲利拆分，維持0.5及pending，不因取得藥證給滿分。', '2026-10-15', p_refs)
p['catalyst']['reason'] = '原預計2026年11月中國ET取證，已由公司公告更新為2026-10-13(Tue)核准、2026-10-15(Thu)正式收證並公告啟動銷售；屬Q4已發生事件，仍缺Q4收入認列時點及新增獲利量化，profitLink維持false。'
p['catalyst']['window'] = {'start': '2026-10-13', 'end': '2026-10-15'}
append_sources(p['catalyst'], p_refs)
p['headlineTemplate'] = '中國ET已在10月核准並收證；新增銷售與獲利仍待驗收，既有同窗研究估值另行追蹤。'

# 6782：澄清為反向證據；不拿未獲公司認可的媒體預估填數字。
v = rows['6782']
v_refs = refs('6782', ('6782-mops.html', '公司澄清營收預估屬媒體及法人推測'),
              ('6782-news.html', 'MoneyDJ當日公告轉載（非獨立獲利預測）'))
refresh_factor(v, '缺', '公司澄清媒體Q4營收預估並非公司財測；所採原件仍未給自身未交訂單、缺口量或交期天數，維持待補，不以媒體產能敘事補分。', '2026-10-16', v_refs)
v['valuation']['eps']['note'] = '原2026H2–2027H1年度預估換算仍為研究情境，不是公司財測。2026-10-16(Fri)公司澄清Q4營收預估屬媒體與法人推測，不能用該敘事調高EPS或換periodEnd；本批不改原模型數字及倍數，Q3核閱原件待補。'
append_sources(v['valuation'], v_refs)
v['catalyst']['reason'] = '2026-10-16(Fri)公司澄清媒體所述Q4營收展望不是公司財測；澄清本身不是新增獲利催化，本批未取得公司具名Q4新事件日期與獲利傳導，三項布林仍false。'
append_sources(v['catalyst'], v_refs)
v['headlineTemplate'] = 'Q3核閱原件待補；原條件模型屬研究假設，未採媒體Q4營收展望。'

def changes(before, after, prefix):
    if before == after:
        return []
    if isinstance(before, dict) and isinstance(after, dict):
        out = []
        for key in sorted(before.keys() | after.keys()):
            path = prefix + '.' + key if prefix else key
            if key not in before or key not in after:
                out.append({'field': path, 'from': before.get(key), 'to': after.get(key)})
            else:
                out += changes(before[key], after[key], path)
        return out
    return [{'field': prefix, 'from': before, 'to': after}]

proposals, diff, counts = [], [], {}
for before, after in zip(base['directions'], candidate['directions']):
    code = after['representative']['code']
    selected = changes(before, after, 'directions[code=' + code + ']')
    if before['factors']['財'] != after['factors']['財']:
        raise RuntimeError('Financial factor touched')
    for i, change in enumerate(selected, 1):
        proposal_id = f'IMAP-E20261020-{code}-{i:02d}'
        proposals.append({'schema': 'imap.proposal/v1', 'id': proposal_id,
                          'author': 'codex', 'requiredRole': 'claude',
                          **change, 'kind': 'earnings-evidence-refresh', 'status': 'open'})
        diff.append({'proposalId': proposal_id, **change})
    if selected:
        counts[code] = len(selected)
save('candidate.json', candidate)
save('proposals.json', {'schema': 'imap.proposal/v1', 'id': 'IMAP-E20261020-BATCH1',
                        'author': 'codex', 'requiredRole': 'claude', 'changes': proposals})
save('c-to-candidate.diff.json', diff)
save('candidate-metadata.diff.json', changes(
    {k: v for k, v in base.items() if k != 'directions'},
    {k: v for k, v in candidate.items() if k != 'directions'}, ''))
summary = {'candidateSha256': digest(HERE / 'candidate.json'), 'baseSha256': base_hash,
           'rubricSha256': digest(HERE / 'base-2026-10-09-negval.json'),
           'proposalSha256': digest(HERE / 'proposals.json'),
           'diffSha256': digest(HERE / 'c-to-candidate.diff.json'),
           'proposalCount': len(proposals), 'changedCompanies': counts,
           'includedCompanies': ['1303', '2330', '2883', '6446', '6782'],
           'unchangedIncludedCompanies': ['2883'], 'status': 'OPEN_NOT_ADOPTED',
           'epsWindowUpdatedCompanies': [], 'financialFactorsChanged': 0,
           'validUntilChanged': 0, 'finmindCalls': 0}
save('summary.json', summary)
print(json.dumps(summary, ensure_ascii=False, indent=2))
