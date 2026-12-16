import assert from 'node:assert/strict';
import {chromium,webkit,devices} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const root='www/mysportdairy.ru/';
const token='a'.repeat(32),unknown='f'.repeat(32),other='b'.repeat(32);
const bench={id:'bench',name:'Жим штанги лёжа',group:'Грудь',description:'Техника жима',tracking:'strength'};
const squat={id:'squat',name:'Приседания со штангой',group:'Ноги',description:'Техника приседания',tracking:'strength'};
const history={id:'fixture-history',name:'Предыдущий жим',date:'2025-01-02',createdAt:'2025-01-02T10:00:00Z',items:[{id:'bench',tracking:'strength',sets:[{kg:40,reps:10}]}]};
const state={account:{login:'qa',admin:false,temporary:false},offlineOwner:'qa',exercises:[bench,squat],diary:{workouts:[history],plans:[],templates:[]},restSettings:{enabled:false},characterSettings:{enabled:false},coachInfo:{role:false,athletes:[],coaches:[]}};
const docs={version:'fixture-v1',revision:'a'.repeat(64),paths:{terms:'/legal/terms.html',privacy:'/legal/privacy.html',consent:'/legal/consent.html'}};
let signed=false,revoked=false,analyticsEnabled=true,events=[],signups=[],records=[],publicSignup=true,pilotSignup=false,pilotPosts=[],pilotOAuthReads=[];
const card={code:'MSD-000001',gym:'Тестовый зал',name:'Тестовый тренажёр',brand:'Test',model:'A',zone:'Силовая',groups:['Грудь'],resistance:'Блочный',setup:'Настрой сиденье',photoCount:0,exercises:[{id:'bench',name:bench.name,description:bench.description}]};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost'),p=url.pathname;
 if(p.startsWith('/api/')){
  const parts=[];for await(const chunk of req)parts.push(chunk);const b=parts.length?JSON.parse(Buffer.concat(parts)):null;
  const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');res.end(JSON.stringify(data));};
  if(p==='/api/state')return signed?json(state):json({error:'Войди в дневник.'},401);
  if(p==='/api/registration'){if(req.method==='GET')return json(publicSignup?{enabled:true,documents:docs}:{enabled:false});if(!publicSignup)return json({error:'Недоступно'},403);signups.push(b);signed=true;return json({account:state.account});}
  if(p==='/api/test-registration'){if(req.method==='GET')return json(pilotSignup?{enabled:true,documents:docs}:{enabled:false});if(!pilotSignup)return json({error:'Недоступно'},403);pilotPosts.push(b);signed=true;return json({account:state.account});}
  if(/^\/api\/auth\/(yandex|vk)\/test-status$/.test(p)){pilotOAuthReads.push(p);return json({enabled:pilotSignup,notice:{path:'/legal/oauth.html',revision:'a'.repeat(64)}});}
  if(p==='/api/login'){signed=true;return json({account:state.account});}
  if(p==='/api/gym/qr/public')return url.searchParams.get('token')!==token||revoked?json({error:'QR-паспорт недоступен.'},404):json({...card,analyticsEnabled});
  if(p==='/api/gym/qr/analytics/event'){events.push(b);return json({counted:true});}
  if(p==='/api/record'){records.push(b);return json({ok:true});}
  if(p==='/api/onboarding')return json({onboarding:{version:1,revision:0,welcome:'legacy',settings:{intro:false,contextual:false,mascot:false},tours:{}}});
  if(p==='/api/auth/yandex/status'||p==='/api/auth/vk/status')return json({enabled:false});
  return json({});
 }
 res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'text/html');
 res.end(await fs.readFile(root+(p==='/'||p==='/test-registration'?'index.html':p.slice(1))));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const engine=process.env.QR_ENGINE==='webkit'?webkit:chromium;
