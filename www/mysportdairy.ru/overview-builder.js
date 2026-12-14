export const widgetNames=Object.freeze({week:"Итоги недели",next:"Ближайшая тренировка",last:"Последняя тренировка",calendar:"Календарь",body:"Моё тело",quick:"Быстрые действия",achievements:"Мои достижения"});
export const defaultLayout=Object.freeze(Object.keys(widgetNames));
export function cleanLayout(value){
 return Array.isArray(value)&&value.length<=defaultLayout.length&&new Set(value).size===value.length&&value.every(id=>typeof id==="string"&&Object.hasOwn(widgetNames,id))?[...value]:null;
}
export function moveWidget(items,from,to){
 const valid=cleanLayout(items);
 if(!valid||!valid.includes(from)||!valid.includes(to)||from===to)return valid??[...defaultLayout];
 const index=valid.indexOf(to);valid.splice(valid.indexOf(from),1);valid.splice(index,0,from);return valid;
}
const pendingKey=owner=>"lift.overview.pending.v1."+encodeURIComponent(owner);
export function readOverviewPending(owner,storage){
 try{const p=JSON.parse(storage.getItem(pendingKey(owner))||"null");const base=cleanLayout(p?.base),items=cleanLayout(p?.items);return base&&items?{base,items}:null;}catch{return null;}
}
export function saveOverviewPending(owner,value,storage){
 if(!cleanLayout(value?.base)||!cleanLayout(value?.items))throw Error("Некорректная конфигурация обзора.");
 storage.setItem(pendingKey(owner),JSON.stringify(value));
}
export function clearOverviewPending(owner,storage){try{storage.removeItem(pendingKey(owner));}catch{}}
const control=(action,caption,label=caption)=>'<button type="button" class="button" data-ov="'+action+'" aria-label="'+label+'">'+caption+'</button>';
export function overviewMarkup({items,editing,editable,widgets}){
 const selected=cleanLayout(items)??[...defaultLayout];
 const order=editing?[...selected,...defaultLayout.filter(id=>!selected.includes(id))]:selected;
 const toolbar=editable?'<div class="section-head overview-builder-toolbar"><h2>Мой обзор</h2>'+(!editing?control("edit","Настроить обзор"):control("save","Готово","Сохранить обзор"))+'</div>':"";
 const tools=editing?'<p class="muted">Удерживай ручку блока и перемести его. Можно также использовать стрелки.</p><div class="actions">'+control("reset","По умолчанию")+control("cancel","Отмена")+'</div><p role="status" data-ov-status></p>':"";
 const grid=order.map(id=>'<div class="overview-widget" data-widget="'+id+'" '+(!selected.includes(id)?"hidden":"")+'>'+(editing?'<div class="overview-widget-controls"><button type="button" class="button overview-drag" data-ov="drag" aria-label="Переместить '+widgetNames[id]+'">⠿</button><strong>'+widgetNames[id]+'</strong>'+control("up","↑","Выше: "+widgetNames[id])+control("down","↓","Ниже: "+widgetNames[id])+control("remove","×","Убрать: "+widgetNames[id])+'</div>':"")+'<div class="overview-widget-content" '+(editing?"inert":"")+'>'+widgets[id]()+'</div></div>').join("");
 return '<section class="stack overview-builder" data-overview-builder '+(editing?'data-editing="true"':'')+'>'+toolbar+tools+'<div class="overview-widget-grid" data-ov-grid>'+grid+'</div><p class="muted" data-ov-empty '+(selected.length?"hidden":"")+'>Пока нет виджетов. Добавь нужные через настройку обзора.</p>'+(editing?'<section class="panel stack"><h3>Добавить виджет</h3><div class="actions" data-ov-catalog></div></section>':"")+'</section>';
}
export function mountOverviewEditor(host,{items,editing,onEdit,onChange,onSave,onCancel}){
 if(!host)return;
 if(!editing){host.querySelector('[data-ov="edit"]')?.addEventListener("click",onEdit);return;}
 let current=cleanLayout(items)??[...defaultLayout],drag=null,busy=false;
 const grid=host.querySelector("[data-ov-grid]"),catalog=host.querySelector("[data-ov-catalog]"),status=host.querySelector("[data-ov-status]");
 const nodes=new Map([...grid.children].map(node=>[node.dataset.widget,node]));
 function refresh(){
  for(const id of current){const node=nodes.get(id);node.hidden=false;grid.append(node);}
  for(const [id,node] of nodes)if(!current.includes(id))node.hidden=true;
  current.forEach((id,i)=>{const node=nodes.get(id);node.querySelector('[data-ov="up"]').disabled=i===0;node.querySelector('[data-ov="down"]').disabled=i===current.length-1;});
  host.querySelector("[data-ov-empty]").hidden=current.length>0;
  catalog.replaceChildren();
  for(const id of defaultLayout.filter(id=>!current.includes(id))){
   const b=document.createElement("button");b.type="button";b.className="button";b.dataset.ov="add";b.dataset.id=id;b.textContent="+ "+widgetNames[id];catalog.append(b);
  }
  if(!catalog.children.length)catalog.textContent="Все виджеты добавлены.";
 }
 function change(next){if(busy)return;current=next;onChange([...current]);refresh();status.textContent="Есть несохранённые изменения.";}
 host.addEventListener("click",async e=>{
  const b=e.target.closest("[data-ov]");if(!b||busy)return;
  const action=b.dataset.ov,id=b.closest("[data-widget]")?.dataset.widget,i=current.indexOf(id);
  if(action==="add"&&!current.includes(b.dataset.id))change([...current,b.dataset.id]);
  if(action==="remove")change(current.filter(x=>x!==id));
  if(action==="up"&&i>0)change(moveWidget(current,id,current[i-1]));
  if(action==="down"&&i>=0&&i<current.length-1)change(moveWidget(current,id,current[i+1]));
  if(action==="reset")change([...defaultLayout]);
  if(action==="cancel")onCancel();
  if(action==="save"){
   busy=true;host.inert=true;status.textContent="Сохранение…";
   try{await onSave([...current]);}catch(error){status.textContent=error.message||"Не удалось сохранить обзор.";}
   finally{busy=false;host.inert=false;}
  }
 });
 const targetAt=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-widget]");
 function clearDrag(){for(const node of nodes.values())node.classList.remove("overview-drop-target");drag=null;}
 host.addEventListener("pointerdown",e=>{
  const handle=e.target.closest('[data-ov="drag"]');if(!handle||busy||e.button!==0)return;
  drag={id:handle.closest("[data-widget]").dataset.widget,pointer:e.pointerId};
  handle.setPointerCapture(e.pointerId);e.preventDefault();
 });
 host.addEventListener("pointermove",e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  const target=targetAt(e);
  for(const node of nodes.values())node.classList.toggle("overview-drop-target",node===target&&node.dataset.widget!==drag.id);
 });
 host.addEventListener("pointerup",e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  const id=drag.id,target=targetAt(e)?.dataset.widget;clearDrag();
  if(current.includes(target)&&target!==id)change(moveWidget(current,id,target));
 });
 host.addEventListener("pointercancel",clearDrag);
 host.addEventListener("lostpointercapture",clearDrag);
 refresh();
}
