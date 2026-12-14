export const widgetNames=Object.freeze({week:"Итоги недели",next:"Ближайшая тренировка",last:"Последняя тренировка",calendar:"Календарь",body:"Моё тело",quick:"Быстрые действия",achievements:"Мои достижения",count:"Тренировки",sets:"Подходы",volume:"Тоннаж",time:"Время тренировок",exercise:"График упражнения",measurement:"График замера"});
export const catalogCategories=Object.freeze({all:"Все",training:"Тренировки",analytics:"Аналитика",body:"Моё тело",motivation:"Достижения",tools:"Быстрый доступ"});
const catalogInfo=Object.freeze({
 week:["training","Итоги и активность недели","3 / 4","bars","цель план активность"],
 next:["training","Ближайшее запланированное занятие","Следующее занятие","calendar","план расписание"],
 last:["training","Результат последней тренировки","Последняя запись","calendar","история результат"],
 calendar:["training","Посещения и планы по датам","Пн Вт Ср Чт Пт","calendar","расписание посещения"],
 count:["analytics","Число завершённых тренировок","12","metric","количество регулярность"],
 sets:["analytics","Количество записанных подходов","48","metric","объём количество"],
 volume:["analytics","Сумма веса × повторения","8,4 т","bars","нагрузка объем вес"],
 time:["analytics","Записанная длительность занятий","145 мин","metric","время продолжительность"],
 exercise:["analytics","Динамика выбранного упражнения","90 кг","line","жим присед вес прогресс график"],
 body:["body","Сводка включённых параметров тела","82,4 кг","metric","вес замеры"],
 measurement:["body","График выбранного замера","84 см","line","вес талия обхват жир мышцы динамика"],
 achievements:["motivation","Прогресс по достижениям","5 / 8","bars","рекорды мотивация награды"],
 quick:["tools","Переход к генератору и шаблонам","Шаблоны","shortcut","генератор программы действия"]
});
const normalizeSearch=s=>String(s??"").toLocaleLowerCase("ru").replace(/ё/g,"е").trim();
export function catalogEntries(items,category="all",query=""){
 const words=normalizeSearch(query).split(/\s+/).filter(Boolean);
 return Object.entries(catalogInfo).flatMap(([type,[group,description,sample,visual,keywords]])=>{
  if(category!=="all"&&category!==group)return [];
  const text=normalizeSearch([widgetNames[type],description,keywords,catalogCategories[group]].join(" "));
  if(!words.every(word=>text.includes(word)))return [];
  const count=items.filter(row=>row.type===type).length;
  return [{type,group,name:widgetNames[type],description,sample,visual,count,available:items.length<24&&(!count||repeatable.has(type)),sizes:widgetSizes(type)}];
 });
}
const sampleMarkup=entry=>{
 const graph=entry.visual==="line"?'<svg viewBox="0 0 120 30" aria-hidden="true"><polyline points="0,26 20,20 40,22 60,12 80,15 100,6 120,2" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>':entry.visual==="bars"?'<span class="ov-sample-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>':entry.visual==="calendar"?'<span class="ov-sample-days" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>':"";
 return '<div class="ov-catalog-sample" aria-hidden="true"><small>Пример</small><strong>'+entry.sample+'</strong>'+graph+'</div>';
};
const original=["week","next","last","calendar","body","quick","achievements"];
const compact=new Set(["count","sets","volume","time"]);
const repeatable=new Set(["exercise","measurement"]);
export const periods=Object.freeze({week:"Текущая неделя","7":"Последние 7 дней","30":"Последние 30 дней","90":"Последние 90 дней","365":"Последние 365 дней"});
export const exerciseMetrics=Object.freeze({weight:"Максимальный вес, кг",volume:"Тоннаж, кг",reps:"Повторения",seconds:"Время, с",meters:"Дистанция, м",difficulty:"Сложность"});
export const measurementFields=Object.freeze({weight:"Вес, кг",neck:"Шея, см",shoulderWidth:"Ширина плеч, см",shoulders:"Плечевой пояс, см",chest:"Грудь, см",waist:"Талия, см",abdomen:"Живот, см",hips:"Ягодицы, см",bicepsL:"Левый бицепс, см",bicepsR:"Правый бицепс, см",forearmL:"Левое предплечье, см",forearmR:"Правое предплечье, см",thighL:"Левое бедро, см",thighR:"Правое бедро, см",calfL:"Левая голень, см",calfR:"Правая голень, см",fat:"Жир, %",muscle:"Мышечная масса, кг"});
export const widgetSizes=type=>compact.has(type)?["compact","wide"]:repeatable.has(type)?["wide","expanded"]:["wide"];
export const makeWidget=(type,id=type)=>({id,type,size:widgetSizes(type)[0],settings:compact.has(type)?{period:"week"}:type==="exercise"?{period:"30",exerciseId:"",metric:"weight"}:type==="measurement"?{period:"30",field:"weight"}:{}});
export function addWidget(items,type){
 if(items.length>=24||!Object.hasOwn(widgetNames,type))return items;
 if(!repeatable.has(type))return items.some(x=>x.type===type)?items:[...items,makeWidget(type)];
 for(let i=1;i<=24;i++){const id=type+"-"+i;if(!items.some(x=>x.id===id))return [...items,makeWidget(type,id)];}return items;
}
function cleanSettings(type,s){
 if(!s||typeof s!=="object"||Array.isArray(s))return null;
 const defaults=makeWidget(type).settings;
 if(Object.keys(s).some(k=>!Object.hasOwn(defaults,k)))return null;
 const v={...defaults,...s};
 if(Object.hasOwn(v,"period")&&(typeof v.period!=="string"||!Object.hasOwn(periods,v.period)))return null;
 if(type==="exercise"&&(typeof v.exerciseId!=="string"||!/^([a-z0-9-]{1,100})?$/.test(v.exerciseId)||typeof v.metric!=="string"||!Object.hasOwn(exerciseMetrics,v.metric)))return null;
 if(type==="measurement"&&(typeof v.field!=="string"||!Object.hasOwn(measurementFields,v.field)))return null;
 return v;
}
export const defaultLayout=Object.freeze(original.map(type=>Object.freeze(makeWidget(type))));
export const presets=Object.freeze({
 universal:{name:"Универсальный",types:original},
 strength:{name:"Силовой атлет",types:["count","volume","sets","week","achievements","next","last"]},
 body:{name:"Трансформация тела",types:["body","count","week","next"]},
 regular:{name:"Регулярность",types:["count","time","week","calendar","next"]},
 minimal:{name:"Минималистичный",types:["next","count","last"]}
});
export function presetLayout(key){return (presets[key]?.types??original).map(type=>makeWidget(type));}
export function cleanLayout(value){
 if(!Array.isArray(value)||value.length>24)return null;
 const seen=new Set(),out=[];
 for(const raw of value){
  const row=typeof raw==="string"&&original.includes(raw)?makeWidget(raw):raw;
  if(!row||typeof row!=="object"||Array.isArray(row)||typeof row.type!=="string"||!Object.hasOwn(widgetNames,row.type)||typeof row.id!=="string"||(!repeatable.has(row.type)?row.id!==row.type:!new RegExp("^"+row.type+"-(?:[1-9]|1[0-9]|2[0-4])$").test(row.id))||seen.has(row.id)||!widgetSizes(row.type).includes(row.size))return null;
  const settings=cleanSettings(row.type,row.settings);if(!settings)return null;
  seen.add(row.id);out.push({id:row.id,type:row.type,size:row.size,settings});
 }
 return out;
}
export function moveWidget(items,from,to){
 const valid=cleanLayout(items),a=valid?.findIndex(x=>x.id===from)??-1,b=valid?.findIndex(x=>x.id===to)??-1;
 if(!valid||a<0||b<0||a===b)return valid??presetLayout("universal");
 const [row]=valid.splice(a,1);valid.splice(b,0,row);return valid;
}
const pendingKey=owner=>"lift.overview.pending.v1."+encodeURIComponent(owner);
export function readOverviewPending(owner,storage){
 try{const p=JSON.parse(storage.getItem(pendingKey(owner))||"null");const base=cleanLayout(p?.base),items=cleanLayout(p?.items);return base&&items?{base,items}:null;}catch{return null;}
}
export function saveOverviewPending(owner,value,storage){
 const base=cleanLayout(value?.base),items=cleanLayout(value?.items);
 if(!base||!items)throw Error("Некорректная конфигурация обзора.");
 storage.setItem(pendingKey(owner),JSON.stringify({base,items}));
}
export function clearOverviewPending(owner,storage){try{storage.removeItem(pendingKey(owner));}catch{}}
const control=(action,caption,label=caption)=>'<button type="button" class="button" data-ov="'+action+'" aria-label="'+label+'">'+caption+'</button>';
export function metricMarkup(label,value,note){
 return '<section class="panel stack overview-metric"><small>'+label+'</small><strong>'+value+'</strong><small>'+note+'</small><a class="button" href="#progress">Прогресс</a></section>';
}
export function overviewMarkup({items,editing,editable,widgets}){
 const selected=cleanLayout(items)??presetLayout("universal");
 const toolbar=editable?'<div class="section-head overview-builder-toolbar"><h2>Мой обзор</h2>'+(!editing?control("edit","Настроить обзор"):control("save","Готово","Сохранить обзор"))+'</div>':"";
 const tools=editing?'<p class="muted">Перетащи карточку за ручку или выбери её для настройки.</p><div class="actions">'+control("reset","По умолчанию")+control("cancel","Отмена")+'</div><p role="status" data-ov-status></p>':"";
 const renderWidget=row=>'<div class="overview-widget" data-widget="'+row.id+'" data-size="'+row.size+'">'+(editing?'<div class="overview-widget-controls"><button type="button" class="button overview-drag" data-ov="drag" aria-label="Переместить '+widgetNames[row.type]+'">⠿</button><button type="button" class="button overview-select" data-ov="select" aria-pressed="false" aria-label="Настроить '+widgetNames[row.type]+'">'+widgetNames[row.type]+'</button></div>':"")+'<div class="overview-widget-content" '+(editing?"inert":"")+'>'+widgets[row.type](row)+'</div></div>';
 const grid=selected.map(renderWidget).join("");
 // Inactive cards are not rendered or mounted. Adding a card creates it on demand.
 const panel=editing?'<div class="panel stack overview-context" data-ov-context hidden><h3 data-ov-context-title></h3><div class="actions" data-ov-context-actions></div><div class="stack" data-ov-settings></div></div><section class="panel stack overview-catalog-panel"><div class="section-head"><h3>Каталог виджетов</h3><small data-ov-count></small></div><label class="ov-catalog-search">Поиск виджетов<input type="search" data-ov-search placeholder="Например, вес или тоннаж" autocomplete="off"></label><div class="ov-catalog-categories" data-ov-categories></div><small class="muted">Условные примеры карточек, не твои данные.</small><div class="ov-catalog-grid" data-ov-catalog></div><h3>Готовые обзоры</h3><div class="actions" data-ov-presets>'+Object.entries(presets).map(([id,p])=>'<button type="button" class="button" data-ov="preset" data-id="'+id+'">'+p.name+'</button>').join("")+'</div></section>':"";
 return '<section class="stack overview-builder" data-overview-builder '+(editing?'data-editing="true"':'')+'>'+toolbar+tools+'<div class="overview-widget-grid" data-ov-grid>'+grid+'</div><p class="muted" data-ov-empty '+(selected.length?"hidden":"")+'>Пока нет виджетов. Добавь нужные через настройку обзора.</p>'+panel+'</section>';
}
export function mountOverviewEditor(host,{items,editing,onEdit,onChange,onSave,onCancel,onAdd,selectedId=null,exerciseOptions=[],catalogState={},onCatalogState=()=>{}}){
 if(!host)return;
 if(!editing){host.querySelector('[data-ov="edit"]')?.addEventListener("click",onEdit);return;}
 let current=cleanLayout(items)??presetLayout("universal"),drag=null,busy=false,active=selectedId;
 const grid=host.querySelector("[data-ov-grid]"),catalog=host.querySelector("[data-ov-catalog]"),status=host.querySelector("[data-ov-status]"),context=host.querySelector("[data-ov-context]");
 const nodes=new Map([...grid.children].map(node=>[node.dataset.widget,node]));
 let category=Object.hasOwn(catalogCategories,catalogState.category)?catalogState.category:"all",query=String(catalogState.query??"").slice(0,100);
 const search=host.querySelector("[data-ov-search]"),categories=host.querySelector("[data-ov-categories]");
 search.value=query;
 function renderCatalog(){
  host.querySelector("[data-ov-count]").textContent=current.length+" / 24";
  categories.replaceChildren();
  for(const [key,name] of Object.entries(catalogCategories)){
   const b=document.createElement("button");b.type="button";b.className="button";b.dataset.ov="category";b.dataset.id=key;b.setAttribute("aria-pressed",String(key===category));b.textContent=name;categories.append(b);
  }
  catalog.replaceChildren();
  const entries=catalogEntries(current,category,query);
  for(const entry of entries){
   const card=document.createElement("article");card.className="ov-catalog-card";
   card.innerHTML=sampleMarkup(entry)+'<strong>'+entry.name+'</strong><small>'+entry.description+'</small><small class="muted">'+(entry.sizes.length>1?"2 размера":"Широкий блок")+(entry.count?" · Добавлено: "+entry.count:"")+'</small>';
   const b=document.createElement("button");b.type="button";b.className="button";b.dataset.ov="add";b.dataset.id=entry.type;b.disabled=!entry.available;
   b.textContent=entry.available?"+ "+entry.name:current.length>=24?"Лимит достигнут":"Уже добавлено";
   card.append(b);catalog.append(card);
  }
  if(!entries.length){const p=document.createElement("p");p.className="muted";p.textContent="Ничего не найдено. Попробуй другой запрос или категорию.";catalog.append(p);}
 }
 function updateCatalog(){onCatalogState({category,query});renderCatalog();}
 search.addEventListener("input",()=>{query=search.value.slice(0,100);updateCatalog();});
 function refresh(){
  for(const row of current){const node=nodes.get(row.id);if(!node)continue;node.hidden=false;node.dataset.size=row.size;grid.append(node);node.classList.toggle("overview-selected",active===row.id);node.querySelector('[data-ov="select"]').setAttribute("aria-pressed",String(active===row.id));}
  for(const [id,node] of nodes)if(!current.some(x=>x.id===id))node.hidden=true;
  const row=current.find(x=>x.id===active),i=current.indexOf(row);
  context.hidden=!row;
  if(row){
   context.querySelector("[data-ov-context-title]").textContent=widgetNames[row.type];
   const actions=context.querySelector("[data-ov-context-actions]");
   actions.innerHTML=control("up","↑","Выше: "+widgetNames[row.type])+control("down","↓","Ниже: "+widgetNames[row.type])+(widgetSizes(row.type).length>1?control("size",({compact:"На всю ширину",wide:repeatable.has(row.type)?"Расширенный":"Компактный",expanded:"Обычный"})[row.size],"Изменить размер"):"")+control("remove","Убрать","Убрать: "+widgetNames[row.type]);
   actions.querySelector('[data-ov="up"]').disabled=i===0;actions.querySelector('[data-ov="down"]').disabled=i===current.length-1;
   const settingsHost=context.querySelector("[data-ov-settings]");settingsHost.replaceChildren();
   const field=(key,label,options)=>{
    const wrapper=document.createElement("label"),select=document.createElement("select");wrapper.textContent=label;select.dataset.ovSetting=key;
    for(const [value,name] of options){const option=document.createElement("option");option.value=value;option.textContent=name;select.append(option);}
    select.value=row.settings[key];wrapper.append(select);settingsHost.append(wrapper);
   };
   if(Object.hasOwn(row.settings,"period"))field("period","Период",Object.entries(periods));
   if(row.type==="exercise"){
    const opts=[["","Выбрать упражнение"],...exerciseOptions];
    if(row.settings.exerciseId&&!opts.some(x=>x[0]===row.settings.exerciseId))opts.push([row.settings.exerciseId,"Упражнение недоступно"]);
    field("exerciseId","Упражнение",opts);field("metric","Показатель",Object.entries(exerciseMetrics));
   }
   if(row.type==="measurement")field("field","Замер",Object.entries(measurementFields));
  }
  host.querySelector("[data-ov-empty]").hidden=current.length>0;
  renderCatalog();
 }
 function change(next,redraw=false){
  if(busy)return;current=next;onChange(cleanLayout(current));
  if(redraw||current.some(row=>!nodes.has(row.id))){onAdd?.(active);return;}
  refresh();status.textContent="Есть несохранённые изменения.";
 }
 host.addEventListener("click",async e=>{
  const b=e.target.closest("[data-ov]");if(!b||busy)return;
  const action=b.dataset.ov,id=b.closest("[data-widget]")?.dataset.widget??active,i=current.findIndex(x=>x.id===id);
  if(action==="category"&&Object.hasOwn(catalogCategories,b.dataset.id)){category=b.dataset.id;updateCatalog();categories.querySelector('[data-id="'+category+'"]')?.focus();return;}
  if(action==="select"||action==="drag"){active=active===id?null:id;refresh();return;}
  if(action==="add"){const next=addWidget(current,b.dataset.id);if(next!==current){active=next.at(-1).id;change(next,true);}}
  if(action==="preset"&&Object.hasOwn(presets,b.dataset.id)){active=null;change(presetLayout(b.dataset.id),true);}
  if(action==="remove"){active=null;change(current.filter(x=>x.id!==id));}
  if(action==="size"&&i>=0&&widgetSizes(current[i].type).length>1)change(current.map(x=>x.id===id?{...x,size:widgetSizes(x.type)[(widgetSizes(x.type).indexOf(x.size)+1)%widgetSizes(x.type).length]}:x));
  if(action==="up"&&i>0)change(moveWidget(current,id,current[i-1].id));
  if(action==="down"&&i>=0&&i<current.length-1)change(moveWidget(current,id,current[i+1].id));
  if(action==="reset"){active=null;change(presetLayout("universal"),true);}
  if(action==="cancel")onCancel();
  if(action==="save"){
   busy=true;host.inert=true;status.textContent="Сохранение…";
   try{await onSave(cleanLayout(current));}catch(error){status.textContent=error.message||"Не удалось сохранить обзор.";}
   finally{busy=false;host.inert=false;}
  }
 });
 host.addEventListener("change",e=>{const key=e.target.dataset.ovSetting,row=current.find(x=>x.id===active);if(busy||!row||!key||!Object.hasOwn(row.settings,key))return;const next=cleanLayout(current.map(x=>x.id===active?{...x,settings:{...x.settings,[key]:e.target.value}}:x));if(next)change(next,true);});
 const targetAt=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-widget]");
 function clearDrag(){for(const node of nodes.values())node.classList.remove("overview-drop-target");drag=null;}
 host.addEventListener("pointerdown",e=>{
  const handle=e.target.closest('[data-ov="drag"]');if(!handle||busy||e.button!==0)return;
  drag={id:handle.closest("[data-widget]").dataset.widget,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  handle.setPointerCapture(e.pointerId);e.preventDefault();
 });
 host.addEventListener("pointermove",e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;
  const target=targetAt(e);
  for(const node of nodes.values())node.classList.toggle("overview-drop-target",drag.moved&&node===target&&node.dataset.widget!==drag.id);
  if(drag.moved&&(e.clientY<75||e.clientY>window.innerHeight-75))window.scrollBy(0,e.clientY<75?-18:18);
 });
 host.addEventListener("pointerup",e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  const {id,moved}=drag,target=targetAt(e)?.dataset.widget;clearDrag();
  if(moved&&current.some(x=>x.id===target)&&target!==id){active=id;change(moveWidget(current,id,target));}
 });
 host.addEventListener("pointercancel",clearDrag);
 host.addEventListener("lostpointercapture",clearDrag);
 refresh();
}
