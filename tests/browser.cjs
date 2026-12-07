const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../www/mysportdairy.ru');
const workouts=Array.from({length:23},(_,i)=>({id:String(i),name:'Тренировка',date:'2026-11-01',items:[{id:'lift',sets:[{kg:60+i,reps:10}]}]}));
const state={account:{login:'test',admin:false,temporary:false},diary:{workouts,plans:[],templates:[]},exercises:[{id:'lift',name:'Жим',group:'Грудь'}],achievementPlanHistory:[]};
const server=http.createServer((req,res)=>{
 if(req.url.startsWith('/api/state')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(state));}
 const file=path.join(root,new URL(req.url,'http://localhost').pathname==='/'?'index.html':new URL(req.url,'http://localhost').pathname);
 if(!fs.existsSync(file)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');
 res.end(fs.readFileSync(file));
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{
 for(const width of [320,440,1440]){
 const page=await browser.newPage({viewport:{width,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/#achievements');
 await page.getByRole('heading',{name:'Достижения',exact:true}).waitFor();
 assert.equal(await page.locator('.award-tile').count(),12);
 assert.match(await page.locator('.award-hero').innerText(),/Привычка/);
 await page.locator('.award-tile').first().click();
 await page.locator('dialog[open]').waitFor();
 await page.getByRole('button',{name:'Закрыть'}).click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.goto('http://127.0.0.1:'+server.address().port+'/#overview');
 await page.getByRole('heading',{name:'Мои достижения'}).waitFor();
 assert.deepEqual(errors,[]);
 await page.close();
 }
 console.log('Browser smoke tests passed: 320, 440, 1440 px.');
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
