import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const root='www/mysportdairy.ru/';
const editor='boomerang-floor-plan-v8-5-club-equipment-photos.html';
const instanceId='a'.repeat(32);
let revision=1,published=null,layout=null,placements=[];
const floors=[],rooms=[],variants=[];let inventory,nextVariant=1;
const map=()=>({floors,rooms,plans:layout?[{room_id:'r',layout}]:[],placements});
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost'),p=u.pathname;
 const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
 if(p==='/api/gym/instances/admin'){
  if(req.method==='POST'){const chunks=[];for await(const chunk of req)chunks.push(chunk);const b=JSON.parse(Buffer.concat(chunks));assert.equal(b.gymId,'club');assert.equal(b.action,'club-presence-batch');assert.ok(b.changes.length>=1&&b.changes.length<=3);for(const c of b.changes){const i=inventory.flatMap(m=>m.instances).find(i=>i.id===c.id);assert.equal(c.revision,i.revision);i.confirmed=c.confirmed;i.revision++;}return json({changed:b.changes.length,selected:b.changes.length});}
  return json({models:inventory.map(m=>({...m,activeCount:m.instances.length,confirmedCount:m.instances.filter(i=>i.confirmed).length,missingCount:0}))});
 }
 if(p==='/api/gym/admin')return json({gyms:[{id:'club',name:'Клуб',archived:false}],machines:inventory.map(m=>({id:m.equipmentId,gymId:'club',name:m.name,quantity:m.quantity,verified:true,exerciseIds:[],groups:[],archived:false,photoCount:0,brand:'',model:'',zone:'',resistance:'',notes:'',setup:''}))});
 if(p==='/bulk-presence'){res.setHeader('content-type','text/html');return res.end('<div id="gym"></div><script type="module">import {mountGym} from "./gym.js";mountGym(document.querySelector("#gym"),{admin:true,platformAdmin:false});</script>');}
 if(p==='/inventory'){res.setHeader('content-type','text/html');return res.end('<script type="module">import {mountSimplePresence} from "./gym.js";for(const id of ["A","B"]) {const h=document.createElement("div");h.id=id;document.body.append(h);mountSimplePresence(h,{id,gymId:"club"});}</script>');}
 if(p==='/api/gym/floor-map/admin'){
  if(req.method==='POST'){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);const b=JSON.parse(Buffer.concat(chunks));
   assert.equal(b.gym,'club');
   if(b.action==='saveVariant'){
    if(b.variantId){const v=variants.find(x=>x.id===b.variantId);assert.ok(v);v.name=b.name;if(!b.renameOnly)Object.assign(v,{layout:b.layout,placements:b.placements});return json({variantId:v.id,name:v.name,created:false,renamed:b.renameOnly});}
    const v={id:String(nextVariant++).padStart(32,'0'),name:b.name,layout:b.layout,placements:b.placements};variants.push(v);return json({variantId:v.id,name:v.name,created:true});
   }
   if(b.action==='deleteVariant'){const i=variants.findIndex(v=>v.id===b.variantId);assert.notEqual(i,-1);variants.splice(i,1);return json({deleted:true,variantId:b.variantId});}
   assert.equal(b.expectedRevision,revision);
   if(b.action==='createFloor'){floors.push({id:'f',name:b.name});revision++;return json({revision,result:{id:'f'}});}
   if(b.action==='createRoom'){assert.equal(b.floorId,'f');rooms.push({id:'r',floor_id:'f',name:b.name});revision++;return json({revision,result:{id:'r'}});}
   if(b.action==='saveRoom'){assert.equal(b.roomId,'r');layout=b.layout;placements=b.placements.map(x=>({instance_id:x.instanceId,room_id:'r',floor_id:'f',x_m:x.x,y_m:x.y,width_m:x.width,depth_m:x.depth,rotation_deg:x.rotation}));revision++;}
   else if(b.action==='publish')published={revision,map:structuredClone(map())};
   else return json({error:'Unexpected action'},422);
   return json({revision});
  }
  if(u.searchParams.get('action')==='variants')return json({variants:variants.map(v=>({id:v.id,name:v.name,updatedAt:'now'}))});
  if(u.searchParams.get('action')==='variant'){const v=variants.find(x=>x.id===u.searchParams.get('variantId'));return v?json({variant:{id:v.id,name:v.name,layout:v.layout,placements:v.placements}}):json({error:'Not found'},404);}
  if(u.searchParams.get('action')==='catalog')return json({catalog:[{instanceId,equipmentId:'model',inventoryNo:1,roomId:null,name:'Тестовый тренажёр',photoCount:0}]});
  return json({draftRevision:revision,publishedRevision:published?.revision??null,map:map()});
 }
 if(p==='/api/gym/floor-map')return json({publication:published});
 if(p==='/api/gym/equipment-location')return json({revision:published?.revision??null,locations:published?.map.placements??[]});
 if(p==='/api/gym')return json({gyms:[{id:'club',name:'Основной клуб'},{id:'other',name:'Другой клуб'}],machines:[{id:'model',gymId:'club',name:'Тестовый тренажёр',verified:true,exerciseIds:['ex'],groups:[],quantity:1},{id:'other-model',gymId:'other',name:'Чужой тренажёр',verified:true,exerciseIds:['ex'],groups:[],quantity:1}]});
 if(p==='/exercise'){res.setHeader('content-type','text/html');return res.end('<div id="exercise"></div><script type="module">import {mountGymExercise} from "./gym.js?v=21-promo";localStorage.setItem("lift.workout-gym-fit:fixture","club");mountGymExercise(document.querySelector("#exercise"),"ex",{scope:"fixture",workoutContext:true});</script>');}
 if(p==='/viewer'){res.setHeader('content-type','text/html');return res.end('<button id="open">Open</button><script type="module">import {showEquipmentMap} from "./gym-floor-map-view.mjs";document.querySelector("#open").onclick=()=>showEquipmentMap("club","model");</script>');}
 if(p==='/'+editor)res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
 if(p.includes('..'))throw Error('Invalid path');
 res.setHeader('content-type',p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.mjs')||p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/plain');res.end(await fs.readFile(root+p.slice(1)));
 }catch(e){res.statusCode=500;res.end(String(e));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 for(const engine of [chromium,webkit]){
  revision=1;published=null;layout=null;placements=[];floors.length=0;rooms.length=0;variants.length=0;nextVariant=1;
  const browser=await engine.launch();
  try{
   const page=await browser.newPage({serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept(d.type()==='prompt'?'Тестовое помещение':undefined));
   await page.goto('http://127.0.0.1:'+server.address().port+'/'+editor+'?gym=club');
   await page.getByText('Шаг 1. Создайте первый этаж',{exact:true}).waitFor();
   assert.equal(await page.locator('.app').isVisible(),false);
   await page.getByRole('button',{name:'Добавить этаж',exact:true}).click();
   await page.getByText('Шаг 2. Добавьте помещение',{exact:true}).waitFor();
   assert.equal(await page.locator('.app').isVisible(),false);
   await page.getByRole('button',{name:'Добавить помещение',exact:true}).click();
   await page.locator('#catalog .gym-catalog-item button').first().waitFor();
   assert.equal(await page.getByLabel('Этаж',{exact:true}).inputValue(),'f');
   assert.equal(await page.getByLabel('Помещение',{exact:true}).inputValue(),'r');
   await page.getByRole('button',{name:'Свернуть −',exact:true}).first().click();
   assert.equal(await page.getByLabel('Этаж',{exact:true}).isVisible(),false);
   await page.getByRole('button',{name:'Развернуть +',exact:true}).click();
   await page.locator('#catalog .gym-catalog-item button').first().click();
   assert.equal(await page.locator('#catalog .gym-catalog-item button').first().isDisabled(),true);
   assert.equal(await page.locator('g.obj.selected').count(),1);
   await page.locator('#save').click();
   await page.locator('#status').filter({hasText:'Черновик сохранён'}).waitFor();
   assert.equal(placements.length,1);assert.equal(placements[0].instance_id,instanceId);assert.equal(published,null);
   await page.locator('#planName').fill('Основной вариант');
   await page.locator('#saveVariant').click();
   await page.waitForFunction(()=>[...document.querySelector('#variants').options].some(o=>o.textContent==='Основной вариант'));
   assert.equal(variants.length,1);const savedVariantId=variants[0].id;const savedVariantLayout=JSON.stringify(variants[0].layout);
   await page.locator('#planName').fill('План силовой зоны');
   await page.locator('#saveVariant').click();
   assert.equal(variants.length,1);assert.equal(variants[0].id,savedVariantId);assert.equal(variants[0].name,'План силовой зоны');assert.equal(JSON.stringify(variants[0].layout),savedVariantLayout,'rename must not overwrite the saved snapshot');
   await page.locator('#variants').selectOption(savedVariantId);
   assert.equal(await page.locator('#planName').inputValue(),'План силовой зоны');
   await page.locator('#loadVariant').click();
   await page.locator('#status').filter({hasText:'Вариант загружен'}).waitFor();
   await page.locator('#save').click();
   await page.locator('#status').filter({hasText:'Черновик сохранён'}).waitFor();
   await page.locator('#deleteVariant').click();
   assert.equal(variants.length,0);
   await page.getByRole('button',{name:'Опубликовать карту',exact:true}).click();
   await page.locator('#status').filter({hasText:'Карта опубликована'}).waitFor();
   assert.equal(published.revision,revision);
   await page.goto('http://127.0.0.1:'+server.address().port+'/exercise');
   await page.getByText('Тестовый тренажёр',{exact:true}).waitFor();
   assert.equal(await page.getByText('Чужой тренажёр',{exact:true}).count(),0);
   await page.getByRole('button',{name:'Где находится?',exact:true}).click();
   await page.getByRole('img',{name:'План помещения с подсвеченными тренажёрами'}).waitFor();
   assert.equal(await page.locator('dialog svg rect[fill="#f59e0b"]').count(),1);
   inventory=['A','B'].map((name,n)=>({equipmentId:name,name,quantity:1,revision:1,instances:[{id:String(n+1).repeat(32),code:'TEST-'+name,revision:1,confirmed:false,archived:false}]}));
   await page.goto('http://127.0.0.1:'+server.address().port+'/inventory');
   await page.locator('#A [data-presence]').waitFor({state:'attached'});
   await page.locator('#A [data-presence]').evaluate(el=>el.click());
   await page.waitForFunction(()=>document.querySelector('#A [data-presence]')?.getAttribute('aria-pressed')==='true');
   assert.equal(inventory[0].instances[0].confirmed,true);
   await page.locator('#A [data-presence]').evaluate(el=>el.click());
   await page.waitForFunction(()=>document.querySelector('#A [data-presence]')?.getAttribute('aria-pressed')==='false');
   assert.equal(inventory[0].instances[0].confirmed,false);
   inventory[1].quantity=2;
   inventory[1].instances.push({id:'3'.repeat(32),code:'TEST-B2',revision:1,confirmed:false,archived:false});
   await page.reload();
   await page.locator('#B summary').click();
   await page.locator('#B [data-presence]').first().click();
   await page.getByText('Подтверждено 1 из 2',{exact:true}).waitFor();
   await page.locator('#B summary').click();
   await page.locator('#B [data-presence]').nth(1).click();
   await page.getByText('Подтверждено 2 из 2',{exact:true}).waitFor();
   await page.locator('#B summary').click();
   await page.locator('#B [data-presence]').first().evaluate(el=>el.click());
   await page.getByText('Подтверждено 1 из 2',{exact:true}).waitFor();
   assert.equal(inventory[1].instances.filter(i=>i.confirmed).length,1);
   await page.goto('http://127.0.0.1:'+server.address().port+'/bulk-presence');
   await page.locator('[data-simple-presence] [data-presence]').first().waitFor({state:'attached'});
   await page.locator('[data-simple-presence="B"] [data-presence]').nth(1).waitFor({state:'attached'});
   await page.getByRole('button',{name:'Выбрать все',exact:true}).click();
   await page.getByRole('button',{name:'Подтвердить выбранные',exact:true}).click();
   await page.getByText('Подтверждено 2 из 2',{exact:true}).waitFor();
   await page.locator('[data-simple-presence="A"] summary').click();
   await page.locator('[data-simple-presence="A"] [aria-pressed="true"]').waitFor();
   assert.equal(inventory.every(m=>m.instances.every(i=>i.confirmed)),true);
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 }
 console.log('GYM_FLOOR_MAP_BROWSER_OK');
}finally{server.close();}
