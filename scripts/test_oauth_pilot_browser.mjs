// Browser fixture: real client adapter, all OAuth traffic intercepted.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
const module=await fs.readFile('www/mysportdairy.ru/yandex-login.js');
const server=http.createServer((req,res)=>{
 if(req.url==='/yandex-login.js'){res.setHeader('content-type','text/javascript');res.end(module);return;}
 if(req.url==='/'){res.setHeader('content-type','text/html');res.end('<!doctype html><meta charset="utf-8"><div id="pilot" hidden></div><script type="module">import {mountExternalLogin} from "/yandex-login.js";window.mount=async(provider,mode)=>{const host=document.getElementById("pilot");host.hidden=true;host.replaceChildren();await mountExternalLogin(host,{provider,mode,refresh:async()=>{window.refreshes=(window.refreshes||0)+1;}});};</script>');return;}
 res.statusCode=404;res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch();
 const base='http://127.0.0.1:'+server.address().port;
 for(const provider of ['yandex','vk']){
  const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const label=provider==='vk'?'VK ID':'Яндекс ID';
  const origin=provider==='vk'?'https://id.vk.ru':'https://oauth.yandex.ru';
  const notice={path:'/legal/oauth.html',version:'fixture-v1',revision:'a'.repeat(64)};
  let state={enabled:false},redirect='https://invalid.example/authorize',calls=[],external=[];
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===base&&u.pathname.startsWith('/api/auth/')){
    assert(u.pathname.startsWith('/api/auth/'+provider+'/'));
    const action=u.pathname.split('/').at(-1);
    let response={};
    if(action==='status')response=state;
    else{
     calls.push([action,req.postDataJSON()]);
     if(action==='start')response={authorizationUrl:redirect};
     else if(action==='finish'||action==='cancel')response={ok:true};
     else throw Error('Unexpected API '+action);
    }
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)});return;
   }
   if(u.origin===base){await route.continue();return;}
   // Never reach a real provider, even if a bad URL is returned.
   external.push(u.href);
   await route.fulfill({status:200,contentType:'text/html',body:'<!doctype html>Fixture only'});
  });
  const mount=async(mode='link')=>{
   await page.goto(base);
   await page.waitForFunction(()=>typeof window.mount==='function');
   await page.evaluate(({provider,mode})=>window.mount(provider,mode),{provider,mode});
  };
  await mount('login');
  assert.equal(await page.locator('#pilot').isHidden(),true);
  state={enabled:true};
  await mount();
  assert.equal(await page.locator('#pilot').isHidden(),true);
  state={enabled:true,notice:{...notice,path:'https://invalid.example/legal'}};
  await mount();
  assert.equal(await page.locator('#pilot').isHidden(),true);
  state={enabled:true,notice};
  await mount();
  const host=page.locator('#pilot');
  const start=host.getByRole('button',{name:'Привязать '+label,exact:true});
  assert.equal(await host.locator('a').getAttribute('href'),notice.path);
  assert.equal(await host.locator('input[type=checkbox]').isChecked(),false);
  await start.click();
  await host.getByText('Сначала ознакомься с уведомлением.').waitFor();
  assert.equal(calls.length,0);
  await host.locator('input[type=checkbox]').check();
  await start.click();
  await host.getByText('Некорректный адрес авторизации.').waitFor();
  assert.deepEqual(calls.at(-1),['start',{mode:'link',noticeAccepted:true,noticeRevision:notice.revision}]);
  assert.equal(external.length,0);
  redirect=origin+'/authorize?state=fixture-only';
  await Promise.all([page.waitForURL(redirect),start.click()]);
  assert.deepEqual(external,[redirect]);
  state={enabled:true,notice,pending:{mode:'link',ready:true}};
  await mount();
  assert.equal(await host.locator('input[type=password]').count(),1);
  const finish=host.getByRole('button',{name:'Привязать '+label,exact:true});
  const before=calls.length;
  await finish.click();
  await host.getByText('Введи текущий пароль.').waitFor();
  assert.equal(calls.length,before);
  await host.locator('input[type=password]').fill('Fixture-only-password');
  await finish.click();
  await page.waitForFunction(()=>window.refreshes===1);
  assert.deepEqual(calls.at(-1),['finish',{password:'Fixture-only-password'}]);
  assert.equal(await host.locator('input[type=password]').inputValue(),'');
  await mount();
  await host.getByRole('button',{name:'Отменить',exact:true}).click();
  await page.waitForFunction(()=>window.refreshes===1);
  assert.deepEqual(calls.at(-1),['cancel',{}]);
  state={enabled:true,notice,linked:true};
  await mount();
  await host.getByText(label+' уже привязан.').waitFor();
  assert.equal(await host.locator('button').count(),0);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('OAUTH_PILOT_BROWSER_'+provider.toUpperCase()+'_OK');
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
