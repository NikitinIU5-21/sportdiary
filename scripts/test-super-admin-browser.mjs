import assert from "node:assert/strict";
import {chromium} from "playwright";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const root=path.resolve("www/mysportdairy.ru");
const requests=[];
let statePayload=null;
const adminState={
 account:{login:"super-admin-test",admin:true,role:"super_admin",active:true,temporary:false,firstName:""},
 exercises:[],
 sharedTemplates:[],
 achievementSettings:{thresholds:{},revision:1}
};
const mime={
 ".html":"text/html; charset=utf-8",
 ".js":"text/javascript; charset=utf-8",
 ".css":"text/css; charset=utf-8",
 ".json":"application/json; charset=utf-8",
 ".webmanifest":"application/manifest+json",
 ".png":"image/png",
 ".webp":"image/webp",
 ".svg":"image/svg+xml",
 ".woff2":"font/woff2"
};
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://127.0.0.1");
  const json=(data,status=200)=>{res.statusCode=status;res.setHeader("content-type","application/json; charset=utf-8");res.setHeader("cache-control","no-store");res.end(JSON.stringify(data));};
  if(url.pathname.startsWith("/api/")){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const body=chunks.length?JSON.parse(Buffer.concat(chunks)):null;
   requests.push({path:url.pathname,method:req.method,query:Object.fromEntries(url.searchParams),body});
   if(url.pathname==="/api/state"&&req.method==="GET"){statePayload=adminState;return json(adminState);}
   if(url.pathname==="/api/accounts"&&req.method==="GET")return json({accounts:[]});
   return json({error:"Unexpected API request: "+url.pathname},404);
  }
  const relative=decodeURIComponent(url.pathname==="/"?"index.html":url.pathname.slice(1));
  const file=path.resolve(root,relative);
  if(file!==root&&!file.startsWith(root+path.sep)){res.statusCode=403;return res.end("Forbidden");}
  const data=await fs.readFile(file);
  res.statusCode=200;res.setHeader("content-type",mime[path.extname(file)]||"application/octet-stream");res.setHeader("cache-control","no-store");res.end(data);
 }catch(error){res.statusCode=404;res.end(String(error));}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
let browser;
try{
 browser=await chromium.launch();
 const page=await browser.newPage({serviceWorkers:"block"});
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 page.setDefaultTimeout(12000);
 const base="http://127.0.0.1:"+server.address().port;
 await page.goto(base+"/#overview",{waitUntil:"domcontentloaded"});
 await page.getByRole("heading",{name:"Панель суперадминистратора"}).waitFor();
 await page.waitForFunction(()=>location.hash==="#admin-home");
 assert.equal(statePayload?.account?.role,"super_admin");
 assert.equal(Object.hasOwn(statePayload,"diary"),false,"SUPER_ADMIN state must not contain a diary");
 const athleteRoutes=["#overview","#body","#plan","#templates","#history","#progress","#catalog","#gym","#coach","#achievements","#generator","#settings"];
 const adminHrefs=await page.locator('a[href^="#"]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute("href")));
 assert(adminHrefs.includes("#club-admin"));
 assert(adminHrefs.includes("#gym-admin"));
 assert(adminHrefs.includes("#club-staff-admin"));
 assert(adminHrefs.includes("#users"));
 assert(adminHrefs.includes("#common"));
 assert(adminHrefs.includes("#shared-templates"));
 assert.equal(adminHrefs.some(href=>athleteRoutes.includes(href)),false,"SUPER_ADMIN navigation must not expose athlete routes");
 await page.evaluate(()=>{location.hash="#body";});
 await page.waitForFunction(()=>location.hash==="#admin-home");
 await page.locator('.sidebar a[href="#common"]').click();
 await page.getByRole("heading",{name:"Общий каталог"}).waitFor();
 assert.equal(await page.locator('a[href="#overview"]').count(),0);
 const accountsResponse=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/accounts");
 await page.locator('.sidebar a[href="#users"]').click();
 await accountsResponse;
 await page.getByRole("heading",{name:"Пользователи"}).waitFor();
 await page.waitForFunction(()=>document.querySelector("#content")?.textContent?.includes("Пользователи"));
 assert(requests.some(row=>row.path==="/api/accounts"&&row.method==="GET"),"Global account management should remain available");
 assert(requests.every(row=>!["/api/record","/api/body","/api/personal-backup","/api/generator/settings"].includes(row.path)),"SUPER_ADMIN UI requested an athlete endpoint");
 assert.deepEqual(errors,[]);
 console.log("SUPER_ADMIN_PORTAL_AND_ATHLETE_ROUTE_ISOLATION_OK");
}finally{
 await browser?.close();
 server.close();
}
