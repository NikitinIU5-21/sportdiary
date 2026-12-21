import assert from 'node:assert/strict';
import {chromium,webkit,devices} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve('www/mysportdairy.ru');
const html='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/onboarding.css?v=7"><link rel="stylesheet" href="/motivator.css?v=5.0.5"><body><div id="app"><main id="content"><header class="page-head"><h1>Мой план</h1><button class="button" data-action="new" data-value="plan" data-tour-id="plan-create">Настоящий план</button></header><div class="plan-calendar" data-tour-id="plan-calendar">Календарь</div><div data-detailed-loadmap data-tour-id="plan-load">Карта нагрузки</div></main></div><script type="module" src="/fixture.js"></script></body></html>';
const fixture=await readFile(new URL('./onboarding-browser-fixture.mjs',import.meta.url),'utf8');
const mime={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/'){res.setHeader('content-type','text/html');res.end(html);return;}
  if(path==='/fixture.js'){res.setHeader('content-type','text/javascript');res.end(fixture);return;}
  const file=resolve(root,'.'+decodeURIComponent(path));if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
  res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
try{
 for(const profile of ['desktop','android','ios']){
  const browser=await (profile==='ios'?webkit:chromium).launch({headless:true});
  try{
   const context=await browser.newContext(profile==='ios'?{...devices['iPhone 13']}:profile==='android'?{...devices['Pixel 7']}:{viewport:{width:1280,height:900}});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url);await page.waitForFunction(()=>window.ready);
   const practice=page.locator('.ld-practice'),card=page.locator('.ld-tour-card');
   const step=async n=>{await page.waitForFunction(n=>document.querySelector('.ld-tour-progress')?.textContent==='Шаг '+n+' из 8',n);};
   const click=async name=>practice.getByRole('button',{name,exact:true}).click();
   await page.locator('[data-onboarding-start]').click();
   await step(1);await click('Начать тренировку');
   await step(2);await click('Выбрать из каталога');
   await step(3);await practice.getByRole('searchbox').fill('нет такого');assert.match(await practice.innerText(),/Упражнения не найдены/);await practice.getByRole('searchbox').fill('жим');await click('Добавить: Жим штанги лёжа');
   await step(4);
   await card.getByRole('button',{name:'Позже',exact:true}).click();
   await practice.waitFor({state:'detached'});
   await page.locator('[data-onboarding-start]').click();
   await step(4);await practice.getByLabel(/^Вес, кг:/).fill('40');await practice.getByLabel(/^Повторы:/).fill('12');await practice.locator('.set-completion').click();
   await step(5);await click('Добавить подход');await practice.getByLabel(/^Вес, кг:/).fill('42.5');await practice.getByLabel(/^Повторы:/).fill('10');await practice.locator('.set-completion').click();
   await step(6);assert.equal(await practice.locator('[data-rest-clock]').innerText(),'01:30');assert.equal(await practice.locator('[data-rest="reset"]').isDisabled(),true);await click('Старт');
   await step(7);await click('Завершить тренировку');
   await step(8);assert.match(await practice.innerText(),/905 кг/);await click('Завершить знакомство');
   await practice.waitFor({state:'detached'});
   await page.evaluate(()=>window.syncClient.progress.flush());
   assert.equal(await page.evaluate(()=>window.syncClient.progress.read('main').status),'completed');
   assert.equal(await page.locator('#app').evaluate(n=>n.inert),false);
   await page.locator('.ld-practice-entry').getByRole('button',{name:'Начать настоящую тренировку',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.realWrites),0);
   await page.locator('.ld-practice-entry').getByRole('button',{name:'Начать настоящую тренировку',exact:true}).click();
   assert.equal(await page.evaluate(()=>window.realWrites),1);await page.evaluate(()=>{window.realWrites=0;});
   await page.evaluate(()=>window.showContext());
   await page.locator('.ld-context-entry button').first().click();await card.waitFor();
   assert.equal(await page.locator('#app').evaluate(n=>n.inert),true);
   const hit=await page.locator('[data-action=new]').evaluate(n=>{const r=n.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===n||n.contains(hit)});
   assert.equal(hit,false,'real action must be blocked');
   for(let i=0;i<3;i++)await card.getByRole('button',{name:'Далее',exact:true}).click();
   await card.waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.realWrites),0);
   assert.equal(await page.locator('#app').evaluate(n=>n.inert),false);
   let contextualCount=3;
   for(const [section,count] of Object.entries({catalog:4,history:2,progress:3,achievements:3,body:4,coach:3,templates:3,character:2})){
    await page.evaluate(section=>window.openContextFixture(section),section);
    await page.locator('.ld-context-entry button').first().click();
    for(let n=0;n<count;n++){
     await page.locator('.ld-tour-outline').waitFor({state:'visible'});
     assert.equal(await page.locator('.ld-tour-notice').evaluate(n=>n.hidden||!n.textContent.includes('недоступен')),true,section+' target missing');
     await card.getByRole('button',{name:'Далее',exact:true}).click();
     contextualCount++;
    }
    await card.waitFor({state:'detached'});
   }
   assert.equal(contextualCount,27);
   if(profile==='desktop'){
    for(const hero of [0,1,2]){
     assert.equal(await page.evaluate(hero=>window.testCharacter(hero),hero),true,'original hero failed '+hero);
     await page.locator('.ld-tour-guide .char-rig').waitFor({state:'attached'});
     await page.waitForFunction(()=>document.querySelector('.ld-tour-guide .char-rig')?.dataset.motion==='wave');
     await page.evaluate(()=>window.clearCharacter());
     assert.equal(await page.locator('.ld-tour-guide').count(),0);
    }
   }
   assert.deepEqual(errors,[]);
   console.log('ONBOARDING_BROWSER_OK',profile);
  }finally{await browser.close();}
 }
}finally{await new Promise(r=>server.close(r));}
