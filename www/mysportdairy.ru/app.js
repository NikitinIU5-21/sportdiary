import { calculateAchievements, categories } from './achievements.js?v=20261203-awards';
import { request, legacyRecords, importLegacy } from "./account.js";
import { occurrenceDates, recurrenceMaxDays, recurrenceWeekday } from "./recurrence.js";
import { sortedWorkouts, plannedDates, lastSets, fillMissingSets, workoutStats, exerciseProgress } from "./model.js";
import { exerciseVideo } from "./exercise-videos.js?v=20261203-technique";

const root = document.querySelector("#app");
const dialog = document.querySelector("#dialog");
const notification = document.querySelector("#notification");
let catalog=[], sharedTemplates=[], account, adminAccounts=[], pendingImport=[], importOffered=false;
const exercises = new Map();
const adminNav={users:["Пользователи","lock"],common:["Общий каталог","dumbbell"],"shared-templates":["Общие шаблоны","layers"]};
const nav = {
 overview:["Обзор","home"], plan:["Мой план","calendar"], templates:["Шаблоны","layers"],
 achievements:["Достижения","award"], history:["История","clock"], progress:["Прогресс","chart"], catalog:["Упражнения","dumbbell"]
};
const effort = {easy:"Легко",normal:"Нормально",hard:"Сложно"};
const metrics = {weight:"Максимальный вес, кг",volume:"Объём нагрузки, кг",reps:"Всего повторений"};
const weekdays = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
let achievementHistory=[], diary, draft, weekOffset=0, progressExercise="", progressMetric="weight", toastTimer;
let draftStorageError=false;
const paths={
 award:"M12 3l3 3 4 1-1 5-3 3 1 6-4-3-4 3 1-6-3-3-1-5 4-1z",
 home:"M3 10l9-7 9 7v10H3z M9 20v-6h6v6",
 calendar:"M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4",
 layers:"M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",
 clock:"M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M12 7v5l3 2",
 chart:"M4 19V5 M4 19h16 M8 14l4-4 3 2 5-6",
 dumbbell:"M2 12h2 M20 12h2 M4 8h4v8H4z M16 8h4v8h-4z M8 12h8",
 lock:"M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
 plus:"M12 5v14 M5 12h14", menu:"M4 6h16 M4 12h16 M4 18h16",
 play:"M8 5l12 7-12 7z", check:"M5 12l4 4L19 6", repeat:"M19 11a7 7 0 1 0-2 6 M19 5v6h-6"
};
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const icon=name=>paths[name]?`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`:"";
const button=(action,label,{value="",day="",variant="",symbol="",aria=""}={})=>
 `<button type="button" class="button ${variant}" data-action="${action}" data-value="${esc(value)}" data-day="${esc(day)}"${aria?` aria-label="${esc(aria)}"`:""}>${icon(symbol)}${label}</button>`;
const navButton=(page,text)=>`<a class="button" href="#${page}">${text}</a>`;
const heading=(text,actions="")=>`<header class="page-head"><h1>${text}</h1>${actions?`<div class="actions">${actions}</div>`:""}</header>`;
const panel=html=>`<section class="panel">${html}</section>`;
const empty=(title,text,action="")=>`<div class="empty"><h2>${title}</h2><p>${text}</p>${action}</div>`;
const input=(label,name,value="",type="text",attrs="")=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const select=(label,name,options,selected="")=>`<label>${label}<select name="${name}">${options.map(([id,text])=>`<option value="${esc(id)}" ${id===selected?"selected":""}>${esc(text)}</option>`).join("")}</select></label>`;
const tz="Europe/Moscow";
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:tz}).format(new Date());
const plus=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
const fmt=(date,opts={day:"numeric",month:"short"})=>new Intl.DateTimeFormat("ru",{...opts,timeZone:"UTC"}).format(new Date(date));
const num=value=>new Intl.NumberFormat("ru",{maximumFractionDigits:2}).format(value);
const newButton=(kind,text,day="")=>button("new",text,{value:kind,day,symbol:"plus",variant:"primary"});
const startButton=(id,day="")=>button("start","Начать",{value:id,day,symbol:"play",variant:"primary"});
const collection=kind=>({workout:"workouts",plan:"plans",template:"templates"})[kind];
const pageFor=kind=>({workout:"history",plan:"plan",template:"templates"})[kind];
const page=()=>{
 const id=location.hash.slice(1);
 return Object.hasOwn(nav,id)||account?.admin&&Object.hasOwn(adminNav,id)?id:"overview";
};
const getExercise=id=>exercises.get(id);
const activity=(id,day)=>day?diary.plans.find(item=>item.id===id):diary.templates.find(item=>item.id===id);
const numberOrNull=value=>value===""||value==null?null:Number(value);
const setText=set=>`${set.kg==null?"—":num(set.kg)+" кг"} × ${set.reps==null?"—":num(set.reps)}`;
const statList=entries=>`<dl class="stat-grid">${entries.map(([label,value])=>`<div class="stat"><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
const badge=text=>`<span class="pill">${text}</span>`;

const isAutosaved=entry=>entry&&!entry.editing&&(entry.kind==="template"||entry.kind==="workout");
const draftPrefix=()=>`lift-diary.draft.v1.${account.login}:`;
function saveDraft() {
 if(!isAutosaved(draft)||!account)return;
 try{
  const key=draftPrefix()+draft.id;
  if(!draft.name.trim()&&!draft.items.length&&!draft.effort&&draft.date===today()&&!draft.planId&&!localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({...draft,updatedAt:Date.now()}));
  draftStorageError=false;
 }catch{
  if(!draftStorageError)notify("Браузер не смог сохранить черновик. Оставь форму открытой.");
  draftStorageError=true;
 }
}
function readDrafts() {
 try{
  const prefix=draftPrefix();
  return Object.keys(localStorage).filter(key=>key.startsWith(prefix)).flatMap(key=>{
   try{
    const entry=JSON.parse(localStorage.getItem(key));
    if(isAutosaved(entry)&&(!entry.shared||account.admin)&&key===prefix+entry.id&&typeof entry.name==="string"&&Array.isArray(entry.items)&&
      Number.isFinite(entry.updatedAt)&&!(entry.shared?sharedTemplates:diary?.[collection(entry.kind)])?.some(record=>record.id===entry.id))return [entry];
   }catch{}
   return [];
  }).sort((a,b)=>b.updatedAt-a.updatedAt);
 }catch{return [];}
}
function forgetDraft(id) {
 try{localStorage.removeItem(draftPrefix()+id);}
 catch{notify("Браузер не смог удалить черновик.");}
}
function draftCards(kind,shared=false) {
 const entries=readDrafts().filter(entry=>entry.kind===kind&&!!entry.shared===shared);
 if(!entries.length)return "";
 return `<section class="stack"><h2>Черновики</h2><div class="cards">${entries.map(entry=>`<article class="record">
  <div class="record-head"><h3>${esc(entry.name.trim()||(kind==="template"?"Новый шаблон":"Новая тренировка"))}</h3>${badge(icon("clock")+" Черновик")}</div>
  <small>${kind==="workout"&&Number.isFinite(Date.parse(entry.date))?esc(fmt(entry.date))+" · ":""}Упражнений: ${entry.items.length}</small>
  <div class="actions">${button("resume-draft","Продолжить",{value:entry.id,variant:"primary",symbol:"play"})}
  ${button("discard-draft","Удалить черновик",{value:entry.id,variant:"quiet"})}</div></article>`).join("")}</div></section>`;
}

