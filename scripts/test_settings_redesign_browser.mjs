import assert from 'node:assert/strict';import {isWinterSeason,winterCounts,winterEnabled} from '../www/mysportdairy.ru/winter-theme.js';import {chromium} from 'playwright';import fs from 'node:fs/promises';import http from 'node:http';
assert.equal(isWinterSeason('2026-12-14'),false);assert.equal(isWinterSeason('2026-12-15'),true);assert.equal(isWinterSeason('2027-01-14'),true);assert.equal(isWinterSeason('2027-01-15'),false);assert.equal(winterEnabled({winterTheme:false}),false);assert.equal(winterEnabled({}),true);assert.equal(winterCounts([{id:'a',date:'2026-12-10'},{id:'a',date:'2026-12-10'},{id:'b',date:'2026-12-31'}],'2026-12-20').get('2026'),1);
const root='www/mysportdairy.ru/';const state={account:{login:'qa'},offlineOwner:'qa',exercises:[],diary:{workouts:[],plans:[],templates:[]},restSettings:{enabled:true,mode:'timer',seconds:90,auto:true,sound:true,vibration:true,compact:true},characterSettings:{enabled:false},coachInfo:{role:false,athletes:[],coaches:[]}};let saves=[],bodyCalls=0,backupCalls=0,learningSaves=[],failLearning=false;let privacy={coachCount:1,bodyShareCount:1,photoShare:true,providers:['vk'],canUnlink:true},privacyCalls=[];let learning={version:1,revision:0,welcome:"legacy",settings:{intro:false,contextual:false,mascot:false},tours:{},hints:{mode:"smart"}};
const server=http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p.startsWith('/api/')){res.setHeader('content-type','application/json');const parts=[];for await(const chunk of req)parts.push(chunk);const b=parts.length?JSON.parse(Buffer.concat(parts)):null;let data={};if(p==='/api/state')data=state;if(p==='/api/rest/settings'){saves.push(b);state.restSettings=b;data={restSettings:b};}if(p==='/api/onboarding'){if(b?.kind==='winter_theme'){if(failLearning){res.statusCode=409;res.end(JSON.stringify({error:'Конфликт',onboarding:learning}));return;}learning.winterTheme=b.enabled;learning.revision++;}if(b?.kind==='settings'||b?.kind==='hint_mode'){learningSaves.push(b);if(failLearning){res.statusCode=409;res.end(JSON.stringify({error:'Конфликт',onboarding:learning}));return;}if(b.kind==='settings')learning.settings=b.settings;else learning.hints.mode=b.mode;learning.revision++;}data={onboarding:learning};}if(p==='/api/body'){bodyCalls++;data={profile:{sex:'male',fields:['weight']},measurements:[],photoPolicy:{mode:'none'},photos:{}};}if(p==='/api/coach/audit')data={entries:[]};if(p==='/api/personal-backup')backupCalls++;if(p==='/api/privacy'){if(b){privacyCalls.push(b);if(b.action==='revoke-body-sharing')privacy={...privacy,bodyShareCount:0,photoShare:false};if(b.action==='unlink')privacy={...privacy,providers:[]};}data=b?.action==='export'?{export:{format:'mysportdiary-data-export',version:1,account:{login:'qa'},sections:{}}}:privacy;}res.end(JSON.stringify(data));return;}res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(root+(p==='/'?'index.html':p.slice(1))));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{browser=await chromium.launch();const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port;
await page.goto(base+'/#settings');await page.locator('.settings-menu').waitFor();
assert.equal(await page.locator('#content form').count(),0);assert.equal(await page.locator('.settings-row').count(),12);assert.equal(bodyCalls,0);assert.equal(backupCalls,0);
await page.locator('.settings-row[href="#settings-privacy"]').click();await page.locator('#settings-privacy button').first().waitFor();
assert.equal(await page.locator('#settings-privacy').getByRole('heading',{name:'Доступ к замерам и фото'}).count(),1);
assert.equal(await page.locator('[data-analytics-choice=no]').count(),1);
page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Отозвать доступ к замерам и фото'}).click();
await page.waitForFunction(()=>document.querySelector('#settings-privacy')?.textContent.includes('Передача фотографий тренерам: выключена'));
assert.deepEqual(privacyCalls.at(-1),{action:'revoke-body-sharing'});
await page.locator('#settings-privacy').getByLabel('Текущий пароль дневника',{exact:true}).fill('Fixture-password-1');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Отключить VK ID'}).click();
await page.waitForFunction(()=>document.querySelector('#settings-privacy')?.textContent.includes('Внешние аккаунты не привязаны'));
assert.equal(privacyCalls.at(-1).provider,'vk');
const exportButton=page.getByRole('button',{name:'Скачать данные аккаунта'});
const beforeExport=privacyCalls.length;
await exportButton.click();
await page.waitForFunction(()=>document.querySelector('#settings-privacy [role=status]')?.textContent.includes('Введи текущий пароль'));
assert.equal(privacyCalls.length,beforeExport);
await page.getByLabel('Пароль для выгрузки',{exact:true}).fill('Fixture-password-1');
const downloadEvent=page.waitForEvent('download');await exportButton.click();const download=await downloadEvent;
assert.match(download.suggestedFilename(),/^MySportDiary-data-.*\.json$/);
assert.equal(JSON.parse(await fs.readFile(await download.path(),'utf8')).account.login,'qa');
assert.equal(privacyCalls.at(-1).action,'export');

assert.equal(await page.getByRole('button',{name:'Подать заявку на удаление'}).count(),0);
privacy.canRequestDeletion=true;
await page.locator('.page-head a[href="#settings"]').click();await page.locator('.settings-menu').waitFor();
await page.locator('.settings-row[href="#settings-privacy"]').click();
const deleteButton=page.getByRole('button',{name:'Подать заявку на удаление'});
await deleteButton.waitFor();
const beforeDeletion=privacyCalls.length;
await deleteButton.click();
await page.waitForFunction(()=>document.querySelector('#settings-privacy [role=status]')?.textContent.includes('Введи пароль'));
assert.equal(privacyCalls.length,beforeDeletion);
await page.locator('#settings-privacy').getByLabel('Текущий пароль',{exact:true}).fill('Fixture-password-1');
await page.locator('#settings-privacy input[type=text]').fill('УДАЛИТЬ');
page.once('dialog',d=>d.dismiss());await deleteButton.click();
assert.equal(privacyCalls.length,beforeDeletion);
privacy.canRequestDeletion=false;

await page.locator('.page-head a[href="#settings"]').click();await page.locator('.settings-menu').waitFor();
await page.locator('.settings-row[href="#settings-timer"]').click();const form=page.locator('#rest-settings-form');await form.waitFor();await form.locator('[data-timer-preset="120"]').click();await page.waitForFunction(()=>document.querySelector('[data-timer-status]')?.textContent.includes('Сохранено'));assert.equal(saves.at(-1).seconds,120);
await form.locator('[name=enabled]').uncheck();await page.waitForFunction(()=>document.querySelector('[data-timer-status]')?.textContent.includes('Сохранено'));assert.equal(await form.locator('[data-timer-options]').isVisible(),false);assert.equal(saves.at(-1).seconds,120);assert.equal(saves.at(-1).enabled,false);
await page.locator('.page-head a[href="#settings"]').click();await page.locator('.settings-row[href="#settings-backup"]').click();await page.locator('[data-personal-backup]').waitFor();assert.equal(await page.locator('#rest-settings-form').count(),0);
await page.goBack();await page.locator('.settings-menu').waitFor();await page.locator('.settings-row[href="#settings-body"]').click();await page.locator('[data-body-form=profile]').waitFor();assert.equal(await page.locator('.body-tabs').count(),0);assert.equal(await page.locator('[data-body-form=profile] [name=fields]:checked').count(),1);
await page.locator('.page-head a[href="#settings"]').click();await page.locator('.settings-row[href="#settings-learning"]').click();await page.locator('.ld-learning-settings').waitFor();assert.equal(await page.locator('.ld-hint-settings').count(),1);
assert.equal(await page.locator('.ld-learning-settings [name=contextual]').isVisible(),false);
await page.locator('.ld-learning-settings [name=intro]').check();await page.waitForFunction(()=>document.querySelector('.ld-learning-settings [name=contextual]')?.offsetWidth>0&&!document.querySelector('.ld-learning-settings [name=contextual]').disabled);assert.equal(learningSaves.at(-1).settings.intro,true);
await page.locator('[name=smart-hints-mode]').selectOption('off');await page.waitForFunction(()=>document.querySelector('[name=smart-hints-mode]')?.value==='off'&&!document.querySelector('[name=smart-hints-mode]').disabled);assert.equal(learning.hints.mode,'off');
failLearning=true;await page.locator('.ld-learning-settings [name=intro]').uncheck();await page.waitForFunction(()=>document.querySelector('.ld-learning-settings [role=status]')?.textContent.includes('Не сохранено'));assert.equal(await page.locator('.ld-learning-settings [name=intro]').isChecked(),true);assert.equal(learning.settings.intro,true);
failLearning=false;await page.locator('.ld-learning-settings [name=intro]').uncheck();await page.waitForFunction(()=>!document.querySelector('.ld-learning-settings [name=intro]')?.checked&&!document.querySelector('.ld-learning-settings [name=intro]')?.disabled);assert.equal(await page.locator('.ld-learning-settings [name=contextual]').isVisible(),false);assert.equal(await page.locator('[name=smart-hints-mode]').isVisible(),false);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);console.log('SETTINGS_REDESIGN_MOBILE_OK');
await page.clock.setFixedTime(new Date('2026-12-20T12:00:00Z'));await page.goto(base+'/#settings');await page.locator('.winter-settings').waitFor();await page.locator('.winter-garland').waitFor();const winter=page.locator('[name="winter-theme"]');assert.equal(await winter.isChecked(),true);
await winter.uncheck();await page.waitForFunction(()=>document.querySelector('[data-winter-status]')?.textContent.includes('Сохранено'));assert.equal(learning.winterTheme,false);assert.equal(await page.locator('.winter-garland').isVisible(),false);
const second=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,serviceWorkers:'block'});await second.clock.setFixedTime(new Date('2026-12-20T12:00:00Z'));await second.goto(base+'/#overview');await second.locator('.hero').waitFor();assert.equal(await second.locator('.winter-card').isVisible(),false);await second.goto(base+'/#settings');await second.locator('.winter-settings').waitFor();assert.equal(await second.locator('[name="winter-theme"]').isChecked(),false);await second.close();
failLearning=true;await winter.check();await page.waitForFunction(()=>document.querySelector('[data-winter-status]')?.textContent.includes('Не сохранено'));assert.equal(await winter.isChecked(),false);assert.equal(await page.locator('.winter-garland').isVisible(),false);failLearning=false;await winter.check();await page.waitForFunction(()=>document.querySelector('[data-winter-status]')?.textContent.includes('Сохранено'));assert.equal(learning.winterTheme,true);await page.locator('.winter-garland').waitFor();assert.equal(await page.locator('.winter-light').first().evaluate(e=>getComputedStyle(e).animationName),'winter-lamp');await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.winter-light').first().evaluate(e=>getComputedStyle(e).animationName),'none');
await page.locator('.bottom-nav a[href="#overview"]').click();await page.locator('.winter-card').waitFor();assert.equal(await page.locator('.winter-card progress').getAttribute('value'),'0');
for(const hero of [0,1,2]){
 const ok=await page.evaluate(async hero=>{const {mountWinterPortrait}=await import('/winter-theme.js?v=2');return mountWinterPortrait(document.querySelector('[data-winter-portrait]'),{enabled:true,hero});},hero);
 assert.equal(ok,true,'original hero '+hero+' renders');assert.equal(await page.locator('.winter-santa-hat').count(),1);assert.equal(await page.locator('.winter-portrait-art image').evaluate(el=>el.getAttribute('href').startsWith('data:image/webp;base64,')),true);
}
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.locator('.bottom-start').click();await page.locator('#editor').waitFor();assert.equal(await page.locator('.winter-garland').count(),0);assert.deepEqual(errors,[]);console.log('WINTER_THEME_ACCOUNT_AND_BROWSER_OK');

