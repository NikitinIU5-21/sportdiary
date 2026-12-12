import {normalizeSettings,createMotivation,isWeightRecord,priorities,greetingEvent,reactionScene,reactionPlacement,pendingAfterEvent,visibleReactionAction,walkTravelPlan,neutralAfterGestureMs,smileAfterGestureMs} from './motivator-engine.js?v=2.20';
import {heroes,fixedOutfits,frequencies,behaviors,idleIntervals} from './character/preferences.js?v=3';
import {mountSprite,loadCharacter} from './character/renderer.js?v=42';
import {motions} from './character/motions.js?v=1';
import {hasRecordedMetrics} from './set-completion.js?v=1';
const prefix="lift-diary.motivator.beta.v1.";
const memory=new Map(),started=new Map();
let session=null,overlay=null,avatar=null,animation=null,exitTimer=null,settleTimer=null,idle=null,pending=null,activeReaction=null,generation=0,resizeTimer=null;
export function loadMotivatorSettings(owner){
 if(!owner)return normalizeSettings();
 try{return normalizeSettings(JSON.parse(localStorage.getItem(prefix+owner)||"null")??memory.get(owner));}
 catch{return normalizeSettings(memory.get(owner));}
}
export function saveMotivatorSettings(owner,value){
 const s=normalizeSettings(value);if(!owner)return s;memory.set(owner,s);
 try{localStorage.setItem(prefix+owner,JSON.stringify(s));}catch{}return s;
}
export function hydrateMotivatorSettings(owner,server){if(owner&&server&&typeof server==="object")return saveMotivatorSettings(owner,server);return loadMotivatorSettings(owner);}
const escape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
function removeOverlay(){activeReaction=null;generation++;clearTimeout(exitTimer);exitTimer=null;clearTimeout(settleTimer);settleTimer=null;animation?.cancel();animation=null;avatar?.destroy();avatar=null;overlay?.remove();overlay=null;}
function stopSession(){clearInterval(idle);idle=null;clearTimeout(resizeTimer);resizeTimer=null;pending=null;removeOverlay();}
export function clearMotivator(){stopSession();session=null;}
function typing(){const a=document.activeElement;return !!a?.closest?.("#editor")&&(a.matches('input:not([type=checkbox]):not([type=radio]),textarea,select'));}
function inputBlocked(settings){return settings.hideOnInput&&typing();}
function bounds(){const vv=window.visualViewport;return {w:Math.max(1,Math.min(document.documentElement.clientWidth,vv?.width||innerWidth)),h:Math.max(1,Math.min(innerHeight,vv?.height||innerHeight))};}
const intersect=(a,b)=>a.x<b.right&&a.x+a.w>b.left&&a.y<b.bottom&&a.y+a.h>b.top;
export function safeCharacterLane(width,height,box,obstacles,side="left"){
 const maxX=Math.max(0,width-box.w-8),maxY=height-box.h-12;if(maxY<8||width<box.w+8)return null;
 const xValues=[8,maxX,Math.round(maxX/2),Math.round(maxX/4),Math.round(maxX*3/4)].filter((x,i,a)=>x>=0&&x+box.w<=width&&a.indexOf(x)===i);
 // Prefer a complete unoccupied path. If unavailable, enter from the nearest edge.
 for(let y=maxY;y>=8;y-=22){
  const clear=x=>!obstacles.some(b=>intersect({x,y,w:box.w,h:box.h},b));
  const clearPath=(x,from)=>!obstacles.some(b=>intersect({x:Math.min(x,from),y,w:Math.abs(x-from)+box.w,h:box.h},b));
  const sorted=xValues.slice().sort((a,b)=>side==="left"?b-a:a-b);
  for(const x of sorted)if(clear(x)&&clearPath(x,side==="left"?0:width-box.w))return {x,y,side};
  for(const edge of [side,side==="left"?"right":"left"]){
   const near=xValues.slice().sort((a,b)=>edge==="left"?a-b:b-a);
   for(const x of near)if(clear(x)&&clearPath(x,edge==="left"?0:width-box.w))return {x,y,side:edge};
  }
 }
 return null;
}
// The sprite is a click-through foreground layer: controls are not obstacles.
export function foregroundLane(width,height,box,side="left"){
 const x=Math.max(0,Math.round((width-box.w)/2));
 const y=Math.max(0,Math.min(height-box.h-8,Math.round((height-box.h)*.55)));
 return {x,y,side};
}
async function showReaction(reaction,settings,{finishHost=null}={}){
 removeOverlay();const id=generation;
 if(document.hidden||inputBlocked(settings)||(!finishHost&&document.querySelector("dialog[open]")))return;
 const {w,h}=bounds(),spriteH=Math.round(Math.min(h*.33,140*settings.size/100)),spriteW=Math.round(spriteH*.78),width=Math.min(w-16,Math.max(spriteW,reaction.phrase?132:80)),height=spriteH+(reaction.phrase?62:0);
 const scene=reactionScene(reaction.event,settings.behavior,reaction.action),visibleAction=visibleReactionAction(reaction.event,reaction.action);
 const target=scene.anchor==="timer"?document.querySelector("#editor .rest-panel"):scene.anchor==="editor"?document.querySelector("#editor"):null;
 const lane=reactionPlacement(w,h,{w:width,h:height},scene,session?.side||"right",target?.getBoundingClientRect());
 activeReaction=reaction;
 if(session)session.side=lane.side==="left"?"right":"left";
 const node=document.createElement("aside");node.className="character-overlay";node.setAttribute("aria-label",settings.name);node.dataset.hideInput=String(settings.hideOnInput);node.dataset.event=reaction.event;node.dataset.mood=reaction.mood||"calm";node.dataset.phase="arrival";node.dataset.scene=scene.style;node.dataset.accent=scene.accent;
 node.innerHTML='<div class="character-traveller"><p class="character-bubble" role="status" aria-live="polite" hidden></p><div class="character-visual"></div><span class="character-accent" aria-hidden="true"></span></div>';
 (finishHost||document.body).append(node);overlay=node;
 const traveller=node.querySelector(".character-traveller"),bubble=node.querySelector(".character-bubble"),visual=node.querySelector(".character-visual");
 traveller.style.opacity="0";traveller.style.width=width+"px";traveller.style.height=height+"px";traveller.style.top=lane.y+"px";visual.style.height=spriteH+"px";visual.style.width=spriteW+"px";
 bubble.textContent=reaction.phrase||"";
 avatar=mountSprite(visual,settings);const model=avatar;
 if(!await model.ready||id!==generation){if(id===generation){removeOverlay();flushPending();}return;}
 if(document.hidden||inputBlocked(settings)){if(!document.hidden)deferReaction(reaction);removeOverlay();return;}
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 // Web Animations keep running when CSS motion rules change.
 async function animateTraveller(frames,duration,easing,sync=null){
  const anim=traveller.animate(frames,{duration,easing,fill:"none"});
  animation=anim;
  let raf=0,ended=false;
  // Read one time source for the CSS path and the sprite's current pose.
  // Never accumulate independent elapsed time during browser stalls.
  function sample(){
   raf=0;if(ended||id!==generation||motion.matches||document.hidden)return;
   const t=anim.currentTime;if(typeof t==="number"&&Number.isFinite(t))sync(t);
   raf=requestAnimationFrame(sample);
  }
  if(sync){sync(0);raf=requestAnimationFrame(sample);}
  const finish=()=>{if(motion.matches&&id===generation)anim.finish();};
  motion.addEventListener?.("change",finish);
  try{await anim.finished;if(sync&&id===generation&&!motion.matches&&!document.hidden)sync(duration);return id===generation;}
  catch{return false;}
  finally{ended=true;cancelAnimationFrame(raf);motion.removeEventListener?.("change",finish);anim.cancel();if(animation===anim)animation=null;}
 }
 const travel=async(side,phase)=>{
  animation?.cancel();const plan=walkTravelPlan({viewportWidth:w,boxWidth:width,laneX:lane.x,spriteHeight:spriteH,spriteWidth:spriteW,hero:settings.hero,side,behavior:settings.behavior,phase});
  const arrival=phase==="arrival",endOpacity=arrival?1:0;
  const stationary=()=>{traveller.style.transform="translateX("+lane.x+"px)";traveller.style.opacity=String(endOpacity);model.play("idle");return id===generation;}
  if(motion.matches)return stationary();
  const walking=plan.walking&&(await model.play("walk",{rate:plan.rate,startMs:plan.startMs,segmentMs:plan.segmentMs,externalClock:true}));
  if(id!==generation)return false;
  if(motion.matches)return stationary();
  const a=walking?plan.from:lane.x,b=walking?plan.to:lane.x,duration=walking?plan.duration:240;
  if(!walking)model.play("idle");
  node.dataset.walkDistance=String(Math.abs(b-a));node.dataset.walkDuration=String(duration);node.dataset.walkRate=String(walking?plan.rate:0);
  traveller.style.transform="translateX("+b+"px)";traveller.style.opacity=String(endOpacity);
  const x=f=>"translateX("+(a+(b-a)*f)+"px)";
  // Match horizontal displacement to the measured support-foot positions
  // at the four source-frame boundaries. Do not deform either leg.
  const progress=walking?plan.progress:[0,.25,.5,.75,1];
  node.dataset.walkProgress=JSON.stringify(progress);
  const keyframes=progress.map((fraction,i)=>({transform:x(fraction),offset:i/4,
   opacity:arrival?(i===0?0:1):(i===4?0:1)}));
  return animateTraveller(keyframes,duration,"linear",walking?ms=>model.syncTravel(ms):null);
 };
 const pop=scene.style==="pop";
 void model.preload(visibleAction);
 if(pop){
  model.play("idle");traveller.style.opacity="1";traveller.style.transform="translateX("+lane.x+"px)";
  if(!motion.matches&&!await animateTraveller([{opacity:0,translate:"0 10px",scale:".92"},{opacity:1,translate:"0 0",scale:"1"}],scene.enterMs,"ease-out"))return;
 }else{
  model.setDirection(lane.side==="left"?"right":"left");
  if(!await travel(lane.side,"arrival"))return;
 }
 if(id!==generation)return;
 const gesturePlayed=await model.play(visibleAction);
 if(id!==generation)return;
 bubble.hidden=!reaction.phrase;node.dataset.event=reaction.event;node.dataset.phase="reaction";
 const hold=reaction.holdMs??3300;
 const neutralDelay=gesturePlayed?neutralAfterGestureMs(visibleAction,settings.hero,hold):null;
 const smileDelay=gesturePlayed?smileAfterGestureMs(reaction.event,visibleAction,settings.hero,hold):null;
 if(neutralDelay!==null&&!motion.matches)settleTimer=setTimeout(async()=>{
  settleTimer=null;
  if(id!==generation||motion.matches||document.hidden||node.dataset.phase!=='reaction')return;
  // A delayed rAF must display the terminal pose before the facial patch.
  if(!await model.waitForTerminal()||id!==generation||motion.matches||document.hidden||node.dataset.phase!=='reaction')return;
  await model.play("idle");
  if(id!==generation||motion.matches||document.hidden||node.dataset.phase!=='reaction')return;
  node.dataset.settled='true';
  if(smileDelay!==null)model.smile();
 },neutralDelay);
 exitTimer=setTimeout(async()=>{if(id!==generation)return;clearTimeout(settleTimer);settleTimer=null;node.dataset.phase="departure";bubble.hidden=true;
 if(pop){if(!motion.matches&&!await animateTraveller([{opacity:1},{opacity:0}],scene.exitMs,"ease-in"))return;}
 else{const side=scene.style==="peek"?lane.side:Math.random()<.5?"left":"right";model.setDirection(side);if(!await travel(side,"departure"))return;}
 if(id===generation){removeOverlay();flushPending();}},hold);
}
function deferReaction(reaction){
 if(!session||reaction.event==="idle")return;
 if(!pending||priorities[reaction.event]>=priorities[pending.reaction.event])pending={reaction,until:Date.now()+15000,key:session.key};
}
function flushPending(){
 if(!session||!session.settings.enabled||inputBlocked(session.settings)||overlay||!pending)return;
 const next=pending;pending=null;
 if(next.key===session.key&&next.until>=Date.now())showReaction(next.reaction,session.settings);
}
export function emitMotivator(event,options={}){
 if(!session||!session.settings.enabled||document.hidden||document.querySelector("dialog[open]"))return null;
 pending=pendingAfterEvent(pending,event);
 const reaction=session.engine.next(event,session.settings,options);if(!reaction)return null;
 if(inputBlocked(session.settings)){
  deferReaction(reaction);removeOverlay();return reaction;
 }
 if(activeReaction&&priorities[activeReaction.event]>=priorities[reaction.event]){
  if(reaction.event!=="idle")deferReaction(reaction);
  return reaction;
 }
 if(pending&&priorities[reaction.event]>=priorities[pending.reaction.event])pending=null;
 showReaction(reaction,session.settings);return reaction;
}
function markStarted(owner,id){
 let seen=started.get(owner)||[];
 try{seen=JSON.parse(sessionStorage.getItem("lift-character-started:"+owner)||"[]");if(!Array.isArray(seen))seen=[];}catch{}
 if(seen.includes(id))return false;
 seen=[...seen,id].slice(-30);started.set(owner,seen);try{sessionStorage.setItem("lift-character-started:"+owner,JSON.stringify(seen));}catch{}return true;
}
function scheduleIdle(){
 clearInterval(idle);idle=null;const ms=session&&idleIntervals[session.settings.frequency];
 if(ms&&session.settings.enabled)idle=setInterval(()=>{if(!overlay&&!pending)emitMotivator("idle",{silent:Math.random()<.65});},ms);
}
export function mountMotivator({owner,workout,items=[],history=[],today=new Date().toISOString().slice(0,10),fieldsFor=()=>["kg","reps"]}={}){
 if(!owner||!workout){clearMotivator();return;}
 const settings=loadMotivatorSettings(owner),key=JSON.stringify([owner,workout]),fresh=session?.key!==key;
 const changed=fresh||JSON.stringify(session?.settings)!==JSON.stringify(settings);
 if(fresh){
  clearMotivator();session={key,settings,engine:createMotivation(),seen:new WeakSet(),finished:new WeakSet(),records:new Map(),history,side:"left"};
  for(const item of items){const fields=fieldsFor(item);for(const set of item.sets??[])if(hasRecordedMetrics(set,fields))session.seen.add(set);if(item.sets?.length&&item.sets.every(s=>hasRecordedMetrics(s,fields)))session.finished.add(item);}
 }
 session.settings=settings;session.history=history;
 if(!settings.enabled){stopSession();return;}
 if(changed)scheduleIdle();
 if(fresh&&markStarted(owner,workout))emitMotivator(greetingEvent(history,today,workout));
}
export function motivatorSet(item,set,fields,workoutId){
 if(!session||!item||!set||session.seen.has(set)||!hasRecordedMetrics(set,fields))return;
 session.seen.add(set);
 const exerciseDone=item.sets.every(s=>hasRecordedMetrics(s,fields))&&!session.finished.has(item);
 if(exerciseDone)session.finished.add(item);
 const max=session.records.get(item.id)??-Infinity;
 if(isWeightRecord(session.history,item.id,set,workoutId)&&set.kg>max){session.records.set(item.id,set.kg);emitMotivator("record");return;}
 emitMotivator(exerciseDone?"exercise":"set");
}
const options=(items,selected)=>Object.entries(items).map(([v,n])=>'<option value="'+escape(v)+'" '+(String(v)===String(selected)?"selected":"")+'>'+escape(n)+'</option>').join("");
export function mountMotivatorSettings(host,owner,onSave){
 if(!host||!owner)return;
 let state=loadMotivatorSettings(owner),preview=null,token=0;
 host.innerHTML='<div class="character-settings-layout"><section class="panel stack character-preview"><div class="section-head"><div><h2 data-character-name></h2><small>Предпросмотр</small></div></div><div class="character-preview-model" data-character-preview data-tour-id="character-preview"></div><div class="actions"><button type="button" class="button" data-preview="wave">Приветствие</button><button type="button" class="button" data-preview="thumb">Поддержка</button><button type="button" class="button" data-preview="walk">Походка</button><button type="button" class="button" data-preview="victory">Празднование</button><button type="button" class="button" data-preview="clap">Аплодисменты</button><button type="button" class="button" data-preview="nod">Кивок</button><button type="button" class="button" data-preview="water">Вода</button><button type="button" class="button" data-preview="watch">Часы</button><button type="button" class="button" data-face-preview="blink">Моргание</button><button type="button" class="button" data-face-preview="smile">Улыбка</button></div><small>Выберите движение для просмотра. При включённом в системе уменьшении движения персонаж остаётся неподвижным.</small></section><form class="panel stack" data-character-form data-tour-id="character-settings"><label class="rest-check"><input type="checkbox" name="enabled"> Включить персонажа</label><label>Имя персонажа<div class="character-name-row"><input name="name" maxlength="60" placeholder="Подходыч" autocomplete="off"><button type="button" class="button quiet" data-character-reset>Сбросить имя</button></div></label><small>До 30 символов. Имя остаётся при смене героя.</small><h3>Персонаж</h3><div class="character-picks" data-character-heroes></div><label>Размер — <span data-size-value></span><input type="range" name="size" min="50" max="150" step="10"></label><label>Частота появления<select name="frequency">'+options(frequencies,state.frequency)+'</select></label><label>Характер<select name="behavior">'+options(behaviors,state.behavior)+'</select></label><label class="rest-check"><input type="checkbox" name="speech"> Показывать реплики</label><label class="rest-check"><input type="checkbox" name="hideOnInput"> Скрывать при вводе показателей</label><small>Выбор сохраняется в аккаунте и доступен офлайн после синхронизации.</small><button type="submit" class="button primary">Сохранить настройки</button><p role="status" data-character-status></p></form></div>';
 const el=q=>host.querySelector(q),form=el("[data-character-form]"),status=el("[data-character-status]");
 const collect=()=>normalizeSettings({...state,name:form.elements.name.value,enabled:form.elements.enabled.checked,size:Number(form.elements.size.value),frequency:form.elements.frequency.value,behavior:form.elements.behavior.value,speech:form.elements.speech.checked,hideOnInput:form.elements.hideOnInput.checked});
 for(const k of ["enabled","speech","hideOnInput"])form.elements[k].checked=state[k];
 for(const k of ["name","size","frequency","behavior"])form.elements[k].value=state[k];
 const text=()=>{el("[data-character-name]").textContent=state.name;el("[data-size-value]").textContent=state.size+"%";};
 function cards(container,labels,attr,selected,images){
  container.replaceChildren(...labels.map((label,i)=>{
   const b=document.createElement("button");b.type="button";b.className="character-pick";b.dataset[attr]=String(i);b.setAttribute("aria-pressed",String(i===selected));
   const img=document.createElement("img");img.alt="";img.loading="lazy";if(images[i])img.src=images[i];const span=document.createElement("span");span.textContent=label;b.append(img,span);return b;
  }));
 }
 async function refresh(){
  const stamp=++token;text();
  // Selection controls remain independent of preview initialization.
  cards(el("[data-character-heroes]"),heroes,"hero",state.hero,[]);
  preview?.destroy();preview=mountSprite(el("[data-character-preview]"),state);
  const attach=(attr,i,src)=>{if(stamp!==token||!host.isConnected||!src)return;const img=el("[data-"+attr+"='"+i+"'] img");if(img)img.src=src;};
  for(let i=0;i<heroes.length;i++)loadCharacter(i).then(asset=>{
   attach("hero",i,asset.sprites[fixedOutfits[i]]);
  }).catch(()=>{});
 }
 form.addEventListener("input",()=>{state=collect();text();});
 host.addEventListener("click",event=>{
  const b=event.target.closest("button");if(!b)return;
  if(b.dataset.hero!==undefined){state=collect();state.hero=normalizeSettings({...state,hero:Number(b.dataset.hero)}).hero;status.textContent="";refresh();}
  if(b.dataset.characterReset!==undefined){form.elements.name.value="Подходыч";state=collect();text();}
  if(b.dataset.preview)preview?.play(b.dataset.preview);
  if(b.hasAttribute("data-face-preview")&&preview){const current=preview;void current.play("idle").then(()=>{if(preview===current){if(b.dataset.facePreview==="smile")current.smile();else current.blink();}});}
 });
 form.addEventListener("submit",async event=>{
  event.preventDefault();event.stopPropagation();state=collect();
  if(!navigator.onLine){status.textContent="Для сохранения в аккаунте подключись к интернету. Ранее сохранённый выбор доступен офлайн.";return;}
  const btn=form.querySelector("[type=submit]");btn.disabled=true;status.textContent="Сохраняем…";
  try{const saved=onSave?await onSave(state):state;if(!host.isConnected)return;state=saveMotivatorSettings(owner,saved);form.elements.name.value=state.name;text();status.textContent=onSave?"Настройки сохранены в аккаунте.":"Настройки сохранены в браузере.";}
  catch(e){if(host.isConnected)status.textContent=e.message||"Не удалось сохранить настройки.";}
  finally{btn.disabled=false;}
 });
 const cleanup=new MutationObserver(()=>{if(!host.isConnected){token++;preview?.destroy();preview=null;cleanup.disconnect();}});
 cleanup.observe(document.body,{childList:true,subtree:true});
 refresh();
}
export function mountMotivatorFinish(host,owner,{offline=false,event="finish"}={}){
 if(!host||!owner)return;const s=loadMotivatorSettings(owner);if(!s.enabled)return;
 const allowed=["finish","week","medal","level"];const r=createMotivation().next(offline||!allowed.includes(event)?"finish":event,s);if(!r)return;
 if(offline)r.phrase=s.speech?"Тренировка записана офлайн.":"";
 showReaction(r,s,{finishHost:host});
}
if(typeof document!=="undefined"){
 document.addEventListener("lift:rest",e=>emitMotivator(e.detail));
 document.addEventListener("focusin",()=>{if(session&&inputBlocked(session.settings)){if(activeReaction&&overlay?.dataset.phase==="arrival")deferReaction(activeReaction);removeOverlay();}});
 document.addEventListener("focusout",()=>setTimeout(flushPending,50));
 document.addEventListener("visibilitychange",()=>{if(document.hidden){pending=null;removeOverlay();}});
 window.addEventListener("resize",()=>{
  // iOS may resize the visual viewport as its browser chrome changes. Do not
  // silently discard a workout reaction that has not reached its visible phase.
  if(!overlay&&!pending)return;
  if(session&&activeReaction&&overlay?.dataset.phase==="arrival")deferReaction(activeReaction);
  if(overlay)removeOverlay();
  clearTimeout(resizeTimer);
  if(session&&pending)resizeTimer=setTimeout(()=>{resizeTimer=null;flushPending();},180);
 });
}
