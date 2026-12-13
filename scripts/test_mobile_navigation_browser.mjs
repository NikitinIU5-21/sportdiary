import assert from 'node:assert/strict';import {chromium,devices} from 'playwright';import fs from 'node:fs/promises';import http from 'node:http';
const root='www/mysportdairy.ru/';const state={account:{login:'qa'},offlineOwner:'qa',exercises:[],diary:{workouts:[],plans:[],templates:[]},restSettings:{enabled:false},characterSettings:{enabled:false},coachInfo:{role:false,athletes:[],coaches:[]}};
const server=http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p.startsWith('/api/')){res.setHeader('content-type','application/json');res.end(JSON.stringify(p==='/api/state'?state:p==='/api/onboarding'?{onboarding:{version:1,revision:0,welcome:'legacy',settings:{intro:false,contextual:false,mascot:false},tours:{}}}:p==='/api/body'?{profile:{sex:'male',fields:['weight']},measurements:[],photoPolicy:{mode:'none'},photos:{}}:{}));return;}res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'text/html');res.end(await fs.readFile(root+(p==='/'?'index.html':p.slice(1))));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{browser=await chromium.launch();const base='http://127.0.0.1:'+server.address().port;
for(const config of [devices['iPhone 13'],devices['Pixel 5'],{viewport:{width:320,height:680},isMobile:true,hasTouch:true}]){
 const page=await browser.newPage({...config,serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/#overview');const bar=page.locator('.bottom-nav');await bar.waitFor();
 assert.equal(await bar.locator('a,button').count(),5);assert.equal(await page.locator('#sections').isVisible(),false);assert.equal(await page.locator('.sidebar').evaluate(e=>e.getBoundingClientRect().height<100),true);
 assert.equal(await bar.locator('[aria-current=page]').getAttribute('href'),'#overview');
 await bar.locator('a[href="#more"]').click();await page.locator('.more-menu').waitFor();
 assert.equal(await page.locator('.more-row').count(),8);await page.locator('.more-row[href="#catalog"]').click();await page.getByRole('heading',{name:'Каталог упражнений',exact:true}).waitFor();
 assert.equal(await bar.locator('[aria-current=page]').getAttribute('href'),'#more');
 await bar.locator('a[href="#progress"]').click();await page.locator('.progress-navigation a[href="#progress"][aria-current="page"]').waitFor();
 await page.locator('.progress-navigation a[href="#history"]').click();await page.locator('.progress-navigation a[href="#history"][aria-current="page"]').waitFor();assert.equal(await bar.locator('[aria-current=page]').getAttribute('href'),'#progress');await page.locator('.progress-navigation a[href="#achievements"]').click();
 await page.getByRole('heading',{name:'Достижения',exact:true}).waitFor();
 await bar.locator('[data-action=mobile-start]').click();await page.locator('#editor').waitFor();assert.equal(await bar.count(),0);await page.locator('#editor [name=name]').fill('Проверка черновика');
 await page.locator('.mobile-editor-exit').click();await page.locator('[data-choice=stay]').click();await page.locator('dialog[aria-label="Несохранённые изменения"]').waitFor({state:'detached'});assert.equal(await page.locator('#editor [name=name]').inputValue(),'Проверка черновика');
 await page.locator('.mobile-editor-exit').click();await page.locator('[data-choice=draft]').click();await page.locator('.bottom-nav').waitFor();
 await page.locator('.bottom-nav a[href="#overview"]').click();await page.getByText('Проверка черновика',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);await page.close();
}
const desktop=await browser.newPage({viewport:{width:1280,height:850},serviceWorkers:'block'});await desktop.goto(base+'/#overview');await desktop.locator('#sections').waitFor();assert.equal(await desktop.locator('.bottom-nav').isVisible(),false);assert.equal((await desktop.locator('#sections a[href="#catalog"]').innerText()).trim(),'Каталог упражнений');
const toggle=desktop.locator('[data-action=desktop-nav-toggle]');await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.ok(await desktop.locator('.desktop-collapsed').count());assert.equal(await desktop.locator('.sidebar').evaluate(e=>e.getBoundingClientRect().width),78);
await desktop.locator('#sections a[href="#catalog"]').click();await desktop.getByRole('heading',{name:'Каталог упражнений',exact:true}).waitFor();assert.equal(await toggle.getAttribute('aria-expanded'),'false');
await desktop.reload();await toggle.waitFor();assert.equal(await toggle.getAttribute('aria-expanded'),'false');await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');await desktop.close();
console.log('MOBILE_NAVIGATION_OK');
}finally{await browser?.close();server.close();}
