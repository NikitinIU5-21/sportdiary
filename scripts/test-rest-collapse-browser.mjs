import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const root=new URL('../www/mysportdairy.ru/',import.meta.url);
const fixture='<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><section id="rest-panel" class="rest-panel"></section>';
const server=http.createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/'){res.setHeader('content-type','text/html');res.end(fixture);return;}
 if(!['/style.css','/rest-timer.js','/rest-ui.js'].includes(path)){res.statusCode=404;res.end();return;}
 res.setHeader('content-type',(path.endsWith('.js')||path.endsWith('.mjs'))?'text/javascript':'text/css');res.end(await fs.readFile(new URL(path.slice(1),root)));
}catch{res.statusCode=500;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{});
 const page=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.clock.install({time:new Date('2026-12-19T10:00:00Z')});
 await page.evaluate(async()=>{
  window.rest=await import('/rest-timer.js');
  window.settings={...rest.defaults,sound:false,vibration:true,seconds:10,compact:true,auto:true};
  window.vibrations=[];Object.defineProperty(navigator,'vibrate',{configurable:true,value:x=>{vibrations.push(x);return true;}});
  window.events=[];document.addEventListener('lift:rest',e=>events.push(e.detail));
  window.mount=(id='qa:test')=>rest.mountRest(document.querySelector('#rest-panel'),settings,id);
  mount();
 });
 const panel=page.locator('#rest-panel'), toggle=panel.locator('[data-rest=compact]'), clock=panel.locator('[data-rest-clock]');
 const start=panel.locator('[data-rest=start]'), hint=panel.locator('.rest-settings-hint');
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await start.isVisible(),true);assert.equal(await panel.locator('[data-rest=reset]').isVisible(),true);assert.equal(await panel.locator('[data-rest=adjust]').first().isVisible(),false);assert.equal(await hint.isVisible(),false);
 await start.click();await page.clock.runFor(2200);await start.click();const timerPaused=await clock.textContent();assert.notEqual(timerPaused,'00:10');await page.clock.runFor(1500);assert.equal(await clock.textContent(),timerPaused);await panel.locator('[data-rest=reset]').click();assert.equal(await clock.textContent(),'00:10');assert.equal(await toggle.getAttribute('aria-expanded'),'false');await page.evaluate(()=>events.length=0);
 await toggle.click();assert.equal(await start.isVisible(),true);assert.equal(await hint.isVisible(),true);assert.equal(await hint.locator('a').getAttribute('href'),'#settings-timer');
 assert.equal(await panel.locator('[data-rest=adjust]').count(),6);
 await panel.locator('[data-rest=adjust][data-seconds="5"]').click();assert.equal(await clock.textContent(),'00:15');
 await panel.locator('[data-rest=reset]').click();
 await panel.locator('[data-rest-duration]').fill('3');await panel.locator('[data-rest=custom]').click();
 await start.click();await toggle.click();await page.clock.runFor(3500);
 assert.equal(await clock.textContent(),'00:00');assert.equal(await page.evaluate(()=>vibrations.length),1);
 assert.deepEqual(await page.evaluate(()=>events),['rest','ready']);
 await page.clock.runFor(1500);assert.equal(await page.evaluate(()=>vibrations.length),1);
 await page.evaluate(()=>mount());assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 await toggle.click();await panel.locator('[data-rest=stopwatch]').click();await start.click();await toggle.click();
 await page.clock.runFor(2200);assert.match(await clock.textContent(),/^00:0[23]$/);
 await start.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');const paused=await clock.textContent();await page.clock.runFor(2000);assert.equal(await clock.textContent(),paused);
 await panel.locator('[data-rest=reset]').click();assert.equal(await clock.textContent(),'00:00');await toggle.click();
 await page.evaluate(()=>{rest.mountRest(null,settings,null);mount();});assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 await page.evaluate(()=>mount('qa:new'));assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 await page.evaluate(()=>rest.autoRest(2));await page.clock.runFor(2300);assert.equal(await clock.textContent(),'00:00');
 for(const width of [320,390]){await page.setViewportSize({width,height:640});assert.equal(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth),true);}
 assert.deepEqual(errors,[]);console.log('REST_COLLAPSE_BROWSER_OK');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
