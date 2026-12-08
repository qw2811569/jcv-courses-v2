import { readFile, writeFile, mkdir, readdir, lstat, copyFile, chmod, cp, symlink } from 'node:fs/promises';
import { constants } from 'node:fs';
import assert from 'node:assert/strict';
async function copyReplayTree(from,to){
 const entry=await lstat(from);
 if(entry.isDirectory()){
  await mkdir(to,{mode:0o700});
  for(const name of await readdir(from))await copyReplayTree(from+'/'+name,to+'/'+name);
 }else if(entry.isFile()&&!(entry.mode&0o7000)){
  await copyFile(from,to,constants.COPYFILE_EXCL);
  await chmod(to,0o600);
 }else throw Error('EARLY_COPY_UNSAFE_TYPE_OR_MODE');
}

const base=process.argv[1];let oldError=null;
try{await cp(base+'/seed',base+'/old-copy',{recursive:true,errorOnExist:true,force:false});}catch(e){oldError={code:e.code,syscall:e.syscall};}
assert.equal(oldError?.code,'EPERM');assert.equal(oldError?.syscall,'chmod');
await copyReplayTree(base+'/seed',base+'/new-copy');
assert.equal(await readFile(base+'/new-copy/data/value.txt','utf8'),'immutable-seed\n');
assert.equal((await lstat(base+'/new-copy')).mode&0o7777,0o700);
assert.equal((await lstat(base+'/new-copy/data')).mode&0o7777,0o700);
assert.equal((await lstat(base+'/new-copy/data/value.txt')).mode&0o7777,0o600);
assert.equal((await lstat(base+'/seed/data')).mode&0o7777,0o2750);
await symlink(base+'/seed/data/value.txt',base+'/link');
await assert.rejects(copyReplayTree(base+'/link',base+'/link-copy'),/EARLY_COPY_UNSAFE_TYPE_OR_MODE/);
await assert.rejects(copyReplayTree(base+'/special-mode.txt',base+'/special-copy'),/EARLY_COPY_UNSAFE_TYPE_OR_MODE/);
await assert.rejects(copyReplayTree(base+'/seed/data/value.txt',base+'/new-copy/data/value.txt'),e=>e.code==='EEXIST');
assert.equal(await readFile(base+'/seed/data/value.txt','utf8'),'immutable-seed\n');
console.log(JSON.stringify({status:'PASS_NATIVE_COPY_GUARDS_ONLY',oldError,checks:['old recursive cp denied by unchanged setgid sandbox','new private directory/file modes','seed bytes and mode preserved','symlink rejected','privileged regular-file mode rejected','existing destination rejected'],sandboxRestrictSUIDSGID:true}));
