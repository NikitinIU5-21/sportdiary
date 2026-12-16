const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try{
 const page=await browser.newPage({viewport:{width:375,height:812}});
 page.setDefaultTimeout(5000);
 const extra=[];
 await page.route('**/*',r=>{
  if(r.request().resourceType()==='document')return r.fulfill({contentType:'text/html',body:'<section></section>'});
  extra.push(r.request().url());return r.abort();
 });
 await page.goto('https://fixture.test/');
 const js=fs.readFileSync('www/mysportdairy.ru/body-photos.js','utf8').replace(/^import .*;/,'const getAthlete=()=>false;');
 await page.addScriptTag({type:'module',content:js+`
 window.mount=(owner='a',mode='full')=>{
 const root=document.createElement('section');document.querySelector('section').replaceWith(root);
 deviceGallery(root,owner,mode,'2026-12-15',()=>window.mount(owner,mode),()=>true);
 };window.mount();`});
 assert.equal(await page.locator('select[data-storage]').inputValue(),'server');
 await page.selectOption('[data-storage]','device');
 const input=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
 await page.setInputFiles('[data-file]',{name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(input,'base64')});
 await page.click('[data-save]');await page.locator('summary').waitFor();
 await page.evaluate(()=>window.mount('b'));
 assert.equal(await page.locator('[data-storage]').inputValue(),'server');
 await page.evaluate(()=>window.mount('a','none'));
 await page.click('summary');await page.locator('a[download]').waitFor();
 assert.equal(await page.locator('img,[data-save]').count(),0);
 await page.evaluate(()=>window.mount('a'));
 await page.click('summary');await page.locator('img').waitFor();
 page.on('dialog',d=>d.accept());await page.getByText('Удалить с устройства').click();
 await page.locator('summary').waitFor({state:'detached'});
 assert.deepEqual(extra.filter(x=>!x.endsWith('/favicon.ico')),[]);
 console.log('DEVICE_GALLERY_OK');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
