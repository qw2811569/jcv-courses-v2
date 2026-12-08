#!/usr/bin/python3 -I
"""Immutable, staging-only synthetic fixture installation; never alters current."""
import hashlib,json,os,re,socket,sys,tarfile,tempfile,urllib.request
from pathlib import Path,PurePosixPath

def require(ok,reason):
    if not ok: raise RuntimeError(reason)

def verify_existing_fixture(target,artifact):
    expected=set(artifact);directories=set()
    for name in expected:
        directories.update(str(p) for p in PurePosixPath(name).parents if str(p)!='.')
    actual=set();actual_directories=set()
    require(target.is_dir() and not target.is_symlink(),'IMMUTABLE_FIXTURE_TYPE')
    for path in target.rglob('*'):
        require(not path.is_symlink(),'IMMUTABLE_FIXTURE_TYPE')
        relative=str(path.relative_to(target))
        if path.is_file():actual.add(relative)
        elif path.is_dir():actual_directories.add(relative)
        else:raise RuntimeError('IMMUTABLE_FIXTURE_TYPE')
    require(actual==expected and actual_directories==directories,'IMMUTABLE_FIXTURE_INVENTORY')
    for name,data in artifact.items():require((target/name).read_bytes()==data,'IMMUTABLE_FIXTURE_COLLISION')

def install(path,expected):
    require(socket.gethostname().split('.')[0]=='jcv-staging' and os.geteuid()==0,'STAGING_ONLY')
    for key,value in [('instance/name','jcv-staging'),('project/project-id','jcv-code-dev-20261005')]:
        request=urllib.request.Request('http://metadata.google.internal/computeMetadata/v1/'+key,headers={'Metadata-Flavor':'Google'})
        require(urllib.request.urlopen(request,timeout=5).read().decode()==value,'METADATA_MISMATCH')
    source=Path(path);require(re.fullmatch('[a-f0-9]{64}',expected) and source.stat().st_size<150_000_000,'INVALID_BUNDLE')
    require(hashlib.sha256(source.read_bytes()).hexdigest()==expected,'FIXTURE_TAR_SHA_MISMATCH')
    with tarfile.open(source) as archive:
        members=archive.getmembers();require(len(members)<200,'TOO_MANY_FILES')
        names=set()
        for m in members:
            p=PurePosixPath(m.name);require(not p.is_absolute() and '..' not in p.parts and str(p)==m.name and m.isfile() and m.name not in names,'UNSAFE_MEMBER');names.add(m.name)
        manifest=json.load(archive.extractfile('fixtures-manifest.json'));require(manifest['schema']=='imap.staging-fixtures/v1','MANIFEST_SCHEMA')
        candidate=manifest['candidateBundleSha256'];require(re.fullmatch('[a-f0-9]{64}',candidate) and os.readlink('/opt/jcv-imap-staging/current')=='releases/'+candidate,'CANDIDATE_MISMATCH')
        program=Path('/opt/jcv-imap-staging/current').resolve();bundle_manifest=json.loads((program/'bundle-manifest.json').read_text());require(manifest['sourceCommit']==bundle_manifest['sourceCommit'],'SOURCE_COMMIT_MISMATCH')
        expected_sources={r['path']:r['sha256'] for r in bundle_manifest['files'] if r['path'].startswith('lecture/新手投資講座/industry-map/')}
        require({r['path']:r['sha256'] for r in manifest['sourceFiles']}==expected_sources,'SOURCE_INVENTORY_MISMATCH')
        for path,digest in expected_sources.items():require(hashlib.sha256((program/path).read_bytes()).hexdigest()==digest,'CANDIDATE_SOURCE_DRIFT')
        fixtures=manifest['fixtures'];require(0<len(fixtures)<=25 and [r['name'] for r in fixtures]==manifest['fixtureNames'],'FIXTURE_NAMES')
        rows=[row for f in fixtures for row in f['files']];require(len({r['path'] for r in rows})==len(rows) and names=={r['path'] for r in rows}|{'fixtures-manifest.json'},'INVENTORY_MISMATCH')
        allowed={'index.html','packet.json','release.json','status.json','data/stocks.json','assets/fonts/InterVariable.woff2','assets/fonts/OFL.txt'}
        for f in fixtures:
            require(re.fullmatch('[a-z0-9-]+',f['name']) and {r['path'] for r in f['files']}=={f['name']+'/'+p for p in allowed},'FILE_SCOPE')
        for row in rows:
            data=archive.extractfile(row['path']).read();require(len(data)==row['bytes'] and hashlib.sha256(data).hexdigest()==row['sha256'],'FILE_HASH')
        parent=Path('/srv/jcv-imap-staging/fixtures');parent.mkdir(mode=0o750,exist_ok=True);os.chown(parent,0,33)
        target=parent/candidate
        if target.exists():
            verify_existing_fixture(target,{m.name:archive.extractfile(m).read() for m in members})
        else:
            temp=Path(tempfile.mkdtemp(prefix='.fixtures-',dir=parent))
            for m in members:
                p=temp/m.name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(archive.extractfile(m).read());os.chmod(p,0o640);os.chown(p,0,33)
            for directory,_,_ in os.walk(temp):os.chmod(directory,0o750);os.chown(directory,0,33)
            temp.rename(target)
    return {'status':'INSTALLED_TEST_FIXTURES','candidateBundleSha256':candidate,'fixtureTarSha256':expected,'fixtures':len(fixtures),'files':len(rows),'currentUnchanged':True}

if __name__=='__main__':
    import fcntl
    with Path('/opt/jcv-imap-staging/admin.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        print(json.dumps(install(sys.argv[1],sys.argv[2])))