function calendar(now,plans,workouts) {
 const monday=plus(now,weekOffset*7-recurrenceWeekday(now));
 const days=Array.from({length:7},(_,i)=>{
  const day=plus(monday,i);
  const records=workouts.filter(w=>w.date===day);
  const slots=plans.filter(entry=>entry.date===day);
  return `<section class="day${day===now?" today":""}"${day===now?' aria-current="date"':""}>
   <h3><time datetime="${day}">${weekdays[i]} · ${fmt(day,{day:"numeric"})}</time>${day===now?" <small>Сегодня</small>":""}</h3>
   ${records.map(w=>`<div class="day-entry"><strong>${esc(w.name)}</strong>${badge("Завершена")}${button("detail","Результат",{value:w.id})}</div>`).join("")}
   ${slots.map(({plan})=>`<div class="day-entry"><strong>${esc(plan.name)}</strong><span class="pill planned">В плане</span>${startButton(plan.id,day)}</div>`).join("")}
   ${!records.length&&!slots.length?"<small>Нет тренировок</small>":""}
   ${button("new","Добавить",{value:"plan",day,symbol:"plus",variant:"quiet",aria:"Добавить тренировку на "+fmt(day)})}</section>`;
 }).join("");
 return `<div class="section-head"><div><h2>Моя неделя</h2><small>${fmt(monday)} — ${fmt(plus(monday,6),{day:"numeric",month:"short",year:"numeric"})}</small></div>
  <div class="actions">${button("week","Назад",{value:"-1",aria:"Предыдущая неделя"})}${button("week","Сегодня",{value:"today"})}${button("week","Дальше",{value:"1",aria:"Следующая неделя"})}</div></div>
  <div class="week">${days}</div>`;
}
const achievementState=()=>calculateAchievements(diary,today(),achievementHistory);
const awardImage=(key,alt="")=>`<img src="./awards/${key}.svg" alt="${esc(alt)}" width="120" height="120">`;
const awardProgress=(value,target)=>`<progress class="award-progress" value="${Math.min(value,target)}" max="${target}"></progress>`;
function achievementOverview(){
 const a=achievementState();
 return panel(`<div class="section-head"><h2>Мои достижения</h2>${navButton("achievements","Все")}</div><div class="award-overview">${awardImage("level-"+a.level.number)}<div><h3>Уровень ${a.level.number} · ${a.level.name}</h3><small>${a.next?'До следующего уровня: '+a.values.count+' / '+a.next.target:'Максимальный уровень'}</small>${a.next?awardProgress(a.values.count,a.next.target):""}</div></div>${statList([["Серия",a.hasPlan?a.streak+" нед.":"Нет плана"],["Медали",a.medals.filter(m=>m.earned).length+"/12"],["Тренировки",a.values.count]])}`);
}
function awardDetail(m){
 return `<div class="award-detail">${awardImage(m.key,m.metal)}<h3>${m.metal}</h3><p>${esc(m.description)}</p><p>Цель: ${m.target} ${m.unit}</p>${awardProgress(m.value,m.target)}<p>${m.value} / ${m.target} ${m.unit}</p><p>${m.earned?"Получена "+fmt(m.date,{day:"numeric",month:"long",year:"numeric"}):"Ещё не получена"}</p></div>`;
}
function medalTile(m){
 return `<button type="button" class="award-tile ${m.earned?"earned":"locked"}" data-action="award-detail" data-value="${m.key}">${awardImage(m.key)}<strong>${m.metal}</strong><small>${m.target} ${m.unit}</small><span>${m.earned?"Получена":"Не получена"}</span></button>`;
}
function achievementsPage(){
 const a=achievementState();
 return `<div class="stack">${heading("Достижения")}<section class="award-hero">${awardImage("level-"+a.level.number)}<div><small>УРОВЕНЬ ${a.level.number}</small><h2>${a.level.name}</h2>${a.next?`<p>До уровня «${a.next.name}»: ${a.values.count} / ${a.next.target}</p>${awardProgress(a.values.count,a.next.target)}<small>Осталось тренировок: ${a.next.target-a.values.count}</small>`:"<p>Максимальный уровень</p>"}</div></section>${statList([["Текущая серия",a.hasPlan?a.streak+" нед.":"Нет плана"],["Лучшая серия",a.longest+" нед."],["Всего тренировок",a.values.count]])}<section class="panel stack"><h2>Ближайшие награды</h2>${categories.map(c=>{const m=a.medals.find(m=>m.id===c.id&&!m.earned);return m?`<button type="button" class="award-next" data-action="award-detail" data-value="${m.key}">${awardImage(m.key)}<div><strong>${m.name} · ${m.metal}</strong><small>${m.value} / ${m.target} ${m.unit}</small>${awardProgress(m.value,m.target)}</div></button>`:`<p>${c.name}: все награды получены</p>`;}).join("")}</section><section class="panel stack"><div class="section-head"><h2>Коллекция наград</h2><span>${a.medals.filter(m=>m.earned).length}/12</span></div>${categories.map(c=>`<h3>${c.name}</h3><div class="award-grid">${a.medals.filter(m=>m.id===c.id).map(medalTile).join("")}</div>`).join("")}</section></div>`;
}
function showNewAchievements(before,after){
 const earned=after.medals.filter(m=>m.earned&&!before.medals.find(old=>old.key===m.key)?.earned);
 const levelUp=after.level.number>before.level.number;
 if(!earned.length&&!levelUp)return;
 openDialog("Новое достижение!",`<div class="stack">${levelUp?`<div class="award-detail">${awardImage("level-"+after.level.number)}<h3>Уровень ${after.level.number} · ${after.level.name}</h3></div>`:""}${earned.map(m=>`<div class="award-next">${awardImage(m.key)}<div><strong>${m.name}</strong><p>${m.metal} · ${m.target} ${m.unit}</p></div></div>`).join("")}${button("close-dialog","Продолжить",{variant:"primary"})}</div>`);
}
function overview() {
 const now=today(), plans=plannedDates(diary), workouts=sortedWorkouts(diary);
 const next=plans.find(slot=>slot.date>=now);
 return `<div class="stack"><section class="hero"><div><p>${fmt(now,{weekday:"long",day:"numeric",month:"long"})}</p><h1>Обзор тренировок</h1>
   <div class="actions">${newButton("workout","Начать тренировку")}${button("new","Запланировать",{value:"plan",symbol:"calendar"})}</div></div></section>
  ${achievementOverview()}
  ${draftCards("workout")}
  <section class="panel" id="personal-calendar">${calendar(now,plans,workouts)}</section>
  <div class="two"><section class="panel stack"><h2>Ближайшая тренировка</h2>
   ${next?`<div><h3>${esc(next.plan.name)}</h3><small>${fmt(next.date)}</small></div><div class="actions">${startButton(next.plan.id,next.date)}${navButton("plan","Мой план")}</div>`:
    empty("План пока свободен","Выбери дату для следующей тренировки.",button("new","Добавить в план",{value:"plan"}))}</section>
  <section class="panel stack"><h2>Последняя тренировка</h2>
   ${workouts.length?`<div><h3>${esc(workouts[0].name)}</h3><small>${fmt(workouts[0].date)}</small></div><div class="actions">${button("detail","Результат",{value:workouts[0].id})}${navButton("history","Вся история")}</div>`:
    empty("Первый результат","Заверши тренировку, чтобы увидеть её здесь.")}</section></div></div>`;
}
function planCards() {
 const slots=plannedDates(diary);
 const upcoming=slots.filter(slot=>slot.date>=today()), past=slots.filter(slot=>slot.date<today()).reverse();
 const renderGroup=(title,rows)=>rows.length?`<section class="stack"><h2>${title}</h2><div class="cards">${rows.map(({plan,date})=>
  `<article class="record"><div class="record-meta">${icon("calendar")}<time datetime="${date}">${fmt(date,{weekday:"short",day:"numeric",month:"short"})}</time>
   ${plan.recurrence?badge(icon("repeat")+" Серия"):""}</div><h3>${esc(plan.name)}</h3>
   ${plan.items.length?`<p class="muted">${plan.items.map(item=>esc(getExercise(item.id)?.name)).join(" · ")}</p>`:""}
   <div class="actions">${startButton(plan.id,date)}${button("edit",plan.recurrence?"Изменить серию":"Изменить",{value:plan.id,day:"plan"})}</div></article>`).join("")}</div></section>`:"";
 return heading("Мой план",newButton("plan","Запланировать"))+(slots.length?`<div class="stack">${renderGroup("Предстоящие",upcoming)}${renderGroup("Прошедшие даты",past)}</div>`:
  panel(empty("План пока пуст","Выбери дату. Упражнения и подходы можно добавить позже.")));
}
function templateCards(rows,mode) {
 return `<div class="cards">${rows.map(template=>{
  const value=template.id;
  const actions=mode==="admin"?button("shared-edit","Изменить",{value})
   :mode==="shared"?button("shared-start","Начать",{value,symbol:"play",variant:"primary"})+
    button("shared-plan","В план",{value,symbol:"calendar"})+button("shared-copy","Создать личную копию",{value})
   :startButton(value)+button("apply","В план",{value,symbol:"calendar"})+button("edit","Изменить",{value,day:"template"});
  return `<article class="record"><h3>${esc(template.name)}</h3>
   <div class="list">${template.items.map(item=>`<div><strong>${esc(getExercise(item.id)?.name||"Упражнение недоступно")}</strong><span class="pill" aria-label="Подходы: ${item.sets.length}">${item.sets.length}</span></div>`).join("")}</div>
   <div class="actions">${actions}</div></article>`;
 }).join("")}</div>`;
}
function templates() {
 return heading("Шаблоны",newButton("template","Создать шаблон"))+`<div class="stack">${draftCards("template")}
  <section class="stack"><h2>Мои шаблоны</h2>${diary.templates.length?templateCards(diary.templates,"personal"):
   panel(empty("Создай первый шаблон","Сохрани набор упражнений. Вес и повторы можно оставить пустыми."))}</section>
  ${sharedTemplates.length?`<section class="stack"><h2>Общие шаблоны</h2>${templateCards(sharedTemplates,"shared")}</section>`:""}</div>`;
}
function sharedTemplatesAdmin() {
 return heading("Общие шаблоны",button("shared-new","Создать общий шаблон",{symbol:"plus",variant:"primary"}))+
  `<div class="stack">${draftCards("template",true)}${sharedTemplates.length?templateCards(sharedTemplates,"admin"):
   panel(empty("Общих шаблонов пока нет","Создай шаблон из общего каталога упражнений."))}</div>`;
}
function history() {
 const workouts=sortedWorkouts(diary), months=new Map();
 for(const workout of workouts) {
  const month=workout.date.slice(0,7);
  if(!months.has(month))months.set(month,[]);
  months.get(month).push(workout);
 }
 return heading("История",newButton("workout","Записать тренировку"))+
  (workouts.length?`<div class="stack">${[...months].map(([month,rows])=>`<section class="stack"><h2>${fmt(month+"-01",{month:"long",year:"numeric"})}</h2>
  <div class="cards">${rows.map(workout=>{
   const info=workoutStats(workout);
   return `<article class="record"><div class="record-head"><small>${fmt(workout.date,{weekday:"short",day:"numeric",month:"short"})}</small>
    ${workout.effort?badge(effort[workout.effort]):""}</div><h3>${esc(workout.name)}</h3>
    ${statList([["Подходы",info.sets],["Объём",num(info.volume)+" кг"]])}
    <p class="muted">${workout.items.map(item=>esc(getExercise(item.id)?.name)).join(" · ")}</p>
    <div class="actions">${button("detail","Подробнее",{value:workout.id})}</div></article>`;
  }).join("")}</div></section>`).join("")}</div>`:panel(empty("Здесь будет история","Запиши первую тренировку, чтобы видеть подходы и результаты.")));
}
const catalogFilters={search:"",group:"",scope:""};
const selectedExercises=new Set();
function catalogPage(common=false) {
 const groups=[...new Set(catalog.filter(x=>!x.removed&&(!common||!x.personal)).map(item=>item.group))];
 return heading(common?"Общий каталог":"Упражнения",button("exercise-form","Добавить упражнение",{value:common?"common":"personal",variant:"primary",symbol:"plus"}))+
  panel(`<div class="stack"><div class="filters">
   ${input("Поиск по названию","catalog-search",catalogFilters.search,"search",'placeholder="Например, жим"')}
   ${select("Группа мышц","catalog-group",[["","Все группы"],...groups.map(group=>[group,group])],catalogFilters.group)}
   ${common?"":select("Каталог","catalog-scope",[["","Все"],["common","Общий каталог"],["personal","Мои упражнения"]],catalogFilters.scope)}</div>
   <div id="catalog-bulk">${catalogSelection(common)}</div>
   <div id="catalog-list" class="list">${catalogRows(common)}</div></div>`);
}
function visibleCatalog(common) {
 const {search,group,scope}=catalogFilters;
 return catalog.filter(item=>!item.removed&&(common?!item.personal:scope==="personal"?item.personal:!item.archived)&&
  (common||scope!=="common"||!item.personal)&&(!group||item.group===group)&&
  item.name.toLowerCase().replaceAll("ё","е").includes(search.trim().toLowerCase().replaceAll("ё","е")));
}
function catalogSelection(common) {
 if(!common&&catalogFilters.scope!=="personal")return "";
 const rows=visibleCatalog(common);
 const count=selectedExercises.size;
 return `<div class="catalog-bulk-bar">
  <label class="catalog-check"><input type="checkbox" name="catalog-select-all" ${rows.length?"":"disabled"}
   ${rows.length&&rows.every(item=>selectedExercises.has(item.id))?"checked":""}>Выбрать все видимые</label>
  <div class="actions"><span id="catalog-selection-count" class="muted" role="status">Выбрано: ${count}</span>
   ${count?button("clear-exercises","Снять выбор",{variant:"quiet"}):""}
   <button type="button" class="button danger" data-action="confirm-exercise-removal" ${count?"":"disabled"}>Удалить выбранные</button></div></div>`;
}
function catalogRows(common) {
 const selectable=common||catalogFilters.scope==="personal";
 return visibleCatalog(common).map(item=>{
  const label=`<span><strong>${esc(item.name)}</strong><small>${esc(item.group)}</small></span>`;
  const name=selectable?`<label class="catalog-entry"><input type="checkbox" name="catalog-select" value="${esc(item.id)}"
   ${selectedExercises.has(item.id)?"checked":""}>${label}</label>`:`<div>${label}</div>`;
  return `<div>${name}
   <div class="actions">${item.personal?badge("Личное"):""}${item.archived?badge("В архиве"):""}
   ${button("exercise-info","Описание",{value:item.id,variant:"quiet"})}
   ${(common||item.personal)?button("exercise-form","Изменить",{value:common?"common":"personal",day:item.id}):""}</div></div>`;
 }).join("")||'<p class="muted">Упражнения не найдены.</p>';
}
function refreshCatalogSelection(repaintRows=false) {
 const common=page()==="common";
 const selection=root.querySelector("#catalog-bulk");
 if(!selection)return;
 const hadFocus=selection.querySelector('[name="catalog-select-all"]')===document.activeElement;
 if(repaintRows)root.querySelector("#catalog-list").innerHTML=catalogRows(common);
 selection.innerHTML=catalogSelection(common);
 const all=selection.querySelector('[name="catalog-select-all"]');
 if(!all)return;
 const rows=visibleCatalog(common);
 all.indeterminate=!all.checked&&rows.some(item=>selectedExercises.has(item.id));
 if(hadFocus)all.focus();
}
function confirmExerciseRemoval() {
 const common=page()==="common";
 const selected=catalog.filter(item=>!item.removed&&item.personal!==common&&selectedExercises.has(item.id));
 if(!selected.length)return;
 openDialog("Удалить выбранные упражнения?",`<div class="stack"><p>Выбрано: ${selected.length}. Упражнения, которые уже используются в записях, уйдут в архив.</p>
  <ul class="removal-list">${selected.map(item=>`<li>${esc(item.name)}</li>`).join("")}</ul>
  <div class="actions">${button("remove-exercises","Подтвердить удаление",{value:common?"common":"personal",variant:"danger"})}
   ${button("close-dialog","Отмена")}</div><p class="error" role="alert"></p></div>`);
}
async function removeSelectedExercises(control,scope) {
 control.disabled=true;
 try{
  const result=await request("exercises/remove",{scope,ids:[...selectedExercises]});
  selectedExercises.clear();
  await synchronize(true);
  dialog.close();
  notify(`Удалено: ${result.removed}. В архиве: ${result.archived}.`);
 }catch(error){
  dialog.querySelector("[role=alert]").textContent=error.message;
 }finally{control.disabled=false;}
}
function progressPanel() {
 const ids=new Set(diary.workouts.flatMap(workout=>workout.items.map(item=>item.id)));
 const options=catalog.filter(item=>ids.has(item.id)).map(item=>[item.id,item.name]);
 if(!options.length)return heading("Прогресс")+panel(empty("График пока пуст","Запиши тренировку, чтобы отслеживать результаты по упражнениям.",newButton("workout","Начать тренировку")));
 if(!ids.has(progressExercise))progressExercise=options[0][0];
 return heading("Прогресс")+panel(`<div class="stack"><div class="filters">${select("Упражнение","progress-exercise",options,progressExercise)}
  ${select("Показатель","progress-metric",Object.entries(metrics),progressMetric)}</div><div class="stack" id="progress-results">${chart()}</div></div>`);
}
function chart() {
 const points=exerciseProgress(diary,progressExercise,progressMetric);
 if(!points.length)return "";
 const numbers=points.map(point=>point.value), min=Math.min(...numbers), max=Math.max(...numbers);
 const first=Date.parse(points[0].date), span=Date.parse(points.at(-1).date)-first;
 const coords=points.map((point,i)=>[
  span?60+(Date.parse(point.date)-first)/span*412:points.length===1?260:60+i/(points.length-1)*412,
  min===max?77:134-(point.value-min)/(max-min)*113
 ]);
 const guides=(min===max?[[77,min]]:[[21,max],[77,(max+min)/2],[134,min]]).map(([y,n])=>
  `<path class="chart-grid" d="M60 ${y}H472"/><text x="53" y="${y+4}" text-anchor="end">${num(n)}</text>`).join("");
 return `<div><h2>${num(points.at(-1).value)}</h2><small>Последний результат · ${esc(metrics[progressMetric])}</small></div>
  <div><svg class="chart" viewBox="0 0 500 148" role="img" aria-label="${esc(metrics[progressMetric])} по датам">
   ${guides}<polyline class="chart-line" points="${coords.map(p=>p.join(",")).join(" ")}"/>
   ${coords.map(([x,y],i)=>`<circle class="chart-point" cx="${x}" cy="${y}" r="4"><title>${fmt(points[i].date)} · ${num(points[i].value)}</title></circle>`).join("")}</svg>
   <div class="chart-dates"><span>${fmt(points[0].date)}</span>${span?`<span>${fmt(points.at(-1).date)}</span>`:""}</div></div>
  <table class="results"><thead><tr><th scope="col">Дата</th><th scope="col">Результат</th></tr></thead><tbody>${points.slice().reverse().map(point=>
   `<tr><td>${fmt(point.date)}</td><td>${num(point.value)}${progressMetric==="weight"?" кг × "+point.reps:""}</td></tr>`).join("")}</tbody></table>`;
}

