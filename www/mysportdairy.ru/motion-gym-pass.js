import {readGymPass,drawGymPass} from './gym.js?v=11-motion-pass';
import {motionEnabled,setMotionEnabled,canUseMotionPass,createFlipDetector} from './motion-gym-pass-engine.js?v=1';
export function createMotionPass({context,win=window,doc=document}){
 const detector=createFlipDetector();
 let owner='',active=null,listening=false;
 function dismiss(){
  const current=active;active=null;detector.reset();
  if(current){if(current.open)current.close();current.remove();}
 }
 function sync(){
  const c=context(),next=c?.owner??'';
  if(owner!==next){dismiss();owner=next;}
  const enabled=canUseMotionPass(c)&&doc.visibilityState==='visible'&&motionEnabled(owner)&&!!readGymPass(owner);
  if(!enabled)dismiss();
  if(enabled!==listening){
   detector.reset();listening=enabled;
   if(enabled)win.addEventListener('deviceorientation',event);
   else win.removeEventListener('deviceorientation',event);
  }
 }
 function show(){
  const c=context(),value=readGymPass(owner);
  if(!canUseMotionPass(c)||c.owner!==owner||!motionEnabled(owner)||!value||doc.querySelector('dialog[open]')){detector.reset();return;}
  const d=doc.createElement('dialog');d.className='gym-motion-pass';d.setAttribute('aria-label','Пропуск в зал');
  const box=doc.createElement('div');box.className='stack';
  const h=doc.createElement('h2');h.textContent='Пропуск в зал';
  const canvas=doc.createElement('canvas');canvas.setAttribute('aria-label','Штрихкод для сканирования');
  const number=doc.createElement('strong');number.textContent=value;
  const tip=doc.createElement('p');tip.className='muted';tip.textContent='Верни телефон в обычное положение, чтобы открыть Обзор.';
  const close=doc.createElement('button');close.type='button';close.className='button primary';close.textContent='Вернуться в Обзор';
  box.append(h,canvas,number,tip,close);d.append(box);doc.body.append(d);
  try{drawGymPass(canvas,value);d.showModal();active=d;}catch{d.remove();detector.reset();return;}
  // Overview stays mounted underneath the pass; no redirect or editor navigation.
  close.onclick=dismiss;
  d.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
  d.addEventListener('close',()=>{if(active===d)dismiss();});
 }
 function event(e){
  const c=context();
  if(!canUseMotionPass(c)||c.owner!==owner||doc.visibilityState!=='visible'){sync();return;}
  if(!active&&doc.querySelector('dialog[open]')){detector.reset();return;}
  const action=detector.sample(e.beta,win.performance.now());
  if(action==='open'&&!active)show();
  else if(action==='overview'&&active)dismiss();
 }
 win.addEventListener('hashchange',()=>{dismiss();sync();});
 win.addEventListener('storage',sync);
 win.addEventListener('pagehide',()=>{dismiss();if(listening)win.removeEventListener('deviceorientation',event);listening=false;});
 win.addEventListener('pageshow',sync);
 doc.addEventListener('visibilitychange',()=>{dismiss();sync();});
 function mount(host){
  if(!host)return;sync();const current=owner;
  if(!current)return;
  host.innerHTML='<section class="panel stack"><h2>Пропуск по повороту телефона</h2><p class="muted">Жест работает только на странице «Обзор». Поверни телефон верхом вниз, чтобы открыть штрихкод, и обратно, чтобы вернуться. В других разделах жест отключён.</p><button type="button" class="button" data-motion-enable></button><button type="button" class="button quiet" data-motion-disable hidden>Отключить жест</button><small role="status"></small></section>';
  const enable=host.querySelector('[data-motion-enable]'),disable=host.querySelector('[data-motion-disable]'),status=host.querySelector('[role=status]');
  const draw=()=>{const on=motionEnabled(current);enable.textContent=on?'Подключить датчики повторно':'Включить быстрый пропуск';disable.hidden=!on;status.textContent=!readGymPass(current)?'Сначала добавь пропуск в разделе «Мой зал».':!on?'Жест выключен.':'Жест включён. Перейди в «Обзор» и проверь поворот.';};
  enable.onclick=async()=>{
   if(context()?.owner!==current||!host.isConnected)return;
   if(!readGymPass(current)){status.textContent='Сначала добавь пропуск.';return;}
   const api=win.DeviceOrientationEvent;
   if(!api||!win.isSecureContext){status.textContent='Датчики недоступны в этом браузере.';return;}
   try{
    if(typeof api.requestPermission==='function'&&await api.requestPermission()!=='granted'){status.textContent='Доступ к датчикам не разрешён.';return;}
    if(context()?.owner!==current||!host.isConnected)return;
    if(!setMotionEnabled(current,true)){status.textContent='Не удалось сохранить настройку.';return;}
    detector.reset();sync();draw();
   }catch{status.textContent='Не удалось подключить датчики. Обычная кнопка пропуска работает.';}
  };
  disable.onclick=()=>{if(context()?.owner!==current)return;if(!setMotionEnabled(current,false)){status.textContent='Не удалось сохранить настройку.';return;}dismiss();sync();draw();};
  draw();
 }
 return {mount,sync};
}
