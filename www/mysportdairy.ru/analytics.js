// Explicitly opted-in analytics; only fixed event names cross the sandbox boundary.
export const pages=Object.freeze(['overview','plan','templates','generator','achievements','history','progress','catalog','gym','body','anatomy','settings','character','help','more']);
export const goals=Object.freeze(['login_complete','workout_start','workout_complete','template_create']);
export const counterId=115065761;
export const enabled=true;
export function createAnalytics({active=false,consent=()=>false,send=null}={}){
 let last=null;
 const allowed=()=>{try{return active===true&&typeof send==='function'&&consent()===true;}catch{return false;}};
 const emit=(type,name)=>{
  if(!allowed())return false;
  try{const result=send(Object.freeze({type,name}));if(result&&typeof result.catch==='function')result.catch(()=>{});return true;}catch{return false;}
 };
 return Object.freeze({
  page(name){if(!allowed()||!pages.includes(name)){last=null;return false;}if(last===name)return false;if(!emit('pageview',name))return false;last=name;return true;},
  goal(name){return goals.includes(name)&&emit('goal',name);},
  reset(){last=null;}
 });
}

// Consent is local to this browser AND the current diary scope. Never sent to Yandex.
const key=scope=>'lift.analytics.consent.v1:'+encodeURIComponent(scope);
export function consentValue(scope,storage){try{if(!scope)return null;return storage.getItem(key(scope))==='yes'?true:storage.getItem(key(scope))==='no'?false:null;}catch{return null;}}
export function setConsent(scope,value,storage){try{if(!scope||typeof value!=='boolean')return false;storage.setItem(key(scope),value?'yes':'no');return true;}catch{return false;}}
export const invalidatesConsent=(event,scope)=>!!scope&&(event.key===null||event.key===key(scope))&&event.newValue!=='yes';
export function makeBridge(doc,win){
 let frame=null,ready=false,queue=[];
 const close=()=>{queue=[];ready=false;frame?.remove();frame=null;};
 const dispatch=event=>{if(frame&&ready)frame.contentWindow?.postMessage({kind:'lift-metrika-event',event},'*');};
 win.addEventListener('message',e=>{
  if(!frame||e.source!==frame.contentWindow||e.origin!=='null'||e.data?.kind!=='lift-metrika-ready')return;
  ready=true;const pending=queue;queue=[];for(const event of pending)dispatch(event);
 });
 return {close,send(event){
  if(!win.navigator.onLine)return;
  if(!frame){
   frame=doc.createElement('iframe');frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.title='Изолированная аналитика';frame.src='/metrika/frame.html';
   doc.body.append(frame);
  }
  if(ready)dispatch(event);else if(queue.length<32)queue.push(event);
 }};
}
let scope=null,bridge=null,allowedContext=false,storage=null;
try{storage=globalThis.localStorage;}catch{}
const consent=()=>allowedContext&&consentValue(scope,storage)===true&&globalThis.navigator?.onLine===true;
export const analytics=createAnalytics({active:enabled,consent,send:event=>{
 if(!bridge)bridge=makeBridge(document,window);
 bridge.send(event);
}});
export function analyticsContext(next){
 const valid=typeof next==='string'&&next.length>0;
 if(scope!==(valid?next:null)){bridge?.close();analytics.reset();}
 scope=valid?next:null;allowedContext=valid;
 if(!consent()){bridge?.close();analytics.reset();}
}
export function analyticsOffline(){bridge?.close();analytics.reset();}
// Other tabs can revoke consent while this one is still open. Fail closed.
if(typeof window!=='undefined')window.addEventListener('storage',event=>{if(invalidatesConsent(event,scope)&&!consent()){analyticsOffline();}});
export function analyticsConsentPanel(host,{scope:owner,force=false,onChange=()=>{}}={}){
 if(!host||!owner)return;
 const choice=consentValue(owner,storage);
 if(!force&&choice!==null)return;
 host.innerHTML='<section class="panel stack" aria-label="Аналитика использования"><h2>Помоги улучшить дневник</h2><p>Разрешить Яндекс Метрике получать технические данные браузера и обезличенные названия посещённых разделов и действий? Записи тренировок, замеры, фотографии и логины не отправляются. Вебвизор отключён. Отказ не влияет на функции приложения.</p><small>Выбор действует в этом браузере для этого аккаунта. Изменить его можно в Настройки → Аккаунт.</small><div class="actions"><button type="button" class="button primary" data-analytics-choice="yes">Разрешить аналитику</button><button type="button" class="button" data-analytics-choice="no">Не разрешать</button></div><p role="status" data-analytics-status>'+ (choice===null?'Аналитика выключена':choice?'Аналитика разрешена':'Аналитика выключена')+'</p></section>';
 host.addEventListener('click',e=>{
  const button=e.target.closest('[data-analytics-choice]');if(!button||scope!==owner)return;
  if(!setConsent(owner,button.dataset.analyticsChoice==='yes',storage)){host.querySelector('[data-analytics-status]').textContent='Не удалось сохранить выбор. Аналитика не включена.';return;}
  bridge?.close();analytics.reset();onChange();
 });
}

