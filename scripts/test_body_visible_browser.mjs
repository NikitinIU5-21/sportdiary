import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const root='www/mysportdairy.ru/';
const fixture=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><main id="body"></main><script type="module">import {mountBody} from '/body.js?v=20261214-overview2';mountBody(document.querySelector('#body'),false,false,{owner:'qa'});</script>`;
const keys=['weight','neck','shoulderWidth','shoulders','chest','waist','abdomen','hips','bicepsL','bicepsR','forearmL','forearmR','thighL','thighR','calfL','calfR','fat','muscle'];
const hidden=['shoulders','fat','muscle'],enabled=keys.filter(k=>!hidden.includes(k));
const day='2025-11-20',draftDay='2025-11-21';
let profile={sex:'male',fields:[...keys],age:30,height:175,activity:1.55,goal:'lose',reminder:0};
let rows=[{day,revision:1,values:{weight:80,neck:38,shoulders:112,fat:20,muscle:35},comment:'old'}],drafts=[{day:draftDay,revision:1,data:{values:Object.fromEntries(keys.map(k=>[k,k==='weight'?'79':k==='fat'?'19':''])),baseRevision:0,comment:'draft'},photos:null}],saves=[];
const server=http.createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://localhost').pathname;
 if(p==='/'){res.setHeader('content-type','text/html');res.end(fixture);return;}
 if(p.startsWith('/api/')){res.setHeader('content-type','application/json');const parts=[];for await(const chunk of req)parts.push(chunk);const b=parts.length?JSON.parse(Buffer.concat(parts)):null;let result={ok:true};
  if(p==='/api/body')result={profile,measurements:rows,photoPolicy:{mode:'full',epoch:1},photos:{}};
  if(p==='/api/body/profile')profile={...profile,...b};
  if(p==='/api/body/draft'){if(req.method==='GET')result={drafts};else{const revision=(drafts.find(x=>x.day===b.day)?.revision??0)+1;drafts=drafts.filter(x=>x.day!==b.day);if(!b.remove)drafts.push({day:b.day,revision,data:b.data,photos:null});result={ok:true,revision};}}
  if(p==='/api/body/measurement'){saves.push(b);rows=[...rows.filter(x=>x.day!==b.day),{day:b.day,revision:b.revision+1,values:b.values,comment:b.comment}];drafts=drafts.filter(x=>x.day!==b.day);}
  res.end(JSON.stringify(result));return;}
 res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'application/octet-stream');res.end(await fs.readFile(root+p.slice(1)));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch();const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[];
 const avatarRequests=[];page.on('request',r=>{if(/\/avatar\//.test(new URL(r.url()).pathname))avatarRequests.push(r.url());});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 const prefs=page.locator('[data-body-form=profile]');
 await page.locator('[data-body-dashboard]').waitFor();
 assert.equal(await page.locator('[data-body-kpi=weight] strong').innerText(),'80 кг');
 assert.equal(await page.locator('[data-body-profile-details]').getAttribute('open'),null);
 assert.equal(await page.locator('[data-body-calculations]').count(),1);
 assert(await page.locator('[data-body-calculations]').evaluate(e=>e.getBoundingClientRect().top<document.querySelector('[data-body-profile-details]').getBoundingClientRect().top));
 await page.locator('[data-body-profile-details] summary').click();
 await prefs.waitFor();
 assert.deepEqual(await page.locator('.body-tabs [data-body=tab]').evaluateAll(xs=>xs.map(x=>x.dataset.value)),['overview','measure','progress']);
 assert.equal(await page.locator('[data-avatar-host],[data-wardrobe-host]').count(),0);
 await page.evaluate(()=>{const b=document.createElement('button');b.dataset.body='tab';b.dataset.value='avatar';document.querySelector('#body').append(b);b.click();b.remove();});
 assert.equal(await page.locator('[data-body-dashboard]').isVisible(),true);if(!await prefs.isVisible())await page.locator('[data-body-profile-details] summary').click();
 for(const k of hidden)await prefs.locator('[name=fields][value='+k+']').uncheck();
 await prefs.locator('[type=submit]').click();
 await page.waitForFunction(()=>!document.querySelector('[data-body-form=profile]')?.inert);
 assert.deepEqual(profile.fields,enabled);
 assert.equal(await page.locator('[data-body-kpi=fat],[data-body-kpi=muscle]').count(),0);
 await page.locator('[data-body=new]').click();
 const form=page.locator('[data-body-form=measure]'),cards=form.locator('[data-measure-key]');
 const cardKeys=()=>cards.evaluateAll(els=>els.map(e=>e.dataset.measureKey));
 assert.deepEqual(await cardKeys(),enabled);
 for(let i=0;i<enabled.length;i++){assert.equal(await form.locator('[data-measure-key]:visible').getAttribute('data-measure-key'),enabled[i]);assert.match(await form.locator('.guide-progress').innerText(),new RegExp('Шаг '+(i+1)+' из 15'));await form.locator('[data-guide-action=next]').click();}
 assert.equal(await form.locator('[data-measure-key]:visible').count(),15);
 assert.ok(await form.locator('.photo-fields').isVisible());
 // Existing drafts used to reintroduce every unchecked field, even when blank.
 await page.locator('[data-body=draftOpen][data-value="'+draftDay+'"]').click();
 assert.deepEqual(await cardKeys(),enabled);
 assert.match(await form.locator('.guide-progress').innerText(),/из 15/);
 await form.locator('[data-guide-mode=quick]').click();
 assert.equal(await form.locator('[name=weight]').inputValue(),'79');
 assert.equal(await form.locator('[name=fat]').count(),0);
 await form.locator('[name=neck]').fill('37');
 await form.locator('[data-body=draftSave]').click();
 await page.waitForFunction(()=>document.querySelector('[data-draft-status]')?.textContent.includes('синхронизирован'));
 assert.equal(drafts.find(x=>x.day===draftDay).data.values.fat,'19');
 assert.equal(drafts.find(x=>x.day===draftDay).data.values.shoulders,undefined);
 // Editing an old saved record must preserve hidden values while allowing visible edits.
 await page.locator('[data-body=edit][data-value="'+day+'"]').click();
 assert.deepEqual(await cardKeys(),enabled);
 assert.equal(await form.locator('[data-measure-key]:visible').count(),15);
 await form.locator('[name=weight]').fill('81');
 await form.locator('[name=neck]').fill('');
 await form.locator('[type=submit]').click();
 await page.waitForFunction(()=>!document.querySelector('[data-body-form=measure]')?.inert);
 assert.equal(saves.at(-1).values.weight,81);
 assert.equal(saves.at(-1).values.neck,undefined);
 assert.equal(saves.at(-1).values.shoulders,112);
 assert.equal(saves.at(-1).values.fat,20);
 assert.equal(saves.at(-1).values.muscle,35);
 await page.locator('[data-body=tab][data-value=overview]').click();await page.locator('[data-body-profile-details] summary').click();
 await prefs.locator('[name=fields][value=fat]').check();
 await prefs.locator('[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('[data-body-form=profile]')?.inert);
 await page.locator('[data-body=tab][data-value=measure]').click();
 await page.locator('[data-body=draftOpen][data-value="'+draftDay+'"]').click();
 await form.locator('[data-guide-mode=quick]').click();
 assert.equal(await form.locator('[name=fat]').inputValue(),'19');
 assert.equal(await form.locator('[data-measure-key]:visible').count(),16);
 await page.locator('[data-body=tab][data-value=overview]').click();await page.locator('[data-body-profile-details] summary').click();
 for(const k of keys)await prefs.locator('[name=fields][value='+k+']').uncheck();
 await prefs.locator('[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('[data-body-form=profile]')?.inert);
 assert.deepEqual(profile.fields,[]);
 await page.locator('[data-body=new]').click();
 assert.equal(await cards.count(),0);assert.equal(await form.locator('[data-guide-mode]').count(),0);
 assert.ok(await form.locator('[data-no-measurements]').isVisible());
 assert.ok(await form.locator('.photo-fields').isVisible());
 await form.locator('[data-body=profileSettings]').click();
 assert.equal(await prefs.locator('[name=fields]:checked').count(),0);
 await page.locator('.body-tabs [data-body=tab][data-value=progress]').click();
 assert.equal(await page.getByRole('heading',{name:'Динамика'}).count(),1);
 assert.equal(await page.locator('[data-avatar-host],[data-wardrobe-host]').count(),0);
 assert.deepEqual(avatarRequests,[]);
 assert.deepEqual(errors,[]);
 console.log('BODY_AVATAR_HIDDEN_WITHOUT_NETWORK_OK');
 console.log('BODY_VISIBLE_MEASUREMENTS_OK: 15 steps, quick, draft, old records, re-enable, zero fields');
}finally{await browser?.close();server.close();}
