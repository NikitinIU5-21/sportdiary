import assert from "node:assert/strict";
import {chromium} from "playwright";
import fs from "node:fs/promises";
import http from "node:http";
const root="www/mysportdairy.ru/",tokens=["a".repeat(32),"b".repeat(32)];
const gym={gymName:"Клуб Бумеранг",items:[
 {instanceId:"instance-1",equipmentId:"model-1",name:"Жим ногами",code:"MSD-000001",zone:"Силовая",eligible:true,token:tokens[0]},
 {instanceId:"instance-2",equipmentId:"model-2",name:"Тяга верхнего блока",code:"MSD-000002",zone:"Спина",eligible:true,token:tokens[1]}
]};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,"http://localhost"),path=url.pathname;
 const json=(data,status=200)=>{res.statusCode=status;res.setHeader("content-type","application/json");res.setHeader("cache-control","no-store");res.end(JSON.stringify(data));};
 if(path.startsWith("/api/")){
  if(path==="/api/gym/qr/admin"&&req.method==="GET")return json(gym);
  if(path==="/api/gym/qr/analytics/admin")return json({totals:{opens:0,clicks:0,registrations:0},items:[]});
  return json({error:"Not found"},404);
 }
 if(path==="/"){res.setHeader("content-type","text/html; charset=utf-8");return res.end('<!doctype html><html lang="ru"><head><link rel="stylesheet" href="./gym.css?v=7-qr-label-sizes"></head><body><main><div id="qr"></div></main><script>Object.defineProperty(window,"print",{configurable:true,value:()=>{window.__printed=true}})</script><script type="module">import {mountQrCenter} from "./gym-qr-center.js?v=9-actions";mountQrCenter(document.querySelector("#qr"),"alpha",{onEquipment:id=>{window.__equipment=id}});</script></body></html>');}
 const name=path.slice(1).split("?")[0];res.setHeader("content-type",(name.endsWith(".js")||name.endsWith(".mjs"))?"text/javascript":name.endsWith(".css")?"text/css":"text/plain");res.end(await fs.readFile(root+name));
}catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({serviceWorkers:"block"}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 await page.getByRole("heading",{name:"QR-паспорта"}).waitFor();
 const menus=page.locator("[data-qr-menu]");
 assert.equal(await page.locator("[data-qr-menu][open]").count(),0);
 await menus.nth(0).locator("summary").click();
 assert.equal(await menus.nth(0).locator("[data-qr-row]").count(),3);
 assert.match(await menus.nth(0).locator("[data-qr-preview]").getAttribute("href"),new RegExp(tokens[0]+"$"));
 await menus.nth(1).locator("summary").click();
 assert.equal(await page.locator("[data-qr-menu][open]").count(),1);
 assert.equal(await menus.nth(0).getAttribute("open"),null);
 await page.getByRole("heading",{name:"QR-паспорта"}).click();
 assert.equal(await page.locator("[data-qr-menu][open]").count(),0);
 await menus.nth(0).locator("summary").click();
 await menus.nth(0).locator('[data-qr-row="equipment"]').click();
 assert.equal(await page.evaluate(()=>window.__equipment),"model-1");
 assert.equal(await page.locator("[data-qr-menu][open]").count(),0);
 const size=page.locator('[data-qr-filter="size"]');
 await size.selectOption("60x80");
 let dims=await page.locator(".qr-label-preview svg").evaluate(el=>({w:el.getAttribute("width"),h:el.getAttribute("height")}));
 assert.deepEqual(dims,{w:"60mm",h:"80mm"});
 await size.selectOption("custom");
 await page.locator('[data-qr-filter="custom-width"]').fill("57");
 await page.locator('[data-qr-filter="custom-height"]').fill("83");
 dims=await page.locator(".qr-label-preview svg").evaluate(el=>({w:el.getAttribute("width"),h:el.getAttribute("height")}));
 assert.deepEqual(dims,{w:"57mm",h:"83mm"});
 await page.locator('[data-qr-select="instance-1"]').check();
 await page.locator('[data-qr-center="print"]').click();
 await page.waitForFunction(()=>window.__printed===true);
 let print=await page.evaluate(()=>({printed:window.__printed===true,classes:document.querySelector("#gym-qr-print")?.className,width:document.querySelector("#gym-qr-print")?.style.getPropertyValue("--qr-width"),height:document.querySelector("#gym-qr-print")?.style.getPropertyValue("--qr-height"),page:document.querySelector("#gym-qr-print-page-style")?.textContent}));
 assert.equal(print.printed,true);assert.match(print.classes,/qr-print-single/);assert.equal(print.width,"57mm");assert.equal(print.height,"83mm");assert.match(print.page,/size: 57mm 83mm/);
 await page.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
 await page.locator('[data-qr-select="instance-1"]').check();
 await page.locator('[data-qr-select="instance-2"]').check();
 await page.evaluate(()=>{window.__printed=false});
 await page.locator('[data-qr-center="print"]').click();
 await page.waitForFunction(()=>window.__printed===true);
 print=await page.evaluate(()=>({classes:document.querySelector("#gym-qr-print")?.className,width:document.querySelector("#gym-qr-print")?.style.getPropertyValue("--qr-width"),columns:document.querySelector("#gym-qr-print")?.style.getPropertyValue("--qr-columns"),count:document.querySelectorAll("#gym-qr-print svg").length}));
 assert.match(print.classes,/qr-print-a4/);assert.equal(print.width,"57mm");assert.equal(print.count,2);assert.ok(Number(print.columns)>=1);
 assert.deepEqual(errors,[]);
 console.log("GYM_QR_LABEL_BROWSER_CUSTOM_PREVIEW_SINGLE_PRINT_AND_A4_BATCH_OK");
}finally{await browser?.close();server.close();}