let browser;
try{
 browser=await engine.launch();
 const base='http://127.0.0.1:'+server.address().port,href=base+'/#gym-qr/'+token;
 const config=process.env.QR_ENGINE==='webkit'?devices['iPhone 13']:devices['Pixel 5'];
 const page=await browser.newPage({...config,serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
 await page.goto(href);
 await page.getByRole('heading',{name:card.name,exact:true}).waitFor();
 assert.equal(await page.locator('[data-qr-add]').count(),0);
 assert.equal(await page.locator('[data-qr-analytics-consent]').isChecked(),false);
 assert.match(await page.locator('#public-qr-card').innerText(),/без логинов и идентификаторов аккаунтов/);
 assert.equal(events.length,0);
 const counted=page.waitForResponse(r=>r.url().includes('/api/gym/qr/analytics/event'));
 await page.locator('[data-qr-analytics-consent]').check();await counted;
 assert.equal(events.filter(e=>e.event==='open').length,1);
 await page.locator('[data-qr-auth=register]').click();
 await page.locator('#access-form[data-auth-mode=register]').waitFor();
 await page.locator('#access-form [name=login]').fill('qa-fixture');
 await page.locator('#access-form [name=password]').fill('Fixture-password-1');
 await page.locator('#access-form [name=confirm]').fill('Fixture-password-1');
 assert.equal(await page.locator('#access-form input[type=checkbox]').count(),1);
 await page.locator('#access-form [name=consent]').check();
 await page.locator('#access-form button[type=submit]').click();
 await page.locator('[data-qr-add]').waitFor();
 assert.equal(signups.length,1);assert.equal(signups[0].qrToken,token);assert.equal(signups[0].qrAnalyticsConsent,true);
 assert.equal(new URL(page.url()).hash,'#gym-qr/'+token);
 assert.match(await page.locator('#public-qr-card').innerText(),/40/);
 // Seed a separate existing autosaved workout using the same account's storage contract.
 await page.evaluate(()=>{const id='qr-fixture-draft';localStorage.setItem('lift-diary.draft.v1.qa:'+id,JSON.stringify({id,kind:'workout',name:'Текущая тренировка',date:'2026-12-15',editing:false,shared:false,items:[{id:'squat',tracking:'strength',sets:[{kg:60,reps:8,completed:true}]}],updatedAt:Date.now(),createdAt:'2026-12-15T10:00:00Z'}));});
 await page.reload();await page.locator('[data-qr-target]').waitFor();
 assert.equal(await page.locator('[data-qr-add]').isDisabled(),true);
 await page.locator('[data-qr-target]').selectOption('qr-fixture-draft');
 await page.locator('[data-qr-add]').click();await page.locator('#editor').waitFor();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('lift-diary.draft.v1.qa:qr-fixture-draft')));
 assert.equal(saved.items.length,2);assert.equal(saved.items[0].sets[0].kg,60);assert.equal(saved.items[0].sets[0].completed,true);
 assert.deepEqual(saved.items[1].sets,[{kg:null,reps:null}]);assert.equal(records.length,0);
 // Opening the same passport again must not duplicate the exercise or overwrite the draft.
 await page.reload();await page.locator('[data-qr-target]').selectOption('qr-fixture-draft');await page.locator('[data-qr-add]').click();await page.locator('#editor').waitFor();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lift-diary.draft.v1.qa:qr-fixture-draft')).items.length),2);
 // A token revoked after rendering must be rejected before the app creates a draft.
 await page.reload();await page.locator('[data-qr-target]').selectOption('new');revoked=true;await page.locator('[data-qr-add]').click();
 await page.waitForFunction(()=>document.querySelector('[data-qr-error]')?.textContent.includes('недоступен'));
 assert.equal(await page.locator('#editor').count(),0);
 await page.reload();await page.getByRole('heading',{name:'QR-паспорт недоступен',exact:true}).waitFor();
 assert.deepEqual(errors,[]);await page.close();
 // Guest opt-out: no analytics payload when the registration form is submitted.
 signed=false;revoked=false;const guest=await browser.newPage({...config,serviceWorkers:'block'});guest.setDefaultTimeout(15000);
 await guest.goto(href);await guest.locator('[data-qr-auth=register]').click();await guest.locator('#access-form[data-auth-mode=register]').waitFor();
 await guest.locator('#access-form [name=login]').fill('qa-opt-out');await guest.locator('#access-form [name=password]').fill('Fixture-password-2');await guest.locator('#access-form [name=confirm]').fill('Fixture-password-2');
 assert.equal(await guest.locator('#access-form input[type=checkbox]').count(),1);
 await guest.locator('#access-form [name=consent]').check();
 await guest.locator('#access-form button[type=submit]').click();await guest.locator('[data-qr-add]').waitFor();
 assert.equal(Object.hasOwn(signups.at(-1),'qrToken'),false);assert.equal(Object.hasOwn(signups.at(-1),'qrAnalyticsConsent'),false);
 await guest.goto(base+'/#gym-qr/'+unknown);await guest.getByRole('heading',{name:'QR-паспорт недоступен',exact:true}).waitFor();await guest.close();
 // Production gate: disabled analytics must not render consent or send an event.
 signed=false;analyticsEnabled=false;const disabled=await browser.newPage({...config,serviceWorkers:'block'});const before=events.length;
 await disabled.goto(href);await disabled.getByRole('heading',{name:card.name,exact:true}).waitFor();
 assert.equal(await disabled.locator('[data-qr-analytics-consent]').count(),0);
 assert.equal(events.length,before);await disabled.close();
 // Unlisted pilot: no ordinary signup or social entry points, full account creation on its own route.
 signed=false;publicSignup=false;pilotSignup=true;const pilotPage=await browser.newPage({...config,serviceWorkers:'block'});
 const publicCheck=pilotPage.waitForResponse(r=>r.url().endsWith('/api/registration'));await pilotPage.goto(base+'/');await pilotPage.locator('#access-form[data-auth-mode=login]').waitFor();await publicCheck;
 assert.equal(await pilotPage.locator('[data-action=register-mode]').count(),0);
 assert.equal(await pilotPage.locator('[data-yandex-login]').isVisible(),false);
 assert.equal(await pilotPage.locator('[data-vk-login]').isVisible(),false);
 await pilotPage.goto(base+'/test-registration');await pilotPage.locator('#access-form[data-auth-mode=register]').waitFor();
 await pilotPage.locator('[data-yandex-login]').waitFor({state:'visible'});await pilotPage.locator('[data-vk-login]').waitFor({state:'visible'});
 assert.equal(pilotOAuthReads.length,2);
 await pilotPage.locator('#access-form [name=login]').fill('qa-pilot');await pilotPage.locator('#access-form [name=password]').fill('Fixture-password-3');await pilotPage.locator('#access-form [name=confirm]').fill('Fixture-password-3');await pilotPage.locator('#access-form [name=consent]').check();
 const created=pilotPage.waitForResponse(r=>r.url().endsWith('/api/test-registration')&&r.request().method()==='POST');await pilotPage.locator('#access-form button[type=submit]').click();assert.equal((await created).status(),200);assert.equal(pilotPosts.length,1);
 await pilotPage.close();signed=false;pilotSignup=false;const closed=await browser.newPage({...config,serviceWorkers:'block'});await closed.goto(base+'/test-registration');await closed.getByText('Тестовая регистрация пока недоступна.',{exact:false}).waitFor();assert.equal(await closed.locator('#access-form[data-auth-mode=register]').count(),0);await closed.close();
 console.log('GYM_QR_BROWSER_GUEST_REGISTRATION_DRAFT_REVOCATION_OK '+(process.env.QR_ENGINE||'chromium'));
}finally{await browser?.close();server.close();}
