import { chromium, webkit, devices } from 'playwright';
import assert from 'node:assert/strict';
const profile=process.env.AVATAR_TEST_PROFILE||'desktop';
const ios=profile==='ios-emulated',mobile=profile!=='desktop';
const browser=await (ios?webkit:chromium).launch({headless:true,...(ios?{}:{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']})});
const context=await browser.newContext(mobile?devices[ios?'iPhone 13':'Pixel 7']:{viewport:{width:1280,height:900}});
const page=await context.newPage();
const errors=[];const external=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:8766/')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url())});
try{
  await page.goto('http://127.0.0.1:8766/avatar-test-harness.html');
  // Primary mode opens automatically; no click or separate opt-in.
  await page.locator('iframe[title="Примерочная аватара"]').waitFor();
  assert.equal(await page.locator('#old').isHidden(),true);
  const frame=page.frameLocator('iframe[title="Примерочная аватара"]');
  await frame.locator('#status').filter({hasText:'Каталог: 117'}).waitFor({timeout:120000});
  assert.equal(await frame.locator('#field-height').inputValue(),'175');
  assert.equal(await frame.locator('#field-waist').inputValue(),'80');
  assert.equal(await frame.locator('#calibrationResult').getAttribute('data-auto-applied'),'true');
  await frame.locator('#slot').selectOption('top');
  const first=frame.locator('#items button').first();
  await first[mobile?'tap':'click']();
  await frame.locator('#items button.active').waitFor({timeout:90000});
  await frame.locator('#fitNote[data-unresolved][data-corrected][data-unmatched]').waitFor({timeout:90000});
  const metric=await frame.locator('#fitNote').evaluate(el=>({unresolved:Number(el.dataset.unresolved),corrected:Number(el.dataset.corrected),unmatched:Number(el.dataset.unmatched)}));
  assert.ok(Object.values(metric).every(x=>Number.isSafeInteger(x)&&x>=0));
  console.log('GEOMETRIC_FIT_REPORT',profile,JSON.stringify(metric));
  if(mobile){
    const info=await frame.locator('body').evaluate(el=>({width:el.scrollWidth,viewport:el.ownerDocument.documentElement.clientWidth,touch:matchMedia('(pointer:coarse)').matches}));
    assert.ok(info.width<=info.viewport+2,'Horizontal overflow');
    assert.equal(info.touch,true);
    await frame.locator('#front').tap();
    const view=frame.locator('#view');
    const event=(type,id,x,y)=>view.dispatchEvent(type,{pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true});
    await event('pointerdown',101,100,100);await event('pointerdown',102,150,100);
    await event('pointermove',102,200,100);await event('pointerup',102,200,100);await event('pointerup',101,100,100);
    assert.ok(Number(await frame.locator('#zoom').inputValue())>1,'Pinch did not zoom');
    await frame.locator('#zoom').fill('1');
  }
  await frame.locator('[data-tab="measure"]').click();
  await frame.locator('#calibrate').click();
  await frame.locator('#calibrationResult').filter({hasText:'Оценка остаточных ошибок'}).waitFor({timeout:20000});
  await frame.locator('#fitNote[data-unresolved]').waitFor({state:'attached',timeout:90000});
  await frame.locator('[data-tab="save"]').click();
  await frame.locator('#setName').fill('Тестовый комплект');
  await frame.locator('#saveSet').click();
  await frame.locator('#saveProfile').click();
  await frame.locator('#saveStatus').filter({hasText:'Аватар сохранён'}).waitFor({timeout:15000});
  const result=await page.evaluate(()=>window.savedWardrobe);
  assert.equal(result.sets[0].name,'Тестовый комплект');
  assert.equal(result.revision,0);
  assert.ok(!('measurements' in result.active));
  await page.getByRole('button',{name:'Резервный режим · нагрузка и сравнение'}).click();
  assert.equal(await page.locator('iframe').count(),0);
  assert.equal(await page.locator('#old').isVisible(),true);
  await page.getByRole('button',{name:'Вернуться к аватару 2.0'}).click();
  await page.frameLocator('iframe').locator('#status').filter({hasText:'Каталог: 117'}).waitFor({timeout:120000});
  assert.equal(await page.frameLocator('iframe').locator('#sets option').count(),1);
  // Explicit fallback after frame model failure, from correct same-origin frame.
  await page.frameLocator('iframe').locator('body').evaluate(()=>window.parent.postMessage({channel:'lift-wardrobe-v2',type:'model-error'},location.origin));
  await page.locator('iframe').waitFor({state:'detached'});
  assert.equal(await page.locator('#old').isVisible(),true);
  // Exercise the real body tab, not just the bridge. Synthetic partial measurements
  // prove that the latest value of each field is supplied, even across dates.
  await page.route('**/api/body',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({profile:{sex:'male',height:175},measurements:[{day:'2026-12-07',values:{waist:80}},{day:'2026-12-06',values:{waist:82,chest:98}}]})}));
  await page.goto('http://127.0.0.1:8766/avatar-test-harness.html?body');
  await page.getByRole('button',{name:'Мой аватар',exact:true}).click();
  const actual=page.frameLocator('[data-wardrobe-host] iframe');
  await actual.locator('#status').filter({hasText:'Каталог: 117'}).waitFor({timeout:120000});
  assert.equal(await actual.locator('#field-waist').inputValue(),'80');
  assert.equal(await actual.locator('#field-chest').inputValue(),'98');
  assert.equal(await actual.locator('#calibrationResult').getAttribute('data-auto-applied'),'true');
  assert.equal(await page.locator('[data-avatar-host]').isHidden(),true);
  assert.equal(await page.locator('[data-avatar-host] canvas').count(),0);
  await page.getByRole('button',{name:'Резервный режим · нагрузка и сравнение'}).click();
  await page.locator('[data-avatar-host] h2').filter({hasText:'Мой аватар'}).waitFor({timeout:20000});
  assert.equal(await page.locator('[data-wardrobe-host] iframe').count(),0);
  await page.getByRole('button',{name:'Обзор',exact:true}).click();
  assert.equal(await page.locator('[data-avatar-host]').count(),0);
  console.log('PRIMARY_BODY_TAB_OK',profile);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log('WARDROBE_BROWSER_SMOKE_OK',profile,'(emulation only; no physical device)');
}finally{await browser.close()}
