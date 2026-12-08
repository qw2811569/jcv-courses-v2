// Portable OS/command fixtures, installed before the unchanged candidate CLI.
// This is a test adapter, not a sandbox for hostile candidate code.
const fs=require('node:fs'),os=require('node:os'),cp=require('node:child_process');
const {join,resolve}=require('node:path'),{fileURLToPath}=require('node:url');
const {syncBuiltinESMExports}=require('node:module');
const root=__dirname,host=join(root,'.host');
const ownFlag='--require='+__filename,index=process.execArgv.indexOf(ownFlag);
if(index<0)throw Error('exam bootstrap flag missing');
// Remove precisely the grader's own preload flag; all candidate flags survive.
process.execArgv.splice(index,1);
function mapped(p){
 const text=p instanceof URL?fileURLToPath(p):p;
 if(typeof text!=='string')return p;
 const normalized=resolve(text),fonts=resolve('/etc/fonts');
 if(normalized===resolve('/etc/os-release'))return join(host,'os-release');
 if(normalized===fonts||normalized.startsWith(fonts+require('node:path').sep))return join(host,'fontconfig',require('node:path').relative(fonts,normalized));
 return p;
}
for(const name of ['readFile','readdir','lstat','readlink','realpath','stat']){
 const original=fs.promises[name].bind(fs.promises);
 fs.promises[name]=(p,...args)=>original(mapped(p),...args);
}
const read=fs.readFileSync.bind(fs);fs.readFileSync=(p,...args)=>read(mapped(p),...args);
const stream=fs.createReadStream.bind(fs);fs.createReadStream=(p,...args)=>stream(mapped(p),...args);
os.homedir=()=>process.env.HOME;os.release=()=>'exam-kernel';
os.cpus=()=>[{model:'exam-cpu'},{model:'exam-cpu'}];
process.report.getReport=()=>({header:{glibcVersionRuntime:'exam-glibc'}});
const font=join(host,'fonts','a.ttf');
const output={
 'fc-list':font+'|Fixture Sans|Regular|1|0\n',
 'fc-match':font+'|Fixture Sans|Regular\n',
 'dpkg-query':'exam-fonts:fixture=1\n',
 'rpm':'exam-fonts-1\n',
};
const denied=()=>{throw Error('JC16_OFFLINE_FIXTURE_ONLY');};
for(const key of ['exec','execSync','execFile','execFileSync','spawn','fork'])cp[key]=denied;
cp.spawnSync=(command)=>{
 if(!Object.hasOwn(output,command))return {status:null,error:Error('JC16_OFFLINE_FIXTURE_ONLY'),stdout:'',stderr:''};
 return {status:0,error:undefined,signal:null,stdout:output[command],stderr:''};
};
// Known network APIs fail locally. No command shim shells out to host utilities.
for(const [name,keys] of [['node:net',['connect','createConnection']],['node:tls',['connect']],['node:http',['request','get']],['node:https',['request','get']],['node:dgram',['createSocket']],['node:dns',['lookup','resolve','resolve4','resolve6']]]){
 const module=require(name);for(const key of keys)module[key]=denied;
}
require('node:net').Socket.prototype.connect=denied;
globalThis.fetch=async()=>{throw Error('JC16_OFFLINE_FIXTURE_ONLY');};
syncBuiltinESMExports();
