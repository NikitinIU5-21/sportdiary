import assert from "node:assert/strict";
import {chromium} from "playwright";
import fs from "node:fs/promises";
import http from "node:http";
const root="www/mysportdairy.ru/";
let activateStatus=200,prepareCalls=0,activateCalls=0,lastCode="";
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,"http://localhost"),path=url.pathname;
 const json=(data,status=200)=>{res.statusCode=status;res.setHeader("content-type","application/json");res.setHeader("cache-control","no-store");res.end(JSON.stringify(data));};
 if(path.startsWith("/api/")){
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const body=chunks.length?JSON.parse(Buffer.concat(chunks)):null;
  if(path==="/api/gym/access/prepare"&&req.method==="POST"){
   prepareCalls++;lastCode=body.code;
   if(body.code==="BAD-CODE")return json({error:"Код не найден."},404);
   return json({gym:{id:"alpha",name:"Клуб Бумеранг"},expiresAt:"2026-12-17 13:15:00.000000"});
  }
  if(path==="/api/gym/access/activate"&&req.method==="POST"){
   activateCalls++;
   if(activateStatus!==200)return json({error:"Сессия входа в клуб истекла. Введите код снова."},activateStatus);
   return json({ok:true,alreadyMember:false,gym:{id:"alpha",name:"Клуб Бумеранг"}});
  }
  return json({error:"Not found"},404);
 }
 if(path==="/"){
  res.setHeader("content-type","text/html; charset=utf-8");
  return res.end('<!doctype html><html lang="ru"><body><main><div id="join"></div></main><script type="module">import {mountClubJoin,activatePendingClub,readPendingClub} from "./club-join.js?v=1";window.clubTest={activatePendingClub,readPendingClub};mountClubJoin(document.querySelector("#join"),{account:null,onLogin:()=>{window.loginShown=true;},onActivate:()=>activatePendingClub()});</script></body></html>');
 }
 const name=path.slice(1).split("?")[0];res.setHeader("content-type",name.endsWith(".js")?"text/javascript":"text/plain");res.end(await fs.readFile(root+name));
 }catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({serviceWorkers:"block"}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 await page.locator('[data-join-code] input[name="code"]').fill("BM-ABCD-EFGH-JKLM-NPQR");
 await page.locator('[data-join-code] button[type="submit"]').click();
 await page.getByRole("button",{name:"Войти или создать аккаунт"}).waitFor();
 assert.equal(await page.evaluate(()=>window.loginShown),true);
 assert.equal(prepareCalls,1);assert.equal(lastCode,"BM-ABCD-EFGH-JKLM-NPQR");
 const pending=await page.evaluate(()=>window.clubTest.readPendingClub());
 assert.equal(pending.gymName,"Клуб Бумеранг");
 assert.doesNotMatch(JSON.stringify(pending),/BM-ABCD|challengeToken|code/);
 const activated=await page.evaluate(()=>window.clubTest.activatePendingClub());
 assert.equal(activated.status,"activated");assert.equal(activateCalls,1);
 assert.equal(await page.evaluate(()=>window.clubTest.readPendingClub()),null);
 activateStatus=409;
 await page.reload();
 await page.locator('[data-join-code] input[name="code"]').fill("BM-AAAA-BBBB-CCCC-DDDD");
 await page.locator('[data-join-code] button[type="submit"]').click();
 await page.getByRole("button",{name:"Войти или создать аккаунт"}).waitFor();
 const expired=await page.evaluate(()=>window.clubTest.activatePendingClub());
 assert.equal(expired.status,"expired");assert.equal(await page.evaluate(()=>window.clubTest.readPendingClub()),null);
 const redirect=await fs.readFile("www/mysportdairy.ru/club/boomerang/index.html","utf8");
 assert.match(redirect,/url=\/#club-join/);
 assert.deepEqual(errors,[]);
 console.log("CLUB_JOIN_PREFLIGHT_PENDING_AUTH_ACTIVATION_EXPIRY_AND_PERMANENT_URL_OK");
}finally{await browser?.close();server.close();}
