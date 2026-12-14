const {chromium}=require('playwright-core');
const http=require('node:http'), fs=require('node:fs'), assert=require('node:assert/strict');
const root='www/mysportdairy.ru';
let old=true;
const server=http.createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/favicon.ico')return res.writeHead(204).end();
 if(path.includes('..')||path.endsWith('.php'))return res.writeHead(404).end();
 const file=root+(path==='/'?'/index.html':path);
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){console.error('Missing',path);return res.writeHead(404).end();}
 res.setHeader('Content-Type',path.endsWith('.js')?'application/javascript':path==='/'?'text/html':'application/octet-stream');
 res.setHeader('Cache-Control',path==='/sw.js'?'no-cache':'max-age=3888000');
 if(path==='/index.html')return res.writeHead(200,{'Content-Type':'text/html'}).end('<main>fixture</main>');
 if(old&&path==='/gym.js')return res.end('/* old gym */');
 if(old&&path==='/sw.js')return res.end('self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));self.addEventListener("fetch",e=>e.respondWith(fetch(e.request)))');
 res.end(fs.readFileSync(file));
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try{
 const p=await b.newPage();
 await p.goto('http://127.0.0.1:'+server.address().port+'/index.html');
 await p.evaluate(async()=>{
  localStorage.setItem('gym-pass:v1:fixture','fixture');
  localStorage.setItem('lift-offline-queue-v1:test','pending');
  await caches.open('unrelated');
  const stale=await caches.open('lift-shell-stale');
  await stale.add('/gym.js?v=3');
  await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
 });
 await p.waitForFunction(()=>navigator.serviceWorker.controller);
 old=false;
 await p.evaluate(async()=>{
  const reg=await navigator.serviceWorker.ready;
  const previous=reg.active;
  const changed=new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(new Error("CACHE_REFRESH timeout")),60000);
   navigator.serviceWorker.addEventListener('controllerchange',()=>{
    const worker=navigator.serviceWorker.controller;
    if(!worker||worker===previous)return;
    const complete=()=>{if(worker.state==='activated'){clearTimeout(timeout);resolve();}};
    worker.addEventListener('statechange',complete);
    complete();
   });
  });
  await reg.update();
  await changed;
 });
 console.log('CACHE_REFRESH_KEYS',await p.evaluate(()=>caches.keys()));
 assert.equal(await p.evaluate(()=>caches.has('lift-shell-stale')),false);
 console.log('CACHE_REFRESH_CHECK',await p.evaluate(async()=>Promise.all(['/gym.js?v=3','/pwa.js?v=20261203-pwa2'].map(async url=>!!await caches.match(url)))));
 await p.context().setOffline(true);
 const ok=await p.evaluate(async()=>[
  (await (await fetch('/gym.js?v=3')).text()).includes('mountPass'),
  (await (await fetch('/pwa.js?v=20261203-pwa2')).text()).includes('reg.update()'),
  await caches.has('unrelated'),localStorage.getItem('gym-pass:v1:fixture'),localStorage.getItem('lift-offline-queue-v1:test')
 ]);
 assert.deepEqual(ok,[true,true,true,'fixture','pending']);
 console.log('STALE_CACHE_UPGRADE_OK');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close());
