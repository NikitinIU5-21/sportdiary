import assert from 'node:assert/strict';
import {chromium,webkit,devices} from 'playwright';
const profile=process.env.MAP_PROFILE||'desktop';
const browser=await (profile==='ios'?webkit:chromium).launch({headless:true});
const context=await browser.newContext(profile==='ios'?{...devices['iPhone 13']}:profile==='android'?{...devices['Pixel 7']}:{viewport:{width:1280,height:900}});
try{
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await context.addInitScript(()=>{window.violations=[];document.addEventListener('securitypolicyviolation',e=>window.violations.push(e.effectiveDirective+':'+e.blockedURI));});
 const url='http://127.0.0.1:8766';
 await page.goto(url+'/plan-map-test.html');
 const host=page.locator('[data-detailed-loadmap]');
 const clickMuscle=async name=>{const target=host.getByRole('button',{name}).locator('path').first();if(profile==='desktop')await target.click();else await target.tap();};
 await host.getByRole('heading',{name:'Карта нагрузки'}).waitFor();
 assert.equal(await host.locator('.loadmap-stat strong').first().textContent(),'6 подх.');
 assert.equal(await host.locator('.loadmap-stat strong').last().textContent(),'3 подх.');
 await host.getByRole('button',{name:/Верх груди ·/}).focus();
 await page.keyboard.press('Enter');
 assert.match(await host.locator('.loadmap-info').innerText(),/Жим штанги лёжа/);
 assert.equal(await host.locator('.loadmap-info').getByRole('heading',{name:'Верх груди'}).count(),1);
 await host.getByRole('button',{name:'Сзади',exact:true}).click();
 await clickMuscle(/Трицепс ·/);
 assert.match(await host.locator('.loadmap-info').innerText(),/100%/);
 await host.getByRole('button',{name:'Факт',exact:true}).click();
 await host.getByRole('button',{name:'День',exact:true}).click();
 assert.equal(await host.locator('.loadmap-stat strong').first().textContent(),'0 подх.');
 assert.equal(await host.locator('.loadmap-stat strong').last().textContent(),'3 подх.');
 await host.getByRole('button',{name:'Группы',exact:true}).click();
 assert.equal(await host.locator('.loadmap-zone').count()>10,true);
 await host.getByRole('button',{name:'Мышцы',exact:true}).click();
 await host.getByLabel('Выбрать отдельную мышцу').selectOption('transversus_abdominis');
 assert.match(await host.locator('.loadmap-info').innerText(),/не выделена на поверхностном силуэте/);
 await host.getByRole('button',{name:'Цикл',exact:true}).click();
 await host.getByLabel('От',{exact:true}).fill('2026-12-07');
 await host.getByLabel('До',{exact:true}).fill('2026-12-09');
 await host.getByRole('button',{name:'Применить'}).click();
 assert.equal(await host.locator('.loadmap-stat strong').first().textContent(),'4 подх.');
 assert.equal(await host.locator('.loadmap-stat strong').last().textContent(),'3 подх.');
 await host.getByLabel('До',{exact:true}).fill('2026-12-01');
 await host.getByRole('button',{name:'Применить'}).click();
 assert.match(await host.innerText(),/Некорректный диапазон/);
 await host.getByRole('button',{name:'Неделя',exact:true}).click();
 await page.locator('[data-planner=date][data-value="2026-12-09"]').click();
 assert.equal(await host.getByRole('button',{name:'Факт',exact:true}).getAttribute('aria-pressed'),'true');
 assert.equal(await host.locator('.loadmap-stat strong').first().textContent(),'6 подх.');
 // Exact shell resources must already be in the actual service worker cache.
 await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('PWA activation timeout')),90000))]);});
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,{},{timeout:20000});
 const missing=await page.evaluate(async()=>{const out=[];for(const p of ['/plan-map.js?v=1','/plan-map-engine.js?v=1','/plan-map-art.js?v=1','/style.css?v=20261208-loadmap1','/planner.js?v=20261208-loadmap1'])if(!await caches.match(p))out.push(p);return out;});
 assert.deepEqual(missing,[]);
 console.log('PLAN_MAP_ONLINE_AND_CACHE_OK',profile);
 // Disconnect the real origin, rather than using WebKit's emulated offline
 // flag (which can prevent even service-worker-intercepted fetches).
 const serverPid=Number(process.env.MAP_SERVER_PID);
 assert(Number.isSafeInteger(serverPid)&&serverPid>1,'isolated server process group required');
 process.kill(-serverPid,'SIGTERM');
 let stopped=false;
 for(let i=0;i<30;i++){
  try{await fetch(url+'/plan-map-test.html',{signal:AbortSignal.timeout(1000)});}
  catch{stopped=true;break;}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 assert(stopped,'Apache origin must be unreachable before offline checks');
 const offlineModules=await page.evaluate(async()=>Promise.all(['/plan-map.js?v=1','/plan-map-engine.js?v=1','/plan-map-art.js?v=1'].map(async p=>(await fetch(p)).ok)));
 assert.deepEqual(offlineModules,[true,true,true]);
 console.log('PLAN_MAP_OFFLINE_NETWORK_DISCONNECTED_OK',profile);
 await host.getByRole('button',{name:'Спереди',exact:true}).click();
 await host.getByRole('button',{name:'План',exact:true}).click();
 await clickMuscle(/Верх груди ·/);
 assert.match(await host.locator('.loadmap-info').innerText(),/Жим штанги лёжа/);
 assert.deepEqual(await page.evaluate(()=>window.violations),[]);
 assert.deepEqual(errors,[]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'page overflows viewport');
 await host.screenshot({path:'plan-map-preview-'+profile+'.png'});
 console.log('PLAN_MAP_BROWSER_OK',profile);
}finally{await browser.close();}
