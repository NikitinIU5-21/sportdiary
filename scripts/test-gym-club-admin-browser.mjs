import assert from "node:assert/strict";
import {chromium} from "playwright";
import fs from "node:fs/promises";
import http from "node:http";
const root="www/mysportdairy.ru/";
const gym={id:"alpha",name:"Клуб Бумеранг",location:"Павловский Посад",archived:false};
let codes=[{id:"code-1",code:"К7М2Р9",code_hint:"9",issued_at:"2026-12-17 10:00:00.000000",expires_at:"2027-01-16 10:00:00.000000",status:"available"},{id:"legacy-code",code:null,code_hint:"ABCD",issued_at:"2026-12-16 10:00:00.000000",expires_at:"2027-01-15 10:00:00.000000",status:"used"}];
let memberships=[{display_login:"Спортсмен",status:"active",activationCode:"К7М2Р9",activatedAt:"2026-12-16 10:00:00.000000"},{display_login:"Старый участник",status:"active",activationCode:null,activatedAt:"2026-12-15 10:00:00.000000"}];
const gyms=[gym,{id:"beta",name:"Второй клуб",archived:false}];
let admins=[{login:"manager",displayLogin:"Менеджер",active:true,temporary:false,clubs:[gym]},{login:"orphan",displayLogin:"Без клуба",active:false,temporary:true,clubs:[]}];
let events=[];
const event=(action,account)=>events.unshift({id:String(events.length+1),action,actor:"root",target:account.displayLogin,clubs:account.clubs,createdAt:"2026-12-17 12:00:00",result:"success"});
const requests=[];
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,"http://localhost"),path=url.pathname;
 const json=(data,status=200)=>{res.statusCode=status;res.setHeader("content-type","application/json");res.setHeader("cache-control","no-store");res.end(JSON.stringify(data));};
 if(path.startsWith("/api/")){
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const body=chunks.length?JSON.parse(Buffer.concat(chunks)):null;requests.push({path,method:req.method,query:Object.fromEntries(url.searchParams),body});
  if(path==="/api/gym/admin")return json({gyms:[gym],machines:[]});
  if(path==="/api/gym/access/admin"&&req.method==="GET")return json({gym,codes,memberships});
  if(path==="/api/gym/access/admin"&&req.method==="POST"){
   if(body.action==="issue-batch"){
    const created=Array.from({length:body.count},(_,i)=>({id:"new-"+(i+1),code:'К7М2Р'+String(i),code_hint:String(i),issuedAt:"2026-12-17 12:00:00",expiresAt:"2027-01-16 12:00:00"}));
    codes=[...created.map(c=>({id:c.id,code:c.code,code_hint:c.code_hint,issued_at:c.issuedAt,expires_at:c.expiresAt,status:"available"})),...codes];
    return json({ok:true,gym,issued:created.length,codes:created});
   }
   if(body.action==="revoke-code"){codes=codes.map(c=>c.id===body.codeId?{...c,status:"revoked"}:c);return json({ok:true,revoked:true});}
  }
  if(path==="/api/gym/staff/admin"&&req.method==="GET")return url.searchParams.get("view")==="history"?json({events,nextBefore:null}):json({gyms,admins});
  if(path==="/api/accounts/club-admin"&&req.method==="POST"){
   assert.equal(body.gymId,"alpha");assert.equal(body.login,"НовыйАдмин");
   const account={login:"~created",displayLogin:body.login,active:true,temporary:true,clubs:[gym]};
   admins.push(account);event("create",account);
   return json({ok:true,accountType:"club_admin",gymId:body.gymId,granted:true});
  }
  if(path==="/api/gym/staff/admin"&&req.method==="POST"){
   const account=admins.find(a=>a.login===body.accountId);assert(account);
   if(body.action==="access"){account.active=body.active;event(body.active?"enable":"disable",account);return json({ok:true,changed:true});}
   if(body.action==="reset"){assert.equal(body.password,"fixture-reset-password");account.temporary=true;event("reset_password",account);return json({ok:true,changed:true});}
  }
  return json({error:"Not found"},404);
 }
 if(path==="/"){res.setHeader("content-type","text/html; charset=utf-8");return res.end('<!doctype html><html lang="ru"><body><main><div id="club"></div><div id="staff-admin"></div></main><script type="module">import {mountClubAdmin,mountClubStaffAdmin} from "./club-admin.js?v=1";mountClubAdmin(document.querySelector("#club"));mountClubStaffAdmin(document.querySelector("#staff-admin"));</script></body></html>');}
 const name=path.slice(1).split("?")[0];
 res.setHeader("content-type",(name.endsWith(".js")||name.endsWith(".mjs"))?"text/javascript":"text/plain");
 res.end(await fs.readFile(root+name));
 }catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({serviceWorkers:"block"}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());page.setDefaultTimeout(10000);
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 await page.getByRole("heading",{name:"Кабинет клуба"}).waitFor();
 await page.getByRole("heading",{name:"Администраторы клубов"}).waitFor();
 assert.match(await page.locator("#club").innerText(),/Клуб Бумеранг/);
 assert.match(await page.locator("#club").innerText(),/Спортсмен/);
 assert.match(await page.locator("#club").innerText(),/К7М2Р9/);
 assert.match(await page.locator("#club").innerText(),/повторно посмотреть в этом защищённом кабинете/);
 assert.doesNotMatch(await page.locator("#club").innerText(),/только сразу после выпуска/);
 assert.match(await page.locator("#club").innerText(),/Старый участник/);
 assert.match(await page.locator("#club").innerText(),/Код выдан до обновления/);
 assert.doesNotMatch(await page.locator("#club").innerText(),/private-login|account_login/);
 await page.locator('[data-club-issue] input[name="count"]').fill("2");
 await page.locator('[data-club-issue] button[type="submit"]').click();
 await page.locator("#club code").filter({hasText:"К7М2Р0"}).first().waitFor();
 assert.equal(requests.findLast(x=>x.path==="/api/gym/access/admin"&&x.method==="POST").body.count,2);
 await page.locator('[data-club-revoke="code-1"]').click();
 await page.getByText("Код отозван.").waitFor();
 assert.equal(codes.find(c=>c.id==="code-1").status,"revoked");
 assert.match(await page.locator("#staff-admin").innerText(),/Без клуба/);
 await page.locator("[data-staff-search]").fill("Менеджер");
 assert.doesNotMatch(await page.locator("[data-staff-rows]").innerText(),/Без клуба/);
 await page.locator("[data-staff-search]").fill("");
 await page.locator("[data-staff-filter-club]").selectOption("unassigned");
 assert.match(await page.locator("[data-staff-rows]").innerText(),/Без клуба/);
 await page.locator("[data-staff-filter-club]").selectOption("");
 assert.equal(await page.locator('[data-staff-form]').count(),0);
 await page.locator("[data-staff-open]").click();
 await page.locator('[data-staff-form] select[name="gymId"]').selectOption("alpha");
 await page.locator('[data-staff-form] input[name="login"]').fill("НовыйАдмин");
 await page.locator('[data-staff-form] input[name="password"]').fill("fixture-password");
 await page.locator('[data-staff-form] button[type="submit"]').click();
 await page.getByText("Учётная запись создана, роль администратора назначена.").waitFor();
 assert(admins.some(s=>s.login==="~created"&&s.clubs[0].id==="alpha"));
 assert.equal(requests.findLast(x=>x.path==="/api/accounts/club-admin").body.gymId,"alpha");
 assert(!requests.some(x=>x.path==="/api/gym/staff/admin"&&x.method==="POST"),"Creation should not make a separate grant request");
 await page.locator('[data-staff-access="~created"]').click();
 await page.getByText("Доступ отключён.",{exact:true}).waitFor();
 assert.equal(admins.find(a=>a.login==="~created").active,false);
 await page.locator('[data-staff-access="~created"]').click();
 await page.getByText("Доступ восстановлен.",{exact:true}).waitFor();
 await page.locator('[data-staff-reset="~created"]').click();
 await page.locator('[data-staff-form] input[name="password"]').fill("fixture-reset-password");
 await page.locator('[data-staff-form] button[type="submit"]').click();
 await page.getByText("Временный пароль установлен.").waitFor();
 await page.locator('[data-staff-view="history"]').click();
 await page.locator("[data-staff-history-rows]").getByText("Сброс пароля",{exact:true}).waitFor();
 assert.match(await page.locator("[data-staff-history-rows]").innerText(),/Создание и назначение клуба/);
 assert.doesNotMatch(await page.locator("[data-staff-history-rows]").innerText(),/fixture-password/);
 assert.equal(await page.locator("[data-staff-open]").count(),0);
 assert.deepEqual(events.map(e=>e.action),["reset_password","enable","disable","create"]);
 assert.deepEqual(errors,[]);
 console.log("CLUB_ADMIN_ACCESS_CODES_MEMBERSHIP_AND_STAFF_UI_OK");
}finally{await browser?.close();server.close();}
