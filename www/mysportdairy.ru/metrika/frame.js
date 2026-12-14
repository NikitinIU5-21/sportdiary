/* Only in the opaque-origin sandbox; never included in the diary DOM. */
(()=>{
 const ID=115065761, pages=new Set(["overview","plan","templates","generator","achievements","history","progress","catalog","gym","body","anatomy","settings","character","help","more"]),goals=new Set(["login_complete","workout_start","workout_complete","template_create"]);
 const parentOrigin=location.origin;
 if(window.parent===window)return;
 let started=false;
 function start(){
  if(started)return;started=true;
  window.ym=window.ym||function(){(window.ym.a=window.ym.a||[]).push(arguments);};
  window.ym.l=Date.now();
  window.ym(ID,'init',{defer:true,webvisor:false,clickmap:false,trackLinks:false,trackHash:false,ecommerce:false,accurateTrackBounce:false,sendTitle:false,disableYtm:true,childIframe:false});
  const script=document.createElement('script');script.async=true;script.referrerPolicy='no-referrer';script.src='https://mc.yandex.ru/metrika/tag.js';document.head.append(script);
 }
 window.addEventListener('message',e=>{
  if(e.source!==window.parent||e.origin!==parentOrigin||e.data?.kind!=='lift-metrika-event')return;
  const event=e.data.event;if(!event||typeof event.name!=='string')return;
  if(event.type==='pageview'&&pages.has(event.name)){start();window.ym(ID,'hit','https://mysportdairy.ru/#'+event.name,{title:'MySportDairy',referer:''});}
  else if(event.type==='goal'&&goals.has(event.name)){start();window.ym(ID,'reachGoal',event.name);}
 });
 window.parent.postMessage({kind:'lift-metrika-ready'},parentOrigin);
})();
