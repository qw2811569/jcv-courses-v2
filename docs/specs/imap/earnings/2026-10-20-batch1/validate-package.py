"""離線檢核本批交付；不簽核、不採用、不讀secrets、不操作runtime。"""
import copy
import datetime
import hashlib
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from jsonschema import Draft202012Validator

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
def read(name): return json.loads((HERE/name).read_text())
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def require(condition, message):
    if not condition: raise ValueError(message)

candidate = read('candidate.json')
base = read('base-2026-10-09-c.json')
proposal = read('proposals.json')
summary = read('summary.json')
def validate_local(schema_name, value):
    schema=read(schema_name)
    # 系統jsonschema 4.0對相對$id重複拼接；本批只有本地#/$defs引用。
    # 僅在記憶體移除識別annotation，保留所有約束及封存原schema bytes。
    schema.pop('$id', None)
    Draft202012Validator(schema).validate(value)
validate_local('base-judgment-v2.schema.json',candidate)
validate_local('base-proposal-v1.schema.json',proposal)
require(sha(HERE/'candidate.json')==summary['candidateSha256'],'candidate hash')
require(sha(HERE/'proposals.json')==summary['proposalSha256'],'proposal hash')
require(sha(HERE/'c-to-candidate.diff.json')==summary['diffSha256'],'diff hash')
require(candidate['basedOn']['sha256']==summary['baseSha256'],'base binding')
require(sha(ROOT/candidate['basedOn']['path'])==summary['baseSha256'],'base bytes drift')
require(candidate['rubricVersion']==base['rubricVersion'],'rubric changed')
require(len(candidate['directions'])==len(base['directions'])==20,'direction membership')
ids = [p['id'] for p in proposal['changes']]
require(len(set(ids))==len(ids)==45,'proposal count/duplicates')

# 將每個exact from/to實際套在base，必須完全還原candidate directions，不能漏改欄位。
applied = copy.deepcopy(base)
for p in proposal['changes']:
    require(p['status']=='open' and p['author']=='codex' and p['requiredRole']=='claude','review role/status')
    m = re.fullmatch(r'directions\[code=(\d+)\]\.(.+)',p['field'])
    require(m is not None,'unsupported scope')
    require(not any(t in m[2].split('.') for t in ['財','validUntil','representative','members','id','direction']),'prohibited scope')
    target = next(r for r in applied['directions'] if r['representative']['code']==m[1])
    parts=m[2].split('.')
    for part in parts[:-1]: target=target[part]
    require(target.get(parts[-1])==p['from'],'from mismatch '+p['id'])
    target[parts[-1]]=p['to']
require(applied['directions']==candidate['directions'],'changed-field coverage incomplete')
for before,after in zip(base['directions'],candidate['directions']):
    require(before['factors']['財']==after['factors']['財'],'financial factor touched')
    require(before['representative']==after['representative'] and before['members']==after['members'],'representative touched')
    require(before['valuation'].get('eps') is None or all(before['valuation']['eps'].get(k)==after['valuation']['eps'].get(k) for k in ['value','window','periodEnd','dilution']),'EPS falsely refreshed')
    require(all(before['factors'][k]['level']==after['factors'][k]['level'] for k in before['factors']),'factor score changed')

def verify_dates(obj):
    if isinstance(obj,dict):
        if 'observedAt' in obj and 'validUntil' in obj: require(obj['observedAt']<=obj['validUntil'],'evidence dates reversed')
        for k,v in obj.items():
            if k in ['observedAt','validUntil','periodEnd','date','start','end'] and isinstance(v,str):
                require(datetime.date.fromisoformat(v).isoformat()==v,'invalid date')
            verify_dates(v)
    elif isinstance(obj,list):
        for v in obj:verify_dates(v)
verify_dates(candidate)

receipts=read('http-receipts.json')
raws=[r for r in receipts if 'file' in r]
for r in raws:
    path=HERE/r['file']
    require(path.stat().st_size==r['bytes'] and sha(path)==r['sha256'],'raw bytes drift '+str(path))
require(len(read('timetable-20.json')['companies'])==20,'timetable incomplete')
for code in summary['includedCompanies']:
    index=read(f'evidence-{code}.json')
    require(index['candidateSha256']==summary['candidateSha256'],'index candidate binding')
    for ref in index['sources']:
        require(sha(ROOT/ref['path'])==ref['sha256'],'index source drift')
    require(index['adoptedAt'] is None and not index['serviceAdopted'],'false adoption')

before=read('protected-before.json')
after={p:sha(ROOT/p) for p in before}
require(before==after,'protected canonical changed')
for code,pages in [('2330',12),('1303',15)]:
    require((HERE/f'raw/{code}-mops-deck.pdf').read_bytes().startswith(b'%PDF-'),'not PDF')
    require((HERE/f'{code}-deck-extracted.txt').read_text().count('--- PDF page ')==pages,'PDF extraction incomplete')
require('2026年上半年' in (HERE/'1303-deck-extracted.txt').read_text(),'H1 reused deck scope')

class Visible(HTMLParser):
    def __init__(self):super().__init__();self.hidden=0;self.text=[]
    def handle_starttag(self,t,a):
        if t in ['script','style']:self.hidden+=1
    def handle_endtag(self,t):
        if t in ['script','style']:self.hidden=max(0,self.hidden-1)
    def handle_data(self,s):
        if not self.hidden:self.text.append(s)
def visible(name):
    p=Visible();p.feed((HERE/'raw'/name).read_text());return ''.join(p.text)
for name,terms in {
    '1303-mops.html':['2026年第3季','4.90','58.1%','96.1%'],
    '1303-second-source.html':['2026年第3季','4.90','58.1%','96.1%'],
    'nanya-cna.html':['4.9','183.09','2026/10/12'],
    '2330-mops.html':['2026年第三季','29.43'],
    'tsmc-cna-udn.html':['29.43','2026/10/15'],
    '2883-mops.html':['389.31','2.26','115/10/14'],
    '2883-news.html':['389.31','2.26'],
    '6446-china-mops.html':['115年10月13日','115年10月15日'],
    '6446-second-source.html':['115年10月13日','115年10月15日'],
    '6446-cna.html':['2026/10/15','中國','ET'],
    '6782-mops.html':['115/10/16','未提供財務預測'],
    '6782-news.html':['2026/10/16','未提供財務預測'],
}.items():
    text=visible(name)
    require(all(t in text for t in terms),'source/date/number crosscheck '+name)

result=dict(status='PASS_LOCAL_PACKAGE_ONLY',candidateSha256=summary['candidateSha256'],
    proposalCount=len(ids),schemas=['imap.proposal/v1','imap.judgment/v2'],
    exactFromToAndCompleteDirectionsCoverage=True,canonicalFilesUnchanged=len(before),
    rawByteHashesVerified=len(raws),companyIndexes=5,timetableCompanies=20,
    financialFactorsUnchanged=20,allValidUntilUnchanged=True,epsNumbersAndPeriodEndsUnchanged=True,
    factorLevelsUnchanged=True,finmindCalls=0,
    boundary='不是Claude審核或approval gate採用、不是Preview／staging／正式驗收。')
(HERE/'validation.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(result,ensure_ascii=False,indent=2))
