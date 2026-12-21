import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch();
const errors=[];
async function newPage({serviceWorkers='block'}={}){
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://localhost:8765');await page.locator('#access-form').waitFor();
 return {context,page};
}
async function api(page,path,body,expected=200){
 const result=await page.evaluate(async({path,body})=>{
  const r=await fetch('/api/'+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return {status:r.status,data:await r.json()};
 },{path,body});
 assert.equal(result.status,expected,path+': '+JSON.stringify(result.data));
 return result.data;
}
async function login(page,login,password){
 await page.locator('#access-form [name=login]').fill(login);
 await page.locator('#access-form [name=password]').fill(password);
 await page.locator('#access-form button[type=submit]').click();
}
async function changePassword(page,password){
 await page.locator('#access-form [name=confirm]').waitFor();
 await page.locator('#access-form [name=password]').fill(password);
 await page.locator('#access-form [name=confirm]').fill(password);
 await page.locator('#access-form button[type=submit]').click();
 await page.locator('.ld-welcome').waitFor();
}
async function waitState(page,predicate,message){
 for(let i=0;i<80;i++){
  const state=(await api(page,'onboarding')).onboarding;
  if(predicate(state))return state;
  await page.waitForTimeout(100);
 }
 throw Error(message);
}
function controls(page){
 const practice=page.locator('.ld-practice'),card=page.locator('.ld-tour-card');
 return {practice,card,step:async n=>page.waitForFunction(n=>document.querySelector('.ld-tour-progress')?.textContent==='Шаг '+n+' из 8',n),click:name=>practice.getByRole('button',{name,exact:true}).click()};
}
try{
 const admin=await newPage();
 await login(admin.page,'admin','fixture-admin-only-123');
 await admin.page.locator('.sidebar-note [data-action=logout]').waitFor();
 for(const login of ['learner-one','learner-two'])await api(admin.page,'accounts',{action:'create',login,password:'fixture-first-123'});
 const first=await newPage(),p=first.page;
 await api(p,'onboarding',undefined,401);
 await api(p,'recovery/journal?day=2026-12-21',undefined,401);
 await api(admin.page,'recovery/journal?day=2026-12-21',undefined,403);
 await login(p,'learner-one','fixture-first-123');
 await p.locator('#access-form [name=confirm]').waitFor();
 await api(p,'onboarding',undefined,403);
 await changePassword(p,'fixture-second-123');
 const recoveryDay='2026-12-21';
 const savedRecovery=await api(p,'recovery/journal',{day:recoveryDay,revision:0,data:{energy:4}});
 assert.equal(savedRecovery.journal.data.energy,4);
 await api(p,'recovery/journal?day='+recoveryDay+'&athlete=learner-two',undefined,403);
 await api(p,'recovery/journal',{day:recoveryDay,revision:0,data:{energy:1}},409);
 let state=(await api(p,'onboarding')).onboarding;
 assert.equal(state.welcome,'pending');assert.ok(state.cohort.firstSeenAt);
 await api(p,'onboarding',{version:1,revision:state.revision,kind:'settings',settings:{intro:true,contextual:true,mascot:false}});
 await p.reload();await p.locator('.ld-welcome').waitFor();
 let recordWrites=0;const watch=page=>page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/api/record')recordWrites++;});
 watch(p);
 await p.locator('.ld-welcome').getByRole('button',{name:'Начать знакомство',exact:true}).click();
 let t=controls(p);
 await t.step(1);await t.click('Начать тренировку');
 await t.step(2);await t.click('Выбрать из каталога');
 await t.step(3);await t.practice.getByRole('searchbox').fill('жим');await t.click('Добавить: Жим штанги лёжа');
 await t.step(4);await t.card.getByRole('button',{name:'Позже',exact:true}).click();
 await t.practice.waitFor({state:'detached'});
 await waitState(p,s=>s.tours.main?.status==='in_progress'&&s.tours.main.draft?.stage===3,'draft not saved');
 assert.equal(recordWrites,0);assert.equal((await api(p,'state')).diary.workouts.length,0);
 await first.context.close();
 // New browser context: no shared cookies or local storage.
 const second=await newPage(),q=second.page;
 await login(q,'learner-one','fixture-second-123');
 await q.locator('[data-onboarding-start]').waitFor();
 assert.equal(await q.locator('.ld-welcome').count(),0);
 assert.match(await q.locator('[data-onboarding-start]').innerText(),/Продолжить/);
 watch(q);await q.locator('[data-onboarding-start]').click();
 t=controls(q);await t.step(4);
 await t.practice.getByLabel(/^Вес, кг:/).fill('40');await t.practice.getByLabel(/^Повторы:/).fill('12');await t.practice.locator('.set-completion').click();
 await t.step(5);await t.click('Добавить подход');await t.practice.getByLabel(/^Вес, кг:/).fill('42.5');await t.practice.getByLabel(/^Повторы:/).fill('10');await t.practice.locator('.set-completion').click();
 await t.step(6);await t.click('Старт');await t.step(7);await t.click('Завершить тренировку');
 await t.step(8);assert.match(await t.practice.innerText(),/905 кг/);await t.click('Завершить знакомство');await t.practice.waitFor({state:'detached'});
 state=await waitState(q,s=>s.tours.main?.status==='completed','completion not saved');
 assert.equal(state.tours.main.draft,undefined);assert.equal(state.cohort.firstWorkoutAt,undefined);
 assert.ok(state.analytics.main.summary.step_complete>=1);
 assert.equal(recordWrites,0);assert.equal((await api(q,'state')).diary.workouts.length,0);
 await q.locator('.ld-practice-entry').getByRole('button',{name:'Начать настоящую тренировку',exact:true}).waitFor();
 await q.locator('.ld-practice-entry').getByRole('button',{name:'Закрыть',exact:true}).click();
 assert.equal(await q.locator('.ld-practice-entry').count(),0);
 await q.reload();await q.locator('.sidebar-note [data-action=logout]').waitFor();
 assert.equal(await q.locator('.ld-practice-entry').count(),0);
 await api(q,'onboarding/report',undefined,403);
 await api(q,'onboarding?athlete=learner-two',undefined,403);
 await q.locator('nav a[href="#plan"]').click();
 await q.locator('.ld-context-entry').getByRole('button',{name:'Показать возможности'}).click();
 await q.locator('.ld-tour-outline').waitFor({state:'visible'});
 for(let i=0;i<3;i++)await q.locator('.ld-tour-card').getByRole('button',{name:'Далее',exact:true}).click();
 await q.locator('.ld-tour-card').waitFor({state:'detached'});
 await waitState(q,s=>s.tours.plan?.status==='completed','context progress not saved');
 await q.locator('nav a[href="#overview"]').click();
 assert.equal(await q.locator('.ld-practice-entry').count(),0);
 await q.locator('#content [data-action=new][data-value=workout]').first().click();
 await q.locator('#editor').waitFor();
 await q.locator('#editor [name=name]').fill('Настоящая тестовая тренировка');
 await q.locator('#editor [data-action=picker]').click();
 await q.locator('#dialog').getByRole('button',{name:'Добавить: Жим штанги лёжа',exact:true}).click();
 await q.locator('#editor [name="kg-0-0"]').fill('30');
 await q.locator('#editor [name="reps-0-0"]').fill('8');
 await q.locator('#editor .set-completion').click();
 await q.locator('#editor button[type=submit]').click();
 await q.locator('#editor').waitFor({state:'detached'});
 const diary=(await api(q,'state')).diary;
 assert.equal(recordWrites,1);assert.equal(diary.workouts.length,1);assert.equal(diary.workouts[0].items[0].sets[0].kg,30);
 await waitState(q,s=>Number.isSafeInteger(s.cohort?.firstWorkoutAt),'activation not recorded');
 await q.goto('http://localhost:8765/#settings');await q.locator('.ld-learning-settings').waitFor();
 await q.locator('.ld-learning-settings').getByRole('button',{name:'Пройти обучение заново'}).waitFor();
 await q.locator('.ld-learning-settings').getByLabel('Включить интерактивное обучение').uncheck();
 await q.locator('.ld-learning-settings').getByRole('button',{name:'Сохранить настройки'}).click();
 await waitState(q,s=>s.settings.intro===false,'disable setting not saved');
 await q.locator('.ld-learning-settings [data-onboarding-start]').waitFor({state:'detached'});
 for(const route of ['overview','plan','catalog','history','progress','achievements','body','templates','character']){
  await q.goto('http://localhost:8765/#'+route);
  if(route==='character')await q.locator('#motivator-settings [data-character-form]').waitFor();
  else await q.locator('nav a[href="#'+route+'"][aria-current="page"]').waitFor();
  assert.equal(await q.locator('.ld-practice-entry,.ld-context-entry,.ld-welcome,.ld-tour-card').count(),0,'disabled learning on '+route);
 }
 await q.reload();await q.locator('.sidebar-note [data-action=logout]').waitFor();
 assert.equal(await q.locator('.ld-practice-entry,.ld-context-entry,.ld-welcome').count(),0);
 const disabled=await newPage();await login(disabled.page,'learner-one','fixture-second-123');
 await disabled.page.locator('.sidebar-note [data-action=logout]').waitFor();
 assert.equal(await disabled.page.locator('.ld-practice-entry,.ld-context-entry,.ld-welcome').count(),0);
 await disabled.context.close();
 await q.goto('http://localhost:8765/#settings');await q.locator('.ld-learning-settings').waitFor();
 await q.locator('.ld-learning-settings').getByLabel('Включить интерактивное обучение').check();
 await q.locator('.ld-learning-settings').getByRole('button',{name:'Сохранить настройки'}).click();
 await waitState(q,s=>s.settings.intro===true,'enable setting not saved');
 await q.locator('.ld-learning-settings').getByRole('button',{name:'Пройти обучение заново'}).waitFor();
 await q.goto('http://localhost:8765/#plan');await q.locator('[data-tour-id=plan-calendar]').waitFor();
 assert.equal(await q.locator('.ld-context-entry').count(),0,'completed context should not return after enabling');
 console.log('ONBOARDING_NO_REPEAT_PROMPTS_GLOBAL_DISABLE_CROSS_DEVICE_OK');
 await q.goto('http://localhost:8765/#settings');
 const hintSettings=q.locator('.ld-hint-settings');
 await hintSettings.waitFor();
 await q.locator('[data-hint-info=rest-mode] summary').click();
 assert.match(await q.locator('[data-hint-info=rest-mode] details[open]').innerText(),/отсчитывает/);
 await hintSettings.locator('select').selectOption('off');
 await hintSettings.getByRole('button',{name:'Сохранить режим'}).click();
 await waitState(q,s=>s.hints?.mode==='off','hint mode not persisted');
 await q.locator('.ld-info-hint').first().waitFor({state:'detached'});
 const hintDevice=await newPage();await login(hintDevice.page,'learner-one','fixture-second-123');
 await hintDevice.page.locator('.sidebar-note [data-action=logout]').waitFor();
 await hintDevice.page.goto('http://localhost:8765/#settings');
 await hintDevice.page.locator('.ld-hint-settings').waitFor();
 assert.equal(await hintDevice.page.locator('.ld-hint-settings select').inputValue(),'off');
 assert.equal(await hintDevice.page.locator('.ld-info-hint').count(),0);
 await hintDevice.context.close();
 await q.locator('.ld-hint-settings select').selectOption('full');
 await q.locator('.ld-hint-settings').getByRole('button',{name:'Сохранить режим'}).click();
 await waitState(q,s=>s.hints?.mode==='full','full mode not persisted');
 await q.locator('[data-hint-info=rest-mode] summary').waitFor();
 console.log('SMART_HINT_MODE_SETTINGS_INFO_CROSS_DEVICE_OK');
 let hintState=(await api(q,'onboarding')).onboarding;
 await api(q,'onboarding',{version:1,revision:hintState.revision,kind:'settings',settings:{intro:true,contextual:false,mascot:false}});
 await q.reload();await q.locator('.ld-hint-settings').waitFor();
 await q.goto('http://localhost:8765/#catalog');await q.locator('[name=catalog-search]').waitFor();
 await q.locator('[name=catalog-search]').fill('unmatched-fixture-exercise-98765');
 assert.equal(await q.locator('.ld-smart-tip').count(),0,'no automatic hint while typing');
 await q.locator('[name=catalog-search]').blur();
 const tip=q.locator('.ld-smart-tip[data-hint-id=catalog-empty]');
 await tip.waitFor();assert.match(await tip.innerText(),/добавить своё/);
 await tip.getByRole('button',{name:'Закрыть подсказку'}).click();
 await waitState(q,s=>s.hints?.seen?.['catalog-empty']==='dismissed','dismiss not saved');
 await q.reload();await q.locator('[name=catalog-search]').waitFor();
 await q.locator('[name=catalog-search]').fill('unmatched-fixture-exercise-98765');
 await q.locator('[name=catalog-search]').blur();
 await q.waitForTimeout(600);
 assert.equal(await q.locator('.ld-smart-tip').count(),0,'dismissed tip must not return');
 console.log('SMART_HINT_CONTEXT_CATALOG_DISMISS_NO_REPEAT_OK');
 const other=await newPage();
 await login(other.page,'learner-two','fixture-first-123');
 await changePassword(other.page,'fixture-other-123');
 assert.equal((await api(other.page,'recovery/journal?day='+recoveryDay)).journal,null);
 await api(other.page,'recovery/journal',{day:recoveryDay,revision:savedRecovery.journal.revision,data:{energy:1}},409);
 const otherRecovery=await api(other.page,'recovery/journal',{day:recoveryDay,revision:0,data:{energy:2}});
 assert.equal(otherRecovery.journal.data.energy,2);
 await api(other.page,'recovery/journal?day='+recoveryDay+'&athlete=learner-one',undefined,403);
 await api(admin.page,'coach/admin',{coach:'learner-two',enabled:true,athletes:['learner-one']});
 try {
  await api(other.page,'state?athlete=learner-one');
  await api(q,'coach/consent',{coach:'learner-two',consent:false});
  assert.equal((await api(other.page,'recovery/journal?day='+recoveryDay+'&athlete=learner-one')).journal.data.energy,4);
  await api(q,'coach/consent',{coach:'learner-two',consent:true});
  assert.equal((await api(other.page,'recovery/journal?day='+recoveryDay+'&athlete=learner-one')).journal.data.energy,4);
  await api(other.page,'recovery/journal?athlete=learner-one',{day:recoveryDay,revision:savedRecovery.journal.revision,action:'delete'},403);
  await api(other.page,'recovery/journal?athlete=learner-one',{day:recoveryDay,revision:savedRecovery.journal.revision,data:{energy:1}},403);
  assert.equal((await api(q,'recovery/journal?day='+recoveryDay)).journal.data.energy,4);
 } finally {
  await api(admin.page,'coach/admin',{coach:'learner-two',enabled:false,athletes:[]});
 }
 await api(other.page,'recovery/journal?day='+recoveryDay+'&athlete=learner-one',undefined,403);
 const otherState=(await api(other.page,'onboarding')).onboarding;
 assert.equal(otherState.welcome,'pending');assert.equal(otherState.tours.main,undefined);
 assert.equal((await api(other.page,'state')).diary.workouts.length,0);
 const report=(await api(admin.page,'onboarding/report')).report;
 assert.equal(report.cohort.eligibleAccounts,2);assert.equal(report.cohort.activated,1);assert.equal(report.tours.main.completed,1);
 assert.ok(!JSON.stringify(report).includes('learner-one'));
 assert.deepEqual(errors,[]);
 console.log('ONBOARDING_REAL_HTTP_MYSQL_BROWSER_TWO_CONTEXTS_ACTIVATION_OK');
 // Real PWA shell, separate browser storage. No API interception or fake network replies.
 const offline=await newPage({serviceWorkers:'allow'}),o=offline.page;
 await login(o,'learner-two','fixture-other-123');
 await o.locator('.ld-welcome').waitFor();
 let saved=(await api(o,'onboarding')).onboarding;
 await api(o,'onboarding',{version:1,revision:saved.revision,kind:'settings',settings:{intro:true,contextual:true,mascot:false}});
 await o.reload();await o.locator('.ld-welcome').waitFor();
 await o.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:120000});
 const cached=await o.evaluate(async()=>{
  const keys=await caches.keys(),requests=(await Promise.all(keys.map(async k=>(await (await caches.open(k)).keys()).map(r=>new URL(r.url))))).flat();
  return {api:requests.some(u=>u.pathname.startsWith('/api')),shell:requests.some(u=>u.pathname==='/'),flow:requests.some(u=>u.pathname==='/onboarding-flow.js')};
 });
 assert.deepEqual(cached,{api:false,shell:true,flow:true});
 watch(o);await o.locator('.ld-welcome').getByRole('button',{name:'Начать знакомство',exact:true}).click();
 t=controls(o);await t.step(1);await t.click('Начать тренировку');await t.step(2);
 await waitState(o,s=>s.tours.main?.draft?.stage===1,'online baseline not saved');
 await offline.context.setOffline(true);
 await o.waitForFunction(()=>!navigator.onLine);
 await t.click('Выбрать из каталога');await t.step(3);
 await t.practice.getByRole('searchbox').fill('жим');await t.click('Добавить: Жим штанги лёжа');await t.step(4);
 await t.practice.getByLabel(/^Вес, кг:/).fill('20');await t.practice.getByLabel(/^Повторы:/).fill('10');await t.practice.locator('.set-completion').click();await t.step(5);
 await t.card.getByRole('button',{name:'Позже',exact:true}).click();await t.practice.waitFor({state:'detached'});
 // Navigate offline: the shell and account snapshot must restore, including the outbox.
 const failedOfflineRequests=[];
 o.on('requestfailed',r=>{const u=new URL(r.url());if(u.origin==='http://localhost:8765'&&!u.pathname.startsWith('/api/'))failedOfflineRequests.push(u.pathname+u.search);});
 await o.reload({waitUntil:'domcontentloaded'});
 try{await o.locator('[data-onboarding-start]').waitFor();}
 catch(error){console.error('PWA offline reload diagnostics',JSON.stringify({failedOfflineRequests,appText:(await o.locator('#app').textContent().catch(()=>null))?.slice(0,250),online:await o.evaluate(()=>navigator.onLine).catch(()=>null),controlled:await o.evaluate(()=>!!navigator.serviceWorker.controller).catch(()=>null)}));throw error;}
 assert.match(await o.locator('[data-onboarding-start]').innerText(),/Продолжить/);
 await o.locator('[data-onboarding-start]').click();
 t=controls(o);await t.step(5);await t.click('Добавить подход');
 await t.practice.getByLabel(/^Вес, кг:/).fill('25');await t.practice.getByLabel(/^Повторы:/).fill('8');await t.practice.locator('.set-completion').click();
 await t.step(6);await t.click('Старт');await t.step(7);await t.click('Завершить тренировку');
 await t.step(8);assert.match(await t.practice.innerText(),/400 кг/);await t.click('Завершить знакомство');await t.practice.waitFor({state:'detached'});
 assert.equal(recordWrites,1,'tutorial must not use the real workout endpoint');
 await offline.context.setOffline(false);
 await o.waitForFunction(()=>navigator.onLine);
 saved=await waitState(o,s=>s.tours.main?.status==='completed','offline completion not flushed after reconnect');
 assert.equal(saved.tours.main.draft,undefined);assert.equal(saved.cohort.firstWorkoutAt,undefined);
 assert.ok(saved.analytics.main.summary.step_complete>=1);
 assert.equal((await api(o,'state')).diary.workouts.length,0);
 assert.equal(recordWrites,1);
 assert.deepEqual(errors,[]);
 console.log('ONBOARDING_REAL_PWA_OFFLINE_RELOAD_RECONNECT_NO_DIARY_WRITES_OK');
}finally{await browser.close();}
