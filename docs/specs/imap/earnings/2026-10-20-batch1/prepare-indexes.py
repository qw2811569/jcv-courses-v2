"""序列化本批人工審讀紀錄；無網路、無正式狀態寫入。"""
import datetime
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
PREFIX = str(HERE.relative_to(ROOT))
def save(name, obj):
    (HERE / name).write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def label(s):
    return datetime.date.fromisoformat(s).strftime('%Y-%m-%d(%a)')

receipts = json.loads((HERE / 'http-receipts.json').read_text())
base = json.loads((HERE / 'base-2026-10-09-c.json').read_text())
summary = json.loads((HERE / 'summary.json').read_text())
proposal = json.loads((HERE / 'proposals.json').read_text())
def raw_ref(name, role, scope):
    rec = next(r for r in receipts if r.get('file') == 'raw/' + name)
    return {**rec, 'path': PREFIX + '/' + rec['file'], 'role': role, 'scope': scope}

common = dict(
    privacy='private，禁止公開；本索引與原件須供Claude逐欄閱讀並在審查檔綁hash',
    quarter='2026Q3', method='manual', author='codex', requiredRole='claude',
    sourceCutoff='2026-10-19(Mon) 本批各URL實際capture時刻；非全天收盤後或23:59完整掃描',
    adoptedAt=None, reviewStatus='待核閱', serviceAdopted=False,
    baseBundleSha256=summary['baseSha256'], rubricSha256=summary['rubricSha256'],
    candidateSha256=summary['candidateSha256'],
    financialFactor='整個財因子object不變；仍為2026Q1→Q2；R020候選工程不在本批啟用',
    validity='所有validUntil逐值不變；不縮短、不展延，不以取得新檔全面續期',
    formalQ3ReviewedFilingDate='未知；不能以公司自結／法說／財報摘要發布等同完整核閱季報申報',
)
details = {
 '1303': dict(
    firstOfficialAnnouncement='2026-10-12(Mon) 13:30:56 +0800（本批與既有計畫相同的具體公告）',
    originalScope='公司合併自結；Q3單季與前3季累計分開；本業營益與權益法投資損益分開，非完整核閱季報',
    sources=[raw_ref('1303-mops.html','official-original','Q3自結全文'),
             raw_ref('1303-events.json','official-discovery','官方公告與上架記錄；latest10非完整歷史'),
             raw_ref('1303-second-source.html','same-day-republication','2026-10-12(Mon)13:48；同源公告轉載，不冒充獨立審計'),
             raw_ref('nanya-cna.html','same-day-news','2026-10-12(Mon)17:17，17:43更新；獨立新聞，整體數字交叉核對'),
             raw_ref('1303-mops-conference.html','official-event-index','公告上架2026-10-12(Mon)，會議日2026-10-13(Tue)15:00'),
             raw_ref('1303-mops-deck.pdf','official-original-reused-H1','封面2026年上半年／2026年9月；重刊不等於新Q3原件或有效期延長')],
    checkedFacts=[
      {'metric':'單季自結EPS','value':'4.90','unit':'NTD/share','period':'2026Q3','scope':'合併歸母、自結；基本／稀釋明確分類待完整報告','crosscheck':['1303-mops.html','1303-second-source.html','nanya-cna.html']},
      {'metric':'累計自結EPS','value':'10.07','unit':'NTD/share','period':'2026Q1–Q3','crosscheck':['1303-mops.html','nanya-cna.html']},
      {'metric':'本業營業利益','value':'183.1','unit':'新台幣億元','period':'2026Q3','crosscheck':['1303-mops.html','1303-second-source.html','nanya-cna.html'],'precisionNote':'中央社183.09億元與公告183.1億元為相容四捨五入口徑，不選不同值製造矛盾。'},
      {'metric':'電子材料營收占比／營業利益季增','value':['58.1','96.1'],'unit':'%','period':'2026Q3','crosscheck':['1303-mops.html','1303-second-source.html'],'independenceLimit':'細項為原件＋當日同源公告轉載；中央社確認整體方向但未逐列此兩數，Claude須知雙來源非雙獨立查核。'}],
    modelBranch='原2026H2–2027H1-scenario；原Q3營收持平假設已須重驗，不能4.90×4替代',
    missing=['Q3完整核閱報告及稅／股數','本業、南亞科及台塑化等投資分項的新四季橋接','沿原核准方法重算情境與敏感度','同規格成交價與成本轉嫁','公司自身未交訂單／交期量化','10月各投產計畫實際完成與新增獲利'],
    expectedEvents=['後續Q3核閱季報','10月離型膜兩套及美國軟質膠布計畫的完工／商轉證據'],
    overturnConditions=['自結更正／核閱與自結有差異即重開exact diff','電子材料獲利拆分被更正時重驗轉因子','營收持平假設與實績不相容，模型重算前不恢復comparable'],
    proposedDecision='維持漲0.5／缺0.5／轉1，刷新具體證據；暫停comparable供Claude審，EPS value／periodEnd未更新',
 ),
 '2330': dict(
    firstOfficialAnnouncement='2026-10-15(Thu)；官網發布時刻未知。本批可驗MOPS為15:21:38 +0800，不能當首次對外發布時刻',
    actualConference='2026-10-15(Thu)14:00（MOPS法說明細及實際會議簡報；非僅預定日曆）',
    originalScope='合併TIFRS公司Q3財報發布／未經查核的簡式財務資訊及Q4展望；單季稀釋EPS不是normalized四季EPS',
    sources=[raw_ref('2330-mops.html','official-original','公司Q3發布與Q4指引公告全文'),
             raw_ref('2330-events.json','official-discovery','公告發布日及10月法說上架；非核閱申報全歷史'),
             raw_ref('2330-mops-conference.html','official-event-index','實際法說日期時間、議程及原始簡報檔名'),
             raw_ref('2330-mops-deck.pdf','official-original','2026Q3實際法說12頁；已抽文及實開PDF第4、9頁'),
             raw_ref('tsmc-cna-udn.html','same-day-news','2026-10-15(Thu)14:02:05中央社／經濟日報轉載，核對EPS等實績')],
    checkedFacts=[
      {'metric':'稀釋單季EPS','value':'29.43','unit':'NTD/share','period':'2026Q3','crosscheck':['2330-mops.html','2330-mops-deck.pdf#PDF-page-4','tsmc-cna-udn.html']},
      {'metric':'毛利率','value':'66.4','unit':'%','period':'2026Q3','crosscheck':['2330-mops.html','2330-mops-deck.pdf#PDF-page-4','tsmc-cna-udn.html']},
      {'metric':'Q4展望','value':'公司營收與利潤率區間','scope':'指引、非實績及非新催化獲利拆分','crosscheck':['2330-mops.html','2330-mops-deck.pdf#PDF-page-9']}],
    modelBranch='原normalized；剔除Q2世界先進一次性利益、正常化業外與歸母留存比例為研究假設',
    missing=['Q3完整核閱季報及新季稅、非控制權益／股數橋接','原normalized方法逐季重算，不能以單季29.43替111.13','Q4及2027H1同窗模型分支／敏感度與25倍依據複核','先進封裝新業務獨立獲利拆分','當期缺口量／交期及同品成交價'],
    downloadLimits='官網新聞頁、FS、Presentation、Transcript及SEC頁從本VM直接取bytes遇403，均有失敗收據。web可讀不冒充HTTP原件封存。已改從MOPS依法公開的實際簡報與公司公告取得原件；未聲稱封存官網FS／Transcript PDF。',
    expectedEvents=['Q3完整核閱報告','原方法normalized橋接與Claude審核'],
    overturnConditions=['官方更正Q3或Q4指引時重開','新業外／稅／股數或Q4及2027H1假設變更時重算','取得具名Q4事件及獲利拆分才再審催化；不得由強勁需求推定缺貨分'],
    proposedDecision='漲0／缺0／轉0及催化三false維持；暫停comparable供Claude審，EPS value／periodEnd未更新',
 ),
 '2883': dict(
    firstOfficialAnnouncement='2026-10-14(Wed)18:10:39 +0800（可驗本件公告；更早官方發布時刻未知）',
    originalScope='9月單月及1至9月累計合併自結損益；總損益／歸母／非控制權益分開，非完整Q3核閱報告',
    sources=[raw_ref('2883-mops.html','official-original','月度自結合併盈餘含前9月累計'),
             raw_ref('2883-events.json','official-discovery','最新事件及財務文件上架'),
             raw_ref('2883-news.html','same-day-news','2026-10-14(Wed)NOWNEWS記者顏真真，19:09台灣時間；Yahoo時區顯示不當首次公告時間')],
    checkedFacts=[{'metric':'累計歸母自結淨利／EPS','value':['389.31','2.26'],'unit':['新台幣億元','NTD/share'],'period':'2026Q1–Q3','crosscheck':['2883-mops.html','2883-news.html'],'scope':'不混389.40億元總損益，也不把FVOCI處分合計當EPS分子'}],
    modelBranch='PB peer-same-day；本公司及2882國泰金BVPS仍同為2026-06-30(Tue)',
    missing=['本公司Q3 BVPS','2882國泰金同口徑同季BVPS','兩者股數與其他綜合損益的淨值橋接','完整Q3核閱報告；基金募資與新增管理費證據'],
    expectedEvents=['兩家公司Q3淨值報告','Q4兩基金募資實績'],
    overturnConditions=['任一本公司／peer BVPS換季須同季核對，不能只更新一邊','取得基金新增管理費及獲利證據才審profitLink'],
    proposedDecision='本件只有月度與累計獲利，不能推出新BVPS；維持c全部欄位，零changes，交Claude審維持理由',
 ),
 '6446': dict(
    firstOfficialAnnouncement='中國ET：2026-10-15(Thu)18:11:16 +0800；核准日為2026-10-13(Tue)，正式收證日為2026-10-15(Thu)',
    originalScope='公司藥證／商業化事件公告，非Q3季報，沒有新增已實現獲利數字',
    sources=[raw_ref('6446-china-mops.html','official-original','中國ET適應症核准日／收證日／開始銷售'),
             raw_ref('6446-events.json','official-discovery','兩件新藥證相關公告'),
             raw_ref('6446-cna.html','same-day-news','2026-10-15(Thu)19:29採訪報導，核對公告與商業化'),
             raw_ref('6446-second-source.html','same-day-republication','2026-10-15(Thu)中央社公告轉載，核對核准及收證兩日'),
             raw_ref('6446-singapore-mops.html','official-supplement-not-applied','2026-10-12(Mon)21:01:10，僅申請ET新適應症；無核准日及當日獨立新聞雙證，不納入變更')],
    checkedFacts=[{'metric':'中國ET核准／收證','value':['2026-10-13(Tue)','2026-10-15(Thu)'],'crosscheck':['6446-china-mops.html','6446-second-source.html','6446-cna.html'],'scope':'CNA報導確認收證公告，核准日逐日細節另由當日公告轉載確認；非營收／獲利認列日期'}],
    modelBranch='既有2026H2–2027H1情境模型不動；藥證不能自動轉為EPS',
    missing=['Q3核閱季報','中國ET新增銷售／費用及利潤拆分','Q4收入認列時點','新加坡核准與當日新聞雙證'],
    expectedEvents=['中國ET開始銷售後實際營收及獲利認列','Q3核閱報告','新加坡申請審查結果（不推估日期）'],
    overturnConditions=['核准範圍／日期有更正就重新核對','出現新增獲利拆分才審轉1或profitLink，未達前維持原值'],
    proposedDecision='轉仍0.5、pending；催化true／true／false，窗口為實際核准至收證；取代原預計11月字樣',
 ),
 '6782': dict(
    firstOfficialAnnouncement='2026-10-16(Fri)12:35:34 +0800（本件澄清公告）',
    originalScope='公司對媒體營收預估的澄清；非財測、非Q3核閱季報、非成品供不應求量化',
    sources=[raw_ref('6782-mops.html','official-original','澄清內容與公司資料口徑'),
             raw_ref('6782-events.json','official-discovery','公告時間與原始連結'),
             raw_ref('6782-news.html','same-day-republication','2026-10-16(Fri)12:44 MoneyDJ；與MOPS同源，非第二份獲利預測')],
    checkedFacts=[{'metric':'公司財測狀態','value':'未提供財務預測；Q4營收預估為媒體及法人推測','crosscheck':['6782-mops.html','6782-news.html'],'scope':'僅採澄清事實，不採其所引述的增幅或預估數字'}],
    modelBranch='既有2026H2–2027H1年度預估換算情境維持；不因本件澄清推翻已審舊模型',
    missing=['Q3核閱季報','新產品與客戶利潤拆分','當期缺口量與交期','公司具名Q4事件及獲利傳導'],
    expectedEvents=['Q3核閱季報','新產品／產能商業化與獲利證明'],
    overturnConditions=['公司發布正式財測或新原件後再審，不從媒體推估換EPS','證實成品缺口或新業務獲利時另交相應證據'],
    proposedDecision='缺維持0/pending、催化三false；追加澄清與模型限制，保留舊模型數字及comparable',
 ),
}

