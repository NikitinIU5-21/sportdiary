import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const root=new URL('../www/mysportdairy.ru/',import.meta.url);
const server=http.createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/'){res.setHeader('content-type','text/html');res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'");res.end('<meta name="viewport" content="width=device-width, initial-scale=1"><main id="recovery"></main>');return;}
 if(!/^\/recovery-[a-z-]+\.mjs$/.test(path)&&path!=='/recovery.css'){res.statusCode=404;res.end();return;}
 res.setHeader('content-type',path.endsWith('.mjs')?'text/javascript':'text/css');res.end(await fs.readFile(new URL(path.slice(1),root)));
}catch{res.statusCode=500;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];await page.addInitScript(()=>{window.recoveryCspViolations=[];document.addEventListener('securitypolicyviolation',e=>window.recoveryCspViolations.push(e.violatedDirective));});page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(async()=>{
  const {mountRecovery}=await import('/recovery-ui.mjs');
  const records=new Map();window.recoveryFixture=records;
  mountRecovery(document.querySelector('#recovery'),{today:new Date(2026,11,21,12),loadSource:{workouts:[{date:'2026-12-20',items:[{id:'bench',sets:[{reps:8}]}]}],getExercise:id=>({id}),areaOptions:[['chest','Грудь']],exerciseAnatomicalAreas:(e,role)=>role==='primary'?['chest']:[],activityKind:()=> 'strength'},journalApi:{
   read:async day=>records.get(day)??null,
   save:async(day,data,revision)=>{if((records.get(day)?.revision??0)!==revision)throw Object.assign(new Error('Conflict'),{status:409});records.set(day,{day,data,revision:revision+1});},
   remove:async day=>records.delete(day)
  }});
 });
 const host=page.locator('#recovery');
 await host.locator('[data-muscle="0"]').click();
 await host.locator('#muscleDetail').filter({hasText:'Последняя нагрузка: 1 дн. назад'}).waitFor();
 assert.ok(Number(await host.locator('.bar rect').first().getAttribute('width'))>0);
 assert.ok(await host.locator('.recovery-daybar rect').evaluateAll(nodes=>nodes.some(n=>Number(n.getAttribute('height'))>0)));
 assert.equal(await host.locator('[style]').count(),0);
 await host.locator('#recs').filter({hasText:'Недавняя нагрузка: Грудь'}).waitFor();
 await host.locator('#logBtn').click();
 await host.locator('input[name=sleepMinutes]').fill('450');
 await host.locator('input[name=sleepQuality]').fill('2');
 await host.locator('input[name=energy]').fill('4');
 await host.getByRole('button',{name:'Сохранить',exact:true}).click();
 await host.locator('#sleepValue').filter({hasText:'7 ч 30 мин'}).waitFor();
 await host.locator('#recs').filter({hasText:'низкое качество сна'}).waitFor();
 await host.locator('[data-day="20"]').click();
 await host.locator('#dayLog').filter({hasText:'Нет записи'}).waitFor();
 await host.locator('#recs').filter({hasText:'Заполни дневник'}).waitFor();
 await host.locator('[data-day="21"]').click();
 await host.locator('#sleepBtn').click();
 assert.equal(await host.locator('input[name=energy]').inputValue(),'4');
 await host.locator('input[name=energy]').fill('5');
 await host.getByRole('button',{name:'Сохранить',exact:true}).click();
 await host.locator('#dayLog').filter({hasText:'Энергия: 5'}).waitFor();
 await host.locator('#editLog').click();
 await page.evaluate(()=>{const day='2026-12-21';const old=window.recoveryFixture.get(day);window.recoveryFixture.set(day,{...old,revision:old.revision+1,data:{...old.data,energy:3}});});
 await host.locator('input[name=energy]').fill('2');
 await host.getByRole('button',{name:'Сохранить',exact:true}).click();
 const reload=host.getByRole('button',{name:'Загрузить актуальную запись'});await reload.waitFor();
 assert.equal(await host.getByRole('button',{name:'Сохранить',exact:true}).isDisabled(),true);
 page.once('dialog',d=>d.accept());await reload.click();
 await host.locator('#dayLog').filter({hasText:'Энергия: 3'}).waitFor();
 await host.locator('#editLog').click();
 page.once('dialog',d=>d.accept());
 await host.getByRole('button',{name:'Удалить запись'}).click();
 await host.locator('#dayLog').filter({hasText:'Нет записи'}).waitFor();
 for(const energy of [2,5]){
  await page.evaluate(async energy=>{
   const {mountRecovery}=await import('/recovery-ui.mjs');
   const old=document.querySelector('#recovery'),next=document.createElement('main');next.id='recovery';old.replaceWith(next);
   mountRecovery(next,{today:new Date(2026,11,21,12),readOnly:true,journalApi:{read:async day=>({day,data:{energy},revision:1}),save:async()=>{throw Error('Unexpected write');},remove:async()=>{throw Error('Unexpected delete');}}});
  },energy);
  await host.locator('#dayLog').filter({hasText:'Энергия: '+energy}).waitFor();
  for(const id of ['logBtn','sleepBtn','editLog'])assert.equal(await host.locator('#'+id).isVisible(),false);
  assert.equal(await host.locator('#journalEditor input').count(),0);
 }
 assert.deepEqual(await page.evaluate(()=>window.recoveryCspViolations),[]);assert.deepEqual(errors,[]);console.log('RECOVERY_JOURNAL_BROWSER_OK');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
