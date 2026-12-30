'use strict';
const by=id=>document.getElementById(id);
const text=(id,s)=>by(id).textContent=s;
const line=(tag,value,cls='')=>{const e=document.createElement(tag);e.textContent=value;e.className=cls;return e};
const decode=x=>Uint8Array.from(atob(x.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function openPacket(k,b) {
 const data=decode(b);
 if(data.length<29||data.length>65536)throw Error('format');
 const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:new TextEncoder().encode('aether-view/v1')},k,data.slice(12));
 return JSON.parse(new TextDecoder().decode(clear));
}
let latest=null, key, busy=false, error='';
function paint(){
 const d=latest;
 const mins=d?Math.floor((Date.now()-d.sent)/60000):0;
 const stale=mins>=15||mins< -2;
 by('msg').hidden=!error;text('msg',error);
 if(!d)return;
 text('signal',stale?'Last known state':d.online?'Desktop report':'Desktop closed');
 by('signal').className='mono'+(stale||!d.online?' warn':'');
 text('title',stale?'Update overdue':!d.online?'Aether offline':d.count===0?'No worker confirmed':d.count===1?'1 active worker':d.count+' active workers');
 const time=new Date(d.sent).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 text('at','Checked '+time+(mins>=0?' · '+(mins?mins+'m ago':'just now'):''));
 const cards=by('cards');cards.replaceChildren();
 for(const r of d.rows){
  const el=document.createElement('article'),row=line('div','','row');
  row.append(line('h2',r.job),line('span',(stale?'Was: ':'')+r.status,'flag '+(stale?'dim':r.status==='Working'?'run':r.status==='Finished'?'dim':'')));
  el.append(row);if(r.what)el.append(line('p',r.what));
  el.append(line('small',[r.mode,r.model,r.pass?'Pass '+r.pass:null].filter(Boolean).join('  ·  '),'detail'));
  if(r.since)el.append(line('small','Started '+r.since));
  cards.append(el);
 }
}
async function update(){
 if(!key||busy)return;
 busy=true;by('refresh').disabled=true;
 let received=false;
 try{
  const url='https://raw.githubusercontent.com/Genostyx/aether-view/feed/pulse.txt?t='+Math.floor(Date.now()/30000);
  const res=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error('network');
  let b=(await res.text()).trim();received=true;
  const d=await openPacket(key,b);
  if(!Number.isSafeInteger(d.sent)||!Array.isArray(d.rows))throw Error('data');
  if(!latest||d.sent>=latest.sent)latest=d;error='';
 }catch{
  error=received?'Could not unlock this update. Use the complete bookmark.':'No connection to the feed. Retrying automatically.';
  if(!latest){text('title',received?'Locked':'Feed unavailable');text('at','No status loaded');}
 }finally{busy=false;by('refresh').disabled=false;paint()}
}
async function main(){
 const raw=location.hash.slice(1);
 if(!/^[A-Za-z0-9_-]{43}$/.test(raw)){
  text('title','Private view');text('at','Open the full bookmark from your private chat.');return;
 }
 try{key=await crypto.subtle.importKey('raw',decode(raw),'AES-GCM',false,['decrypt'])}
 catch{text('title','Cannot unlock');text('at','Open your original link in a current browser.');return}
 by('refresh').hidden=false;by('refresh').onclick=update;
 text('foot','Auto-refresh · 60s');
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
 setInterval(()=>{if(!document.hidden)update()},60000);
 setInterval(()=>{if(!document.hidden&&latest)paint()},15000);
 await update();
}
main();