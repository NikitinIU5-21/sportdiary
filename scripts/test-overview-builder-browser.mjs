import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
const root=new URL('../www/mysportdairy.ru/',import.meta.url);
const js=await fs.readFile(new URL('overview-builder.js',root),'utf8');
const css=await fs.readFile(new URL('overview-builder.css',root),'utf8');
const html='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/builder.css"><style>body{margin:8px}.overview-widget-content{padding:10px;min-height:44px}.actions{display:flex;gap:6px;flex-wrap:wrap}</style><main></main><script type="module">import {widgetNames,cleanLayout,overviewMarkup,mountOverviewEditor} from "/builder.js";let saved=cleanLayout(["body","week","last"]),items=[...saved],editing=false,selectedId=null,catalogState={};const widgets=Object.fromEntries(Object.keys(widgetNames).map(id=>[id,()=>"<section>"+id+"</section>"]));function render(){const main=document.querySelector("main");main.innerHTML=overviewMarkup({items,editing,editable:true,widgets});mountOverviewEditor(main.firstElementChild,{items,editing,onEdit:()=>{editing=true;render()},onChange:v=>{items=v;saved=v;localStorage.setItem("saved",JSON.stringify(v))},selectedId,catalogState,onCatalogState:v=>{catalogState=v},exerciseOptions:[["bench","Жим"],["squat","Присед"]],onAdd:id=>{selectedId=id;render()},onDone:()=>{editing=false;render()}})}render();</script>';
const engine=process.env.OVERVIEW_ENGINE==='webkit'?'webkit':'chromium';
const browser=await (engine==='webkit'?webkit:chromium).launch();
try{
 for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:980,height:844},isMobile:mobile,hasTouch:mobile});
  const page=await context.newPage();
  await page.route('http://overview.test/**',route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/builder.js')return route.fulfill({contentType:'text/javascript',body:js});
   if(path==='/builder.css')return route.fulfill({contentType:'text/css',body:css});
   return route.fulfill({contentType:'text/html',body:html});
  });
  const order=()=>page.locator('[data-widget]:not([hidden])').evaluateAll(nodes=>nodes.map(n=>n.dataset.widget));
  await page.goto('http://overview.test/');
  await page.getByRole('button',{name:'Настроить обзор'}).click();
  assert.deepEqual(await order(),['body','week','last']);
  const source=await page.getByRole('button',{name:'Переместить Моё тело',exact:true}).boundingBox();
  const target=await page.locator('[data-widget="last"]').boundingBox();
  assert(source&&target);
  const x=source.x+source.width/2,y=source.y+source.height/2,tx=target.x+target.width/2,ty=target.y+target.height/2;
  if(mobile&&engine==='chromium'){
   const session=await context.newCDPSession(page);
   await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:tx,y:ty}]});
   await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await session.detach();
  }else{
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(tx,ty,{steps:10});await page.mouse.up();
  }
  assert.deepEqual(await order(),['week','last','body']);
  await page.getByRole('button',{name:'Настроить Последняя тренировка',exact:true}).click();
  await page.getByRole('button',{name:'Убрать: Последняя тренировка'}).click();
  await page.getByRole('button',{name:'+ Календарь',exact:true}).click();
  assert.deepEqual(await order(),['week','body','calendar']);
  if(await page.getByRole('button',{name:'Настроить Календарь',exact:true}).getAttribute('aria-pressed')!=='true')await page.getByRole('button',{name:'Настроить Календарь',exact:true}).click();
  await page.getByRole('button',{name:'Выше: Календарь'}).click();
  assert.deepEqual(await order(),['week','calendar','body']);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saved')).map(x=>x.id)),['week','calendar','body']);
  await page.getByRole('button',{name:'Готово',exact:true}).click();
  assert.deepEqual(await order(),['week','calendar','body']);
  await page.getByRole('button',{name:'Настроить обзор'}).click();
  await page.getByRole('button',{name:'Аналитика',exact:true}).click();
  assert.equal(await page.locator('.ov-catalog-card').count(),5);
  await page.getByRole('searchbox',{name:'Поиск виджетов'}).fill('тоннаж');
  assert.equal(await page.locator('.ov-catalog-card').count(),1);
  await page.getByRole('button',{name:'+ Тоннаж',exact:true}).click();
  assert.equal(await page.getByRole('searchbox',{name:'Поиск виджетов'}).inputValue(),'тоннаж');
  await page.getByRole('searchbox',{name:'Поиск виджетов'}).fill('');
  await page.getByRole('button',{name:'Все',exact:true}).click();
  if(await page.getByRole('button',{name:'Настроить Тоннаж',exact:true}).getAttribute("aria-pressed")!=="true")await page.getByRole('button',{name:'Настроить Тоннаж',exact:true}).click();
  assert.equal(await page.locator('[data-widget=volume]').getAttribute('data-size'),'compact');
  await page.getByRole('button',{name:'Изменить размер'}).click();
  assert.equal(await page.locator('[data-widget=volume]').getAttribute('data-size'),'wide');
  await page.getByRole('button',{name:'+ График упражнения',exact:true}).click();
  await page.getByRole('button',{name:'+ График упражнения',exact:true}).click();
  assert.equal(await page.locator('[data-widget^=exercise-]:not([hidden])').count(),2);
  await page.locator('[data-ov-setting=exerciseId]').selectOption('squat');
  await page.locator('[data-ov-setting=period]').selectOption('90');
  assert.equal(await page.locator('[data-ov-setting=exerciseId]').inputValue(),'squat');
  assert.equal(await page.locator('[data-ov-setting=period]').inputValue(),'90');
  await page.locator('[data-widget=exercise-1] [data-ov=select]').click();
  await page.locator('[data-ov-setting=exerciseId]').selectOption('bench');
  assert.equal(await page.locator('[data-ov-setting=period]').inputValue(),'30');
  await page.getByRole('button',{name:'Убрать: График упражнения'}).click();
  await page.getByRole('button',{name:'+ График упражнения',exact:true}).click();
  assert.equal(await page.locator('[data-ov-setting=exerciseId]').inputValue(),'');
  assert.equal(await page.locator('[data-ov-setting=period]').inputValue(),'30');
  await page.getByRole('button',{name:'По умолчанию'}).click();
  assert.equal((await order()).length,7);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saved')).length),7);
  await page.getByRole('button',{name:'Готово',exact:true}).click();
  assert.equal((await order()).length,7);
  await context.close();
 }
 console.log('OVERVIEW_BUILDER_BROWSER_OK',engine);
}finally{await browser.close();}
