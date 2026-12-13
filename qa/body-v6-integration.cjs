const {chromium,devices}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs");
const fields=["weight","neck","shoulderWidth","shoulders","chest","waist","abdomen","hips","bicepsL","bicepsR","forearmL","forearmR","thighL","thighR","calfL","calfR","fat","muscle"];
const origin="http://127.0.0.1:8767",image=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8nEAAAAASUVORK5CYII=","base64");
(async()=>{
 const browser=await chromium.launch({args:["--no-sandbox","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
 const ctx=await browser.newContext({...devices["iPhone 13"],viewport:{width:390,height:844},deviceScaleFactor:1,permissions:["camera"]});
 const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 let sex="male",hero=0,drafts=[],saves=[],policy="full";
 const json=(route,data)=>route.fulfill({contentType:"application/json",body:JSON.stringify(data)});
 await page.route("**/qa-body-v6.html",route=>route.fulfill({contentType:"text/html",headers:{"Content-Security-Policy":"default-src 'self'; img-src 'self' data:; frame-src 'self'; object-src 'none'"},body:'<!doctype html><html lang="ru"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css?v=20261213-guide6"></head><body><main id="body"></main></body></html>'}));
 await page.route("**/api/body**",async route=>{
  const u=new URL(route.request().url()),path=u.pathname;
  if(path==="/api/body/photo")return route.fulfill({contentType:"image/png",body:image});
  if(path==="/api/body")return json(route,{profile:{sex,fields,age:30,height:175,activity:1.2,goal:"maintain",reminder:0},measurements:[{day:"2026-10-10",values:{weight:80,waist:82},revision:1,comment:""},{day:"2026-09-10",values:{weight:82,waist:85},revision:1,comment:""}],photoPolicy:{mode:policy,epoch:1,shareCoach:false},photos:{"2026-10-10":["front","side","back"],"2026-09-10":["front","side"]}});
  if(path==="/api/body/draft"){if(route.request().method()==="GET")return json(route,{drafts});const b=route.request().postDataJSON();let old=drafts.find(d=>d.day===b.day);const rev=(old?.revision??0)+1;drafts=drafts.filter(d=>d.day!==b.day);if(!b.remove)drafts.push({day:b.day,revision:rev,data:b.data,photos:{...old?.photos,...b.photos},photoEpoch:1});return json(route,{revision:rev,ok:true});}
  if(path==="/api/body/measurement"){saves.push(route.request().postDataJSON());drafts=[];return json(route,{ok:true});}
  return json(route,{ok:true});
 });
 fs.mkdirSync("shots",{recursive:true});
 async function shot(n){await page.screenshot({path:"shots/"+n+".png"});}
 async function mount(){await page.goto(origin+"/qa-body-v6.html");await page.evaluate(async({hero})=>{localStorage.clear();const m=await import("/motivator.js?v=5.1.48-breath-tour1");m.saveMotivatorSettings("qa",{hero});const b=await import("/body.js?v=20261213-guide6");b.mountBody(document.querySelector("#body"),false,false,{owner:"qa"});},{hero});await page.locator('[data-body="new"]').click();}
 let checked=0;
 for(hero=0;hero<3;hero++)for(sex of ["male","female"]){
  drafts=[];await mount();await page.locator('[data-guide-panel] .guide-mascot').waitFor();
  assert.equal(await page.locator(".photo-fields").isVisible(),false);
  for(const key of fields){const card=page.locator("[data-measure-key]:visible");assert.equal(await card.getAttribute("data-measure-key"),key);
   const img=page.locator('[data-guide-panel] .guide-mascot');await img.evaluate(e=>e.decode());assert.ok(await img.evaluate(e=>e.naturalWidth>0));
   const src=await img.getAttribute("src");const expected=await page.evaluate(async({hero,sex,key})=>{const {loadGuideMedia}=await import("/body-guide-static.js?v=6");return (await loadGuideMedia(hero,sex))[key];},{hero,sex,key});assert.equal(src,expected);
   assert.ok((await page.locator("[data-guide-panel]").innerText()).includes("Типичная ошибка"));checked++;
   if(key==="bicepsL")await shot("guide-"+hero+"-"+sex);
   await page.locator('[data-guide-action="next"]').click();
  }
  assert.ok(await page.locator(".photo-fields").isVisible());assert.equal(await page.locator('input[name^="photo-"]').count(),3);
  assert.equal(await page.locator("[data-measure-key]:visible").count(),18);
 }
 assert.equal(checked,108);
 await page.locator('input[name="waist"]').fill("75.5");
 await page.locator('input[name="photo-back"]').setInputFiles({name:"synthetic.png",mimeType:"image/png",buffer:image});
 await page.waitForFunction(()=>!!document.querySelector('[data-photo-preview="back"]'));
 assert.ok(drafts.some(d=>d.photos?.back));
 await shot("photo-upload");
 await page.locator('[name="remove-back"]').check();
 await page.waitForFunction(()=>!document.querySelector('[data-photo-preview="back"]'));
 assert.ok(drafts.some(d=>d.photos?.back===null));
 await page.locator('[data-photo-camera="front"]').click();
 await page.waitForFunction(()=>document.querySelector(".body-photo-camera video")?.videoWidth>0);
 await shot("camera-fake");
 await page.locator("[data-timer]").click();
 await page.waitForFunction(()=>!document.querySelector(".body-photo-camera"),{},{timeout:20000});
 await page.waitForFunction(()=>!!document.querySelector('[data-photo-preview="front"]'));
 assert.ok(drafts.some(d=>d.photos?.front));
 await page.locator('[data-body-form="measure"] button[type="submit"]').click();await page.waitForFunction(()=>!!document.querySelector('[data-body-form="measure"]')&&!document.querySelector('[data-body-form="measure"]').inert);
 assert.ok(saves.some(s=>s.values.waist===75.5&&s.photos.front&&s.photos.back===null));
 await page.locator('[data-body="tab"][data-value="progress"]').click();
 await page.locator("[data-overlay-top]").waitFor();await page.locator("[data-opacity]").fill("75");assert.equal(await page.locator("[data-overlay-top]").evaluate(e=>e.style.opacity),"0.75");await shot("overlay");
 await page.locator("[data-overlay-pose]").selectOption("back");assert.match(await page.locator("[data-overlay]").innerText(),/нужны фотографии/);
 policy="none";drafts=[];await mount();await page.locator('[data-guide-mode="quick"]').click();assert.equal(await page.locator(".photo-fields").count(),0);
 await page.locator('input[name="waist"]').fill("76");await page.locator('[data-body-form="measure"] button[type="submit"]').click();
 await page.waitForFunction(()=>!document.querySelector('[data-body-form="measure"]')?.inert);
 assert.ok(saves.some(s=>s.values.waist===76&&!s.photos));assert.deepEqual(errors,[]);
 await browser.close();console.log("PASS 108 guide images, optional photo stage, upload/removal, fake camera timer, overlay and no-photo save");
})().catch(e=>{console.error(e);process.exit(1)});
