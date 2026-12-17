import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import {chromium} from "playwright";

const app=await fs.readFile("www/mysportdairy.ru/app.js","utf8");
const qr=await fs.readFile("www/mysportdairy.ru/gym-qr.js","utf8");
assert.match(app,/function renderAuth\s*\(/);
assert.match(app,/button\("register-mode","Создать бесплатный аккаунт"/);
assert.match(app,/request\("registration"\)/);
assert.match(app,/signupConsentFields/);
assert.doesNotMatch(app,/mountExternalLogin|data-yandex-login|data-vk-login|data-yandex-link|data-vk-link/);
assert.match(qr,/if\(!signedIn\)/);
assert.match(qr,/data-qr-auth="register"/);

const root="www/mysportdairy.ru/";
const fixtures={
 none:{gyms:[],machines:[],memberships:[]},
 member:{
  gyms:[{id:"boomerang",name:"Бумеранг",location:"Павловский Посад",archived:false,revision:0}],
  machines:[{id:"machine-1",gymId:"boomerang",name:"Тренажёр участника",brand:"Fixture",model:"M1",zone:"Зал",groups:["Грудь"],resistance:"Свободные диски",quantity:1,verified:false,exerciseIds:[],photoCount:0,archived:false,revision:0}],
  memberships:[{id:"boomerang",name:"Бумеранг",status:"active",activatedAt:"2026-12-17 10:00:00"}]
 }
};
const modules={
 "/account.js":`export async function request(path){const data=window.__gymFixture;if(path==="gym")return {gyms:data.gyms,machines:data.machines};if(path==="gym/access/mine")return {gyms:data.memberships};throw new Error("Unexpected request "+path);}export function getAthlete(){return null;}`,
 "/gym-workout-fit.js":`export function readTrainingGym(){return "";}export function saveTrainingGym(){return true;}`,
 "/gym-instances.js":`export async function mountGymInstances(){}`,
 "/gym-qr-center.js":`export async function mountQrCenter(){}`
};
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://localhost"),path=url.pathname;
  if(path==="/"){
   res.setHeader("content-type","text/html; charset=utf-8");
   return res.end(`<!doctype html><html lang="ru"><body><main><div id="none"></div><div id="member"></div></main><script type="module">import {mountGym} from "./gym.js?v=15-club-membership-gate";window.mountGym=mountGym;</script></body></html>`);
  }
  const module=Object.entries(modules).find(([name])=>path===name);
  if(module){res.setHeader("content-type","text/javascript");return res.end(module[1]);}
  const name=path.replace(/^\//,"");
  res.setHeader("content-type",name.endsWith(".js")?"text/javascript":"text/plain");
  return res.end(await fs.readFile(root+name));
 }catch(e){res.statusCode=404;res.end(String(e));}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({serviceWorkers:"block"}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 await page.waitForFunction(()=>typeof window.mountGym==="function");
 await page.evaluate(async fixture=>{window.__gymFixture=fixture;await window.mountGym(document.querySelector("#none"),{owner:null,fitScope:null,admin:false,showMemberships:true,catalog:[]});},fixtures.none);
 const guestText=await page.locator("#none").innerText();
 assert.match(guestText,/Мои клубы/);
 assert.match(guestText,/Клуб пока не подключён/);
 assert.match(guestText,/Подключить клуб/);
 assert.doesNotMatch(guestText,/Оборудование залов|Тренажёр участника/);
 await page.evaluate(async fixture=>{window.__gymFixture=fixture;await window.mountGym(document.querySelector("#member"),{owner:null,fitScope:null,admin:false,showMemberships:true,catalog:[]});},fixtures.member);
 const memberText=await page.locator("#member").innerText();
 assert.match(memberText,/Бумеранг/);
 assert.match(memberText,/Членство активно/);
 assert.match(memberText,/Оборудование залов/);
 assert.match(memberText,/Тренажёр участника/);
 assert.deepEqual(errors,[]);
 console.log("AUTH_PASSWORD_ONLY_AND_MEMBER_SCOPED_GYM_UI_OK");
}finally{await browser?.close();server.close();}
