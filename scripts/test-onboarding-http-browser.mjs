import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch();
const errors=[];
async function newPage(){
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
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
 await admin.page.locator('.ld-practice-entry').waitFor();
 for(const login of ['learner-one','learner-two'])await api(admin.page,'accounts',{action:'create',login,password:'fixture-first-123'});
 const first=await newPage(),p=first.page;
 await api(p,'onboarding',undefined,401);
 await login(p,'learner-one','fixture-first-123');
 await p.locator('#access-form [name=confirm]').waitFor();
 await api(p,'onboarding',undefined,403);
 await changePassword(p,'fixture-second-123');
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
 await api(q,'onboarding/report',undefined,403);
 await api(q,'onboarding?athlete=learner-two',undefined,403);
 await q.locator('nav a[href="#plan"]').click();
 await q.locator('.ld-context-entry').getByRole('button',{name:'Показать возможности'}).click();
 await q.locator('.ld-tour-outline').waitFor({state:'visible'});
 for(let i=0;i<3;i++)await q.locator('.ld-tour-card').getByRole('button',{name:'Далее',exact:true}).click();
 await q.locator('.ld-tour-card').waitFor({state:'detached'});
 await waitState(q,s=>s.tours.plan?.status==='completed','context progress not saved');
 await q.locator('nav a[href="#overview"]').click();
 await q.getByRole('button',{name:'Начать настоящую тренировку',exact:true}).click();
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
 const other=await newPage();
 await login(other.page,'learner-two','fixture-first-123');
 await changePassword(other.page,'fixture-other-123');
 const otherState=(await api(other.page,'onboarding')).onboarding;
 assert.equal(otherState.welcome,'pending');assert.equal(otherState.tours.main,undefined);
 assert.equal((await api(other.page,'state')).diary.workouts.length,0);
 const report=(await api(admin.page,'onboarding/report')).report;
 assert.equal(report.cohort.eligibleAccounts,2);assert.equal(report.cohort.activated,1);assert.equal(report.tours.main.completed,1);
 assert.ok(!JSON.stringify(report).includes('learner-one'));
 assert.deepEqual(errors,[]);
 console.log('ONBOARDING_REAL_HTTP_MYSQL_BROWSER_TWO_CONTEXTS_ACTIVATION_OK');
}finally{await browser.close();}
