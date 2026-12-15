import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const root='www/mysportdairy.ru/';
const bench={id:'bench',name:'Жим штанги лёжа',group:'Грудь',description:'Техника жима'};
const squat={id:'squat',name:'Приседания со штангой',group:'Ноги',description:'Техника приседания'};
const first={id:'bench-day',name:'Жим',date:'2025-01-02',createdAt:'2025-01-02T10:00:00Z',items:[{id:'bench',difficulty:4,sets:[{kg:40,reps:10},{kg:40,reps:8}]}]};
const second={id:'squat-day',name:'Ноги',date:first.date,createdAt:'2025-01-02T11:00:00Z',items:[{id:'squat',sets:[{kg:60,reps:8}]}]};
const state={account:{login:'qa'},offlineOwner:'qa',exercises:[bench,squat],diary:{workouts:[first,second],plans:[],templates:[{id:'template',name:'Тест',items:[{id:'bench',sets:[{kg:40,reps:10}]}]}]},restSettings:{enabled:false},characterSettings:{enabled:false}};
const server=http.createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://localhost').pathname;
 if(p.startsWith('/api/')){res.setHeader('content-type','application/json');res.end(JSON.stringify(p==='/api/state'?state:p==='/api/onboarding'?{onboarding:{version:1,revision:0,welcome:'dismissed',settings:{intro:false,contextual:false,mascot:false},tours:{}}}:{}));return;}
 res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'text/html');res.end(await fs.readFile(root+(p==='/'?'index.html':p.slice(1))));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const base='http://127.0.0.1:'+server.address().port;
 await page.goto(base+'/#history');
 await page.locator('[data-action=detail][data-value=bench-day]').click();
 const map=page.locator('[data-history-loadmap]');
 await map.locator('svg.loadmap-zone, .loadmap-zone').first().waitFor();
 assert.match(await map.innerText(),/2 подх\./);
 assert.equal(await map.getByRole('group',{name:'Источник'}).count(),0);
 assert.equal(await map.getByRole('group',{name:'Период'}).count(),0);
 assert.ok(!(await map.innerText()).includes('Приседания'));
 await map.getByRole('button',{name:'Сзади',exact:true}).click();
 assert.match(await map.locator('svg[role=group]').getAttribute('aria-label'),/сзади/);
 await map.getByRole('button',{name:'Спереди',exact:true}).click();
 // A mirrored pair is a single SVG group: its bounding-box centre lies in the gap between the muscles.
 await map.locator('[data-map-focus=zone-chest] path').first().click();
 assert.match(await map.locator('.loadmap-info').innerText(),/Жим штанги/);
 await map.locator('[data-map-focus=zone-chest]').press('Enter');
 assert.match(await map.locator('.loadmap-info').innerText(),/Жим штанги/);
 assert.equal(await page.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth+1),true);
 await fs.mkdir('workout-ux-shots',{recursive:true});await page.screenshot({path:'workout-ux-shots/history.png'});
 await page.locator('[data-action=close-dialog]').click();
 await page.locator('[data-history-loadmap]').waitFor({state:'detached'});
 await page.goto(base+'/#templates');
 const lib=page.locator('.wl-card').filter({hasText:'Тест'});
 await lib.locator('[data-wl-detail]>summary').click();
 await lib.locator('[data-wl-map]>summary').click();
 const preview=lib.locator('.loadmap-preview');
 await preview.locator('[data-map-focus=zone-chest]').waitFor();
 assert.match(await preview.innerText(),/Запланировано/);
 assert.equal(await preview.getByRole('group',{name:'Источник'}).count(),0);
 await preview.locator('[data-map-focus=zone-chest] path').first().click();
 assert.match(await preview.locator('.loadmap-info').innerText(),/Жим штанги/);
 await preview.getByRole('button',{name:'Сзади',exact:true}).click();
 assert.match(await preview.locator('svg[role=group]').getAttribute('aria-label'),/сзади/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'workout-ux-shots/catalog-map.png'});
 await lib.locator('[data-wl-map]>summary').click();
 await lib.locator('[data-wl-map]>summary').click();
 await preview.locator('[data-map-focus]').first().waitFor();
 await lib.locator('[data-action=start][data-value=template]').click();
 await page.locator('[data-action=toggle-exercise]').click();
 const card=page.locator('[data-exercise-card]').first();
 assert.match(await card.locator('.workout-previous').innerText(),/4\/5/);
 assert.match(await card.locator('.workout-previous').innerText(),/40 кг × 10/);
 assert.equal(await card.locator('[name=difficulty-0]').inputValue(),'');
 assert.equal(await card.locator('[name=comment-0]').isVisible(),false);
 await card.locator('.exercise-comment summary').click();await card.locator('[name=comment-0]').fill('Тестовая заметка');
 await card.locator('.exercise-comment summary').click();
 assert.match(await card.locator('.comment-preview').innerText(),/Тестовая заметка/);
 assert.ok(await card.locator('[data-action=add-set]').evaluate(el=>!!(el.compareDocumentPosition(el.closest('[data-exercise-card]').querySelector('[name=difficulty-0]'))&Node.DOCUMENT_POSITION_FOLLOWING)));
 await card.locator('[data-action=add-set]').click();
 assert.equal(await card.locator('[name=comment-0]').inputValue(),'Тестовая заметка');
 assert.equal(await card.locator('[name=comment-0]').isVisible(),false);
 assert.deepEqual(await page.locator('.effort-choice strong').allTextContents(),['Легко','Нормально','Сложно']);
 await page.locator('.effort-hard').click();assert.equal(await page.locator('[name=effort]:checked').inputValue(),'hard');
 assert.equal(await page.locator('[data-history-loadmap]').count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await card.locator('.workout-previous').scrollIntoViewIfNeeded();await page.screenshot({path:'workout-ux-shots/editor.png'});
 await page.locator('.workout-effort').scrollIntoViewIfNeeded();await page.screenshot({path:'workout-ux-shots/effort.png'});
 assert.deepEqual(errors,[]);
 // UI-01–03: use real editor routes and both template sources on narrow mobile screens.
 state.sharedTemplates=[{id:'ready-legs',name:'Готовые ноги',items:[{id:'squat',sets:[{kg:60,reps:8}]}]}];
 for(const width of [320,390]){
  const ui=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'}),uiErrors=[];
  ui.on('pageerror',e=>uiErrors.push(e.message));
  await ui.goto(base+'/#templates');
  await ui.getByRole('heading',{name:'Каталог тренировок',exact:true}).waitFor();
  await ui.locator('[data-action=workout-catalog-tab][data-value=mine]').click();
  assert.equal(await ui.getByText('Готовые ноги',{exact:true}).count(),0);
  await ui.locator('[data-action=workout-catalog-tab][data-value=ready]').click();
  await ui.getByText('Готовые ноги',{exact:true}).waitFor();
  await ui.goto(base+'/#plan');
  await ui.locator('[data-action=new][data-value=plan]').first().click();
  assert.equal(await ui.locator('#plan-date-label').innerText(),'Дата тренировки');
  assert.equal(await ui.locator('#repeat-preview').isVisible(),false);
  await ui.locator('[data-action=plan-open-date]').click();
  await ui.locator('#plan-date-sheet[open]').waitFor();
  await ui.locator('[data-action=plan-calendar-month][data-value="1"]').click();
  const day=ui.locator('.plan-calendar-day').first(),selected=await day.getAttribute('data-value');
  await day.click();
  assert.equal(await ui.locator('#editor [name=date]').inputValue(),selected);
  assert.equal(await ui.locator('#plan-date-sheet').isVisible(),false);
  await ui.locator('[data-action=plan-open-repeat]').click();
  await ui.locator('[name=repeatMode][value=weekly]').check();
  assert.equal(await ui.locator('#plan-date-label').innerText(),'Первая тренировка');
  assert.equal(await ui.locator('#repeat-preview').isVisible(),true);
  await ui.locator('[data-action=plan-close-sheet][data-value=repeat]').click();
  assert.equal(await ui.locator('#plan-repeat-sheet').isVisible(),false);
  await ui.locator('[data-action=workout-catalog-picker]').click();
  await ui.locator('.workout-catalog-pick').filter({hasText:'Тест'}).locator('summary').click();
  await ui.locator('[data-action=workout-catalog-add][data-value=template]').click();
  assert.equal(await ui.locator('[data-exercise-card]').count(),1);
  assert.equal(await ui.locator('#editor [name=name]').inputValue(),'Тест');
  await ui.locator('[data-action=workout-catalog-picker]').click();
  await ui.locator('.workout-catalog-pick').filter({hasText:'Готовые ноги'}).locator('summary').click();
  await ui.locator('[data-action=workout-catalog-add][data-value=ready-legs]').click();
  assert.equal(await ui.locator('[data-exercise-card]').count(),2);
  assert.equal(await ui.locator('#editor [name=date]').inputValue(),selected);
  assert.equal(await ui.locator('[name=repeatMode]:checked').inputValue(),'weekly');
  await ui.locator('[data-action=workout-catalog-picker]').click();
  await ui.locator('.workout-catalog-pick').filter({hasText:'Тест'}).locator('summary').click();
  assert.equal(await ui.locator('[data-action=workout-catalog-add][data-value=template]').count(),0);
  await ui.locator('#dialog [data-action=close-dialog]').click();
  assert.equal(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(uiErrors,[]);
  await ui.close();
 }
 const reuse=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await reuse.goto(base+'/#history');
 await reuse.locator('[data-action=detail][data-value=bench-day]').click();
 await reuse.locator('[data-action=history-to-catalog]').click();
 assert.equal(await reuse.locator('#editor [name=name]').inputValue(),'Жим');
 assert.equal(await reuse.locator('[data-exercise-card]').count(),1);
 assert.equal(await reuse.locator('#editor [name=date]').count(),0);
 await reuse.close();
 // Motion pass: synthetic sensor data, not a physical iOS/Android sensor certification.
 const motion=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await motion.addInitScript(()=>{localStorage.setItem('gym-pass:v1:qa','12345678');localStorage.setItem('gym-pass-motion:v1:qa','1');});
 async function pose(beta){
  await motion.evaluate(async beta=>{for(let i=0;i<7;i++){const e=new Event('deviceorientation');Object.defineProperty(e,'beta',{value:beta});window.dispatchEvent(e);await new Promise(r=>setTimeout(r,100));}},beta);
 }
 await motion.goto(base+'/#settings');await motion.locator('a[href="#settings-motion"]').click();
 await motion.getByRole('heading',{name:'Управление движением',exact:true}).waitFor();
 assert(await motion.locator('[data-motion-master]').isChecked());assert(await motion.locator('[data-motion-pass-toggle]').isChecked());
 await motion.locator('[data-motion-test]').click();await pose(90);
 assert.match(await motion.locator('[data-motion-sensor-status]').innerText(),/Данные поступают/);
 await pose(-90);assert.equal(await motion.locator('[data-motion-position]').innerText(),'Телефон перевёрнут');
 assert.equal(await motion.locator('.gym-motion-pass[open]').count(),0);
 await motion.locator('[data-motion-stop]').click();
 await motion.locator('[data-capture-start]').click();
 await motion.locator('[data-capture-live]').waitFor();
 await pose(90);
 await motion.evaluate(()=>{const e=new Event('devicemotion');Object.defineProperty(e,'accelerationIncludingGravity',{value:{x:0,y:9.8,z:0}});window.dispatchEvent(e);});
 await pose(-90);await motion.locator('[data-capture-stop]').click();
 const saved=motion.waitForEvent('download');await motion.locator('[data-capture-download]').click();const captureFile=await saved;
 const captureData=JSON.parse(await (await import('node:fs/promises')).readFile(await captureFile.path(),'utf8'));
 assert.equal(captureData.format,'mysportdiary-motion-capture');
 assert(captureData.samples.some(s=>s.kind==='orientation'&&s.beta===-90));
 assert(captureData.samples.some(s=>s.kind==='motion'&&s.gravity.y===9.8));
 assert(!JSON.stringify(captureData).includes('12345678'));
 assert.equal(await motion.locator('.gym-motion-pass[open]').count(),0);
 await motion.locator('[data-capture-clear]').click();
 assert(!await motion.locator('[data-capture-export]').isVisible());
 await motion.locator('[data-capture-start]').click();await motion.locator('[data-capture-live]').waitFor();
 await motion.goto(base+'/#settings');await motion.locator('a[href="#settings-motion"]').click();
 assert(!await motion.locator('[data-capture-live]').isVisible());
 assert(!await motion.locator('[data-capture-export]').isVisible());
 console.log('MOTION_CALIBRATION_BROWSER_EXPORT_AND_CLEANUP_OK');
 await motion.locator('[data-motion-master]').uncheck();
 assert(await motion.locator('[data-motion-pass-toggle]').isDisabled());assert(await motion.locator('[data-motion-pass-toggle]').isChecked());
 await motion.locator('[data-motion-master]').check();
 assert(await motion.locator('[data-motion-pass-toggle]').isEnabled());
 assert.equal(await motion.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await motion.goto(base+'/#gym');await motion.getByRole('heading',{name:'Мой зал',exact:true}).waitFor();
 assert.equal(await motion.locator('#motion-pass-settings').count(),0);
 await motion.goto(base+'/#templates');await motion.getByRole('heading',{name:'Каталог тренировок',exact:true}).waitFor();
 await pose(90);await pose(-90);assert.equal(await motion.locator('.gym-motion-pass[open]').count(),0);
 await motion.goto(base+'/#overview');await motion.locator('.shell').waitFor();
 await pose(90);await pose(-90);await motion.locator('.gym-motion-pass[open] canvas').waitFor();
 assert.equal(await motion.locator('.gym-motion-pass strong').innerText(),'12345678');
 assert.equal(new URL(motion.url()).hash,'#overview');
 await pose(90);assert.equal(await motion.locator('.gym-motion-pass[open]').count(),0);
 assert.equal(new URL(motion.url()).hash,'#overview');
 // Replay representative tilted poses around the long axis.
 async function fullPose(alpha,beta,gamma){
  await motion.evaluate(async data=>{for(let i=0;i<8;i++){const e=new Event('deviceorientation');for(const [k,v] of Object.entries(data))Object.defineProperty(e,k,{value:v});window.dispatchEvent(e);await new Promise(r=>setTimeout(r,80));}}, {alpha,beta,gamma});
 }
 await fullPose(0,18,5);
 for(let i=0;i<3;i++){
  await fullPose(180,155,15);await motion.locator('.gym-motion-pass[open] canvas').waitFor();
  await fullPose(0,18,5);assert.equal(await motion.locator('.gym-motion-pass[open]').count(),0);
  await fullPose(0,18,5);
 }
 // A fresh Overview reference for the near-vertical natural holding posture.
 await motion.goto(base+'/#gym');await motion.getByRole('heading',{name:'Мой зал',exact:true}).waitFor();
 await motion.goto(base+'/#overview');await motion.locator('.shell').waitFor();
 await fullPose(341,117,31);
 for(let i=0;i<3;i++){
  await fullPose(144,65,49);await motion.locator('.gym-motion-pass[open] canvas').waitFor();
  await fullPose(341,117,31);assert.equal(await motion.locator('.gym-motion-pass[open]').count(),0);
 }
 console.log('MOTION_RELATIVE_VERTICAL_BROWSER_OK');
 await motion.goto(base+'/#templates');await motion.getByRole('heading',{name:'Каталог тренировок',exact:true}).waitFor();
 await fullPose(0,18,5);await fullPose(180,155,15);assert.equal(await motion.locator('.gym-motion-pass[open]').count(),0);
 await motion.close();
 // Emulate retained and reset OS permission across fresh document loads.
 // The real Safari prompt is not automated; only the browser contract is simulated.
 const resumed=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await resumed.addInitScript(()=>{
  if(!localStorage.getItem('qa-motion-fixture')){
   localStorage.setItem('qa-motion-fixture','1');
   localStorage.setItem('gym-pass:v1:qa','12345678');
   localStorage.setItem('gym-pass-motion:v1:qa','1');
   localStorage.setItem('motion-control:v1:qa','1');
   localStorage.setItem('qa-os-motion','granted');
  }
  window.__motionRequests=[];
   // Ignore native orientation events independently of the mocked Safari permission.
   window.addEventListener('deviceorientation',e=>{if(e.isTrusted)e.stopImmediatePropagation();},true);
   Object.defineProperty(window.DeviceOrientationEvent,'requestPermission',{configurable:true,value:async()=>{
   const active=navigator.userActivation.isActive;
   window.__motionRequests.push(active);
   if(localStorage.getItem('qa-os-motion')==='granted')return 'granted';
   if(localStorage.getItem('qa-os-motion')==='hang'&&!active)return new Promise(()=>{});
   if(!active)throw new DOMException('User activation required','NotAllowedError');
   localStorage.setItem('qa-os-motion','granted');return 'granted';
  }});
 });
  // Observe startup without creating transient user activation via Playwright evaluation.
  const resumeCdp=await resumed.context().newCDPSession(resumed);
  async function passiveRead(expression){
   const result=await resumeCdp.send('Runtime.evaluate',{expression,returnByValue:true,userGesture:false});
   if(result.exceptionDetails)throw Error('Passive evaluation failed: '+JSON.stringify(result.exceptionDetails));
   return result.result.value;
  }
  async function passiveWait(expression){
   for(let i=0;i<80;i++){
    if(await passiveRead(expression))return;
    await new Promise(r=>setTimeout(r,100));
   }
   throw Error('Sensor startup timeout: '+JSON.stringify(await passiveRead(`({requests:window.__motionRequests,activation:navigator.userActivation?.isActive,visibility:document.visibilityState,secure:isSecureContext,api:typeof DeviceOrientationEvent?.requestPermission,route:location.hash,master:localStorage.getItem('motion-control:v1:qa'),pass:localStorage.getItem('gym-pass-motion:v1:qa'),notice:document.querySelector('[data-motion-recovery]')?.innerText,shell:!!document.querySelector('.shell')})`)));
  }
  async function resumedPose(beta){
  await resumed.evaluate(async beta=>{for(let i=0;i<7;i++){const e=new Event('deviceorientation');Object.defineProperty(e,'beta',{value:beta});window.dispatchEvent(e);await new Promise(r=>setTimeout(r,100));}},beta);
 }
 await resumed.goto(base+'/#overview');
  await passiveWait('window.__motionRequests?.length===1');
  assert.deepEqual(await passiveRead('window.__motionRequests'),[false]);
 await resumedPose(90);await resumedPose(-90);await resumed.locator('.gym-motion-pass[open]').waitFor();
 await resumedPose(90);assert.equal(await resumed.locator('[data-motion-recovery]').count(),0);
 await resumed.reload();
  await passiveWait('window.__motionRequests?.length===1');
  assert.deepEqual(await passiveRead('window.__motionRequests'),[false]);
 await resumedPose(90);await resumedPose(-90);await resumed.locator('.gym-motion-pass[open]').waitFor();
 await resumedPose(90);
 await resumed.evaluate(()=>localStorage.setItem('qa-os-motion','prompt'));
 await resumed.reload();
  await passiveWait("!!document.querySelector('[data-motion-recovery] [data-motion-restore]')");
  assert.deepEqual(await passiveRead('window.__motionRequests'),[false]);
 assert.equal(await resumed.evaluate(()=>localStorage.getItem('motion-control:v1:qa')),'1');
 await resumed.locator('[data-motion-restore]').click();
 await passiveWait('window.__motionRequests?.length===2');
  assert.deepEqual(await passiveRead('window.__motionRequests'),[false,true]);
 await resumedPose(90);await resumedPose(-90);await resumed.locator('.gym-motion-pass[open]').waitFor();
 await resumedPose(90);assert.equal(await resumed.locator('[data-motion-recovery]').count(),0);
 // Manual recovery remains available after a valid event.
 assert(await resumed.locator('[data-motion-restore]').isVisible());
 await resumed.evaluate(()=>localStorage.setItem('qa-os-motion','prompt'));
 await resumed.locator('[data-motion-restore]').click();
 await passiveWait('window.__motionRequests?.length===3');
 assert.deepEqual(await passiveRead('window.__motionRequests'),[false,true,true]);
 await resumedPose(90);await resumedPose(-90);await resumed.locator('.gym-motion-pass[open]').waitFor();await resumedPose(90);
 // A silent request that never settles must allow a manual retry.
 await resumed.evaluate(()=>localStorage.setItem('qa-os-motion','hang'));
 await resumed.reload();
 await passiveWait("!!document.querySelector('[data-motion-recovery] [data-motion-restore]')");
 assert.deepEqual(await passiveRead('window.__motionRequests'),[false]);
 await resumed.locator('[data-motion-restore]').click();
 await passiveWait('window.__motionRequests?.length===2');
 assert.deepEqual(await passiveRead('window.__motionRequests'),[false,true]);
 await resumedPose(90);await resumedPose(-90);await resumed.locator('.gym-motion-pass[open]').waitFor();await resumedPose(90);
 await resumed.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pageshow'));});
 assert(await resumed.locator('[data-motion-restore]').isVisible());
 await resumedPose(90);await resumedPose(-90);await resumed.locator('.gym-motion-pass[open]').waitFor();await resumedPose(90);
 console.log('MOTION_RECOVERY_ALWAYS_REACHABLE_AND_RESUME_OK');
 await resumed.evaluate(()=>{localStorage.setItem('motion-control:v1:qa','0');localStorage.setItem('qa-os-motion','prompt');});
 await resumed.reload();await passiveWait("!!document.querySelector('.shell')");
  await new Promise(r=>setTimeout(r,2400));
  assert.deepEqual(await passiveRead('window.__motionRequests'),[]);
 assert.equal(await resumed.locator('[data-motion-recovery]').count(),0);
 assert.equal(await resumed.locator('[data-motion-restore]').count(),0);
 await resumedPose(90);await resumedPose(-90);assert.equal(await resumed.locator('.gym-motion-pass[open]').count(),0);
 await resumeCdp.detach();await resumed.close();
  console.log('MOTION_PERMISSION_RESUME_AND_EXPLICIT_RECOVERY_OK');
 console.log('MOTION_LONG_AXIS_BROWSER_THREE_CYCLES_OK');
 console.log('MOTION_PASS_OVERVIEW_ONLY_BROWSER_OK');
 console.log('WORKOUT_CATALOG_SCHEDULE_OK');
 console.log('WORKOUT_HISTORY_MOBILE_OK: previous result, order, comment, effort, isolated history map');
}finally{await browser?.close();server.close();}