for code, detail in details.items():
    row = next(r for r in base['directions'] if r['representative']['code'] == code)
    ids = [r['id'] for r in proposal['changes'] if r['field'].startswith(f'directions[code={code}]')]
    obj = {**common, 'companyCode': code, 'companyName': row['representative']['name'],
           'directionId': row['id'], 'direction': row['direction'], **detail,
           'originalValuation': row['valuation'],
           'proposalIds': ids, 'noChange': not ids,
           'modelBridge': PREFIX + '/model-window-status.json'}
    save(f'evidence-{code}.json', obj)

# 全20家估值方法／補件列管；此檔是私有工作表，不是更新過的估值模型。
windows = []
for row in base['directions']:
    code = row['representative']['code']; value = row['valuation']
    if code == '2883':
        missing = 'PB：本公司及2882同季BVPS、股數與OCI橋接；月度自結不能替代淨值。'
    elif code == '3491':
        missing = 'none：未採估值；仍需人工追Q3及維持理由，不受epsWindowStale保護。'
    elif code == '2330':
        missing = 'normalized：新季本業／業外／稅／稀釋股數、原方法逐季橋接、Q4及2027H1敏感度。'
    elif code == '1303':
        missing = 'scenario：本業與權益法分開，Q3實績替代原持平假設所需明細；重算原窗口及敏感度。'
    elif code == '2344':
        missing = 'four-quarter：沿原fully-diluted分支、正確滾動四季與股數，不能採基本EPS混窗。'
    elif code == '3037':
        missing = 'core-same-window：保留核心／非核心剔除及同窗橋接；需Q3原件。'
    elif code in ['2404','2327','6446','3029','6782']:
        missing = 'scenario：沿原情境方法重新橋接四季、股數／EPS單位及敏感度；不把單季年化。'
    else:
        missing = 'four-quarter：Q3新原件、正確滾動四季、原模型／倍數來源、股數口徑及敏感度。'
    windows.append(dict(companyCode=code, directionId=row['id'], method=value['method'],
        window=value.get('eps',{}).get('window'), periodEnd=value.get('eps',value.get('bvps',{})).get('periodEnd'),
        periodEndLabel=label(value.get('eps',value.get('bvps',{})).get('periodEnd')) if value['method']!='none' else None,
        originalValue=value.get('eps',value.get('bvps',{})).get('value'), modelUpdated=False,
        candidateComparable=False if code in ['1303','2330'] else value['comparable'],
        missing=missing))