const signup=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'});
const signupErrors=[];signup.on('pageerror',e=>signupErrors.push(e.message));
let enabled=false,authenticated=false,attempts=[],failCode=409,firstName='Кирилл';
await signup.route('**/api/**',async route=>{
 const req=route.request(),p=new URL(req.url()).pathname;
 const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 if(p==='/api/state')return authenticated?json({...state,account:{login:'new-athlete',admin:false,temporary:false,firstName},offlineOwner:'new-athlete'}):json({error:'Войди'},401);
 if(p==='/api/registration'){
  if(req.method()==='GET')return json({enabled});
  attempts.push(req.postDataJSON());
  if(failCode)return json({error:failCode===409?'Этот логин недоступен.':'Слишком много попыток.'},failCode);
  authenticated=true;return json({account:{login:'new-athlete',admin:false,temporary:false}});
 }
 if(p==='/api/profile/name'){firstName=req.postDataJSON().firstName;return json({firstName});}
 if(p==='/api/onboarding')return json({onboarding:learning});
 return json({});
});
await Promise.all([signup.waitForResponse(r=>r.url().endsWith('/api/registration')),signup.goto(base)]);await signup.locator('#access-form').waitFor();
assert.equal(await signup.locator('[data-action=register-mode]').count(),0);
enabled=true;
await signup.reload();await signup.locator('[data-action=register-mode]').click();
const auth=signup.locator('#access-form');
assert.equal(await auth.locator('h1').textContent(),'Создать бесплатный аккаунт');
await auth.locator('[name=firstName]').fill('Кирилл');await auth.locator('[name=login]').fill('new-athlete');
await auth.locator('[name=password]').fill('Fixture-password-1');
await auth.locator('[name=confirm]').fill('Fixture-password-2');
await auth.locator('[type=submit]').click();
await auth.getByText('Пароли не совпадают.').waitFor();
assert.equal(attempts.length,0);
await auth.locator('[name=confirm]').fill('Fixture-password-1');
await auth.locator('[type=submit]').click();
await auth.getByText('Этот логин недоступен.').waitFor();
assert.deepEqual(attempts[0],{login:'new-athlete',password:'Fixture-password-1',confirm:'Fixture-password-1',firstName:'Кирилл'});
failCode=429;await auth.locator('[type=submit]').click();await auth.getByText('Слишком много попыток.').waitFor();
await auth.locator('[data-action=login-mode]').click();await auth.getByRole('heading',{name:'Вход в дневник'}).waitFor();
await auth.locator('[data-action=register-mode]').click();await auth.locator('[name=firstName]').fill('Кирилл');await auth.locator('[name=login]').fill('new-athlete');await auth.locator('[name=password]').fill('Fixture-password-1');await auth.locator('[name=confirm]').fill('Fixture-password-1');
assert.equal(await signup.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
failCode=0;await auth.locator('[type=submit]').click();await signup.locator('.hero').waitFor();
assert.equal(await signup.locator('#access-form').count(),0);
assert.match(await signup.locator('.hero h1').textContent(),/Кирилл/);
await signup.goto(base+'/#settings-account');
const nameForm=signup.locator('#personal-name-form');await nameForm.locator('[name=firstName]').fill('Алексей');await nameForm.locator('[type=submit]').click();
await signup.waitForFunction(()=>document.querySelector('#notification')?.textContent==='Никнейм сохранён');
await signup.goto(base+'/#overview');await signup.locator('.hero h1').filter({hasText:'Алексей'}).waitFor();
assert.deepEqual(signupErrors,[]);
await signup.close();console.log('SELF_REGISTRATION_MOBILE_DISABLED_ERRORS_AND_LOGIN_OK');

}finally{await browser?.close();server.close();}