function openEditor(kind,source,day,editing=false,shared=false) {
 const actual=kind==="workout";
 const date=editing?source.date:actual?today():day||today();
 const items=source?structuredClone(source.items):[];
 draft={kind,id:editing?source.id:crypto.randomUUID(),editing,shared,name:source?.name||"",date,
  items:actual&&!editing?fillMissingSets(diary,items,date):items,
  effort:editing?source.effort||"":"",
  schedule:kind==="plan"?scheduleFromRule(editing?source.recurrence:null):null,
  isSeries:editing&&kind==="plan"&&!!source.recurrence,
  planId:actual&&day?source?.id:editing?source.planId:undefined,
  planDate:actual&&day?day:editing?source.planDate:undefined,
  revision:editing?source.revision:undefined,createdAt:editing?source.createdAt:new Date().toISOString()};
 saveDraft();
 render(true);
}
const repeatModes = [["once","Один раз"],["weekly","Каждую неделю"],["custom","Свой интервал"]];
const fullWeekdays = ["Понедельник","Вторник","Среда","Четверг","Пятница","Суббота","Воскресенье"];
const russianPlural = new Intl.PluralRules("ru");
const russianList = new Intl.ListFormat("ru");
function scheduleFromRule(rule) {
 const weekly=rule?.frequency==="weekly"&&rule.interval===1;
 return {
  mode:rule?weekly?"weekly":"custom":"once",
  frequency:rule?.frequency||"weekly",
  interval:rule?.interval??1,until:rule?.until||"",
  weekdays:rule?.weekdays||[]
 };
}
function readSchedule(form) {
 const {repeatMode,frequency,interval,until}=form.elements;
 return {mode:repeatMode.value,frequency:frequency.value,interval:interval.value,until:until.value,
  weekdays:[...form.querySelectorAll('[name="weekday"]:checked')].map(field=>Number(field.value))};
}
function scheduleRule(schedule) {
 if(schedule.mode==="once")return null;
 const frequency=schedule.mode==="weekly"?"weekly":schedule.frequency;
 return {frequency,interval:schedule.mode==="weekly"?1:Number(schedule.interval),until:schedule.until,
  weekdays:frequency==="weekly"?schedule.weekdays:[]};
}
function schedulePreview(start,schedule) {
 if(!start)return '<p class="muted">Укажи начальную дату, чтобы увидеть расписание.</p>';
 const rule=scheduleRule(schedule);
 if(rule&&!rule.until)return '<p class="muted">Укажи дату окончания серии.</p>';
 if(rule&&(!Number.isInteger(rule.interval)||rule.interval<1||rule.interval>52))return '<p class="muted">Укажи интервал от 1 до 52.</p>';
 if(rule&&rule.until<start)return '<p class="muted">Дата окончания должна быть не раньше начальной даты.</p>';
 if(rule&&rule.until>plus(start,recurrenceMaxDays))return '<p class="muted">Серия может длиться до года.</p>';
 const dates=occurrenceDates(start,rule);
 if(!dates.length)return '<p class="muted">В этом периоде нет выбранных дней недели.</p>';
 let period="Один раз";
 if(rule?.frequency==="daily")period=rule.interval===1?"Каждый день":"Раз в "+rule.interval+" дн.";
 if(rule?.frequency==="weekly"){
  const days=(rule.weekdays.length?rule.weekdays:[recurrenceWeekday(start)]).slice().sort((a,b)=>a-b);
  period=russianList.format(days.map(day=>weekdays[day]))+(rule.interval===1?" каждую неделю":" · раз в "+rule.interval+" нед.");
 }
 const unit={one:"тренировка",few:"тренировки",many:"тренировок",other:"тренировки"}[russianPlural.select(dates.length)];
 return `<strong>${period} · ${dates.length} ${unit}</strong>
  <ul class="repeat-preview-dates">${dates.slice(0,4).map(day=>`<li><time datetime="${day}">${fmt(day,{weekday:"short",day:"numeric",month:"short"})}</time></li>`).join("")}</ul>
  ${dates.length>4?`<small>Ещё ${dates.length-4}</small>`:""}`;
}
function recurrenceForm() {
 const schedule=draft.schedule;
 const rule=scheduleRule(schedule);
 const custom=schedule.mode==="custom";
 const next=rule?.frequency==="weekly";
 return `<fieldset class="repeat-form stack"><legend>Повторение</legend>
  <div class="choices repeat-modes">${repeatModes.map(([id,label])=>`<label><input type="radio" name="repeatMode" value="${id}" ${schedule.mode===id?"checked":""}>${label}</label>`).join("")}</div>
  <fieldset class="stack repeat-parameters" id="repeat-options" ${rule?"":"hidden disabled"}>
   <fieldset class="stack repeat-parameters" id="repeat-custom" ${custom?"":"hidden disabled"}>
    ${select("Единица интервала","frequency",[["daily","Дни"],["weekly","Недели"]],schedule.frequency)}
    ${input("Повторять каждые","interval",schedule.interval,"number",'min="1" max="52" required')}
   </fieldset>
   <fieldset id="repeat-days" ${next?"":"hidden disabled"}><legend>Дни недели</legend>
    <div class="choices">${weekdays.map((label,day)=>`<label><input type="checkbox" name="weekday" value="${day}" aria-label="${fullWeekdays[day]}" ${schedule.weekdays.includes(day)?"checked":""}>${label}</label>`).join("")}</div>
    <small>Без выбора используется день недели начальной даты.</small>
   </fieldset>
   ${input("Повторять до","until",schedule.until,"date",`required min="${draft.date}" max="${plus(draft.date,recurrenceMaxDays)}"`)}
  </fieldset>
  <div class="repeat-preview"><small>Предпросмотр плана</small><div id="repeat-preview" aria-live="polite">${schedulePreview(draft.date,schedule)}</div></div>
 </fieldset>`;
}
function refreshSchedule(form,modeChanged) {
 const schedule=readSchedule(form);
 const start=form.elements.date.value;
 const rule=scheduleRule(schedule);
 const options=form.querySelector("#repeat-options");
 const custom=form.querySelector("#repeat-custom");
 const days=form.querySelector("#repeat-days");
 const until=form.elements.until;
 options.hidden=options.disabled=!rule;
 custom.hidden=custom.disabled=schedule.mode!=="custom";
 days.hidden=days.disabled=rule?.frequency!=="weekly";
 until.min=start;
 until.max=start?plus(start,recurrenceMaxDays):"";
 if(modeChanged&&rule&&start&&!until.value)until.value=plus(start,28);
 form.querySelector("#repeat-preview").innerHTML=schedulePreview(start,readSchedule(form));
}
function exerciseCard(item,index) {
 const exercise=getExercise(item.id);
 const previous=draft.kind==="workout"?lastSets(diary,item.id,draft.date,draft.id):[];
 const mandatory=draft.kind==="workout"?"required":"";
 const name=exercise?.name||"Упражнение недоступно";
 return `<section class="panel stack"><div class="record-head"><div class="stack"><h3>${esc(name)}</h3>
   ${exercise?button("exercise-info","Описание",{value:item.id,variant:"quiet"}):'<small>Убери его перед сохранением.</small>'}</div>
   <div class="actions">${draft.shared?button("move-up","Вверх",{value:index,variant:"quiet",aria:"Выше: "+name})+
    button("move-down","Вниз",{value:index,variant:"quiet",aria:"Ниже: "+name}):""}
   ${button("drop-exercise","Убрать",{value:index,variant:"quiet",aria:"Убрать: "+name})}</div></div>
  ${previous.length?`<p class="previous">В прошлый раз: ${previous.map(setText).join(" · ")}</p>`:""}
  <table class="sets"><thead><tr><th scope="col">Подход</th><th scope="col">Вес, кг</th><th scope="col">Повторы</th><th scope="col"><span class="sr">Действия</span></th></tr></thead>
  <tbody>${item.sets.map((set,setIndex)=>{
   const key=index+"-"+setIndex;
   const aria=esc(name+", подход "+(setIndex+1));
   return `<tr><th scope="row">${setIndex+1}</th>
    <td><input aria-label="Вес: ${aria}" name="kg-${key}" type="number" step="any" min="0" inputmode="decimal" value="${esc(set.kg)}" ${mandatory}></td>
    <td><input aria-label="Повторы: ${aria}" name="reps-${key}" type="number" min="1" inputmode="numeric" value="${esc(set.reps)}" ${mandatory}></td>
    <td>${item.sets.length>1?`<button type="button" class="button quiet remove-set" data-action="drop-set" data-value="${key}" aria-label="Убрать подход ${setIndex+1}">×</button>`:""}</td></tr>`;
  }).join("")}</tbody></table>
  <div>${button("add-set","Добавить подход",{value:index,symbol:"plus"})}</div></section>`;
}
function editorPage() {
 const kind=draft.kind;
 const titles={workout:draft.editing?"Изменить тренировку":"Запись тренировки",plan:draft.editing?"Изменить план":"План тренировки",template:draft.editing?"Изменить шаблон":"Новый шаблон"};
 const title=draft.shared?(draft.editing?"Изменить общий шаблон":"Новый общий шаблон"):titles[kind];
 return heading(title)+ `<form id="editor" autocomplete="off">
  <div class="form-layout">
   <section class="panel stack"><h2>Параметры</h2>
    ${input("Название","name",draft.name,"text",'maxlength="120" placeholder="Например, Верх тела"')}
    ${kind!=="template"?input(kind==="plan"?"Начальная дата":"Дата","date",draft.date,"date","required"):""}
    ${kind==="plan"?recurrenceForm():""}
    ${kind!=="workout"?'<small>Вес и повторы можно заполнить во время тренировки.</small>':""}
    ${draft.shared?'<small>Шаблон увидят все пользователи. Упражнения выбираются из общего каталога.</small>':""}
    ${isAutosaved(draft)?'<small>Черновик сохраняется в этом браузере.</small>':""}
   </section>
   <div class="stack">
    ${draft.items.length?`<h2>Упражнения</h2>${draft.items.map(exerciseCard).join("")}`:""}
    <section class="panel stack"><h2>Добавить упражнение</h2>
     ${button("picker","Выбрать из каталога",{symbol:"plus",variant:"primary"})}</section>
    ${kind==="workout"?`<fieldset class="panel"><legend>Как прошла тренировка?</legend><div class="choices">
     ${Object.entries(effort).map(([id,label])=>`<label><input name="effort" type="radio" value="${id}" ${draft.effort===id?"checked":""}>${label}</label>`).join("")}</div></fieldset>`:""}
   </div>
  </div>
  <div class="actions save-bar"><button class="button primary" type="submit">${icon("check")}${kind==="workout"&&!draft.editing?"Завершить тренировку":kind==="plan"?"Сохранить в план":"Сохранить"}</button>
    ${button("cancel",isAutosaved(draft)?"К списку":"Отмена")}${draft.editing&&!draft.shared?button("delete",draft.isSeries?"Удалить серию":"Удалить",{variant:"danger"}):""}</div>
  <p class="error" id="form-error" role="alert"></p>
 </form>`;
}
function rememberForm(form=root.querySelector("#editor")) {
 if(!form||!draft)return;
 const fields=new FormData(form);
 draft.name=fields.get("name");
 draft.date=fields.get("date")||draft.date;
 draft.effort=fields.get("effort")||"";
 draft.items.forEach((item,i)=>item.sets.forEach((set,j)=>{
  set.kg=numberOrNull(fields.get("kg-"+i+"-"+j));
  set.reps=numberOrNull(fields.get("reps-"+i+"-"+j));
 }));
 if(draft.kind==="plan")draft.schedule=readSchedule(form);
}

