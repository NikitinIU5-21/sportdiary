import {bottomSections,defaultBottomLayout,cleanBottomLayout,bottomSlots} from "./navigation-ui.js?v=3";
export const navigationPresets=Object.freeze({standard:{name:"Стандартная",items:["overview","plan","progress"]},training:{name:"Тренировки",items:["plan","history","gym"]},body:{name:"Форма",items:["body","progress","history"]}});
export function reorderBottom(items,from,to){
 const valid=cleanBottomLayout(items);if(!valid||!valid.includes(from)||!valid.includes(to)||from===to)return valid;
 const index=valid.indexOf(to);valid.splice(valid.indexOf(from),1);valid.splice(index,0,from);return valid;
}
export function mountBottomBuilder(host,{items,icon,onSave,onCancel}){
 if(!host)return;
 const initial=cleanBottomLayout(items)??[...defaultBottomLayout];let current=[...initial],busy=false,drag=null;
 host.innerHTML='<section class="panel stack"><h2>Предпросмотр</h2><p class="muted">Выбери от одного до трёх разделов. «Записать» и «Ещё» остаются доступными всегда.</p><div class="nav-builder-preview" data-nb-preview></div></section><section class="panel stack"><h2>Мои разделы</h2><p class="muted">Перемещай за ручку или кнопками со стрелками.</p><div class="stack" data-nb-list></div><h3>Добавить раздел</h3><div class="nav-builder-catalog" data-nb-catalog></div><h3>Готовые панели</h3><div class="actions" data-nb-presets>'+Object.entries(navigationPresets).map(([id,p])=>'<button type="button" class="button" data-nb="preset" data-id="'+id+'">'+p.name+'</button>').join("")+'</div></section><section class="panel stack"><div class="actions"><button type="button" class="button primary" data-nb="save">Сохранить панель</button><button type="button" class="button" data-nb="reset">По умолчанию</button><button type="button" class="button" data-nb="cancel">Отмена</button></div><p role="status" data-nb-status></p></section>';
 const preview=host.querySelector("[data-nb-preview]"),list=host.querySelector("[data-nb-list]"),catalog=host.querySelector("[data-nb-catalog]"),status=host.querySelector("[data-nb-status]");
 const btn=(act,id,label,caption,disabled=false)=>'<button type="button" class="button" data-nb="'+act+'" data-id="'+id+'" aria-label="'+label+'" '+(disabled?"disabled":"")+'>'+caption+'</button>';
 function refresh(){
  preview.dataset.navSize=String(current.length+2);
  preview.innerHTML=bottomSlots(current).map(id=>{const [label,symbol]=id==="start"?["Записать","plus"]:id==="more"?["Ещё","menu"]:bottomSections[id];return '<div class="nav-builder-tile'+(id==="start"?" nav-builder-fixed":"")+'">'+icon(symbol)+'<span>'+label+'</span></div>';}).join("");
  list.innerHTML=current.map((id,i)=>'<div class="nav-builder-row" data-nb-row="'+id+'">'+btn("drag",id,"Переместить "+bottomSections[id][2],"⠿")+'<span>'+icon(bottomSections[id][1])+'<strong>'+bottomSections[id][2]+'</strong></span>'+btn("up",id,"Выше: "+bottomSections[id][2],"↑",i===0)+btn("down",id,"Ниже: "+bottomSections[id][2],"↓",i===current.length-1)+btn("remove",id,"Убрать: "+bottomSections[id][2],"×",current.length===1)+'</div>').join("");
  catalog.innerHTML=Object.entries(bottomSections).map(([id,[label,symbol,full]])=>'<button class="button" type="button" data-nb="add" data-id="'+id+'" aria-label="Добавить: '+full+'" '+(current.length===3||current.includes(id)?"disabled":"")+'>'+icon(symbol)+'<span>'+full+'</span><small>'+(current.includes(id)?"Добавлено":current.length===3?"Нет места":"Добавить")+'</small></button>').join("");
  status.textContent=JSON.stringify(initial)===JSON.stringify(current)?"": "Есть несохранённые изменения.";
 }
 function change(next){const valid=cleanBottomLayout(next);if(!busy&&valid){current=valid;refresh();}}
 host.addEventListener("click",async e=>{
  const b=e.target.closest("[data-nb]");if(!b||busy)return;
  const {nb:act,id}=b.dataset,i=current.indexOf(id);
  if(act==="add"&&i<0)change([...current,id]);
  if(act==="remove"&&i>=0)change(current.filter(x=>x!==id));
  if(act==="up"&&i>0)change(reorderBottom(current,id,current[i-1]));
  if(act==="down"&&i>=0&&i<current.length-1)change(reorderBottom(current,id,current[i+1]));
  if(act==="reset")change(defaultBottomLayout);
  if(act==="preset"&&Object.hasOwn(navigationPresets,id))change(navigationPresets[id].items);
  if(act==="cancel")onCancel();
  if(act==="save"){
   busy=true;host.inert=true;status.textContent="Сохранение…";
   try{await onSave([...current]);}catch(error){status.textContent=error.message||"Не удалось сохранить панель.";}
   finally{busy=false;host.inert=false;}
  }
 });
 const targetAt=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-nb-row]");
 function clear(){list.querySelectorAll(".nav-builder-target").forEach(n=>n.classList.remove("nav-builder-target"));drag=null;}
 host.addEventListener("pointerdown",e=>{const h=e.target.closest('[data-nb="drag"]');if(!h||busy||e.button!==0)return;drag={id:h.dataset.id,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};h.setPointerCapture(e.pointerId);e.preventDefault();});
 host.addEventListener("pointermove",e=>{if(!drag||drag.pointer!==e.pointerId)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;const target=targetAt(e);list.querySelectorAll("[data-nb-row]").forEach(n=>n.classList.toggle("nav-builder-target",drag.moved&&n===target&&n.dataset.nbRow!==drag.id));});
 host.addEventListener("pointerup",e=>{if(!drag||drag.pointer!==e.pointerId)return;const {id,moved}=drag,to=targetAt(e)?.dataset.nbRow;clear();if(moved&&current.includes(to))change(reorderBottom(current,id,to));});
 host.addEventListener("pointercancel",clear);host.addEventListener("lostpointercapture",clear);refresh();
}
