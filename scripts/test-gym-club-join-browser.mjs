import assert from "node:assert/strict";
import {chromium} from "playwright";
import fs from "node:fs/promises";
import http from "node:http";
const root="www/mysportdairy.ru/";
let activateStatus=200,prepareCalls=0,activateCalls=0,lastCode="",memberActive=false;
const gym={id:"alpha",name:"Клуб Бумеранг",location:"Павловский Посад",archived:false,revision:1};
const machine={id:"machine-1",gymId:"alpha",name:"Силовой тренажёр",brand:"",model:"",zone:"",groups:["Грудь"],resistance:"Весовой стек",quantity:1,verified:true,exerciseIds:[],photos:[],photoCount:0,archived:false,revision:1};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,"http://localhost"),path=url.pathname;
 const json=(data,status=200)=>{res.statusCode=status;res.setHeader("content-type","application/json");res.setHeader("cache-control","no-store");res.end(JSON.stringify(data));};
 if(path.startsWith("/api/")){
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const body=chunks.length?JSON.parse(Buffer.concat(chunks)):null;
  if(path==="/api/gym"&&req.method==="GET")return json(memberActive?{gyms:[gym],machines:[machine]}:{gyms:[],machines:[]});
  if(path==="/api/gym/access/mine"&&req.method==="GET")return json({gyms:memberActive?[{id:"alpha",name:"Клуб Бумеранг",status:"active",activatedAt:"2026-12-17 10:00:00.000000"}]:[]});
  if(path==="/api/gym/access/prepare"&&req.method==="POST"){
   prepareCalls++;lastCode=body.code;
   if(body.code==="BAD-CODE")return json({error:"Код не найден."},404);
   return json({gym:{id:"alpha",name:"Клуб Бумеранг"},expiresAt:"2026-12-17 13:15:00.000000"});
  }
  if(path==="/api/gym/access/activate"&&req.method==="POST"){
   activateCalls++;
   if(activateStatus!==200)return json({error:"Сессия входа в клуб истекла. Введите код снова."},activateStatus);
   memberActive=true;return json({ok:true,alreadyMember:false,gym:{id:"alpha",name:"Клуб Бумеранг"}});
  }
  return json({error:"Not found"},404);
 }
 if(path==="/"){
  res.setHeader("content-type","text/html; charset=utf-8");
  return res.end('<!doctype html><html lang="ru"><body><main><div id="join"></div><div id="gym"></div></main><script type="module">import {mountClubJoin,activatePendingClub,readPendingClub} from "./club-join.js?v=2";import {mountGym} from "./gym.js?v=15-club-membership-gate";window.clubTest={activatePendingClub,readPendingClub};mountClubJoin(document.querySelector("#join"),{account:new URLSearchParams(location.search).has("member")?{login:"member"}:null,onLogin:()=>{window.loginShown=true;},onActivate:()=>activatePendingClub()});mountGym(document.querySelector("#gym"),{owner:null,fitScope:null,admin:false,showMemberships:true,catalog:[]});</script></body></html>');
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
 await page.locator("#gym").getByRole("heading",{name:"Мои клубы"}).waitFor();
 const guestGymText=await page.locator("#gym").innerText();
 assert.match(guestGymText,/Клуб пока не подключён/);
 assert.match(guestGymText,/Подключить клуб/);
 assert.doesNotMatch(guestGymText,/Оборудование залов|Силовой тренажёр/);
 await page.locator("#gym").getByRole("button",{name:"Подключить клуб"}).click();
 assert.equal(new URL(page.url()).hash,"#club-join");
 await page.locator('[data-join-code] input[name="code"]').fill("BM-ABCD-EFGH-JKLM-NPQR");
 await page.locator('[data-join-code] button[type="submit"]').click();
 await page.getByRole("button",{name:"Войти или создать аккаунт"}).waitFor();
 assert.equal(await page.evaluate(()=>window.loginShown),true);
 assert.equal(prepareCalls,1);assert.equal(lastCode,"BM-ABCD-EFGH-JKLM-NPQR");
 const pending=await page.evaluate(()=>window.clubTest.readPendingClub());
 assert.equal(pending.gymName,"Клуб Бумеранг");
 assert.doesNotMatch(JSON.stringify(pending),/BM-ABCD|challengeToken|code/);
 await page.goto("http://127.0.0.1:"+server.address().port+"/?member");
 await page.getByRole("button",{name:"Завершить подключение"}).click();
 await page.locator('[data-join-code] input[name="code"]').waitFor();
 assert.equal(activateCalls,1);assert.equal(await page.evaluate(()=>window.clubTest.readPendingClub()),null);
 await page.reload();
 await page.locator("#gym").getByRole("heading",{name:"Мои клубы"}).waitFor();
 const memberGymText=await page.locator("#gym").innerText();
 assert.match(memberGymText,/Клуб Бумеранг/);
 assert.match(memberGymText,/Членство активно/);
 assert.match(memberGymText,/Оборудование залов/);
 assert.match(memberGymText,/Силовой тренажёр/);
 memberActive=false;activateStatus=409;
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 await page.locator('[data-join-code] input[name="code"]').fill("BM-AAAA-BBBB-CCCC-DDDD");
 await page.locator('[data-join-code] button[type="submit"]').click();
 await page.getByRole("button",{name:"Войти или создать аккаунт"}).waitFor();
 await page.goto("http://127.0.0.1:"+server.address().port+"/?member");
 await page.getByRole("button",{name:"Завершить подключение"}).click();
 await page.locator('[data-join-code] input[name="code"]').waitFor();
 assert.equal(activateCalls,2);assert.equal(await page.evaluate(()=>window.clubTest.readPendingClub()),null);
 assert.match(await page.locator("#join").innerText(),/Сессия входа в клуб истекла/);
 const redirect=await fs.readFile("www/mysportdairy.ru/club/boomerang/index.html","utf8");
 assert.match(redirect,/url=\/#club-join/);
 const app=await fs.readFile("www/mysportdairy.ru/app.js","utf8");
 assert.ok(app.includes('await synchronize(true);\n await completePendingClubActivation();'));
 assert.ok(app.includes('await completePendingClubActivation();\n if(!wasTemporary&&account'));
 assert.ok(app.includes('const registering=!account&&form.dataset.authMode==="register";'));
 assert.ok(app.includes("sessionStorage.getItem(clubJoinReturnQrKey)"));
 assert.ok(app.includes('parseQrHash("#gym-qr/"+saved.token)===saved.token'));
 assert.deepEqual(errors,[]);
 console.log("CLUB_JOIN_PREFLIGHT_PENDING_AUTH_ACTIVATION_EXPIRY_AND_PERMANENT_URL_OK");
}finally{await browser?.close();server.close();}