save('model-window-status.json', {'schema':'private-earnings-window-status/1',
    'candidateSha256':summary['candidateSha256'], 'status':'NOT_A_NEW_EPS_MODEL',
    'note':'18個EPS、1個PB、1個none，數字與periodEnd均未刷新；本批沒有可宣稱完成的新EPS窗口。',
    'directions':windows})

screening = {
 '3231':'新增保證／不動產及機器設備；未據此推成Q3季報、當期成品缺口或新獲利。',
 '2345':'子公司租賃／預算與園區追加預算；沒有新增獲利拆分，不補分。',
 '3017':'員工調查及澄清屬治理風險，不能代填財報或四因子；本批不擴張評分規則。',
 '2344':'機器設備公告不是量產／獲利驗收；不據此更新財報窗口。',
 '6213':'子公司內部股利分配非新增合併獲利，不當成Q3季報。',
 '6442':'官方目前公司全名為光紅建聖；c代表股名稱光聖原樣保留，名稱／代表股另循owner範圍。',
 '3661':'本輪新上架項目標示第2季，不把上架日當第3季。',
 '6781':'本輪新上架項目為前年度報告；不補推Q3日期。',
 '1560':'本輪新上架項目標示第2季；不補推Q3日期。',
 '3037':'廠務工程、建廠及工安說明均非Q3季報；不將建廠採購直接給催化profitLink。',
 '1519':'官方事件索引未取得本季原件；查無命中不是公司未公告的證明。',
 '2404':'官方事件索引及IR查核未取得本季原件；不推估日期。',
 '2327':'新月營收及澄清非完整Q3季報；上架第2季財報仍為舊期。另核股數／EPS單位。',
 '3029':'官方事件索引未取得本季新原件；不以月營收替代獲利。',
 '3491':'上櫃公司：TWSE單一上市公司入口回error，並非未公告；公司Financials／Shareholder頁未提供可驗本季日期。',
}
timetable = []
for row in base['directions']:
    code = row['representative']['code']
    rec = next(r for r in receipts if r.get('file') == 'raw/' + code + '-events.json')
    j = json.loads((HERE / rec['file']).read_text())
    q3 = []
    for group in ['news','fina','conference']:
        for event in j.get(group,[]):
            if event['date'].startswith('115/10'):
                y,m,d = map(int,event['date'].split('/'))
                q3.append({**event, 'dateLabel':datetime.date(y+1911,m,d).strftime('%Y-%m-%d(%a)'), 'type':group})
    row_info = dict(companyCode=code,companyName=row['representative']['name'],directionId=row['id'],
        checkedAt=rec['capturedAt'],sourceUrl=rec['url'],rawPath=PREFIX+'/'+rec['file'],rawSha256=rec['sha256'],
        officialQ3ReviewedFiling='未知', officialQ3Release='未知', included=code in details,
        status='待核閱' if code in details else '未取得Q3原件／公告日未知',
        note=details[code]['proposedDecision'] if code in details else screening[code],
        octoberOfficialIndexRows=q3)
    if code=='1303': row_info['officialQ3Release']='2026-10-12(Mon)13:30:56，自結；非核閱'
    if code=='2330': row_info['officialQ3Release']='2026-10-15(Thu)實際發布；14:00法說；完整核閱季報申報日未知'
    if code=='2883': row_info['officialQ3Release']='2026-10-14(Wed)18:10:39，9月及前9月累計自結；非完整季報'
    if code=='6446': row_info['otherEvent']='2026-10-13(Tue)中國ET核准、2026-10-15(Thu)收證公告；非Q3季報'
    if code=='6782': row_info['otherEvent']='2026-10-16(Fri)12:35:34展望澄清；非Q3季報'
    if code=='3491':
        row_info['alternateOfficialSources']=[raw_ref('3491-finance.html','official-entry','未取到本季日期；入口不是原件'),raw_ref('3491-shareholder.html','official-entry','未取到本季日期；入口不是原件')]
    timetable.append(row_info)
save('timetable-20.json',{'checkedOn':'2026-10-19(Mon)','boundary':'latest10事件索引＋本輪官方IR查核；非完整MOPS歷史掃描。未知不等於公司未公告。','companies':timetable})

all_dates = set()
def dates(item):
    if isinstance(item,dict):
        for value in item.values():dates(value)
    elif isinstance(item,list):
        for value in item:dates(value)
    elif isinstance(item,str):
        import re
        for s in re.findall(r'(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)',item):
            all_dates.add(s)
dates(base);dates(json.loads((HERE/'candidate.json').read_text()))
save('date-labels.json',{s:label(s) for s in sorted(all_dates)})
print('indexes=5 timetable=20 model-windows=20; all human table dates use datetime weekday labels')
