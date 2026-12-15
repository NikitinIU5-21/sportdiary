// Explicit, in-memory sensor capture. No API requests, account identifiers or pass numbers.
import {createFlipDetector,createPassGestureDetector} from './motion-gym-pass-engine.js?v=3-long-axis';
const finite=v=>Number.isFinite(v)?Math.round(v*10000)/10000:null;
const vector=v=>({x:finite(v?.x),y:finite(v?.y),z:finite(v?.z)});
const angles=v=>({alpha:finite(v?.alpha),beta:finite(v?.beta),gamma:finite(v?.gamma)});
export const CAPTURE_MS=24000,MAX_SAMPLES=12000;
export function capturePhase(ms){
 if(ms<3000)return 'Исходное положение';
 if(ms<6000)return 'Переворот 1';
 if(ms<9000)return 'Возврат 1';
 if(ms<12000)return 'Переворот 2';
 if(ms<15000)return 'Возврат 2';
 if(ms<18000)return 'Переворот 3';
 return 'Возврат 3';
}
export function createCapture({now,screenAngle=()=>null,flags={}}){
 const start=now(),samples=[],detector=createFlipDetector(),gesture=createPassGestureDetector();
 let finished=null;
 const append=(kind,e)=>{
  if(finished||samples.length>=MAX_SAMPLES)return false;
  const t=finite(Math.max(0,now()-start));
  if(t>CAPTURE_MS)return false;
  const common={t_ms:t,kind,screen_angle:finite(screenAngle())};
  if(kind==='orientation'){
   const a=angles(e);
   samples.push({...common,...a,absolute:typeof e.absolute==='boolean'?e.absolute:null,legacy_action:detector.sample(e.beta,t)||null,gesture_action:gesture.sample(e,t)||null});
  }else if(kind==='motion')samples.push({...common,interval_ms:finite(e.interval),acceleration:vector(e.acceleration),gravity:vector(e.accelerationIncludingGravity),rotation_rate:angles(e.rotationRate)});
  else return false;
  return true;
 };
 return {append,count:()=>samples.length,elapsed:()=>Math.max(0,now()-start),finish(reason){
  if(!finished)finished={format:'mysportdiary-motion-capture',version:1,duration_ms:finite(Math.min(CAPTURE_MS,Math.max(0,now()-start))),reason,flags:{master:flags.master===true,pass_enabled:flags.pass_enabled===true,has_pass:flags.has_pass===true},samples:samples.slice()};
  return finished;
 }};
}
export function mountCalibration(host,{win=window,doc=document,valid,flags}){
 if(!host)return ()=>{};
 host.innerHTML='<section class="panel stack"><h2>Калибровка быстрого пропуска</h2><p>Запиши три привычных переворота телефона с возвратом. Держи экран перед собой и следуй подсказкам. Запись длится до 24 секунд.</p><button type="button" class="button primary" data-capture-start>Начать запись движения</button><div class="stack" data-capture-live hidden><strong data-capture-phase></strong><progress max="24" value="0" data-capture-progress></progress><small data-capture-count></small><button type="button" class="button quiet" data-capture-stop>Остановить запись</button></div><p role="status" data-capture-status class="muted"></p><div class="stack" data-capture-export hidden><button type="button" class="button" data-capture-download>Скачать JSON</button><button type="button" class="button quiet" data-capture-share hidden>Поделиться файлом</button><button type="button" class="button quiet" data-capture-clear>Удалить запись</button></div><small class="muted">Запись только по твоей команде. Данные не отправляются на сервер, не содержат номера пропуска или логина и исчезнут при выходе из раздела. Экспорт — только вручную.</small></section>';
 const get=s=>host.querySelector('[data-capture-'+s+']');
 const start=get('start'),live=get('live'),phase=get('phase'),progress=get('progress'),count=get('count'),status=get('status'),exportBox=get('export'),share=get('share');
 let capture=null,result=null,timer=null,epoch=0,requesting=false;
 const active=()=>host.isConnected&&valid()&&doc.visibilityState==='visible';
 const readAngle=()=>win.screen?.orientation?.angle??win.orientation??null;
 const orientation=e=>record('orientation',e),movement=e=>record('motion',e);
 function detach(){win.removeEventListener('deviceorientation',orientation);win.removeEventListener('devicemotion',movement);if(timer!==null){win.clearInterval(timer);timer=null;}}
 function record(kind,e){if(!capture)return;if(!active()){cleanup();return;}if(!capture.append(kind,e))finish('limit');}
 function update(){if(!capture)return;if(!active()){cleanup();return;}const elapsed=capture.elapsed();phase.textContent=capturePhase(elapsed);progress.value=Math.min(24,elapsed/1000);count.textContent='Показаний: '+capture.count()+' · '+Math.max(0,Math.ceil((CAPTURE_MS-elapsed)/1000))+' сек';if(elapsed>=CAPTURE_MS)finish('completed');}
 function finish(reason){detach();if(!capture)return;result=capture.finish(reason);capture=null;live.hidden=true;start.disabled=false;exportBox.hidden=!result.samples.length;share.hidden=!(typeof win.navigator?.share==='function'&&typeof win.File==='function');status.textContent=result.samples.length?'Запись готова: '+result.samples.length+' показаний. Скачай JSON и пришли его в чат.':'Показания не поступили. Проверь доступ к датчикам и повтори запись.';}
 function cleanup(){epoch++;requesting=false;detach();capture=null;result=null;live.hidden=true;exportBox.hidden=true;start.disabled=false;status.textContent='';}
 start.onclick=async()=>{
  if(requesting||capture||!active())return;
  const token=++epoch;requesting=true;start.disabled=true;exportBox.hidden=true;result=null;status.textContent='Запрашиваем доступ к датчикам…';
  // Invoke both requests from the user gesture before awaiting either.
  const apis=[win.DeviceOrientationEvent,win.DeviceMotionEvent];
  const requests=apis.map(api=>{try{return Promise.resolve(!api||!win.isSecureContext?'unavailable':typeof api.requestPermission==='function'?api.requestPermission():'granted');}catch{return Promise.resolve('denied');}});
  const access=await Promise.allSettled(requests);
  if(token!==epoch||!active())return;
  requesting=false;
  const allowed=i=>access[i].status==='fulfilled'&&access[i].value==='granted';
  if(!allowed(0)&&!allowed(1)){start.disabled=false;status.textContent='Доступ к датчикам не получен.';return;}
  capture=createCapture({now:()=>win.performance.now(),screenAngle:readAngle,flags:flags()});
  if(allowed(0))win.addEventListener('deviceorientation',orientation);
  if(allowed(1))win.addEventListener('devicemotion',movement);
  status.textContent='Идёт запись. Следуй подсказкам, не закрывай страницу.';
  live.hidden=false;timer=win.setInterval(update,100);update();
 };
 get('stop').onclick=()=>finish('manual');
 const json=()=>JSON.stringify(result,null,2);
 const name='mysportdiary-motion-capture.json';
 get('download').onclick=()=>{
  if(!result||!active())return;
  const url=win.URL.createObjectURL(new win.Blob([json()],{type:'application/json'}));
  const a=doc.createElement('a');a.href=url;a.download=name;doc.body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
 };
 share.onclick=async()=>{
  if(!result||!active())return;
  const file=new win.File([json()],name,{type:'application/json'});
  try{if(win.navigator.canShare&&!win.navigator.canShare({files:[file]})){status.textContent='Используй скачивание JSON.';return;}await win.navigator.share({files:[file],title:'Запись движения MySportDiary'});}
  catch(e){if(e?.name!=='AbortError'&&active())status.textContent='Не удалось поделиться. Используй скачивание JSON.';}
 };
 get('clear').onclick=()=>{cleanup();status.textContent='Запись удалена.';};
 return cleanup;
}
