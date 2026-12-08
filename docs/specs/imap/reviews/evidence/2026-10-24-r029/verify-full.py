from pathlib import Path
import json,hashlib,datetime,zoneinfo,subprocess,os
B=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site');NEW='14e42f490cb19f2cfeff904708b67fa6a6462148a4d62eb7578a708705b01fb7';MAN='fd6f90992d8b24d3dbf65cf02823c2c6268cefb081ab28bf0330672e25a7854c';h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();report={'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z')}
assert (B/'current').resolve()==B/'releases'/NEW and h(B/'current/bundle-manifest.json')==MAN
ns={'__name__':'imap_o1_r029_verify'};exec((B/'bin/imap-admin').read_bytes(),ns);manifest=ns['verify_manifest'](B/'current');report['manifestEntries']=len(manifest['files'])
release=json.loads((S/'current/release.json').read_bytes());report['release']=release;rid=release['releaseId'];latest=json.loads((D/'runs/latest.json').read_bytes());report['latest']=latest
assert release['scope']=='full'and release['marketTradeDate']==release['fullMarketTradeDate']=='2026-10-22'and latest['scope']=='full'and latest['date']=='2026-10-22'and latest['releaseId']==rid
internal=json.loads((D/'manifests'/(rid+'.json')).read_bytes());assert internal['releaseId']==rid and internal['scope']=='full'and internal['marketTradeDate']=='2026-10-22';report['internalManifest']={'sha256':h(D/'manifests'/(rid+'.json')),'gates':internal['gates'],'codeClosureEntries':len(internal['codeClosure'])}
expected={r['path']:r['sha256']for r in manifest['files']};closure=internal['codeClosure'];assert closure and all(expected.get(p)==sha and h(B/'current'/p)==sha for p,sha in closure.items());report['codeClosureExact']=True
files={}
for name,row in release['files'].items():
 p=S/'current'/name;assert h(p)==row['sha256']and p.stat().st_size==row['bytes'];files[name]=row
report['publicBytesVerified']=files
stocks=json.loads((S/'current/data/stocks.json').read_bytes());assert stocks['tradeDate']=='2026-10-22';row=next(s for s in stocks['stocks']if s['code']=='8908');assert row['market']=='TWSE'and row['date']=='2026-10-22'and row['dateLabel']=='2026-10-22(Thu)'and all(w['ownBenchmark']=='TWSE'for w in row['windows'].values())
inputs=json.loads((D/'calculations'/rid/'inputs.json').read_bytes());market=inputs['market'];sourceStock=next(s for s in market['stocks']if s['code']=='8908');assert sourceStock['market']=='TWSE';transfer=[e for e in market['events']if e['kind']=='market-transfer'and e['code']=='8908'];assert len(transfer)==1 and transfer[0]['record']['fromMarket']=='TPEx'and transfer[0]['record']['toMarket']=='TWSE'
report['stock8908']={'code':'8908','market':row['market'],'dateLabel':row['dateLabel'],'benchmarkByWindow':{k:v['ownBenchmark']for k,v in row['windows'].items()},'transferDateLabel':datetime.datetime.strptime(transfer[0]['date'],'%Y-%m-%d').strftime('%Y-%m-%d(%a)'),'officialTransferUrl':transfer[0]['url'],'officialTransferRawSha256':transfer[0]['rawSha256']}
report['inputCalendarSha256']=internal['inputs']['calendarSha256'];assert inputs['calendar']['extraClosures'][0]['date']=='2026-10-23';report['dataDateLabel']='2026-10-22(Thu)'
stock2249=next(s for s in market['stocks']if s['code']=='2249');assert stock2249['market']=='TPEx'and stock2249['date']=='2026-10-22'
events=[e for e in market['events']if e['kind']=='price-exception'and e['code']=='2249'];assert len(events)==1;e=events[0]
assert e['date']=='2026-10-22'and e['url']=='https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O'
assert hashlib.sha256(e['sourceBytes'].encode()).hexdigest()==e['rawSha256']==market['source']['rawSha256']['universe-TPEx']
records=json.loads(e['sourceBytes']);records=records if isinstance(records,list)else records['data'];assert e['record']in records
assert str(e['record']['SecuritiesCompanyCode'])=='2249'and str(e['record']['DateOfListing'])=='20261022'
added=[a for a in market['universe']['added']if a['code']=='2249'];assert len(added)==1 and added[0]['kind']=='listing'and added[0]['sourceBytes']==e['sourceBytes']and added[0]['rawSha256']==e['rawSha256']and added[0]['record']==e['record']
report['stock2249']={'code':'2249','market':'TPEx','dateLabel':'2026-10-22(Thu)','eventKind':'price-exception','officialUrl':e['url'],'officialRawSha256':e['rawSha256'],'sourceBytesSha256Exact':True,'officialRecord':e['record'],'listingReceiptExact':True,'eventPreservedInNewFullInputs':True}
status=json.loads((S/'status.json').read_bytes());assert status['activeReleaseId']==rid and status['status']=='normal'and status['nextExpectedAt']=='2026-10-27T19:30:00+08:00';report['status']=status
counter=json.loads((D/'state/finmind-calls.json').read_bytes());assert counter['date']=='2026-10-24'and counter['limit']==40 and counter['calls']<=40;report['counter']=counter
attempt=latest['attemptId'];report['attempts']={phase:json.loads((D/'runs/attempts'/(attempt+'-'+phase+'.json')).read_bytes())for phase in ['start','finish']};assert report['attempts']['finish']['report']['releaseId']==rid
report['kernelFlocks']={p.name:{'inode':p.stat().st_ino,'regularFile':p.is_file(),'symlink':p.is_symlink()}for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']};assert all(r['regularFile']and not r['symlink']for r in report['kernelFlocks'].values());assert not(D/'state/publish.lock').exists()and not(D/'state/finmind-budget.lock').exists()
report['effectiveTimeout']=subprocess.check_output(['systemctl','show','jcv-imap.service','--property=TimeoutStartUSec'],text=True);assert 'TimeoutStartUSec=30min\n'in report['effectiveTimeout'];report['verification']='PASS_FULL_DATE_8908_MANIFEST_BYTES_CODE_AND_COUNTER'
print(json.dumps(report,ensure_ascii=False,indent=2))
