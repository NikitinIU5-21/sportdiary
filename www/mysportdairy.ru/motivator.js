import {normalizeSettings,createMotivation,cooldowns,isWeightRecord} from './motivator-engine.js?v=1';
import {mountMascot} from './motivator-mascot.js?v=1';
import {hasRecordedMetrics} from './set-completion.js?v=1';
const prefix="lift-diary.motivator.beta.v1.";
let session=null,dock=null,avatar=null,idle=null,quietTimer=null,collapsed=false;
const memory=new Map();
export function loadMotivatorSettings(owner){if(!owner)return normalizeSettings();try{return normalizeSettings(JSON.parse(localStorage.getItem(prefix+owner)||"null")??memory.get(owner));}catch{return normalizeSettings(memory.get(owner));}}
export function saveMotivatorSettings(owner,value){const s=normalizeSettings(value);if(!owner)return s;memory.set(owner,s);try{localStorage.setItem(prefix+owner,JSON.stringify(s));}catch{}return s;}
function detach(){clearInterval(idle);clearTimeout(quietTimer);idle=null;avatar?.destroy();avatar=null;dock?.remove();dock=null;document.querySelector("#app")?.classList.remove("motivator-active","motivator-medium","motivator-collapsed");document.body.classList.remove("motivator-visible");}
export function clearMotivator(){detach();session=null;collapsed=false;}
function layout(){if(!dock||!session)return;dock.dataset.side=session.settings.side;dock.dataset.size=session.settings.size;dock.classList.toggle("mot-collapsed",collapsed);const app=document.querySelector("#app");app?.classList.toggle("motivator-active",true);app?.classList.toggle("motivator-medium",session.settings.size==="medium");app?.classList.toggle("motivator-collapsed",collapsed);document.body.classList.add("motivator-visible");const button=dock.querySelector("button");button.setAttribute("aria-expanded",String(!collapsed));button.textContent=collapsed?"Показать мотиватор":"Свернуть";}
function makeDock(){dock=document.createElement("aside");dock.className="motivator-dock";dock.setAttribute("aria-label","Мой мотиватор — Beta");dock.innerHTML='<div class="mot-panel"><div class="mot-visual"></div><div class="mot-copy"><small>Мой мотиватор · Beta</small><p role="status" aria-live="polite"></p></div><button type="button" class="mot-toggle"></button></div>';document.body.append(dock);avatar=mountMascot(dock.querySelector(".mot-visual"));dock.querySelector("button").addEventListener("click",()=>{collapsed=!collapsed;layout();if(!collapsed)avatar?.play("wave");});layout();}
export function emitMotivator(event,options={}){if(!session||!dock||collapsed||document.hidden||document.querySelector("dialog[open]")||getComputedStyle(dock).visibility==="hidden")return null;const reaction=session.engine.next(event,session.settings,options);if(!reaction)return null;avatar?.play(reaction.action);const p=dock.querySelector("[role=status]");p.textContent=reaction.phrase;clearTimeout(quietTimer);quietTimer=setTimeout(()=>{if(dock)p.textContent="";},9000);return reaction;}
export function mountMotivator({owner,workout,items=[],history=[],fieldsFor=()=>["kg","reps"]}={}){
 if(!owner||!workout){clearMotivator();return;}
 const settings=loadMotivatorSettings(owner);
 const key=JSON.stringify([owner,workout]);
 const fresh=session?.key!==key;
 if(fresh){clearMotivator();session={key,settings,engine:createMotivation(),seen:new WeakSet(),finished:new WeakSet(),records:new Map(),history};for(const item of items){const fields=fieldsFor(item);for(const set of item.sets??[])if(hasRecordedMetrics(set,fields))session.seen.add(set);if(item.sets?.length&&item.sets.every(s=>hasRecordedMetrics(s,fields)))session.finished.add(item);}}
 session.settings=settings;session.history=history;
 if(!settings.enabled){detach();return;}
 if(!dock){makeDock();if(fresh)emitMotivator("start");else avatar?.play("breathe");}
 layout();clearInterval(idle);idle=setInterval(()=>emitMotivator("idle"),cooldowns[settings.frequency]);
}
export function motivatorSet(item,set,fields,workoutId){
 if(!session||!item||!set||session.seen.has(set)||!hasRecordedMetrics(set,fields))return;
 session.seen.add(set);
 const max=session.records.get(item.id)??-Infinity;
 if(isWeightRecord(session.history,item.id,set,workoutId)&&set.kg>max){session.records.set(item.id,set.kg);emitMotivator("record");return;}
 if(item.sets.every(s=>hasRecordedMetrics(s,fields))&&!session.finished.has(item)){session.finished.add(item);emitMotivator("exercise");return;}
 emitMotivator("set");
}
export function mountMotivatorSettings(host,owner){
 if(!host||!owner)return;
 const s=loadMotivatorSettings(owner);
 host.innerHTML='<h2>Мой мотиватор <small>Beta</small></h2><p class="muted">Анимированный помощник во время тренировки. Настройки сохраняются в этом браузере для твоего аккаунта.</p><label class="rest-check"><input type="checkbox" name="mot-enabled"> Показывать во время тренировки</label><label>Угол экрана<select name="mot-side"><option value="right">Правый</option><option value="left">Левый</option></select></label><label>Размер<select name="mot-size"><option value="small">Маленький</option><option value="medium">Средний</option></select></label><label>Частота<select name="mot-frequency"><option value="rare">Редко</option><option value="normal">Обычно</option><option value="often">Чаще</option></select></label><small>Без звука. Учитывает системную настройку уменьшения движения.</small><p role="status"></p>';
 const enabled=host.querySelector("[name=mot-enabled]"),side=host.querySelector("[name=mot-side]"),size=host.querySelector("[name=mot-size]"),freq=host.querySelector("[name=mot-frequency]");
 enabled.checked=s.enabled;side.value=s.side;size.value=s.size;freq.value=s.frequency;
 host.addEventListener("change",()=>{saveMotivatorSettings(owner,{enabled:enabled.checked,side:side.value,size:size.value,frequency:freq.value});host.querySelector("[role=status]").textContent="Настройки сохранены в браузере.";});
}
export function mountMotivatorFinish(host,owner){if(!host||!owner||!loadMotivatorSettings(owner).enabled)return;const node=document.createElement("section");node.className="mot-finish";node.innerHTML='<div class="mot-visual"></div><p role="status"></p>';host.prepend(node);const a=mountMascot(node.querySelector(".mot-visual")),r=createMotivation().next("finish",loadMotivatorSettings(owner));a.play(r.action);node.querySelector("p").textContent=r.phrase;}
if(typeof document!=="undefined")document.addEventListener("lift:rest",e=>emitMotivator(e.detail));
