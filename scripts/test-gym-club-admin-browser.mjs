import assert from "node:assert/strict";
import {chromium} from "playwright";
import fs from "node:fs/promises";
import http from "node:http";
const root="www/mysportdairy.ru/";
const gym={id:"alpha",name:"Клуб Бумеранг",location:"Павловский Посад",archived:false};
let codes=[{id:"code-1",code:"К7М2Р9",code_hint:"9",issued_at:"2026-12-17 10:00:00.000000",expires_at:"2027-01-16 10:00:00.000000",status:"available"}];
let memberships=[{id:"membership-1",display_login:"Спортсмен",status:"active",activatedAt:"2026-12-16 10:00:00.000000",activationCode:"К7М2Р9"}];
let staff=[{id:"staff-1",displayLogin:"Менеджер",role:"club_admin",grantedAt:"2026-12-15 10:00:00.000000",grantedBy:"root",revokedAt:null,revokedBy:null}];
let qrItems=[
 {instanceId:"instance-1",equipmentId:"equipment-1",code:"MSD-000001",name:"Жим ногами",zone:"Зона A",eligible:true,token:null},
 {instanceId:"instance-2",equipmentId:"equipment-2",code:"MSD-000002",name:"Грудь",zone:"Зона B",eligible:true,token:null},
 {instanceId:"instance-3",equipmentId:"equipment-3",code:"MSD-000003",name:"Тяга",zone:"Зона C",eligible:false,token:null}
];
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
   if(body.action==="set-member-status"){memberships=memberships.map(m=>m.id===body.membershipId?{...m,status:body.status}:m);return json({ok:true,membershipId:body.membershipId,status:body.status});}
  }
  if(path==="/api/gym/qr/admin"&&req.method==="GET")return json({gymId:"alpha",gymName:"Клуб Бумеранг",items:qrItems});
  if(path==="/api/gym/qr/admin"&&req.method==="POST"&&body.action==="issue-batch"){
   const ids=new Set(body.instanceIds),issued=[];
   qrItems=qrItems.map(item=>{if(ids.has(item.instanceId)&&item.eligible&&!item.token){const next={...item,token:(item.instanceId==="instance-1"?"a":"b").repeat(32)};issued.push(next);return next;}return item;});
   return json({issued:issued.length,existing:body.instanceIds.length-issued.length});
  }
  if(path==="/api/gym/qr/analytics/admin")return json({gymName:"Клуб Бумеранг",totals:{opens:0,clicks:0,registrations:0},items:[]});
  if(path==="/api/gym/staff/admin"&&req.method==="GET")return json({gym,staff});
  if(path==="/api/gym/staff/admin"&&req.method==="POST"){
   if(body.action==="create"){
    const item={id:"staff-"+(staff.length+1),displayLogin:body.accountLogin,role:"club_admin",grantedAt:"2026-12-17 12:00:00",grantedBy:"root",revokedAt:null,revokedBy:null};
    staff.push(item);return json({ok:true,created:true,granted:true,displayLogin:body.accountLogin,temporaryPassword:true});
   }
   if(body.action==="grant"){
    const active=staff.find(s=>s.displayLogin===body.accountLogin&&!s.revokedAt);
    if(!active)staff.push({id:"staff-"+(staff.length+1),displayLogin:body.accountLogin,role:"club_admin",grantedAt:"2026-12-17 12:00:00",grantedBy:"root",revokedAt:null,revokedBy:null});
    return json({ok:true,granted:true});
   }
   if(body.action==="revoke"){
    const active=staff.find(s=>s.id===body.staffId&&!s.revokedAt);
    if(active)active.revokedAt="2026-12-17 12:05:00";
    return json({ok:true,revoked:true});
   }
  }
  return json({error:"Not found"},404);
 }
 if(path==="/"){res.setHeader("content-type","text/html; charset=utf-8");return res.end('<!doctype html><html lang="ru"><body><main><div id="club"></div><div id="staff-admin"></div><div id="qr"></div></main><script type="module">import {mountClubAdmin,mountClubStaffAdmin} from "./club-admin.js?v=1";import {mountQrCenter} from "./gym-qr-center.js?v=1";mountClubAdmin(document.querySelector("#club"));mountClubStaffAdmin(document.querySelector("#staff-admin"));mountQrCenter(document.querySelector("#qr"),"alpha");</script></body></html>');}
 const name=path.slice(1).split("?")[0];
 res.setHeader("content-type",name.endsWith(".js")?"text/javascript":"text/plain");
 res.end(await fs.readFile(root+name));
 }catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({serviceWorkers:"block"}),errors=[];
 await page.addInitScript(()=>{window.print=()=>{window.__lastPrint={className:document.querySelector("#gym-qr-print")?.className,style:document.querySelector("#gym-qr-print-size")?.textContent||""};};});
 page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());page.setDefaultTimeout(10000);
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 await page.getByRole("heading",{name:"Кабинет клуба"}).waitFor();
 await page.getByRole("heading",{name:"Администраторы клубов"}).waitFor();
 await page.getByRole("heading",{name:"QR-паспорта"}).waitFor();
 await page.locator('[data-qr-select="instance-1"]').check();
 await page.locator('[data-qr-center="issue"]').click();
 await page.getByText("MySportDiary").waitFor();
 assert.equal(requests.findLast(x=>x.path==="/api/gym/qr/admin"&&x.method==="POST").body.instanceIds[0],"instance-1");
 await page.locator('[data-qr-center="issue-all"]').click();
 assert(qrItems.filter(i=>i.eligible&&i.token).length===2);
 assert.equal(requests.filter(x=>x.path==="/api/gym/qr/admin"&&x.method==="POST").length,2);
 const labelHtml=await page.locator(".qr-label-preview").innerHTML();
 assert.match(labelHtml,/MySportDiary/);assert.match(labelHtml,/Клуб Бумеранг/);assert.match(labelHtml,/Жим ногами/);
 assert.doesNotMatch(labelHtml,/MSD-000001|MSD-000002/);
 await page.locator('[data-qr-filter="size"]').selectOption("custom");
 await page.locator('[data-qr-filter="custom-width"]').fill("45");await page.locator('[data-qr-filter="custom-width"]').press("Tab");
 await page.locator('[data-qr-filter="custom-height"]').fill("65");await page.locator('[data-qr-filter="custom-height"]').press("Tab");
 await page.getByText(/45 × 65 мм/).waitFor();
 await page.locator('[data-qr-select="instance-1"]').check();
 assert.equal(await page.locator('[data-qr-select="instance-1"]').isChecked(),true);
 await page.evaluate(()=>{Object.defineProperty(window,"print",{configurable:true,value:()=>{window.__lastPrint={className:document.querySelector("#gym-qr-print")?.className,style:document.querySelector("#gym-qr-print-size")?.textContent||""};}});});
 await page.locator('[data-qr-center="print"]').click();
 await page.waitForFunction(()=>window.__lastPrint!==undefined);
 assert.equal(await page.evaluate(()=>window.__lastPrint.className),"qr-print qr-print-single");
 assert.match(await page.evaluate(()=>window.__lastPrint.style),/@page\{size:45mm 65mm;margin:0\}/);
 await page.locator('[data-qr-select="instance-2"]').check();
 await page.locator('[data-qr-center="print"]').click();
 await page.waitForFunction(()=>window.__lastPrint?.className==="qr-print");
 assert.equal(await page.evaluate(()=>window.__lastPrint.className),"qr-print");
 assert.equal(await page.evaluate(()=>window.__lastPrint.style),"");
 assert.match(await page.locator("#club").innerText(),/Клуб Бумеранг/);
 assert.match(await page.locator("#club").innerText(),/Спортсмен/);
 assert.match(await page.locator("#club").innerText(),/Код подключения: К7М2Р9/);
 assert.doesNotMatch(await page.locator("#club").innerText(),/private-login|account_login/);
 await page.locator('[data-club-issue] input[name="count"]').fill("2");
 await page.locator('[data-club-issue] button[type="submit"]').click();
 await page.getByText("К7М2Р0").first().waitFor();
 assert.match(await page.locator("#club").innerText(),/К7М2Р0/);
 assert.equal(requests.findLast(x=>x.path==="/api/gym/access/admin"&&x.method==="POST").body.count,2);
 await page.locator('[data-club-member-status="membership-1"]').click();
 await page.getByText("Доступ участника отключён.").waitFor();
 assert.equal(memberships[0].status,"suspended");
 await page.locator('[data-club-member-status="membership-1"]').click();
 await page.getByText("Доступ участника восстановлен.").waitFor();
 assert.equal(memberships[0].status,"active");
 await page.locator('[data-club-revoke="code-1"]').click();
 await page.getByText("Код отозван.").waitFor();
 assert.equal(codes.find(c=>c.id==="code-1").status,"revoked");
 await page.locator('[data-staff-create] input[name="accountLogin"]').fill("new-manager@example.test");
 await page.locator('[data-staff-create] input[name="password"]').fill("Temporary-password-1");
 await page.locator('[data-staff-create] button[type="submit"]').click();
 await page.getByText("Учётная запись администратора создана и назначена клубу.").waitFor();
 const createdStaff=staff.find(s=>s.displayLogin==="new-manager@example.test");
 assert(createdStaff&&!createdStaff.revokedAt);
 assert.equal(requests.findLast(x=>x.path==="/api/gym/staff/admin"&&x.method==="POST").body.action,"create");
 await page.locator('[data-staff-revoke="'+createdStaff.id+'"]').click();
 await page.getByText("Роль отозвана. Доступ к кабинету клуба закрыт.").waitFor();
 assert(staff.some(s=>s.displayLogin==="new-manager@example.test"&&s.revokedAt));
 assert.deepEqual(errors,[]);
 console.log("CLUB_ADMIN_ACCESS_CODES_MEMBERSHIP_AND_STAFF_UI_OK");
}finally{await browser?.close();server.close();}
