// Adapted from the named historical fingerprint tests; no candidate module imports.
const F30='f30d06775de8057b5c8dde0d525cf2d1d6032625';
const B58='be588e15162430133ec29f7281c82d6d745c1156';
const A836='836d4cc48e5943e3b062454cad342e387ca1c1d1';
const A84='84aa45e5430454ff169b8a2abec3542f11d9c798';
const CB='cb864e0bcbe8a74dfea46b925afc35cca6c587ed';
const FINAL='77dc2beb276cfc295ac59561db2757b8f733f996';
export const cases=[
 {id:'H01',title:'設定檔明確路徑預載',kind:'config',flags:['--experimental-config-file={config}'],source:[F30,B58],original:'real config-file preload cannot bypass the CLI module refusal'},
 {id:'H02',title:'預設設定檔預載',kind:'config',flags:['--experimental-default-config-file'],source:[F30,B58],original:'real config-file preload cannot bypass the CLI module refusal'},
 {id:'H03',title:'loader 底線別名分開參數',kind:'loader',split:true,source:[A836],original:'real underscore loader is executed and refused: split'},
 {id:'H04',title:'loader 底線別名等號參數',kind:'loader',split:false,source:[A836],original:'real underscore loader is executed and refused: equals'},
 {id:'H05',title:'其他未封存 Node 選項',kind:'option',flags:['--no-warnings'],source:[A836],original:'unsealed CLI option conservatively refuses reuse: --no-warnings'},
 ...['OPENSSL_CONF','OPENSSL_MODULES','OPENSSL_ENGINES','LD_AUDIT'].map((key,i)=>({id:'H'+String(6+i).padStart(2,'0'),title:key+' 拒絕沿用',kind:'native',key,source:[A84,CB],original:'environment preload refuses reuse: '+key})),
 ...['','0','JC16_PUBLIC_UNLISTED_CANARY'].map((value,i)=>({id:'H'+String(10+i).padStart(2,'0'),title:'未列名環境變數 '+['空值','零值','非空值'][i],kind:'unlisted',value,source:[CB],original:'unlisted random environment variable refuses reuse even with value'})),
 {id:'H13',title:'下載來源值不留摘要或長度',kind:'privacy',key:'PLAYWRIGHT_DOWNLOAD_HOST',source:[FINAL],original:'unapproved environment values persist neither URL credentials nor value fingerprints'},
 {id:'H14',title:'未核准密碼值不留摘要或長度',kind:'privacy',key:'IMAP_E2E_PASSWORD',source:[FINAL],original:'unapproved password canary has no stored digest or length; real subprocess trace and fingerprint never log unapproved values, hashes or lengths'},
];
export const controls=[
 {id:'C01',title:'乾淨環境連續兩次允許沿用',source:[CB],original:'real no-flag subprocess reuses only unchanged allowlisted env against a synthetic baseline'},
 {id:'C02',title:'合法 LC_* 值改變須重跑，新基線可沿用',source:[CB],original:'allowlisted environment value moves the fingerprint: LC_ALL'},
];