async function finishEditor(form) {
 rememberForm(form);
 saveDraft();
 const entry=draft;
 const login=account.login;
 const {kind,id,name,date,items,planId,planDate,createdAt}=entry;
 const recurrence=kind==="plan"?scheduleRule(draft.schedule):null;
 if(kind!=="plan"&&!items.length)throw new Error("Добавь хотя бы одно упражнение из каталога.");
 if(items.some(item=>!getExercise(item.id)))throw new Error("Убери недоступные упражнения перед сохранением.");
 if(recurrence){
  if(date>recurrence.until||!occurrenceDates(date,recurrence).length)throw new Error("Проверь дни недели и дату окончания. Серия может длиться до года.");
 }
 const record={id,name:name.trim()||"Тренировка в зале",items};
 if(kind!=="template")record.date=date;
 if(kind==="plan")record.recurrence=recurrence;
 if(kind==="workout")Object.assign(record,{effort:draft.effort,planId,planDate,createdAt});
 const before=kind==="workout"?achievementState():null;
 await request(entry.shared?"templates/shared":"record",{kind,record,revision:entry.revision});
 if(isAutosaved(entry)&&account?.login===login)forgetDraft(id);
 const sameEditor=draft===entry;
 if(sameEditor)draft=undefined;
 if(sameEditor)go(entry.shared?"shared-templates":pageFor(kind));
 await synchronize(false);
 if(!draft)render(sameEditor);
 if(before&&account?.login===login&&diary)showNewAchievements(before,achievementState());
 notify(entry.shared?"Общий шаблон сохранён":kind==="workout"?"Тренировка сохранена":kind==="plan"?"План сохранён":"Шаблон сохранён");
}
function details(workout) {
 const stats=workoutStats(workout);
 openDialog(esc(workout.name),`<div class="stack"><div class="record-head">
  <small>${fmt(workout.date,{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</small>${workout.effort?badge(effort[workout.effort]):""}</div>
  ${statList([["Подходы",stats.sets],["Макс. вес",num(stats.weight)+" кг"],["Объём",num(stats.volume)+" кг"]])}
  ${workout.items.map(item=>`<section class="panel"><h3>${esc(getExercise(item.id)?.name)}</h3><table class="results">
   <thead><tr><th scope="col">Подход</th><th scope="col">Вес, кг</th><th scope="col">Повторы</th></tr></thead>
   <tbody>${item.sets.map((set,index)=>`<tr><td>${index+1}</td><td>${num(set.kg)}</td><td>${set.reps}</td></tr>`).join("")}</tbody></table></section>`).join("")}
  <div class="actions">${button("edit","Изменить",{value:workout.id,day:"workout"})}</div></div>`);
}
function openDialog(title,content) {
 dialog.querySelector(".dialog-body").innerHTML=`<div class="section-head dialog-head"><h2 id="dialog-title">${title}</h2>${button("close-dialog","Закрыть")}</div>${content}`;
 if(!dialog.open)dialog.showModal();
}
function pickerRows(search="") {
 const ids=new Set(draft.items.map(item=>item.id));
 const matches=catalog.filter(item=>!item.archived&&(!draft.shared||!item.personal)&&!ids.has(item.id)&&item.name.toLowerCase().includes(search.trim().toLowerCase()));
 return matches.map(item=>`<div><div><strong>${esc(item.name)}</strong><small>${esc(item.group)}</small>
  <details><summary>Описание</summary>${exerciseTechnique(item)}</details></div>
  ${button("add-exercise","Добавить",{value:item.id,variant:"quiet",aria:"Добавить: "+item.name})}</div>`).join("")||'<p class="muted">Упражнения не найдены.</p>';
}
function openPicker(search="") {
 rememberForm();
 saveDraft();
 openDialog("Выбор упражнения",`<div class="stack">${input("Поиск по названию","picker-search",search,"search",'placeholder="Например, жим"')}
  ${draft.kind==="plan"||draft.shared?"":`<div class="actions">${button("exercise-from-picker","Добавить своё упражнение",{symbol:"plus"})}</div>`}
  <div class="list" id="picker-rows">${pickerRows(search)}</div></div>`);
 dialog.querySelector('[name="picker-search"]').focus();
}
function addExerciseToDraft(id) {
 if(!draft||!getExercise(id))return;
 if(draft.items.some(item=>item.id===id)){
  dialog.close();
  notify("Это упражнение уже добавлено.");
  return;
 }
 const sets=draft.kind==="workout"?lastSets(diary,id,draft.date,draft.id):[];
 draft.items.push({id,sets:sets.length?structuredClone(sets):[{kg:null,reps:null}]});
 saveDraft();
 dialog.close();
 render();
 root.querySelector('[name="kg-'+(draft.items.length-1)+'-0"]')?.focus();
}
function notify(text) {
 clearTimeout(toastTimer);
 notification.textContent=text;
 notification.hidden=false;
 toastTimer=setTimeout(()=>{notification.hidden=true;},4200);
}
function render(focus=false) {
 if(!account||account.temporary){renderAuth();return;}
 const current=page();
 const pages={overview,achievements:achievementsPage,plan:planCards,templates,history,progress:progressPanel,catalog:catalogPage,users:accountsPage,common:()=>catalogPage(true),
  "shared-templates":sharedTemplatesAdmin};
 const links=items=>Object.entries(items).map(([id,[label,symbol]])=>`<a href="#${id}"${current===id?' aria-current="page"':""}>${icon(symbol)}${label}</a>`).join("");
 root.innerHTML=`<div class="shell"><aside class="sidebar"><div class="sidebar-top">
   <div class="brand"><span class="brand-mark">${icon("dumbbell")}</span><span>Дневник<br>тренировок</span></div>
   <button class="button menu-toggle" type="button" data-action="menu" aria-expanded="false" aria-controls="sections">${icon("menu")}Меню</button>
  </div><nav id="sections" aria-label="Разделы">${links(nav)}</nav>
   ${account.admin?`<nav class="admin-links" aria-label="Администрирование"><small>Администрирование</small>${links(adminNav)}</nav>`:""}
   <div class="sidebar-note"><span>${icon("lock")} ${esc(account.login)}</span>${button("logout","Выйти",{variant:"quiet"})}</div>${pendingImport.length?button("show-import","Перенести записи",{variant:"quiet"}):""}</aside>
  <main id="content" tabindex="-1">${draft?editorPage():pages[current]()}</main></div>`;
 if(focus){
  root.querySelector("main").focus({preventScroll:true});
  window.scrollTo(0,0);
 }
}
function go(next) {
 if(location.hash==="#"+next)render(true);
 else location.hash=next;
}
function confirmLeave() {
 if(isAutosaved(draft)){
  rememberForm();
  saveDraft();
  return !draftStorageError||confirm("Браузер не смог сохранить черновик. Выйти из формы?");
 }
 return !draft||confirm("Выйти из формы без сохранения?");
}
async function removeCurrent() {
 const {kind,id,isSeries}=draft;
 if(!confirm(isSeries?"Удалить всю серию из плана?":"Удалить эту запись?"))return;
 await request("record",{kind,record:{id},revision:draft.revision,remove:true});
 await synchronize(false);
 draft=undefined;
 go(pageFor(kind));
 notify("Запись удалена");
}
function rowAction(action,value) {
 rememberForm();
 const [itemIndex,setIndex]=value.split("-").map(Number);
 if(action==="move-up"||action==="move-down"){
  const next=itemIndex+(action==="move-up"?-1:1);
  if(next<0||next>=draft.items.length)return;
  [draft.items[itemIndex],draft.items[next]]=[draft.items[next],draft.items[itemIndex]];
  saveDraft();
  render();
  root.querySelector(`[data-action="${action}"][data-value="${next}"]`)?.focus();
  return;
 }
 if(action==="drop-exercise")draft.items.splice(itemIndex,1);
 if(action==="add-set"){
  const sets=draft.items[itemIndex].sets;
  sets.push({...sets.at(-1)});
 }
 if(action==="drop-set")draft.items[itemIndex].sets.splice(setIndex,1);
 saveDraft();
 render();
 const inputName=action==="add-set"?"kg-"+itemIndex+"-"+(draft.items[itemIndex].sets.length-1):"";
 if(inputName)root.querySelector('[name="'+inputName+'"]')?.focus();
}
async function onClick(event) {
 if(event.target.closest(".skip")){
  event.preventDefault();
  root.querySelector("main")?.focus();
  return;
 }
 const control=event.target.closest("[data-action]");
 if(!control){
  if(event.target.closest('nav a,.button[href^="#"]')&&!confirmLeave())event.preventDefault();
  else if(event.target.closest('nav a')&&draft){draft=undefined;render();}
  return;
 }
 const {action,value,day}=control.dataset;
 try {
  if(action==="menu"){
   const expanded=control.getAttribute("aria-expanded")==="true";
   control.setAttribute("aria-expanded",String(!expanded));
   control.closest(".sidebar").classList.toggle("open",!expanded);
  }
  if(action==="week"){
   weekOffset=value==="today"?0:weekOffset+Number(value);
   const area=root.querySelector("#personal-calendar");
   area.innerHTML=calendar(today(),plannedDates(diary),sortedWorkouts(diary));
   area.querySelector('[data-action="week"][data-value="'+value+'"]')?.focus({preventScroll:true});
  }
  if(action==="award-detail"){const medal=achievementState().medals.find(m=>m.key===value);if(medal)openDialog(esc(medal.name),awardDetail(medal));}
  if(action==="new")openEditor(value,undefined,day);
  if(action==="shared-new"&&account.admin)openEditor("template",undefined,"",false,true);
  if(["shared-start","shared-plan","shared-copy","shared-edit"].includes(action)){
   const source=sharedTemplates.find(template=>template.id===value);
   if(source){
    if(action==="shared-edit"&&account.admin)openEditor("template",source,"",true,true);
    if(action==="shared-start")openEditor("workout",source);
    if(action==="shared-plan")openEditor("plan",source);
    if(action==="shared-copy")openEditor("template",source);
   }
  }
  if(action==="resume-draft"){
   draft=readDrafts().find(entry=>entry.id===value);
   if(draft)render(true);
   else notify("Этот черновик больше недоступен.");
  }
  if(action==="discard-draft"&&confirm("Удалить этот черновик?")){
   forgetDraft(value);
   render(true);
  }
  if(action==="start"){
   const source=activity(value,day);
   if(source)openEditor("workout",source,day);
  }
  if(action==="apply"){
   const source=activity(value,"");
   if(source)openEditor("plan",source);
  }
  if(action==="edit"){
   const source=diary[collection(day)].find(record=>record.id===value);
   if(source){if(dialog.open)dialog.close();openEditor(day,source,"",true);}
  }
  if(action==="cancel"&&confirmLeave()){
   const kind=isAutosaved(draft)?draft.kind:null;
   const shared=draft?.shared;
   draft=undefined;
   if(kind)go(shared?"shared-templates":kind==="template"?"templates":"overview");
   else render(true);
  }
  if(action==="delete")await removeCurrent();
  if(action==="logout"){
   if(isAutosaved(draft)&&!confirmLeave())return;
   await request("logout",{});
   syncVersion++;selectedExercises.clear();account=undefined;diary=undefined;catalog=[];sharedTemplates=[];exercises.clear();draft=undefined;adminAccounts=[];pendingImport=[];importOffered=false;
   if(dialog.open)dialog.close();
   render();
  }
  if(action==="toggle-password"){
   const password=control.parentElement.querySelector("input");
   password.type=password.type==="password"?"text":"password";
   control.textContent=password.type==="password"?"Показать":"Скрыть";
   control.setAttribute("aria-pressed",String(password.type==="text"));
  }
  if(action==="account-form")accountForm(value,day);
  if(action==="access-account"){
   if(!confirm(day==="disable"?"Отключить доступ для "+value+"?":"Восстановить доступ для "+value+"?"))return;
   await request("accounts",{action:"access",login:value,active:day!=="disable"});
   await synchronize(true);
   notify(day==="disable"?"Доступ отключён":"Доступ восстановлен");
  }
  if(action==="exercise-form")exerciseForm(value,exercises.get(day));
  if(action==="exercise-from-picker"&&draft){
   exerciseForm("personal",undefined,dialog.querySelector('[name="picker-search"]').value);
  }
  if(action==="back-to-picker"&&draft)openPicker(value);
  if(action==="clear-exercises"){
   selectedExercises.clear();
   refreshCatalogSelection(true);
   root.querySelector('[name="catalog-select-all"]')?.focus();
  }
  if(action==="confirm-exercise-removal")confirmExerciseRemoval();
  if(action==="remove-exercises")await removeSelectedExercises(control,value);
  if(action==="use-existing"){
   const exercise=getExercise(value);
   if(exercise&&day==="picker")addExerciseToDraft(value);
   else if(exercise)openDialog(esc(exercise.name),exerciseDescription(exercise));
  }
  if(action==="edit-name"){
   dialog.querySelector('[name="name"]').focus();
  }
  if(action==="show-import")showImport();
  if(action==="import-now"){
   control.disabled=true;
   try{
    const count=await importLegacy(pendingImport);
    pendingImport=[];
    await synchronize(true);
    dialog.close();
    notify("Перенесено записей: "+count);
   }finally{control.disabled=false;}
  }
  if(action==="detail"){
   const workout=diary.workouts.find(record=>record.id===value);
   if(workout)details(workout);
  }
  if(action==="exercise-info"){
   const exercise=getExercise(value);
   openDialog(esc(exercise.name),exerciseDescription(exercise));
  }
  if(action==="picker")openPicker();
  if(action==="close-dialog")dialog.close();
  if(action==="add-exercise")addExerciseToDraft(value);
  if(["add-set","drop-set","drop-exercise","move-up","move-down"].includes(action))rowAction(action,value);
 }catch(error){notify(error.message);}
}
function onField(event) {
 const {target}=event;
 if(event.type==="input"&&target.name==="picker-search")dialog.querySelector("#picker-rows").innerHTML=pickerRows(target.value);
 const catalogField=target.name?.match(/^catalog-(search|group|scope)$/)?.[1];
 if(catalogField){
  if(catalogField==="scope")selectedExercises.clear();
  catalogFilters[catalogField]=target.value;
  refreshCatalogSelection(true);
 }
 if(event.type==="change"&&target.name==="catalog-select"){
  if(target.checked)selectedExercises.add(target.value);
  else selectedExercises.delete(target.value);
  refreshCatalogSelection();
 }
 if(event.type==="change"&&target.name==="catalog-select-all"){
  for(const item of visibleCatalog(page()==="common")){
   if(target.checked)selectedExercises.add(item.id);
   else selectedExercises.delete(item.id);
  }
  refreshCatalogSelection(true);
 }
 if(event.type==="change"&&(target.name==="progress-exercise"||target.name==="progress-metric")){
  if(target.name==="progress-exercise")progressExercise=target.value;
  else progressMetric=target.value;
  root.querySelector("#progress-results").innerHTML=chart();
 }
 if(draft?.kind==="plan"&&target.form?.id==="editor"&&
   (event.type==="change"&&["repeatMode","frequency","weekday","until","date"].includes(target.name)||
    event.type==="input"&&target.name==="interval"))refreshSchedule(target.form,target.name==="repeatMode");
 if(event.type==="change"&&draft?.kind==="workout"&&target.form?.id==="editor"&&/^kg-\d+-0$/.test(target.name)&&target.value!==""&&target.validity.valid){
  const prefix=target.name.slice(0,-1);
  for(const field of target.form.querySelectorAll('input[name^="'+prefix+'"]')){
   if(field!==target&&field.value===""&&!field.validity.badInput)field.value=target.value;
  }
 }
 if(isAutosaved(draft)&&target.form?.id==="editor"){
  rememberForm(target.form);
  saveDraft();
 }
}
document.addEventListener("click",onClick);
document.addEventListener("input",onField);
document.addEventListener("change",onField);
function passwordInput(label,name,autocomplete) {
 return `<label class="password-field">${label}<span class="password-control"><input name="${name}" type="password" autocomplete="${autocomplete}" maxlength="128" required>
  <button type="button" class="button quiet" data-action="toggle-password" aria-pressed="false">Показать</button></span></label>`;
}
const saveButton=(label,value="")=>`<button type="submit" class="button primary" value="${value}">${label}</button>`;
function renderAuth() {
 const temporary=account?.temporary;
 root.innerHTML=`<main id="content" class="auth" tabindex="-1">
  <div class="auth-visual"><span class="auth-brand"><i aria-hidden="true"></i>Дневник тренировок</span></div>
  <section class="auth-content"><form id="access-form" class="panel stack">
  <h1>${temporary?"Смена временного пароля":"Вход в дневник"}</h1>
  ${temporary?'<p class="muted">Установи новый пароль от 12 символов.</p>'+passwordInput("Новый пароль","password","new-password")+
   passwordInput("Повтори пароль","confirm","new-password"):input("Логин","login","","text",'autocomplete="username" maxlength="48" required')+
   passwordInput("Пароль","password","current-password")}
  ${saveButton(temporary?"Сохранить пароль":"Войти")}
  ${temporary?button("logout","Выйти",{variant:"quiet"}):""}<p class="error" role="alert"></p></form></section></main>`;
}
async function submitAccess(form) {
 const values=Object.fromEntries(new FormData(form));
 if(account?.temporary){
  if(values.password!==values.confirm)throw new Error("Пароли не совпадают.");
  await request("password",{password:values.password});
 }else await request("login",values);
 await synchronize(true);
 maybeImport();
}
let syncVersion=0;
async function synchronize(redraw) {
 const version=++syncVersion;
 const state=await request("state");
 if(version!==syncVersion)return;
 account=state.account;
 if(state.diary){
  diary=state.diary;achievementHistory=state.achievementPlanHistory??[];catalog=state.exercises;sharedTemplates=state.sharedTemplates??[];exercises.clear();
  for(const item of catalog)exercises.set(item.id,item);
  for(const id of selectedExercises)if(!exercises.has(id)||exercises.get(id).removed)selectedExercises.delete(id);
  if(account.admin&&page()==="users"){
   const result=await request("accounts");
   if(version!==syncVersion)return;
   adminAccounts=result.accounts;
  }
 }
 if(redraw)render();
}
function maybeImport() {
 if(!account||account.temporary||importOffered)return;
 pendingImport=legacyRecords();
 importOffered=true;
 if(pendingImport.length){render();showImport();}
}
function showImport() {
 if(!pendingImport.length)return;
 const counts={workout:0,plan:0,template:0};
 for(const entry of pendingImport)counts[entry.kind]++;
 openDialog("Перенести записи из браузера?",`<div class="stack"><p>Записи будут доступны в аккаунте <strong>${esc(account.login)}</strong> с любого устройства.</p>
  ${statList([["Тренировки",counts.workout],["Планы",counts.plan],["Шаблоны",counts.template]])}
  <div class="actions">${button("import-now","Перенести записи",{variant:"primary"})}${button("close-dialog","Позже")}</div></div>`);
}
function accountsPage() {
 return heading("Пользователи",button("account-form","Создать аккаунт",{value:"create",variant:"primary",symbol:"plus"}))+
  panel(`<div class="list account-list">${adminAccounts.map(user=>`<div><div><strong>${esc(user.login)}</strong><small>${user.admin?"Администратор":"Участник"}</small></div>
  <div class="actions">${badge(!user.active?"Доступ отключён":user.temporary?"Временный пароль":"Активен")}
   ${user.admin?"":button("account-form","Сбросить пароль",{value:"reset",day:user.login})+
    button("access-account",user.active?"Отключить доступ":"Восстановить доступ",{value:user.login,day:user.active?"disable":"enable",variant:user.active?"danger":""})}</div></div>`).join("")}</div>`);
}
function accountForm(action,login) {
 const reset=action==="reset";
 openDialog(reset?"Сброс пароля":"Создать аккаунт",`<form id="account-form" class="stack" data-mode="${action}">
  ${input("Логин","login",login,"text",reset?"readonly":'required minlength="3" maxlength="48" autocomplete="off"')}
  ${passwordInput("Временный пароль","password","new-password")}
  <small>От 12 символов. При первом входе пользователь задаст свой пароль.</small>
  <div class="actions">${saveButton(reset?"Сбросить пароль":"Создать аккаунт")}</div><p class="error" role="alert"></p></form>`);
}
async function submitAccount(form) {
 await request("accounts",{...Object.fromEntries(new FormData(form)),action:form.dataset.mode});
 await synchronize(true);dialog.close();notify("Аккаунт обновлён");
}
function exerciseTechnique(exercise) {
 const steps=(exercise.description||"").split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const description=steps.length>1
  ? `<ol class="exercise-technique-list muted">${steps.map(step=>`<li>${esc(step)}</li>`).join("")}</ol>`
  : `<p class="muted">${esc(steps[0]||"Описание пока не добавлено.")}</p>`;
 const video=exercise.personal?null:exerciseVideo(exercise.name);
 const mobile=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  ||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 const watch=video?`<a class="button quiet" href="https://www.youtube.com/watch?v=${video}"${mobile?"":' target="_blank" rel="noopener noreferrer"'}>${icon("play")}Смотреть технику на YouTube</a>`:"";
 return `<div class="exercise-technique">${description}${watch}</div>`;
}
function exerciseDescription(exercise) {
 return `<div class="stack">${badge(exercise.archived?"В архиве":exercise.personal?"Личное":"Общий каталог")}
  <p>${esc(exercise.group)}</p>${exerciseTechnique(exercise)}</div>`;
}
function exerciseForm(scope,exercise,pickerSearch) {
 const common=scope==="common";
 const fromPicker=typeof pickerSearch==="string";
 openDialog(exercise?"Изменить упражнение":"Добавить упражнение",`<form id="exercise-form" class="stack" data-scope="${scope}" data-id="${exercise?.id||crypto.randomUUID()}" data-revision="${exercise?.revision||""}" data-from-picker="${fromPicker}">
  ${input("Название","name",exercise?.name??(pickerSearch?.trim().slice(0,100)||""),"text",'spellcheck="true" autocapitalize="sentences" required maxlength="100"')}
  <div id="exercise-suggestion" class="suggestion" hidden></div>
  ${input("Группа мышц","group",exercise?.group,"text",'required maxlength="60" list="exercise-groups"')}
  <datalist id="exercise-groups">${[...new Set(catalog.map(x=>x.group))].map(group=>`<option value="${esc(group)}"></option>`).join("")}</datalist>
  <label>Описание <textarea name="description" rows="3" maxlength="600" spellcheck="true">${esc(exercise?.description)}</textarea></label>
  ${exercise?`<label class="archive-option"><input type="checkbox" name="archived" ${exercise.archived?"checked":""}>В архиве</label>`:""}
  <small>${common?"Упражнение из общего каталога увидят все пользователи.":"Упражнение будет видно только тебе."}</small>
  <div class="actions">${saveButton(fromPicker?"Сохранить и добавить":"Сохранить")}
  ${fromPicker?button("back-to-picker","К списку упражнений",{value:pickerSearch}):button("close-dialog","Отмена")}</div><p class="error" role="alert"></p></form>`);
}
async function submitExercise(form,allowSimilar) {
 const fields=new FormData(form);
 const editor=form.dataset.fromPicker==="true"?draft:null;
 try{
  await request("exercise",{...Object.fromEntries(fields),scope:form.dataset.scope,id:form.dataset.id,
   revision:form.dataset.revision?Number(form.dataset.revision):undefined,archived:fields.has("archived"),allowSimilar});
 }catch(error){
  if(!error.result?.exercise)throw error;
  const {exercise,duplicate}=error.result;
  if(editor===draft&&editor)exercises.set(exercise.id,exercise);
  const suggestion=form.querySelector("#exercise-suggestion");
  suggestion.hidden=false;
  suggestion.innerHTML=`<strong>${esc(error.message)}</strong><p>${esc(exercise.name)} · ${exercise.archived?"В архиве":exercise.personal?"Личное":"Общий каталог"}</p><div class="actions">
   ${button("use-existing",editor?"Добавить существующее":"Открыть упражнение",{value:exercise.id,day:editor?"picker":""})}${button("edit-name","Изменить название")}
   ${duplicate?"":saveButton("Сохранить как отдельное","confirm")}</div>`;
  return;
 }
 await synchronize(!editor);
 if(editor&&editor===draft&&form.isConnected){
  if(!getExercise(form.dataset.id))throw new Error("Упражнение сохранено. Открой каталог заново, чтобы добавить его.");
  addExerciseToDraft(form.dataset.id);
  notify("Упражнение сохранено и добавлено");
 }else if(!editor){
  dialog.close();
  notify("Упражнение сохранено");
 }
}
async function boot() {
 try{await synchronize(false);}
 catch(error){
  if(error.status!==401){
   root.textContent="Дневник временно недоступен. Обнови страницу чуть позже.";
   return;
  }
 }
 render();
 maybeImport();
}
document.addEventListener("submit",async event=>{
 const form=event.target;
 if(!["editor","access-form","account-form","exercise-form"].includes(form.id))return;
 event.preventDefault();
 const control=event.submitter||form.querySelector('[type="submit"]');
 control.disabled=true;
 const alert=form.querySelector("[role=alert]");
 alert.textContent="";
 if(form.id==="editor")form.inert=true;
 try{
  if(form.id==="editor")await finishEditor(form);
  if(form.id==="access-form")await submitAccess(form);
  if(form.id==="account-form")await submitAccount(form);
  if(form.id==="exercise-form")await submitExercise(form,control.value==="confirm");
 }catch(error){
  if(error.status===401&&form.id!=="access-form"){
   account=undefined;
   if(dialog.open)dialog.close();
   render();
   notify("Войди снова, чтобы продолжить.");
  }else{
   alert.textContent=error.message;
   alert.scrollIntoView({block:"nearest"});
  }
 }finally{
  control.disabled=false;
  if(form.id==="editor")form.inert=false;
 }
});
window.addEventListener("hashchange",async()=>{
 if(isAutosaved(draft)){
  rememberForm();
  saveDraft();
 }
 selectedExercises.clear();
 Object.assign(catalogFilters,{search:"",group:"",scope:""});
 if(dialog.open)dialog.close();
 draft=undefined;
 render(true);
 if(page()==="users"&&account?.admin){
  try{await synchronize(true);}catch(error){notify(error.message);}
 }
});
window.addEventListener("pagehide",()=>{
 if(isAutosaved(draft)){
  rememberForm();
  saveDraft();
 }
});
window.addEventListener("focus",async()=>{
 if(!account||account.temporary||draft||dialog.open)return;
 try{await synchronize(true);}
 catch(error){
  if(error.status===401){account=undefined;render();}
 }
});
boot();
