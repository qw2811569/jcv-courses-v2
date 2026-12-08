from pathlib import Path
import json, hashlib, datetime, zoneinfo, shutil
W=Path(__file__).resolve().parent
BASE=Path('/home/chenkuichen/.local/share/jcv-imap-r030-20261028/continue1')
load=lambda p:json.loads(p.read_bytes())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
label=lambda d:datetime.date.fromisoformat(d).strftime('%Y-%m-%d(%a)')
def props(r):
 assert r['rc']==0
 return dict(line.split('=',1)for line in r['stdout'].splitlines()if '='in line)
def iso(s):return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).astimezone(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S.%f %z')
x=load(W/'native-final.json');b=load(BASE/'safe-final.json');before=load(W/'native-before.json')
s=x['status'];r=x['release'];latest=x['attemptLatest'];sv=props(x['service']);wd=props(x['watchdog'])
assert x['manifestSha256']=='538203ef9f2bffa99834bb029005704a1dde2d7fb5248f6738980bb4e13b40aa'
assert x['sourceCommit']=='6d09874ca91a5fb326236d14dd1997f5e2ae9dfe'
assert x['manifestEntryCount']==1364 and not x['manifestMismatches']
assert x['files']==b['files']==before['files'] and x['stateLockNamesTypes']==b['stateLockNamesTypes']==before['stateLockNamesTypes']
assert x['counter']==b['counter']==before['counter'] and x['counter']['limit']==40
assert x['p2']==b['p2']==before['p2'] and x['p2Health']['stdout']=='200'
assert sv['TimeoutStartUSec']=='30min'and sv['MainPID']=='0'
assert latest['dateLabel']=='2026-10-28(Wed)'and latest['scope']=='full'and not latest['historicalReplay']
assert latest['status']=='STOP' and latest['reasonCode']=='G-DATA-03'and latest['finmind']['actualCalls']==0
a=x['attempts'];assert a['start']['data']['scheduled']is True
assert latest['attemptId']==a['start']['data']['attemptId']==a['finish']['data']['attemptId']
assert a['start']['data']['startedAt'].startswith('2026-10-28T10:30:')and a['finish']['data']['finishedAt'].startswith('2026-10-28T10:30:')
assert sv['InvocationID']=='6d237183bd474c75b7d6d2701ae68523'and sv['ExecMainStatus']=='2'and sv['TriggeredBy']=='jcv-imap.timer'
assert 'LastTriggerUSec=Wed 2026-10-28 10:30:00 UTC'in x['timers']['stdout']
assert r['releaseId']=='20261028-1237-a7d126c3'and r['scope']=='full'and r['marketTradeDate']==r['fullMarketTradeDate']=='2026-10-27'
assert r==load(W/'reader-release.json') and s['activeReleaseId']==r['releaseId']and s['status']=='stopped'
assert all(row['matches']for row in x['publicFiles'].values())
p=W/'reader-packet.json';assert p.stat().st_size==x['readerNativePacket']['bytes']and sha(p)==x['readerNativePacket']['sha256']==load(W/'reader-latest.json')['packetSha256']
assert wd['Result']=='success'and wd['ExecMainStatus']=='0'and wd['MainPID']=='0'
assert '2026-10-28 10:35:'in wd['ExecMainStartTimestamp']
entries=x['journal']['jcv-imap-watchdog.service']['entries']
assert entries and not any('BUSY'in e.get('message','')for e in entries)
closed=load(W/'access-closed.json');assert closed['metadataOriginalExactRestored']and closed['newSshRejected']and closed['localKeyPairDeleted']
for phase,row in a.items():
 p=W/('attempt-'+phase+'.json');p.write_text(row['raw']);assert p.stat().st_size==row['bytes']and sha(p)==row['sha256']
(W/'status-original.json').write_text(x['statusRaw'])
expected='f87b42c5114e9f991b6bd64d077c82c902f4d10591987f8d1bb6885de37d9672'
assert x['acceptedTarSha256']==expected==x['program'].rsplit('/',1)[1]
assert s==load(W/'reader-status.json') and x['release']==before['release']
assert x['attempts']==before['attempts'] and x['statusRaw']==before['statusRaw']
assert x['dropins']==before['dropins'] and all(row['matches'] for row in x['publicFiles'].values())
assert all(j['rc']==0 for j in x['journal'].values())
assert x['timers']['stdout'].count('ActiveState=active')==2 and x['timers']['stdout'].count('UnitFileState=enabled')==2
assert all(row['code']!='8908' or row['market']=='TWSE' for row in x['historicalReleaseEvidence']['stocks'])
assert all(row['code']!='2249' or row['market']=='TPEx' for row in x['historicalReleaseEvidence']['stocks'])
summary={
 'schema':'p4-imap-r030-full-readonly/v1','status':'FULL_STOP_G_DATA_03_NO_NEW_RELEASE','at':x['at'],
 'targetDateLabel':'2026-10-28(Wed)','tarSha256':expected,'sourceCommit':x['sourceCommit'],'manifestSha256':x['manifestSha256'],
 'manifestEntriesVerified':1364,'programDrift':False,
 'naturalRun':{'attemptId':latest['attemptId'],'invocationId':sv['InvocationID'],'scheduled':True,'historicalReplay':False,'scope':'full','dateLabel':latest['dateLabel'],'startedAt':iso(a['start']['data']['startedAt']),'finishedAt':iso(a['finish']['data']['finishedAt']),'status':'STOP','reasonCode':'G-DATA-03','systemdResult':sv['Result'],'exitCode':2,'writerActive':False,'timerLastTrigger':'2026-10-28(Wed) 18:30:00 +0800'},
 'reader':{'releaseId':r['releaseId'],'scope':r['scope'],'marketTradeDateLabel':label(r['marketTradeDate']),'fullMarketTradeDateLabel':label(r['fullMarketTradeDate']),'packetBytes':p.stat().st_size,'packetSha256':sha(p),'publicFilesVerified':len(x['publicFiles']),'status':s['status'],'reasonCode':s['reasonCode'],'lastAttemptAt':iso(s['lastAttemptAt']),'lastSuccessAt':iso(s['lastSuccessAt']),'nextExpectedAt':iso(s['nextExpectedAt']),'consecutiveFailures':s['consecutiveFailures'],'newFullRelease':False,'earlyConfirmedIsHistorical':True},
 'finmind':{'actualCalls':0,'cacheHits':latest['finmind']['cacheHits'],'quota':latest['finmind']['quota'],'operatorApiCalls':0,'operatorUserInfoCalls':0,'persistedCounter':x['counter'],'counterUnchangedFromDeployment':True,'quotaAvailabilityRechecked':False},
 'targetFullGatesAccepted':False,'targetMarketMigrationAccepted':False,'historicalReleaseEvidence':x['historicalReleaseEvidence'],
 'preserved':{'protectedFiles':len(x['files']),'flockInodes':{row['name']:row['inode']for row in x['stateLockNamesTypes']},'timeout':'30min','dailyLimit':40,'p2Health':'200','p2PidRestartsUnitUnchanged':True,'failedAttemptAndStatusRetained':True,'timersEnabledActive':True,'todayAttemptFilesInventoried':len(x['attemptInventoryToday'])},
 'watchdog':{'result':wd['Result'],'exitCode':0,'invocationId':wd['InvocationID'],'observedAt':next(e['at']for e in entries if e.get('invocationId')==wd['InvocationID']),'noBusy':True,'afterTargetFull':True},
 'temporaryEntryTtlMinutes':45,'accessClosed':closed,'monitorStatus':'NOT_INSTALLED_STOP_REMAINS','telegramSent':0,'deployment':0,'rebuild':0,'rollback':0,'timerChanges':0,'stagingOperations':0,'developmentBrowser':0,'merge':False,'sharedContextRefresh':False,
 'acceptanceBoundary':'Natural full STOP receipt and native integrity verified. No target-day full publication, full migration or free-gate completion. G-DATA-03 root cause unproven. No new market-data double-source, ten-day stability or notification acceptance.'}
# p was used by the attempt export loop; bind the reader packet explicitly.
packet=W/'reader-packet.json'
summary['reader']['packetBytes']=packet.stat().st_size
summary['reader']['packetSha256']=sha(packet)
(W/'summary-final.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
report=f'''# IMAP-R030 v3.5 full 唯讀把關

**2026-10-28(Wed)18:30 自然 full 未通過：G-DATA-03，未發布新 full。** 目標資料日 **2026-10-28(Wed)** 未完成；reader 仍保留中午手動 full `20261028-1237-a7d126c3`，marketTradeDate／fullMarketTradeDate 均為 **2026-10-27(Tue)**。本輪只保存負收據，未部署、重建、修復、回滾或更動 timer。

本輪沿本人部署成功後18:50唯讀把關授權執行。開工 shared-context revision107／state SHA3f6e7579e472592fb326880bca5e1d0f81016cf24097a2fd27c36bdaef520224 check PASS；physical cwd `/home/chenkuichen/app/jcv-courses`、repo qw2811569/jcv-courses、host jcv-code-dev／instance8145180930410995598／project serious-courage-498515-g0。Joyce正常，gcloud全部指定account=joyce.lee@cctech-support.com與project=jcv-dev-joyce-20260605；live Compute與native metadata雙核正式jcv-dev／instance6713727124463636319／IP34.80.207.76。未操作staging，未使用開發browser。

## 本輪自然 run 與負收據

timer LastTrigger=2026-10-28(Wed)18:30:00 +0800，service TriggeredBy=jcv-imap.timer，InvocationID `{sv['InvocationID']}`。attempt `{latest['attemptId']}` 的start原件scheduled=true、historicalReplay=false；finish report scope=full、dateLabel=2026-10-28(Wed)。實際開始 **{summary['naturalRun']['startedAt']}**，結束 **{summary['naturalRun']['finishedAt']}**，STOP/G-DATA-03；systemd Result=exit-code／ExecMainStatus=2／MainPID0／ActiveState=failed。journal以同invocation連上attempt與STOP結果，明確排除中午manual full。writer已自然結束，無需等待35分鐘；未kill、清status或刪鎖。start/finish及status逐bytes/SHA匯出，今日12個attempt檔案另存名稱、bytes與SHA清單，舊失敗原件留在正式機。

G-DATA-03只證明此gate拒絕，現有bounded原件沒有具體資料缺項／根因，不推論程式缺陷、額度不足或指名8908／2249造成失敗。下午early的G-DATA-05屬另一次負收據，歷史完整保留。

## Reader、日期與市場驗收界線

既有forced reader使用原key及pinned HostKeyAlias compute.6713727124463636319，讀latest/status/release/packet。status=stopped、scope=full、reasonCode=G-DATA-03、consecutiveFailures={s['consecutiveFailures']}；lastAttemptAt={summary['reader']['lastAttemptAt']}、lastSuccessAt={summary['reader']['lastSuccessAt']}、nextExpectedAt={summary['reader']['nextExpectedAt']}。下一個publisher自然排程為2026-10-28(Wed)20:00:00 +0800；status的19:30 deadline屬不同欄位，兩者原樣保留，未調整。

reader release仍是中午舊full；packet **{packet.stat().st_size:,} bytes**／SHA **{sha(packet)}**，與latest及native逐bytes/SHA相符；公開release清單{len(x['publicFiles'])}檔全部bytes/SHA相符。reader/status與native同版一致。`earlyConfirmed=true`與earlyComparison沿2026-10-27(Tue)舊early及中午full，不證今日early或full成功。

唯讀重核舊full inputs／公開stocks：8908=TWSE且5/20/60 ownBenchmark均TWSE；2249=TPEx且ownBenchmark均TPEx；兩者資料均2026-10-27(Tue)，該run的2249 price-exception events為空。這些是舊release證據，不能宣稱本輪2026-10-28(Wed)full migration、2249例外證據鏈或免費gate全通；本輪沒有新成功manifest與發布產物。舊manifest gate清單另標historicalReleaseEvidence，未拿舊gate通過替代本輪拒絕。

## 正式保全與用量

current及accepted tar重算均為exact `{expected}`；manifest `{x['manifestSha256']}`、source `{x['sourceCommit']}`，1364 entries逐檔bytes/SHA全符，無drift。與部署safe-final及本輪before比較，{len(x['files'])}個protected files、flock inode、P2 MainPID683／NRestarts0／active均相同；本輪drop-in bytes/SHA保持。有效TimeoutStartUSec=30min，兩timer enabled/active。flock為finmind-budget.flock5537、publish.flock52626、run.lock47637，只stat、不取得exclusive lock或清鎖。

本輪自然full FinMind actualCalls=0／cacheHits=0／quota=null、cacheComplete=false、endpoints=null；persisted counter仍2026-10-27(Tue)11/40，與部署收尾相同，不改日期、不歸零。操作者FinMind API及user_info均0；不額外查帳號餘額，不由零呼叫宣稱今日免費gate全部通過或行情已雙證。

2026-10-28(Wed)18:35自然watchdog InvocationID `{wd['InvocationID']}`，Result=success／exit0／MainPID0；18:29後匯出的bounded journal無BUSY，P2 health200。watchdog成功只證巡查完成，不把publisher STOP改成成功。

## 收窗與下一步

短效入口採本task全新唯一marker、新keypair、TTL45min，僅執行唯讀匯出。**{closed['at']}** project metadata逐item SHA exact還原、project/instance marker absent、新SSH Permission denied(publickey)、本機keypair刪除；未重用已刪bootstrap，未讀/etc/*.env、改helper/unit/IAM policy/reader。收尾shared-context check仍PASS，未refresh冒稱新部署。

monitor依部署summary維持NOT_INSTALLED_STOP_REMAINS，cap20對publisher40及獨立package/UID/group/ACL/socket/state/rollback兩STOP仍在，Telegram0。本輪deployment/rebuild/rollback/timer changes/merge/staging/browser均0；保留failed attempts/status，不做修復。這次完成18:30 full的有限唯讀把關，目標資料日發布未通過；後續若需根因診斷或修復應另案，先以本負收據定位G-DATA-03，不在本輪重跑或等下一班。十交易日自然更新與≤1h告警驗收仍未完成。

完整本機非秘密原件：`{W}`；摘要與bounded原件見 [full evidence](evidence/2026-10-28-r030-full/summary-final.json)。PR8原報告保留部署、09:32 reauth與下午early歷史，本輪只追加。
'''
(W/'result.md').write_text(report)
(W.parent/'result.md').write_text(report)
print(json.dumps({'status':summary['status'],'result':str(W/'result.md'),'packetBytes':packet.stat().st_size},ensure_ascii=False))
