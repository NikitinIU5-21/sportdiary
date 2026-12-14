const PREFIX="lift-offline-queue-v1:";
const SNAP="lift-offline-session-v1";
export const scopeKey=(actor,target)=>encodeURIComponent(actor)+":"+encodeURIComponent(target||"");
export function enqueue(scope,body){const key=PREFIX+scope+":"+body.record.id;localStorage.setItem(key,JSON.stringify(body));}
export function pending(scope){return Object.keys(localStorage).filter(k=>k.startsWith(PREFIX+scope+":")).flatMap(k=>{try{return [[k,JSON.parse(localStorage.getItem(k))]];}catch{return [];}});}
export async function flush(scope,send){for(const [key,body] of pending(scope)){await send(body);localStorage.removeItem(key);}}
export function saveSnapshot(state){try{sessionStorage.setItem(SNAP,JSON.stringify({at:Date.now(),state}));}catch{}}
export function readSnapshot(){try{const s=JSON.parse(sessionStorage.getItem(SNAP));return s&&Date.now()-s.at<12*3600000?s.state:null;}catch{return null;}}
export function clearSnapshot(){try{sessionStorage.removeItem(SNAP);}catch{}}
export function mountStatus(host,scope){if(!host)return;const n=scope?pending(scope).length:0;host.textContent=(navigator.onLine?"Подключено":"Нет сети · черновики сохраняются на устройстве")+(n?" · ожидают отправки: "+n:"");}
if(typeof navigator!=="undefined"&&"serviceWorker" in navigator){
 const workers=navigator.serviceWorker;
 let checked=Date.now();
 workers.register("./sw.js",{updateViaCache:"none"}).then(reg=>{
  function check(){
   if(document.hidden||!navigator.onLine||Date.now()-checked<300000)return;
   checked=Date.now();
   reg.update().catch(()=>{checked=0;});
  }
  document.addEventListener("visibilitychange",check);
  window.addEventListener("online",check);
 }).catch(()=>{});
}

// Local diagnosis only: no user identity, telemetry, redirects or storage changes.
export function pwaLaunchInfo({host,standalone=false,displayStandalone=false,displayFullscreen=false,ios=false,controlled=false}){
 const canonical=host==="mysportdiary.ru";
 const installed=!!(standalone||displayStandalone||displayFullscreen);
 return {canonical,installed,ios:!!ios,controlled:!!controlled,mode:installed?"Веб-приложение": "Браузер или встроенное окно"};
}
export function currentPwaLaunch(){
 return pwaLaunchInfo({host:location.hostname,standalone:navigator.standalone===true,displayStandalone:matchMedia("(display-mode: standalone)").matches,displayFullscreen:matchMedia("(display-mode: fullscreen)").matches,ios:/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1),controlled:!!navigator.serviceWorker?.controller});
}
