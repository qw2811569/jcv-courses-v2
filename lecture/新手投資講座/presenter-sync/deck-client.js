const base='/invest-class/presenter-sync';
const valid=/^[A-Za-z0-9_-]{43}$/;
function random(){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');}
function timedFetch(url,options={}){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),3000);
  return fetch(url,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer));
}
const params=new URLSearchParams(location.hash.slice(1));
let stored=null;
try{stored=JSON.parse(sessionStorage.getItem('presenter-room')||'null');}catch{}
let room=params.get('room'),key=params.get('key');
let invite=params.get('invite')||sessionStorage.getItem('presenter-invite');
if(!valid.test(room??'')||!valid.test(key??'')){
  if(!params.has('invite')&&stored&&valid.test(stored.room)&&valid.test(stored.key)){room=stored.room;key=stored.key;}
  else{room=random();key=random();}
}
sessionStorage.setItem('presenter-room',JSON.stringify({room,key}));
if(invite)sessionStorage.setItem('presenter-invite',invite);
history.replaceState(null,'',location.pathname+location.search);
const headers={'Content-Type':'application/json','X-Presenter-Room':room,'X-Presenter-Key':key};
if(invite)headers['X-Presenter-Invite']=invite;
let desired=1,sent=0,sending=false,initializing=true,touched=false,heartbeatDue=false,retryTimer=0;
let syncStatus='連線中';
function setStatus(message){syncStatus=message;document.documentElement.dataset.presenterSync=message;}
async function flush(){
  if(sending||initializing)return;
  sending=true;
  try{
    while(sent!==desired||heartbeatDue){
      const slide=desired;
      if(sent===slide&&heartbeatDue){
        const check=await timedFetch(base+'/api/state',{headers,cache:'no-store'});
        if(desired!==slide){heartbeatDue=false;continue;}
        if(check.ok){
          const state=await check.json();
          if(desired===slide&&state.slide!==slide){
            heartbeatDue=false;
            setStatus('另一個簡報分頁已換頁 · 第 '+state.slide+' 頁');
            break;
          }
        }else if(check.status!==403||!invite)throw Error('HTTP '+check.status);
      }
      heartbeatDue=false;
      const res=await timedFetch(base+'/api/state',{method:'PUT',headers,cache:'no-store',body:JSON.stringify({slide})});
      if(!res.ok)throw Error('HTTP '+res.status);
      sent=slide;setStatus('已同步 · 第 '+slide+' 頁');
    }
  }catch(error){
    if(error.message==='HTTP 403'&&!invite){setStatus('連結已失效，請重新開私人講者連結');}
    else if(error.message==='HTTP 429'){setStatus('同步房間已滿，請聯絡維護者');}
    else{setStatus('同步暫斷，正在重試');clearTimeout(retryTimer);retryTimer=setTimeout(flush,1800);}
  }finally{sending=false;if(sent!==desired&&syncStatus.startsWith('已同步'))queueMicrotask(flush);}
}
window.addEventListener('presenter-slide',event=>{
  desired=event.detail.slide;
  if(initializing)touched=true;
  else flush();
});
async function start(){
  try{
    const res=await timedFetch(base+'/api/state',{headers,cache:'no-store'});
    if(res.ok){
      const state=await res.json();
      sent=state.slide;
      if(!touched){desired=state.slide;window.presenterShow(state.slide-1,false);}
      setStatus('已同步 · 第 '+state.slide+' 頁');
    }
  }catch{}
  initializing=false;
  if(sent!==desired)flush();
}
start();
setInterval(()=>{heartbeatDue=true;flush();},10000);
