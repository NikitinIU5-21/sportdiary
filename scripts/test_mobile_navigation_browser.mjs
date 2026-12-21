import assert from 'node:assert/strict';import {chromium,devices} from 'playwright';import fs from 'node:fs/promises';import http from 'node:http';
const root='www/mysportdairy.ru/';const state={account:{login:'qa'},offlineOwner:'qa',exercises:[],diary:{workouts:[],plans:[],templates:[]},restSettings:{enabled:false},characterSettings:{enabled:false},coachInfo:{role:false,athletes:[],coaches:[]}};
const server=http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p.startsWith('/api/')){res.setHeader('content-type','application/json');if(p==='/api/navigation/config'){let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);if(state.bottomNavigation&&JSON.stringify(state.bottomNavigation)!==JSON.stringify(body.base)&&JSON.stringify(state.bottomNavigation)!==JSON.stringify(body.items)){res.statusCode=409;res.end(JSON.stringify({error:"Конфликт",bottomNavigation:state.bottomNavigation}));return;}state.bottomNavigation=body.items;res.end(JSON.stringify({bottomNavigation:body.items}));return;}res.end(JSON.stringify(p==='/api/state'?state:p==='/api/onboarding'?{onboarding:{version:1,revision:0,welcome:'legacy',settings:{intro:false,contextual:false,mascot:false},tours:{}}}:p==='/api/body'?{profile:{sex:'male',fields:['weight']},measurements:[],photoPolicy:{mode:'none'},photos:{}}:{}));return;}res.setHeader('content-type',(p.endsWith('.js')||p.endsWith('.mjs'))?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'text/html');res.end(await fs.readFile(root+(p==='/'?'index.html':p.slice(1))));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{browser=await chromium.launch();const base='http://127.0.0.1:'+server.address().port;
for(const config of [devices['iPhone 13'],devices['Pixel 5'],{viewport:{width:320,height:680},isMobile:true,hasTouch:true}]){
 delete state.bottomNavigation;
 const page=await browser.newPage({...config,serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/#overview');const bar=page.locator('.bottom-nav');await bar.waitFor();
 assert.equal(await bar.locator('a,button').count(),5);assert.equal(await page.locator('#sections').isVisible(),false);assert.equal(await page.locator('.sidebar').evaluate(e=>e.getBoundingClientRect().height<100),true);
 assert.equal(await bar.locator('[aria-current=page]').getAttribute('href'),'#overview');
 await bar.locator('a[href="#more"]').click();await page.locator('.more-menu').waitFor();
 assert.equal(await page.locator('.more-row').count(),9);assert.equal(await page.locator('.more-row[href="#recovery"]').count(),1);await page.locator('.more-row[href="#catalog"]').click();await page.getByRole('heading',{name:'Каталог упражнений',exact:true}).waitFor();
 assert.equal(await bar.locator('[aria-current=page]').getAttribute('href'),'#more');
 await bar.locator('a[href="#progress"]').click();await page.locator('.progress-navigation a[href="#progress"][aria-current="page"]').waitFor();
 await page.locator('.progress-navigation a[href="#history"]').click();await page.locator('.progress-navigation a[href="#history"][aria-current="page"]').waitFor();assert.equal(await bar.locator('[aria-current=page]').getAttribute('href'),'#progress');await page.locator('.progress-navigation a[href="#achievements"]').click();
 await page.getByRole('heading',{name:'Достижения',exact:true}).waitFor();
 await bar.locator('[data-action=mobile-start]').click();await page.locator('#editor').waitFor();assert.equal(await bar.count(),0);await page.locator('#editor [name=name]').fill('Проверка черновика');
 await page.locator('.mobile-editor-exit').click();await page.locator('[data-choice=stay]').click();await page.locator('dialog[aria-label="Несохранённые изменения"]').waitFor({state:'detached'});assert.equal(await page.locator('#editor [name=name]').inputValue(),'Проверка черновика');
 await page.locator('.mobile-editor-exit').click();await page.locator('[data-choice=draft]').click();await page.locator('.bottom-nav').waitFor();
 await page.locator('.bottom-nav a[href="#overview"]').click();await page.getByText('Проверка черновика',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('.bottom-nav a[href="#more"]').click();await page.locator('.bottom-configure-link').click();
 await page.locator('#bottom-navigation-builder').waitFor();
 await page.getByRole('button',{name:'Убрать: Мой план',exact:true}).click();
 await page.getByRole('button',{name:'Добавить: Мой зал',exact:true}).click();
 await page.getByRole('button',{name:'Выше: Мой зал',exact:true}).click();
 assert.deepEqual(await page.locator('[data-nb-row]').evaluateAll(nodes=>nodes.map(n=>n.dataset.nbRow)),['overview','gym','progress']);
 await page.locator('.bottom-nav a[href="#gym"]').waitFor();
 await page.waitForFunction(()=>document.querySelector('[data-nb-status]')?.textContent==='Сохранено автоматически');
 await page.locator('.bottom-nav a[href="#more"]').click();
 await page.locator('.more-menu').waitFor();
 await page.locator('.bottom-nav a[href="#gym"]').waitFor();assert.equal(await page.locator('.bottom-nav a[href="#plan"]').count(),0);
 await page.reload();await page.locator('.bottom-nav a[href="#gym"]').waitFor();
 await page.locator('.bottom-nav a[href="#more"]').click();await page.locator('.more-row[href="#plan"]').waitFor();
 await page.locator('.bottom-configure-link').click();await page.getByRole('button',{name:'По умолчанию',exact:true}).click();
 await page.locator('.bottom-nav a[href="#plan"]').waitFor();await page.waitForFunction(()=>document.querySelector('[data-nb-status]')?.textContent==='Сохранено автоматически');
 await page.getByRole('button',{name:'Готово',exact:true}).click();await page.locator('.bottom-nav a[href="#plan"]').waitFor();
 assert.deepEqual(errors,[]);await page.close();
}
// On initial boot an old offline edit must not render before diary data is loaded.
state.bottomNavigation=['body','gym','progress'];
const conflictPage=await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block'}),conflictErrors=[];
conflictPage.on('pageerror',e=>conflictErrors.push(e.message));
await conflictPage.addInitScript(()=>{localStorage.setItem('lift.nav.bottom.pending.v1.qa',JSON.stringify({base:['overview','plan','progress'],items:['history','plan','progress']}));});
await conflictPage.goto(base+'/#overview');
await conflictPage.locator('.bottom-nav a[href="#body"]').waitFor();
assert.deepEqual(conflictErrors,[]);
assert.equal(await conflictPage.evaluate(()=>localStorage.getItem('lift.nav.bottom.pending.v1.qa')),null);
await conflictPage.close();
delete state.bottomNavigation;
const desktop=await browser.newPage({viewport:{width:1280,height:850},serviceWorkers:'block'});await desktop.goto(base+'/#overview');await desktop.locator('#sections').waitFor();assert.equal(await desktop.locator('.bottom-nav').isVisible(),false);assert.equal((await desktop.locator('#sections a[href="#catalog"]').innerText()).trim(),'Каталог упражнений');
const toggle=desktop.locator('[data-action=desktop-nav-toggle]');await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.ok(await desktop.locator('.desktop-collapsed').count());assert.equal(await desktop.locator('.sidebar').evaluate(e=>e.getBoundingClientRect().width),78);
await desktop.locator('#sections a[href="#catalog"]').click();await desktop.getByRole('heading',{name:'Каталог упражнений',exact:true}).waitFor();assert.equal(await toggle.getAttribute('aria-expanded'),'false');
await desktop.reload();await toggle.waitFor();assert.equal(await toggle.getAttribute('aria-expanded'),'false');await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');await desktop.close();

// Recovery: exercise real app routing, coach shortcut, scoped API, and return to own diary.
const trainer=await browser.newPage({viewport:{width:1280,height:850},serviceWorkers:'block'});
const trainerErrors=[],journalRequests=[];
trainer.on('pageerror',e=>trainerErrors.push(e.message));
const athletes=['fixture-athlete-a','fixture-athlete-b'].map(id=>({id,login:id,consent:0,workouts:[],plans:[]}));
const actor={login:'fixture-trainer',accountType:'athlete'};
const energyByOwner={'fixture-athlete-a':2,'fixture-athlete-b':5,'fixture-trainer':3};
await trainer.route('**/api/**',async route=>{
 const req=route.request(),url=new URL(req.url()),athlete=url.searchParams.get('athlete')||'',owner=athlete||actor.login;
 const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 if(url.pathname==='/api/state')return json({...state,account:{login:owner,accountType:'athlete'},actor,offlineOwner:actor.login,coachInfo:{role:true,athletes,coaches:[]}});
 if(url.pathname==='/api/coach/summary')return json({athletes});
 if(url.pathname==='/api/recovery/journal'){
  journalRequests.push({method:req.method(),athlete});
  if(req.method()!=='GET'||!Object.hasOwn(energyByOwner,owner))return json({error:'Forbidden'},403);
  return json({journal:{day:url.searchParams.get('day'),data:{energy:energyByOwner[owner]},revision:1}});
 }
 return route.fallback();
});
await trainer.goto(base+'/#coach');
const recovery=trainer.locator('#recovery-page');
const shortcut=id=>trainer.locator('[data-coach-open="'+id+'"][data-coach-page="recovery"]');
await shortcut(athletes[0].id).click();
await recovery.locator('#dayLog').filter({hasText:'Энергия: 2'}).waitFor();
assert.equal(await trainer.locator('#coach-athlete').inputValue(),athletes[0].id);
for(const id of ['logBtn','sleepBtn','editLog'])assert.equal(await recovery.locator('#'+id).isVisible(),false);
await trainer.locator('#coach-athlete').selectOption(athletes[1].id);
await trainer.waitForURL('**/#overview');
await trainer.locator('#coach-athlete').filter({has:trainer.locator('option[value="'+athletes[1].id+'"]')}).waitFor();
await trainer.locator('#sections a[href="#recovery"]').click();
await recovery.locator('#dayLog').filter({hasText:'Энергия: 5'}).waitFor();
assert.equal(await recovery.locator('#dayLog').filter({hasText:'Энергия: 2'}).count(),0);
for(const id of ['logBtn','sleepBtn','editLog'])assert.equal(await recovery.locator('#'+id).isVisible(),false);
await trainer.locator('#coach-athlete').selectOption('');
await trainer.waitForURL('**/#overview');
await trainer.locator('#sections a[href="#recovery"]').click();
await recovery.locator('#dayLog').filter({hasText:'Энергия: 3'}).waitFor();
assert.equal(await recovery.locator('#editLog').isVisible(),true);
assert.equal(await trainer.locator('#coach-athlete').inputValue(),'');
assert.deepEqual([...new Set(journalRequests.map(r=>r.athlete))].sort(),['',...athletes.map(a=>a.id)].sort());
assert.ok(journalRequests.every(r=>r.method==='GET'));
assert.deepEqual(trainerErrors,[]);
await trainer.close();console.log('RECOVERY_COACH_ROUTING_AND_SCOPE_OK');

console.log('MOBILE_NAVIGATION_OK');
}finally{await browser?.close();server.close();}
