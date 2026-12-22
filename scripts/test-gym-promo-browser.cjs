const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../www/mysportdairy.ru');
const club={id:'alpha',name:'Клуб QA',location:'Fixture',archived:false},other={id:'beta',name:'Второй QA',archived:false};
let revision=1,settings={enabled:false,show_qr:false,show_gym:false,show_program:false,title:'QA',body:'QA body',cta:'QA CTA',contact:'',link:''},posts=[],deny=false;
const catalog=[{id:'bench',name:'Жим QA',group:'Грудь',tracking:'strength'}];
const machine={id:'machine',gymId:'alpha',name:'Станок QA',brand:'QA',model:'A',zone:'QA',groups:['Грудь'],resistance:'Блочный',quantity:1,verified:true,archived:false,exerciseIds:['bench'],photoCount:0};
const record={id:'plan',name:'План QA',items:[{id:'bench',tracking:'strength',sets:[{kg:10,reps:5}]}]};
function payload(){return {gyms:[{...club,promotion:settings.enabled&&settings.show_gym?settings:null,programPromotion:settings.enabled&&settings.show_program?settings:null},other],machines:[machine]}}
const html='<!doctype html><meta charset=utf-8><style>body{font:16px sans-serif;max-width:680px;margin:auto}section,aside{padding:10px;border:1px solid #ccc}label{display:block}textarea{display:block}</style><main id="root"></main><script type=module>import {mountClubAdmin} from "./club-admin.js";import {mountGym,mountGymExercise} from "./gym.js";import {mountWorkoutGymFit} from "./gym-workout-fit-ui.js";const root=document.querySelector("#root");const catalog='+JSON.stringify(catalog)+',record='+JSON.stringify(record)+';const mode=new URL(location.href).searchParams.get("mode");if(mode==="admin")mountClubAdmin(root);else if(mode==="gym")mountGym(root,{fitScope:"qa",catalog,onExercise:id=>{root.innerHTML="";mountGymExercise(root,id,{exercise:catalog[0],scope:"qa"})}});else{const slot=document.createElement("div");root.append(slot);mountWorkoutGymFit(slot,{scope:"qa",catalog,sources:()=>[{record,origin:"personal"}],load:()=>fetch("/api/gym").then(r=>r.json()),valid:()=>true,mode,apply:result=>{window.applied=result;}});}</script>';
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost'),p=u.pathname;
 const json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))};
 if(p.startsWith('/api/')){let chunks=[];for await(const c of req)chunks.push(c);let b=chunks.length?JSON.parse(Buffer.concat(chunks)):null;if(b)posts.push({p,b});
 if(p==='/api/gym/admin')return json({gyms:[club],machines:[machine]});
 if(p==='/api/gym/access/admin')return json({gym:club,codes:[],memberships:[]});
 if(p==='/api/gym/promo/admin'){if(req.method==='GET')return json({...settings,revision});if(deny||b.revision!==revision)return json({error:'Конфликт ревизии'},409);assert.equal(b.gym,'alpha');settings=b.settings;return json({...settings,revision:++revision});}
 if(p==='/api/gym/promo/report')return json({rows:[{placement:'gym',impressions:4,clicks:1,ctr:25}]});
 if(p==='/api/gym/access/mine')return json({gyms:[{...club,status:'active'}]});
 if(p==='/api/gym')return json(payload());
 if(p==='/api/gym/promo/event')return json({counted:true});
 return json({error:'Unknown fixture endpoint '+p},404);}
 if(p==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(html);}
 const file=path.join(root,p);if(!file.startsWith(root+'/'))throw Error('invalid path');res.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});res.end(await fs.readFile(file));
 }catch(e){console.error(e);res.end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
try {browser=await chromium.launch();const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});page.setDefaultTimeout(7000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
const promo='aside[aria-label="Персональные тренировки"]',goto=mode=>page.goto(base+'/?mode='+mode);
await goto('admin');
const editor=page.locator('[data-club-promo]');await editor.locator('textarea[name=title]').waitFor();assert.equal(await editor.locator('[name=enabled]').isChecked(),false);
for(const field of ['enabled','show_qr','show_gym','show_program'])await editor.locator('[name='+field+']').check();
await editor.locator('[name=title]').fill('Персональная QA <script>');await editor.locator('[name=body]').fill('Текст QA');await editor.locator('[name=cta]').fill('Запись');await editor.locator('[name=contact]').fill('Стойка QA');
assert.match(await editor.locator('[data-promo-preview]').innerText(),/Персональная QA <script>/);assert.equal(await editor.locator('[data-promo-preview] script').count(),0);
await editor.getByRole('button',{name:'Сохранить рекламу'}).click();await page.getByText('Настройки сохранены.').waitFor();
assert.equal(settings.title,'Персональная QA <script>');assert.equal(revision,2);assert.equal(posts.at(-1).b.revision,1);
await page.reload();await editor.locator('[name=title]').waitFor();assert.equal(await editor.locator('[name=title]').inputValue(),settings.title);
deny=true;await editor.getByRole('button',{name:'Сохранить рекламу'}).click();await page.getByText('Конфликт ревизии').waitFor();deny=false;
await page.locator('[data-promo-report]').getByText(/CTR 25%/).first().waitFor();console.log('PASS admin edit, preview, save, reload, revision conflict, report');
await goto('gym');await page.locator('[data-gym-filter=gymId]').waitFor();await page.locator('[data-gym-filter=gymId]').selectOption('alpha');await page.locator(promo).waitFor();assert.match(await page.locator(promo).innerText(),/Персональная QA/);assert.equal(await page.locator(promo).evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('[data-gym-list]'))&Node.DOCUMENT_POSITION_FOLLOWING)),true,'promotion precedes equipment');
assert.equal(await page.locator(promo+' input').isChecked(),false);await page.locator('[data-gym-filter=gymId]').selectOption('beta');assert.equal(await page.locator(promo).count(),0);await page.locator('[data-gym-filter=gymId]').selectOption('alpha');await page.locator('[data-gym-action=detail]').click();assert.equal(await page.locator(promo).count(),0);
await page.locator('details summary').click();await page.locator('[data-gym-action=exercise]').click();await page.getByText('На чём выполнять').waitFor();assert.equal(await page.locator(promo).count(),0);
console.log('PASS My Gym club-specific promotion and exercise detail');
await goto('start');await page.locator('[data-fit-gym]:enabled').waitFor();await page.locator('[data-fit-gym]').selectOption('alpha');await page.locator(promo).waitFor();assert.equal(await page.locator(promo).evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('[data-fit-apply]'))&Node.DOCUMENT_POSITION_FOLLOWING)),true,'promotion precedes programs');await page.locator('details summary').click();await page.locator('[data-fit-apply]').click();assert.equal(await page.evaluate(()=>window.applied.items[0].id),'bench');await page.locator('[data-fit-gym]').selectOption('beta');assert.equal(await page.locator(promo).count(),0);
await goto('append');await page.locator('[data-fit-gym]:enabled').waitFor();await page.locator('[data-fit-gym]').selectOption('alpha');await page.locator('details summary').click();assert.equal(await page.locator(promo).count(),0);await page.locator('[data-fit-apply]').click();assert.equal(await page.evaluate(()=>window.applied.items[0].id),'bench');console.log('PASS start selection shows ad; append during workout does not');
assert.deepEqual(errors,[]);console.log('ALL_LOCAL_BROWSER_ACCEPTANCE_PASS');
}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
