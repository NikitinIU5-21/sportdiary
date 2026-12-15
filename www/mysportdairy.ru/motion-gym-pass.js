import {readGymPass,drawGymPass} from './gym.js?v=11-motion-pass';
import {motionEnabled,setMotionEnabled,motionMasterEnabled,setMotionMaster,canUseMotionPass,createPassGestureDetector,motionPose} from './motion-gym-pass-engine.js?v=4-relative';
import {mountCalibration} from './motion-calibration.js?v=3-relative';
export function createMotionPass({context,win=window,doc=document}){
 const detector=createPassGestureDetector();
 let owner='',active=null,listening=false,stopDiagnostic=()=>{},stopCalibration=()=>{};
 let sensorStatus='Не проверен';
 const activeGesture=id=>motionMasterEnabled(id)&&motionEnabled(id);
 function dismiss(resetDetector=true){
  const current=active;active=null;if(resetDetector!==false)detector.reset();
  if(current){if(current.open)current.close();current.remove();}
 }
 function sync(){
  const c=context(),next=c?.owner??'';
  if(c?.page!=='settings-motion'||next!==owner||doc.visibilityState!=='visible'){stopDiagnostic();stopCalibration();stopCalibration=()=>{};}
  if(owner!==next){dismiss();owner=next;}
  const enabled=canUseMotionPass(c)&&doc.visibilityState==='visible'&&activeGesture(owner)&&!!readGymPass(owner);
  if(!enabled)dismiss();
  if(enabled!==listening){
   detector.reset();listening=enabled;
   if(enabled)win.addEventListener('deviceorientation',event);
   else win.removeEventListener('deviceorientation',event);
  }
 }
 function show(){
  const c=context(),value=readGymPass(owner);
  if(!canUseMotionPass(c)||c.owner!==owner||!activeGesture(owner)||!value||doc.querySelector('dialog[open]')){detector.reset();return;}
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
  if(!activeGesture(owner)||!readGymPass(owner)){sync();return;}
  const action=detector.sample(e,win.performance.now());
  if(action==='open'&&!active)show();
  else if(action==='overview'&&active)dismiss(false);
 }
 win.addEventListener('hashchange',()=>{dismiss();sync();});
 win.addEventListener('storage',sync);
 win.addEventListener('pagehide',()=>{stopDiagnostic();stopCalibration();stopCalibration=()=>{};dismiss();if(listening)win.removeEventListener('deviceorientation',event);listening=false;});
 win.addEventListener('pageshow',sync);
 doc.addEventListener('visibilitychange',()=>{dismiss();sync();});
 function mount(host){
  if(!host)return;stopDiagnostic();stopCalibration();stopCalibration=()=>{};sync();const current=owner;
  if(!current||context()?.page!=='settings-motion')return;
  host.innerHTML='<section class="panel stack"><label class="settings-switch"><span><strong>Управление движением</strong><small>Быстрые действия с помощью датчиков</small></span><input type="checkbox" data-motion-master></label></section><h2>Быстрые действия</h2><section class="panel stack"><label class="settings-switch"><span><strong>Быстрый пропуск в зал</strong><small>Только на странице «Обзор»</small></span><input type="checkbox" data-motion-pass-toggle></label><div class="motion-instruction" aria-label="Обзор, поворот на 180 градусов, пропуск, обратный поворот, Обзор"><span>Обзор</span><span aria-hidden="true">↻</span><span>Пропуск</span><span aria-hidden="true">↻</span><span>Обзор</span></div><p class="muted">Подержи телефон в обычном положении, затем разверни экран от себя вокруг длинной оси и задержись примерно на треть секунды. Поверни обратно для возврата. Переворот верхом вниз также поддерживается. Жест работает только в Обзоре.</p><small data-motion-pass-note></small><a class="button quiet" href="#gym" data-motion-add-pass hidden>Добавить пропуск в зале</a></section><h2>Датчики устройства</h2><section class="panel stack"><p>Доступ к датчикам: <strong data-motion-sensor-status></strong></p><button type="button" class="button" data-motion-test>Проверить работу датчиков</button><div class="stack" data-motion-diagnostic hidden><strong data-motion-position>Ожидание данных…</strong><small data-motion-angle></small><button type="button" class="button quiet" data-motion-stop>Завершить проверку</button></div><p class="muted" role="status" data-motion-message></p></section><small class="muted">Данные датчиков обрабатываются на телефоне и не отправляются на сервер. Настройки сохраняются на этом устройстве.</small><div data-motion-calibration></div>';
  const master=host.querySelector('[data-motion-master]'),pass=host.querySelector('[data-motion-pass-toggle]'),note=host.querySelector('[data-motion-pass-note]'),add=host.querySelector('[data-motion-add-pass]'),sensor=host.querySelector('[data-motion-sensor-status]'),message=host.querySelector('[data-motion-message]'),test=host.querySelector('[data-motion-test]'),diagnostic=host.querySelector('[data-motion-diagnostic]'),position=host.querySelector('[data-motion-position]'),angle=host.querySelector('[data-motion-angle]');
  let busy=false;
  const valid=()=>host.isConnected&&context()?.owner===current&&context()?.page==='settings-motion';
  const draw=()=>{
   const hasPass=!!readGymPass(current),on=motionMasterEnabled(current);
   master.checked=on;master.disabled=busy;pass.checked=motionEnabled(current);pass.disabled=busy||!on||!hasPass;test.disabled=busy;
   add.hidden=hasPass;note.textContent=hasPass?'Сохранённый пропуск готов к использованию.':'Сначала добавь пропуск в разделе «Мой зал».';
   sensor.textContent=sensorStatus;
  };
  async function permission(){
   const api=win.DeviceOrientationEvent;
   if(!api||!win.isSecureContext){sensorStatus='Недоступен';message.textContent='Датчики недоступны в этом браузере.';return false;}
   try{
    if(typeof api.requestPermission==='function'){
     if(await api.requestPermission()!=='granted'){sensorStatus='Не разрешён';message.textContent='Разреши доступ к датчикам в браузере или настройках устройства.';return false;}
     sensorStatus='Разрешён; данные ещё не проверены';
    }else sensorStatus='Запрос разрешения не требуется; данные ещё не проверены';
    return true;
   }catch{sensorStatus='Не удалось запросить доступ';message.textContent='Проверь разрешения браузера.';return false;}
  }
  async function changeMaster(){
   if(!valid()||busy)return;
   const on=master.checked;busy=true;message.textContent='';
   try{
    if(on&&!(await permission()))return;
    if(!valid())return;
    if(!setMotionMaster(current,on)){message.textContent='Не удалось сохранить настройку.';return;}
    if(!on)stopDiagnostic();
    message.textContent=on?'Управление движением включено.':'Управление движением выключено. Настройки отдельных жестов сохранены.';
    sync();
   }finally{busy=false;if(valid())draw();}
  }
  async function changePass(){
   if(!valid()||busy)return;
   const on=pass.checked;busy=true;message.textContent='';
   try{
    if(on&&(!motionMasterEnabled(current)||!readGymPass(current)||!(await permission())))return;
    if(!valid())return;
    if(!setMotionEnabled(current,on)){message.textContent='Не удалось сохранить настройку.';return;}
    message.textContent=on?'Готово. Перейди в «Обзор» и переверни телефон.':'Быстрый пропуск выключен.';
    sync();
   }finally{busy=false;if(valid())draw();}
  }
  async function startDiagnostic(){
   if(!valid()||busy)return;stopDiagnostic();busy=true;message.textContent='';
   try{if(!(await permission())||!valid())return;
    diagnostic.hidden=false;position.textContent='Ожидание данных…';angle.textContent='Плавно поверни телефон.';
    let received=false,timer;
    const listen=e=>{
     if(!valid()||doc.visibilityState!=='visible'){stopDiagnostic();return;}
     if(!Number.isFinite(e.beta))return;
     position.textContent=motionPose(e);
     angle.textContent='Наклон β: '+Math.round(e.beta)+'°'+(Number.isFinite(e.gamma)?' · γ: '+Math.round(e.gamma)+'°':'');
     if(!received){received=true;sensorStatus='Данные поступают';sensor.textContent=sensorStatus;message.textContent='Датчик ориентации отвечает.';}
    };
    stopDiagnostic=()=>{win.removeEventListener('deviceorientation',listen);win.clearTimeout(timer);diagnostic.hidden=true;stopDiagnostic=()=>{};};
    win.addEventListener('deviceorientation',listen);
    timer=win.setTimeout(()=>{if(!valid()){stopDiagnostic();return;}if(!received){sensorStatus='Нет данных';message.textContent='Данные не поступили за 6 секунд. Проверь разрешения, поддержку датчиков и попробуй снова.';}else{sensorStatus='Данные получены';message.textContent='Проверка завершена. Данные ориентации были получены.';}stopDiagnostic();draw();},6000);
   }finally{busy=false;if(valid())draw();}
  }
  master.onchange=changeMaster;pass.onchange=changePass;test.onclick=startDiagnostic;
  host.querySelector('[data-motion-stop]').onclick=()=>{stopDiagnostic();message.textContent='Проверка остановлена.';draw();};
  stopCalibration=mountCalibration(host.querySelector('[data-motion-calibration]'),{win,doc,valid,flags:()=>({master:motionMasterEnabled(current),pass_enabled:motionEnabled(current),has_pass:!!readGymPass(current)})});
  draw();
 }
 return {mount,sync};
}
