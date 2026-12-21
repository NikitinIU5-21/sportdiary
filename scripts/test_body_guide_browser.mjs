import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const root='www/mysportdairy.ru/';
const fixture=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><form class="panel stack"><input name="day" type="date" value="2026-12-13"><div class="guide-modes"><button type="button" data-guide-mode="guided">Пошагово</button><button type="button" data-guide-mode="quick">Быстро</button></div><div data-guide-panel></div><div class="body-grid guide-fields"></div></form><script type="module">import {mountGuide} from '/body-guide.js';import {hints} from '/anatomy.js';const f=document.querySelector('form');for(const key of Object.keys(hints)){const d=document.createElement('div');d.dataset.measureKey=key;d.innerHTML='<label>'+key+'<input type="number" step=".1" min="0" name="'+key+'"></label><small data-previous></small><details><summary>Как измерить?</summary></details>';f.querySelector('.guide-fields').append(d);}mountGuide(f,[{day:'2026-12-12',values:{weight:80}}],'male');</script>`;
const server=http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p==='/'){res.setHeader('content-type','text/html');res.end(fixture);return;}res.setHeader('content-type',(p.endsWith('.js')||p.endsWith('.mjs'))?'text/javascript':'text/css');res.end(await fs.readFile(root+p.slice(1)));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('[data-guide-action=next]').waitFor();
 assert.equal(await page.locator('[data-measure-key]:visible').count(),1);
 await page.locator('[name=weight]').fill('81');
 assert.match(await page.locator('[data-measure-key=weight] [data-previous]').innerText(),/\+1 кг/);
 await page.locator('[data-guide-action=next]').click();
 assert.equal(await page.locator('[data-measure-key=neck]').isVisible(),true);
 await page.locator('[data-guide-action=skip]').click();
 assert.equal(await page.locator('[data-measure-key=shoulderWidth]').isVisible(),true);
 await page.locator('[data-guide-mode=quick]').click();
 assert.equal(await page.locator('[data-measure-key]:visible').count(),18);
 assert.equal(await page.locator('[name=weight]').inputValue(),'81');
 await page.locator('[data-measure-key=neck] summary').click();
 await page.locator('[data-measure-key=neck] img.guide-mascot').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 console.log('PASS: mobile guided/quick navigation, values, previous comparison, illustration and no horizontal overflow');
}finally{await browser?.close();server.close();}
