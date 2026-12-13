import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const source=await fs.readFile('www/mysportdairy.ru/personal-backup.js','utf8');
const fixture=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main></main><script type="module">import {mountPersonalBackup} from '/backup.js';window.calls=[];window.b={format:'mysportdairy-personal',version:1,createdAt:'2026-01-01',includesPhotos:false,records:[],exercises:[],measurements:[],photos:[]};window.allowed=true;window.pendingCount=0;mountPersonalBackup(document.querySelector('main'),{owner:'fixture',valid:()=>window.allowed,pending:()=>window.pendingCount,request:async(path,body)=>{calls.push({path,body});if(!body)return {backup:b};return {add:{workout:1},skip:{plan:1},conflict:{measurements:1}};},refresh:async()=>{window.refreshed=true;}});</script>`;
const server=http.createServer((req,res)=>{res.setHeader('content-type',req.url==='/backup.js'?'text/javascript':'text/html');res.end(req.url==='/backup.js'?source:fixture);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch();const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
 await page.goto('http://127.0.0.1:'+server.address().port);const section=page.locator('[data-personal-backup]');await section.waitFor();
 const download=section.getByRole('button',{name:'Скачать резервную копию'}),restore=section.getByRole('button',{name:'Восстановить отсутствующие записи'}),file=section.locator('input[type=file]');
 assert.equal(await restore.isEnabled(),false);
 await page.evaluate(()=>window.pendingCount=1);await download.click();assert.match(await section.locator('[role=status]').innerText(),/синхронизируй/);
 assert.equal(await page.evaluate(()=>calls.length),0);await page.evaluate(()=>window.pendingCount=0);
 const d=page.waitForEvent('download');await download.click();const downloaded=await d;const raw=await fs.readFile(await downloaded.path(),'utf8');assert.equal(JSON.parse(raw).format,'mysportdairy-personal');assert.match(downloaded.suggestedFilename(),/^MySportDairy-.*\.json$/);
 await file.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 assert.equal(await restore.isEnabled(),false);
 await file.setInputFiles({name:'copy.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 await page.waitForFunction(()=>!document.querySelector('[data-personal-backup] button:last-of-type').disabled);
 assert.match(await section.innerText(),/Тренировки: добавить 1/);
 page.once('dialog',d=>d.dismiss());await restore.click();assert.equal(await page.evaluate(()=>calls.filter(x=>x.body?.apply).length),0);
 page.once('dialog',d=>d.accept());await restore.click();await page.waitForFunction(()=>window.refreshed);
 assert.match(await section.locator('[role=status]').innerText(),/Восстановление завершено/);
 assert.match(await section.innerText(),/Тренировки: добавлено 1/);assert.equal(await restore.isEnabled(),false);
 assert.deepEqual(await page.evaluate(()=>calls.filter(x=>x.body).map(x=>x.body.apply)),[false,true]);
 await section.locator('select').selectOption('7');assert.match(await section.innerText(),/Последнее скачивание/);
 console.log('PERSONAL_BACKUP_BROWSER_OK');
}finally{await browser?.close();server.close();}
