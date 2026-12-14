const {chromium}=require('playwright-core');
const fs=require('fs');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try{
 const p=await browser.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<div id="gym"></div>'}));
 await p.goto('https://example.test/');
 const js=fs.readFileSync('www/mysportdairy.ru/gym.js','utf8').replace(/^import .*;$/gm,'');
 for(const name of ['app.js','sw.js'])if(!fs.readFileSync('www/mysportdairy.ru/'+name,'utf8').includes('gym.js?v=8'))throw Error('Stale gym import');
 await p.addScriptTag({type:'module',content:'const getAthlete=()=>false,request=async()=>({gyms:[],machines:[]});'+js+';window.readLine=readLine;mountGym(document.querySelector("#gym"),{owner:"fixture"});'});
 await p.getByRole('button',{name:'Добавить пропуск в зал'}).click();
 await p.locator('input[inputmode]').fill('012345678');
 await p.getByRole('button',{name:'Сохранить',exact:true}).click();
 if(!await p.evaluate(()=>{const c=document.querySelector('canvas');return c.clientWidth>250&&readLine(c.getContext('2d').getImageData(0,200,c.width,1).data)==='012345678';}))throw Error('Barcode mismatch');
 const image=await p.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]);
 await p.getByText('Заменить').click();
 await p.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
 await p.getByText(/Сверь номер/).waitFor();
 await p.getByRole('button',{name:'Сохранить',exact:true}).click();
 await p.getByText('Закрыть').click();
 await p.getByText('Показать штрихкод').click();
 p.on('dialog',d=>d.accept());
 await p.getByText('Удалить с устройства').click();
 if(await p.evaluate(()=>localStorage.length))throw Error('Deletion failed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
