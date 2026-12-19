import {createGenerator,gear,groups,nameOf,recordFrom,summarize,targets,weekdays,weekTargets} from "./workout-generator-engine.js?v=20261212-wizard2";
import {stagesFor,stepNames,placeNames,presets,gymChoices,availableCatalog,stepError} from "./generator-wizard.js?v=1";
import {outline,front,back} from "./plan-map-art.js?v=1";

const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const btn=(action,label,more="")=>`<button type="button" class="button" data-gen="${action}" ${more}>${esc(label)}</button>`;
const options=(choices,selected)=>choices.map(([id,label])=>`<option value="${esc(id)}" ${String(id)===String(selected)?"selected":""}>${esc(label)}</option>`).join("");
const select=(label,name,choices,v)=>`<label class="field">${label}<select name="${name}">${options(choices,v)}</select></label>`;
const check=(label,name,v)=>`<label class="gen-check"><input name="${name}" type="checkbox" ${v?"checked":""}> ${label}</label>`;
const number=(label,name,v,min,max)=>`<label class="field">${label}<input name="${name}" type="number" value="${esc(v)}" min="${min}" max="${max}" step="1" required></label>`;
const choices=values=>values.map(v=>[v,v]);
const targetId=t=>t.key||[t.group,t.subgroup].filter(Boolean).join("/");
const priority=[[1,"Поддерживающий"],[2,"Обычный"],[3,"Повышенный"]];
const splits=[["full","Всё тело"],["upper","Верх / низ"],["ppl","Жим / тяга / ноги"],["split","Мышечный сплит"],["custom","По дням"]];
const keyFrom=id=>id?.replace(/_(left|right)$/,"");
const goalName={strength:"Сила",muscle:"Мышечная масса",endurance:"Выносливость",general:"Общая подготовка"};
const scopes=new Map();
const defaultSettings={goal:"muscle",level:"beginner",type:"strength",intensity:"medium",minutes:45,rest:0,warmup:5,count:"",equipment:[],
  superset:false,drop:false,history:true,strict:true,autoWarmup:true,favorites:[],excludedExercises:[],split:"full",days:[0,2,4],weeks:1};
const metric=v=>(Math.round(v*10)/10).toLocaleString("ru");
const plus=(date,delta)=>new Date(Date.parse(date)+delta*86400000).toISOString().slice(0,10);

function readState(scope,coach) {
  if(scopes.has(scope))return scopes.get(scope);
  let saved;
  try { if(!coach)saved=JSON.parse(localStorage.getItem("lift-generator-v1:"+scope)); } catch {}
  const state={settings:{...defaultSettings,...saved?.settings},goals:saved?.goals??[],excluded:saved?.excluded??[],
    byDay:saved?.byDay??{},advanced:!!saved?.advanced,weekly:!!saved?.weekly,start:saved?.start,flow:saved?.flow==="detail"?"detail":"quick",place:Object.hasOwn(placeNames,saved?.place)?saved.place:(saved?.settings?.equipment?.length?"custom":"any"),gymId:typeof saved?.gymId==="string"?saved.gymId:"",step:saved?.step==="result"?"review":saved?.step||"start",visited:Array.isArray(saved?.visited)?saved.visited:["start"],plans:[],choice:0,day:0,locks:new Map(),counter:0};
  scopes.set(scope,state);
  return state;
}
export function clearGenerator(){scopes.clear();}
export function mountGenerator(host,{catalog,workouts,scope,coach,today,onEdit,onDetails,onProgress,onWeek,onPreferences,onGyms}) {
  if(!host)return;
  const state=readState(scope,coach);
  const settings=state.settings;
  if(!state.start||state.start<today)state.start=today;
  if(coach&&state.place==="gym")state.place="any";
  if(!stagesFor(state.flow,state.weekly).includes(state.step))state.step="start";
  let gyms=[],gymStatus="idle",gymRequest=0;
  const selectedGym=()=>gymStatus==="ready"?gyms.find(x=>x.id===state.gymId):null;
  const sourceCatalog=()=>availableCatalog(catalog,state.place,selectedGym());
  const engineSettings=()=>({...settings,equipment:state.place==="gym"?[]:settings.equipment});
  const catalogAvailable=catalog.filter(e=>!e.archived&&!e.removed).sort((a,b)=>a.name.localeCompare(b.name,"ru"));
  const persist=()=>{
    if(!coach)try{localStorage.setItem("lift-generator-v1:"+scope,JSON.stringify({settings,goals:state.goals,excluded:state.excluded,byDay:state.byDay,advanced:state.advanced,weekly:state.weekly,start:state.start,flow:state.flow,place:state.place,gymId:state.gymId,step:state.step,visited:state.visited}));}catch{}
  };
  host.innerHTML=`<section class="panel gen-wizard stack"><header class="gw-header"><div><small>Конструктор 2.0</small><h2 data-gw-heading tabindex="-1">Формат</h2></div><span class="pill" data-gw-count></span></header><nav class="gw-rail" data-gw-rail aria-label="Этапы подбора"></nav><form class="stack" data-gen-form novalidate><section class="stack" data-gw-step="start"><h2>Что создаём?</h2><input name="weekly" type="checkbox" ${state.weekly?"checked":""} hidden><div class="gw-choices"><button type="button" class="gw-choice" data-gen="mode" data-value="single" aria-pressed="${!state.weekly}"><strong>Одна тренировка</strong><small>Подбор на сегодня или выбранный день</small></button><button type="button" class="gw-choice" data-gen="mode" data-value="weekly" aria-pressed="${state.weekly}"><strong>Программа тренировок</strong><small>Несколько тренировок в неделю</small></button></div><h3>Режим подбора</h3><div class="gw-choices"><button type="button" class="gw-choice" data-gen="flow" data-value="quick" aria-pressed="${state.flow==='quick'}"><strong>Быстрый подбор</strong><small>Мышцы, место и время. Остальное — из настроек.</small></button><button type="button" class="gw-choice" data-gen="flow" data-value="detail" aria-pressed="${state.flow==='detail'}"><strong>Подробный подбор</strong><small>Цели, ограничения, нагрузка и расписание.</small></button></div><small>Параметры сохраняются в этом браузере для собственного аккаунта.</small></section>
    <section class="stack" data-gw-step="muscles"><h3>Выбери целевые мышцы</h3><div class="gw-body-grid"><div class="gw-body"><div class="gw-chips"><button type="button" class="button" data-gen="bodyView" data-value="front" aria-pressed="true">Спереди</button><button type="button" class="button" data-gen="bodyView" data-value="back" aria-pressed="false">Сзади</button></div><div data-gw-body></div></div><div class="stack"><div class="gw-muscle-chips" data-gw-groups></div><small>Нажми группу мышц или область на силуэте.</small></div></div><details class="gen-section"><summary>Уточнить мышцы, приоритеты и исключения</summary><div class="stack">
    <div class="actions">${btn("basic","По группам",'aria-pressed="'+!state.advanced+'"')}${btn("advanced","Точно по мышцам",'aria-pressed="'+state.advanced+'"')}</div>
    <div data-gen-targets></div></div></details><div data-gen-selected></div>
    <div class="gen-toolbar"><button type="button" class="button" data-gen="atlas">Выбрать на 3D-атласе</button></div><div data-gw-atlas-target><div data-gen-atlas hidden></div></div></section>
    <section class="stack" data-gw-step="goal"><h3>Цель и опыт</h3><div class="gen-fields">
    ${select("Цель","goal",Object.entries(goalName),settings.goal)}
    ${select("Уровень подготовки","level",[["beginner","Начальный"],["intermediate","Средний"],["advanced","Продвинутый"]],settings.level)}
    ${select("Формат","type",[["strength","Силовая"],["circuit","Круговая"],["mixed","Смешанная"]],settings.type)}
    </div><small>Для начального уровня сложные интенсивные методы пропускаются.</small></section>
    <section class="stack" data-gw-step="place"><h3>Где тренируемся?</h3><div class="gw-choices" data-gw-places></div><div class="stack" data-gw-gym hidden><label class="field">Зал<select name="selectedGym"></select></label><p class="muted" data-gw-gym-note></p></div><div data-gw-custom hidden><div class="gen-fields">${gear.map(g=>`<label class="gen-check"><input type="checkbox" name="equipment" value="${esc(g)}" ${settings.equipment.includes(g)?"checked":""}> ${g}</label>`).join("")}</div></div></section>
    <section class="stack" data-gw-step="load"><h3>Сколько времени есть?</h3><div class="gw-chips">${[20,30,45,60,90].map(t=>btn("minutes",t+" мин",'data-value="'+t+'" aria-pressed="'+(Number(settings.minutes)===t)+'"')).join("")}</div><div class="gen-fields">
    ${number("Время, мин","minutes",settings.minutes,15,120)}
    ${select("Интенсивность","intensity",[["light","Лёгкая"],["medium","Средняя"],["high","Высокая"]],settings.intensity)}
    </div>${check("Учитывать тренировочную историю","history",settings.history)}
    <details class="gen-section"><summary>Дополнительная нагрузка и предпочтения</summary><div class="stack"><div class="gen-fields">
    <label class="field">Упражнений <input name="count" type="number" min="1" max="10" value="${esc(settings.count)}" placeholder="Автоматически"></label>
    ${check("Подобрать разминку автоматически","autoWarmup",settings.autoWarmup)}${number("Разминка вручную, мин","warmup",settings.warmup,0,20)}
    ${number("Отдых, с (0 — авто)","rest",settings.rest,0,360)}
    </div>
    
    ${check("Строго исключать известную нежелательную нагрузку","strict",settings.strict)}
    ${check("Включить суперсет, если есть подходящая пара","superset",settings.superset)}
    ${check("Включить дроп-сет, если есть подходящее упражнение","drop",settings.drop)}
    <small>Для начального уровня интенсивные методы пропускаются. Для дроп-сета вес облегчённого подхода нужно указать самостоятельно.</small>
    <label class="field">Любимые упражнения<select name="favorites" multiple size="4">${catalogAvailable.map(e=>`<option value="${esc(e.id)}" ${settings.favorites.includes(e.id)?"selected":""}>${esc(e.name)}</option>`).join("")}</select></label>
    <label class="field">Исключённые упражнения<select name="excludedExercises" multiple size="4">${catalogAvailable.map(e=>`<option value="${esc(e.id)}" ${settings.excludedExercises.includes(e.id)?"selected":""}>${esc(e.name)}</option>`).join("")}</select></label>
    ${onPreferences?`<div class="actions">${btn("savePrefs","Сохранить настройки в аккаунте")}${btn("loadPrefs","Загрузить настройки аккаунта")}</div>`:""}
    </div></details>
    </section>
    <section class="stack" data-gw-step="schedule"><h3>В какие дни тренируемся?</h3><div class="stack" data-gen-program hidden>
    <div class="gen-fields">${select("Распределение","split",splits,settings.split)}${number("Недели","weeks",settings.weeks,1,12)}<label class="field">Начало программы<input name="start" type="date" value="${esc(state.start||today)}" min="${esc(today)}" required></label></div>
    <div class="actions">${weekdays.map((d,i)=>`<label class="gen-check"><input type="checkbox" name="days" value="${i}" ${settings.days.includes(i)?"checked":""}> ${d}</label>`).join("")}</div><div data-gen-day-targets></div></div></section>
    <section class="stack" data-gw-step="review"><h3>Всё правильно?</h3><div class="stack" data-gw-review></div></section></form>
    <section data-gen-output class="stack" aria-label="Результат подбора" hidden></section><div data-gw-atlas-result hidden></div>
    <p class="error" data-gen-error role="alert"></p><footer class="gw-footer"><button type="button" class="button" data-gen="prev">Назад</button><button type="button" class="button quiet" data-gen="restart">С начала</button><button type="button" class="button primary" data-gen="next">Далее</button></footer></section>`;
  const form=host.querySelector("form");
  const el=sel=>host.querySelector(sel);
  const output=el("[data-gen-output]");
  const message=t=>{el("[data-gen-error]").textContent=t;};
  let work, atlasView, atlasPick, atlasDeep=false, atlasModel="male", atlasHeat=null;
  let requestNo=0;
  let targetsGroup=groups[0],targetsSub="",targetsKey="";
  const result=()=>state.plans[state.choice]?.[state.day];
  const outputItems=()=>result()?.items??[];
  const signature=()=>JSON.stringify([settings,state.goals,state.excluded,state.byDay,state.weekly,state.start,state.place,state.gymId,state.place==="gym"?[...(selectedGym()?.links.keys()??[])].sort():null]);
  const stale=()=>state.generated&&(state.generated.signature!==signature()||state.place==="gym"&&!selectedGym());
  function reflectStale(){
    const note=el("[data-gen-stale]");
    if(note)note.hidden=!stale();
  }

  const steps=()=>stagesFor(state.flow,state.weekly);
  const closeAtlas=()=>{el("[data-gen-atlas]").hidden=true;requestNo++;atlasView?.dispose();atlasView=null;atlasHeat=null;};
  function paintPlaces(){
    const choices=[["any","Любой зал","Без ограничений по оборудованию"],["home","Дома","Гантели, резинки, собственный вес"],["bodyweight","Без оборудования","Только собственный вес"],["custom","Свой набор","Выбери доступные виды оборудования"],...(onGyms?[["gym","Мой зал","Только подтверждённые связи с упражнениями"]]:[])];
    el("[data-gw-places]").innerHTML=choices.map(([id,label,desc])=>'<button type="button" class="gw-choice" data-gen="place" data-value="'+id+'" aria-pressed="'+(state.place===id)+'"><strong>'+label+'</strong><small>'+desc+'</small></button>').join("");
    el("[data-gw-custom]").hidden=state.place!=="custom";
    el("[data-gw-gym]").hidden=state.place!=="gym";
    const sel=form.elements.selectedGym;
    sel.innerHTML=options([["","Выбери зал"],...gyms.map(x=>[x.id,x.name+" · "+x.links.size+" упр."])],state.gymId);
    sel.disabled=gymStatus!=="ready"||!gyms.length;
    const gym=selectedGym();
    el("[data-gw-gym-note]").textContent=gymStatus==="loading"?"Загружаем оборудование…":gymStatus==="error"?"Оборудование недоступно. Повтори загрузку или выбери другой режим.":gym?gym.machines+" подтверждённых тренажёров · "+gym.links.size+" упражнений. Учитывается только известное оборудование.":gymStatus==="ready"?(gyms.length?"Выбери зал.":"Нет доступных клубов. Введи код администратора в разделе «Мой зал» или выбери другой режим."): "Сначала загрузим список залов.";
    if(gymStatus==="error")el("[data-gw-gym-note]").append(" ",Object.assign(document.createElement("button"),{type:"button",className:"button",textContent:"Повторить"}));
    const retry=el("[data-gw-gym-note] button");if(retry)retry.dataset.gen="reloadGyms";
  }
  async function loadGyms(){
    if(!onGyms)return;
    const token=++gymRequest;gymStatus="loading";paintPlaces();reflectStale();
    try{const data=await onGyms();if(token!==gymRequest||!host.isConnected)return;gyms=gymChoices(data,catalog);gymStatus="ready";}
    catch{if(token!==gymRequest||!host.isConnected)return;gyms=[];gymStatus="error";}
    paintPlaces();reflectStale();if(state.step==="review")paintReview();if(state.step==="result")paintResult();
  }
  let bodyView="front";
  const regionGroups={neck:"Спина",chestUpper:"Грудь",chest:"Грудь",frontDelt:"Плечи",sideDelt:"Плечи",biceps:"Руки",brachialis:"Руки",brachioradialis:"Руки",flexors:"Руки",serratus:"Корпус",abs:"Корпус",obliques:"Корпус",sartorius:"Ноги",adductors:"Ноги",quadOuter:"Ноги",quadCenter:"Ноги",quadInner:"Ноги",shin:"Ноги",calfOuter:"Ноги",soleus:"Ноги",trapUpper:"Спина",trapMiddle:"Спина",trapLower:"Спина",rearDelt:"Плечи",infra:"Плечи",teres:"Спина",lats:"Спина",erectors:"Спина",triceps:"Руки",extensors:"Руки",gluteMed:"Ноги",gluteMax:"Ноги",hamOuter:"Ноги",hamInner:"Ноги",calfInner:"Ноги"};
  function paintBody(){
    const selected=new Set(state.goals.map(t=>t.group));
    const paths=Object.entries(bodyView==="front"?front:back).map(([id,path])=>`<path d="${path}" class="gw-region ${selected.has(regionGroups[id])?"gw-selected":""}" data-gen="groupChip" data-value="${regionGroups[id]}"/>`).join("");
    const half=`<path d="${outline}" fill="#55545d" stroke="#82818a" stroke-width="1.5"/>${paths}`;
    el("[data-gw-body]").innerHTML=`<svg viewBox="0 0 260 590" role="img" aria-label="Схема мышечных групп ${bodyView==="front"?"спереди":"сзади"}"><ellipse cx="130" cy="36" rx="26" ry="33" fill="#777781"/>${half}<g transform="translate(260 0) scale(-1 1)">${half}</g></svg>`;
    host.querySelectorAll('[data-gen="bodyView"]').forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.value===bodyView)));
  }
  function paintGroups(){
    el("[data-gw-groups]").innerHTML=[...new Set([...groups,...catalog.map(e=>e.group)])].filter(Boolean).map(group=>'<button type="button" class="button" data-gen="groupChip" data-value="'+esc(group)+'" aria-pressed="'+state.goals.some(t=>t.group===group&&!t.key&&!t.subgroup)+'">'+esc(group)+'</button>').join("");
    paintBody();
  }
  function paintReview(){
    const rows=[["Формат",state.weekly?"Программа · "+settings.weeks+" нед.":"Одна тренировка","start"],["Цель и опыт",goalName[settings.goal]+" · "+({beginner:"Начальный",intermediate:"Средний",advanced:"Продвинутый"}[settings.level]||""),"goal"],["Мышцы",state.goals.map(nameOf).join(", ")||"Не выбраны","muscles"],["Оборудование",state.place==="gym"?(selectedGym()?.name||"Зал не выбран"):placeNames[state.place]+(state.place==="custom"?" · "+settings.equipment.join(", "):""),"place"],["Нагрузка",settings.minutes+" мин · "+({light:"лёгкая",medium:"средняя",high:"высокая"}[settings.intensity]||"")+" · "+(settings.history?"с историей":"без истории"),"load"],...(state.weekly?[["Расписание",settings.days.map(d=>weekdays[d]).join(", ")+" · "+state.start,"schedule"]]:[])];
    el("[data-gw-review]").innerHTML=rows.map(([label,value,step])=>'<div class="gw-review-row"><div><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div><button type="button" class="button quiet" data-gen="editStep" data-value="'+step+'">Изменить</button></div>').join("");
  }
  let returnToReview=false;
  function showStep(step=state.step,focus=false){
    if(!steps().includes(step))step="start";
    if(step==="result"&&!state.plans.length)step="review";
    if(step!==state.step)closeAtlas();
    state.step=step;state.visited=[...new Set([...state.visited,step])];
    const list=steps(),i=list.indexOf(step);
    for(const node of form.querySelectorAll("[data-gw-step]"))node.hidden=!(node.dataset.gwStep===step||step==="quickload"&&["place","load"].includes(node.dataset.gwStep));
    form.hidden=step==="result";output.hidden=step!=="result";
    el("[data-gw-atlas-result]").hidden=step!=="result";
    el("[data-gw-heading]").textContent=stepNames[step];el("[data-gw-count]").textContent="Шаг "+(i+1)+" из "+list.length;
    el("[data-gw-rail]").innerHTML=list.map((key,n)=>'<button type="button" class="gw-step" data-gen="jump" data-value="'+key+'" '+(n>i&&!state.visited.includes(key)?'disabled':'')+(key===step?' aria-current="step"':'')+'><span>'+(n+1)+'</span><small>'+stepNames[key]+'</small></button>').join("");
    el('[data-gen="prev"]').hidden=i===0;el('[data-gen="next"]').textContent=step==="review"?"Подобрать тренировку":step==="result"?"Подобрать заново":returnToReview?"К проверке":"Далее";
    if(step==="review")paintReview();
    if(step==="result")paintResult();
    if(["place","quickload"].includes(step)){paintPlaces();if(state.place==="gym"&&gymStatus==="idle")loadGyms();}
    if(step==="muscles")paintGroups();
    persist();
    if(focus){el("[data-gw-heading]").focus({preventScroll:true});host.scrollIntoView({block:"start"});}
  }
  function validateStep(step){return stepError(step,state,selectedGym(),today);}
  function nextStep(){
    collect();message("");
    const list=steps(),step=state.step;
    if(step==="review"||step==="result"){
      for(const key of list.filter(x=>x!=="result"&&x!=="review")){
        const err=validateStep(key);if(err){showStep(key,true);message(err);return;}
      }
      createVariants();return;
    }
    const error=validateStep(step);if(error){message(error);return;}
    if(returnToReview){returnToReview=false;showStep("review",true);return;}
    showStep(list[list.indexOf(step)+1],true);
  }

  function paintPicker(){
    const choicesByGroup=Object.values(targets).filter(m=>m.group===targetsGroup);
    const subs=[...new Set(choicesByGroup.map(m=>m.subgroup))];
    const keys=Object.entries(targets).filter(([,m])=>m.group===targetsGroup&&(!targetsSub||m.subgroup===targetsSub));
    el("[data-gen-targets]").innerHTML=`<div class="gen-fields">${select("Группа","targetGroup",choices([...new Set([...groups,...catalog.map(e=>e.group)])]),targetsGroup)}
    ${state.advanced?select("Подгруппа","targetSub",[["","Вся группа"],...choices(subs)],targetsSub)+select("Мышца или часть","targetKey",[["","Без уточнения"],...keys.map(([k,m])=>[k,m.name])],targetsKey):""}
    ${select("Приоритет","priority",priority,2)}</div><div class="actions">${btn("add","Добавить цель")}${state.advanced?btn("exclude","Исключить нагрузку"):""}</div>`;
    for(const mode of ["basic","advanced"])el('[data-gen="'+mode+'"]').setAttribute("aria-pressed",String((mode==="advanced")===state.advanced));
  }
  function paintTargets(){
    el("[data-gen-selected]").innerHTML=[...state.goals.map(t=>[t,"goal"]),...state.excluded.map(t=>[t,"exclude"])].map(([t,type])=>
      `<div class="gen-tag"><span>${type==="exclude"?"Исключить: ":""}${esc(nameOf(t))}</span>${type==="goal"?`<select data-priority="${esc(targetId(t))}" aria-label="Приоритет — ${esc(nameOf(t))}">${options(priority,t.priority)}</select>`:""}${btn("remove","Убрать",'data-kind="'+type+'" data-key="'+esc(targetId(t))+'"')}</div>`).join("")||"<small>Добавь хотя бы одну целевую группу или мышцу.</small>";
    paintGroups();
    el("[data-gen-program]").hidden=!state.weekly;
    el("[data-gen-day-targets]").innerHTML=state.weekly?state.goals.map(t=>`<label class="field">${esc(nameOf(t))}<select data-gen-day-for="${esc(targetId(t))}">${options([["","Распределить автоматически"],...settings.days.map(d=>[d,weekdays[d]])],state.byDay[targetId(t)]??"")}</select></label>`).join(""):"";
  }
  function addTarget(type,target){
    if(!nameOf(target))return;
    if(type==="goal")state.excluded=state.excluded.filter(x=>targetId(x)!==targetId(target));
    else state.goals=state.goals.filter(x=>targetId(x)!==targetId(target));
    const list=type==="goal"?state.goals:state.excluded;
    const i=list.findIndex(x=>targetId(x)===targetId(target));
    if(i<0)list.push(target);else list[i]=target;
    paintTargets();persist();reflectStale();
  }
  function collect(){
    const f=new FormData(form);
    for(const field of ["goal","level","type","intensity","minutes","count","rest","warmup","split","weeks"])settings[field]=f.get(field);
    for(const field of ["history","superset","drop","strict","autoWarmup"])settings[field]=f.has(field);
    for(const field of ["equipment","favorites","excludedExercises"])settings[field]=f.getAll(field);
    settings.days=f.getAll("days").map(Number);
    if(state.place!=="custom")settings.equipment=presets[state.place]??[];
    host.querySelectorAll('[data-gen="minutes"]').forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.value)===Number(settings.minutes))));
    for(const [id,d] of Object.entries(state.byDay))if(!settings.days.includes(d))delete state.byDay[id];
    state.start=f.get("start");
    state.weekly=f.has("weekly");
    form.elements.warmup.readOnly=settings.autoWarmup;
    persist();reflectStale();
  }
  function createVariants(){
    message("");
    if(!state.goals.length){message("Добавь хотя бы одну цель.");return;}
    if(state.weekly&&(!settings.days.length||!state.start)){message("Укажи дату начала и дни тренировок.");return;}
    if(!settings.autoWarmup&&Number(settings.warmup)>=Number(settings.minutes)){message("Разминка должна быть короче тренировки.");return;}
    if(state.generated?.signature!==signature())state.locks.clear();
    work=createGenerator(sourceCatalog(),workouts,today,engineSettings(),state.goals,state.excluded);
    const chosen=state.weekly?weekTargets(work.goals,settings.days,settings.split,state.byDay):[{day:-1,goals:work.goals}];
    const previous=state.plans.map(variant=>variant[0]?.items[0]?.id).filter(Boolean);
    state.plans=[];
    for(let i=0;i<3;i++){
      const usedMoves=[];
      const plans=chosen.map(row=>{
        const lockKey=i+"/"+row.day;
        const plan=work.generate(row.goals,(state.counter+i)%101,state.locks.get(lockKey)||[],i?state.plans.map(v=>v.find(p=>p.day===row.day)?.items[0]?.id).filter(Boolean):previous,usedMoves);
        usedMoves.push(...plan.items.map(x=>x.move));
        return {...plan,id:crypto.randomUUID(),day:row.day};
      });
      state.plans.push(plans);
    }
    state.counter++;
    state.generated={weekly:state.weekly,start:state.start,weeks:Number(settings.weeks)||1,goal:settings.goal,signature:signature()};
    state.choice=state.day=0;
    showStep("result",true);
  }
  function resultName(plan){
    const labels=plan.goals.map(nameOf);
    return (labels.join(" · ")||goalName[state.generated.goal]||"Тренировка")+ (plan.day<0?"":" · "+weekdays[plan.day]);
  }
  function paintResult(){
    const plan=result();
    if(!plan)return;
    const week=state.generated.weekly;
    const rows=state.plans[state.choice];
    const lockKey=state.choice+"/"+plan.day;
    const locks=state.locks.get(lockKey)||[];
    const equivalent=state.plans.every(v=>v.map(p=>p.items.map(x=>x.id).join()).join("|")===rows.map(p=>p.items.map(x=>x.id).join()).join("|"));
    output.innerHTML=`<h3>Варианты тренировки</h3><p class="gen-warnings" data-gen-stale hidden>Настройки изменились. Подбери тренировку заново перед заменой упражнений или сохранением.</p><div class="actions">${state.plans.map((_,i)=>btn("variant","Вариант "+(i+1),'data-index="'+i+'" aria-pressed="'+(i===state.choice)+'"')).join("")}</div>
    ${equivalent?"<small>При этих настройках варианты совпали. Чтобы расширить выбор, измени доступное оборудование или цели.</small>":""}
    ${week?`<div class="actions">${rows.map((p,i)=>btn("day",weekdays[p.day]+" · "+p.items.length,'data-index="'+i+'" aria-pressed="'+(i===state.day)+'"')).join("")}</div>`:""}
    <div class="gen-summary"><strong>${esc(resultName(plan))}</strong><span>≈ ${plan.minutes} мин · ${plan.items.length} упражнений · ${plan.items.reduce((n,x)=>n+x.sets.filter(s=>!s.drop).length,0)} подх.</span></div>${state.place==="gym"?`<small>Оборудование: ${esc(selectedGym()?.name||"зал недоступен")}. Только подтверждённые связи.</small>`:""}
    ${plan.warmup?`<p>Разминка · ${plan.warmup} мин. Начни с лёгкого движения. Перед «${esc(plan.items.find(x=>x.compound)?.name||plan.items[0]?.name||"первым упражнением")}» сделай 1–2 пробных подхода с комфортной нагрузкой в пределах этого времени.</p>`:""}
    ${plan.warnings.length?`<ul class="gen-warnings">${plan.warnings.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}
    <div class="stack">${plan.items.map((item,i)=>`<article class="gen-item">
    <strong>${esc(item.name)}</strong><small>${esc(item.equipment.join(" · "))}${item.previous?" · сложность в истории "+item.previous+"/5":""}</small>
    <span>${item.cardioMinutes?item.cardioMinutes+" мин кардио":item.sets.filter(s=>!s.drop).length+" подх. · "+(item.sets[0].reps!=null?item.sets[0].reps+" повт.":item.sets[0].seconds!=null?item.sets[0].seconds+" с":"показатели уточни")+(item.restSeconds?" · отдых "+item.restSeconds+" с":"")}${item.superset?" · группа "+item.superset+" · отдых "+item.supersetRest+" с после круга":""}${item.sets.some(s=>s.drop)?" · дроп-сет, вес уточни":""}</span>
    ${item.historyDate?`<small>Из истории ${esc(item.historyDate)} · ${item.sets[0].kg} кг</small>`:""}
    ${item.progression?`<small>В прошлом выполнено ${item.progression} повторений с этим весом. Можно повторить этот результат.</small>`:""}
    <small>${item.related.map(x=>esc(x.name)+(x.direct?" · целевая":" · дополнительная")).join(" / ")}</small>
    ${state.place==="gym"?`<small>${esc((selectedGym()?.links.get(item.id)??[]).join(" · "))}</small>`:""}<details class="gw-item-menu"><summary>${locks.some(x=>x.id===item.id)?"Закреплено · ":""}Действия с упражнением</summary><div class="actions">${btn("lock",locks.some(x=>x.id===item.id)?"Открепить":"Закрепить",'data-index="'+i+'"')}${btn("swap","Заменить",'data-index="'+i+'"')}${btn("info","Техника",'data-index="'+i+'"')}${btn("progress","Прогресс",'data-index="'+i+'"')}</div><div data-gen-alts="${i}"></div></details></article>`).join("")}</div>
    ${plan.items.length?`<div class="stack">${btn("workout","Начать тренировку")}<div class="actions">${btn("heat","Карта нагрузки")}${btn("edit","В каталог тренировок")}${week?"":btn("calendar","В план")}</div></div>`:""}
    ${week&&rows.some(r=>r.items.length)?`<div class="actions">${btn("weekHeat","Нагрузка за неделю")}${btn("calendarWeek","Добавить программу в план")}</div>`:""}<div data-gen-calendar></div>`;
    reflectStale();
    if(atlasHeat)paintAtlasLoad();
  }
  function paintAtlasLoad(){
    const items=atlasHeat==="week"?state.plans[state.choice].flatMap(p=>p.items):outputItems();
    const load=summarize(items);
    const values=Object.fromEntries(Object.entries(load).map(([k,v])=>[k,v.direct+v.indirect]));
    updateAtlas(values,load);
  }
  async function updateAtlas(values,load){
    const box=el("[data-gen-atlas]");
    if(box.hidden)return;
    const id=++requestNo;
    try{
      const {viewer}=await import("./avatar/scene.js?v=20261204-generator1");
      if(id!==requestNo||!host.isConnected)return;
      atlasView??=viewer(box.querySelector(".avatar-view"),region=>{
        atlasPick=region;atlasHeat?paintAtlasLoad():updateAtlas();
      });
      const structures=await atlasView.update({model:atlasModel},null,atlasHeat?"load":"anatomy",values?{muscleScores:values}:{},atlasPick,atlasDeep,"low");
      if(id!==requestNo||!host.isConnected)return;
      const key=keyFrom(atlasPick);
      const m=Object.hasOwn(targets,key)?targets[key]:null;
      const stats=load?.[key];
      const details=box.querySelector("[data-gen-atlas-info]");
      details.innerHTML=m?`<p><strong>${esc(m.name)}</strong> · ${esc(m.latin)}</p>
      ${stats?`<small>Прямые подходы ${stats.direct} · взвешенный косвенный объём ${metric(stats.indirect)} · ${esc([...stats.exercises].join(", "))}</small>`:atlasHeat?"<small>Для этой мышцы размеченной нагрузки нет.</small>":""}
      ${atlasHeat?"":`<div class="actions">${btn("targetAtlas","Добавить цель")}${btn("excludeAtlas","Исключить нагрузку")}</div>`}`:
      `<p>${atlasHeat?"Нажми мышцу, чтобы открыть расчёт. Цвет отражает условную нагрузку по каталогу.":"Нажми мышцу на модели или выбери её в списке."}</p>`;
      box.querySelector("[name=atlasMuscle]").innerHTML=options([["","Выбери мышцу"],
        ...(structures||[]).filter(s=>s.deep===atlasDeep).map(s=>[s.id,s.name+" · "+s.side])],atlasPick);
    }catch{
      box.querySelector("[data-gen-atlas-info]").textContent="Атлас недоступен. Выбери мышцу в выпадающем списке генератора.";
    }
  }
  function openAtlas(heat=null){
    atlasHeat=heat;
    const box=el("[data-gen-atlas]");
    el(heat?"[data-gw-atlas-result]":"[data-gw-atlas-target]").append(box);
    if(box.hidden){
      box.hidden=false;
      box.innerHTML=`<div class="gen-fields">${select("Модель","atlasModel",[["male","Мужская"],["female","Женская"]],atlasModel)}
      ${select("Слой","atlasLayer",[["surface","Поверхностный"],["deep","Глубокий"]],atlasDeep?"deep":"surface")}
      ${select("Мышца атласа","atlasMuscle",[["","Загрузка…"]],"")}</div>
      <div class="actions">${btn("front","Спереди")}${btn("back","Сзади")}${btn("closeAtlas","Скрыть атлас")}</div>
      <div class="avatar-view"></div><div data-gen-atlas-info aria-live="polite"></div>`;
    }
    heat?paintAtlasLoad():updateAtlas();
    box.scrollIntoView({block:"nearest"});
  }
  const observer=new MutationObserver(()=>{
    if(host.isConnected)return;
    observer.disconnect();requestNo++;atlasView?.dispose();
  });
  observer.observe(document.querySelector("#app")??document.body,{childList:true,subtree:true});
  form.addEventListener("submit",event=>{event.preventDefault();nextStep();});
  host.addEventListener("change",event=>{
    const f=event.target;
    if(f.name==="selectedGym"){state.gymId=f.value;persist();reflectStale();paintPlaces();return;}
    if(f.dataset.priority!==undefined){
      const target=state.goals.find(x=>targetId(x)===f.dataset.priority);
      if(target)target.priority=Number(f.value);persist();reflectStale();return;
    }
    if(f.dataset.genDayFor!==undefined){
      if(f.value==="")delete state.byDay[f.dataset.genDayFor];
      else state.byDay[f.dataset.genDayFor]=Number(f.value);
      persist();reflectStale();return;
    }
    if(f.name==="targetGroup"||f.name==="targetSub"){
      if(f.name==="targetGroup"){targetsGroup=f.value;targetsSub="";}
      else targetsSub=f.value;
      targetsKey="";paintPicker();form.elements.namedItem(f.name).focus();return;
    }
    if(f.name==="targetKey"){targetsKey=f.value;return;}
    if(f.name==="atlasModel"||f.name==="atlasLayer"||f.name==="atlasMuscle"){
      if(f.name==="atlasModel")atlasModel=f.value;
      if(f.name==="atlasLayer")atlasDeep=f.value==="deep";
      atlasPick=f.name==="atlasMuscle"?f.value:undefined;
      atlasHeat?paintAtlasLoad():updateAtlas();return;
    }
    collect();if(["weekly","days"].includes(f.name))paintTargets();
  });
  host.addEventListener("click", async event=>{
    const b=event.target.closest("[data-gen]");if(!b)return;
    const {gen:action,index:key}=b.dataset;
    const index=Number(key), plan=result(), items=outputItems(), item=items[index];

    if(action==="next"){nextStep();return;}
    if(action==="prev"){collect();returnToReview=false;message("");showStep(steps()[Math.max(0,steps().indexOf(state.step)-1)],true);return;}
    if(action==="restart"){collect();returnToReview=false;state.visited=["start"];state.locks.clear();state.plans=[];state.generated=null;message("");showStep("start",true);return;}
    if(action==="jump"||action==="editStep"){
      collect();let step=b.dataset.value;
      if(step==="goal"&&state.flow==="quick"){state.flow="detail";step="goal";}
      if(state.flow==="quick"&&["place","load"].includes(step))step="quickload";
      if(action==="jump"&&!state.visited.includes(step)&&steps().indexOf(step)>steps().indexOf(state.step))return;
      returnToReview=action==="editStep";message("");showStep(step,true);return;
    }
    if(action==="mode"||action==="flow"){
      if(action==="mode")form.elements.weekly.checked=b.dataset.value==="weekly";
      else state.flow=b.dataset.value==="detail"?"detail":"quick";
      collect();state.visited=["start"];returnToReview=false;
      el('[data-gen="mode"][data-value="single"]').setAttribute("aria-pressed",String(!state.weekly));
      el('[data-gen="mode"][data-value="weekly"]').setAttribute("aria-pressed",String(state.weekly));
      for(const x of host.querySelectorAll('[data-gen="flow"]'))x.setAttribute("aria-pressed",String(x.dataset.value===state.flow));
      paintTargets();showStep("start");return;
    }
    if(action==="place"){
      const value=b.dataset.value;if(!Object.hasOwn(placeNames,value)||value==="gym"&&!onGyms)return;
      state.place=value;const list=presets[value]??[];
      if(value!=="custom")for(const x of form.querySelectorAll('[name="equipment"]'))x.checked=list.includes(x.value);
      collect();paintPlaces();if(value==="gym"&&gymStatus!=="ready")loadGyms();return;
    }
    if(action==="reloadGyms"){loadGyms();return;}
    if(action==="minutes"){form.elements.minutes.value=b.dataset.value;collect();return;}
    if(action==="bodyView"){bodyView=b.dataset.value==="back"?"back":"front";paintBody();return;}
    if(action==="groupChip"){
      const group=b.dataset.value;
      if(state.goals.some(t=>t.group===group&&!t.key&&!t.subgroup)){state.goals=state.goals.filter(t=>!(t.group===group&&!t.key&&!t.subgroup));delete state.byDay[group];paintTargets();persist();reflectStale();}
      else addTarget("goal",{group,subgroup:"",key:"",priority:2});
      return;
    }

    if(action==="savePrefs"||action==="loadPrefs"){
      if(!onPreferences)return;
      b.disabled=true;
      try{
        if(action==="savePrefs"){
          collect();
          await onPreferences({settings,goals:state.goals,excluded:state.excluded,byDay:state.byDay,advanced:state.advanced});
          message("Настройки сохранены в аккаунте.");
        }else{
          const data=(await onPreferences()).preferences;
          if(!data){message("В аккаунте пока нет настроек генератора.");return;}
          for(const [name,value] of Object.entries(data.settings)){
            const fields=[...form.querySelectorAll('[name="'+name+'"]')];
            for(const f of fields){
              if(f.multiple){for(const option of f.options)option.selected=value.includes(option.value);}
              else if(f.type==="checkbox")f.checked=Array.isArray(value)?value.includes(name==="days"?Number(f.value):f.value):!!value;
              else f.value=String(value);
            }
          }
          state.goals=data.goals;state.excluded=data.excluded;state.byDay=data.byDay;state.advanced=data.advanced;state.place=data.settings.equipment?.length?"custom":"any";
          collect();paintPlaces();paintPicker();paintTargets();message("Настройки аккаунта загружены.");
        }
      }catch(e){message(e.message);}finally{b.disabled=false;}
      return;
    }
    if(action==="basic"||action==="advanced"){state.advanced=action==="advanced";paintPicker();persist();return;}
    if(["any","home","bodyweight"].includes(action)){
      const list=action==="home"?["Собственный вес","Гантели","Резинка"]:action==="bodyweight"?["Собственный вес"]:[];
      host.querySelectorAll('[name="equipment"]').forEach(x=>{x.checked=list.includes(x.value);});collect();return;
    }
    if(action==="add"||action==="exclude"){
      const m=state.advanced&&targetsKey?targets[targetsKey]:null;
      addTarget(action==="add"?"goal":"exclude",{group:m?.group||targetsGroup,subgroup:m?.subgroup||(state.advanced?targetsSub:""),key:m?targetsKey:"",priority:Number(form.elements.priority.value)});
      return;
    }
    if(action==="remove"){
      const key=b.dataset.key;
      if(b.dataset.kind==="goal"){state.goals=state.goals.filter(x=>targetId(x)!==key);delete state.byDay[key];}
      else state.excluded=state.excluded.filter(x=>targetId(x)!==key);
      paintTargets();persist();reflectStale();return;
    }
    if(["atlas","heat","weekHeat"].includes(action)){
      if(action==="atlas"){state.advanced=true;persist();}
      paintPicker();openAtlas(action==="weekHeat"?"week":action==="heat"?"day":null);return;
    }
    if(action==="closeAtlas"){closeAtlas();return;}
    if(action==="front"||action==="back"){atlasView?.angle(action==="front"?0:180);return;}
    if(action==="targetAtlas"||action==="excludeAtlas"){
      const key=keyFrom(atlasPick),m=targets[key];
      if(m)addTarget(action==="targetAtlas"?"goal":"exclude",{group:m.group,subgroup:m.subgroup,key,priority:Number(form.elements.priority.value)});
      return;
    }
    if(action==="variant"||action==="day"){
      if(action==="variant"){state.choice=index;state.day=0;}else state.day=index;
      paintResult();return;
    }
    if(!plan)return;
    if(stale()&&["lock","swap","edit","workout","calendar","calendarWeek","confirmWeek"].includes(action)){
      reflectStale();el("[data-gen-stale]")?.scrollIntoView({block:"nearest"});return;
    }
    if(action==="lock"&&item){
      const key=state.choice+"/"+plan.day;
      const old=state.locks.get(key)||[];
      const wasLocked=old.some(x=>x.id===item.id);
      state.locks.set(key,wasLocked?old.filter(x=>x.id!==item.id):[...old,item]);paintResult();return;
    }
    if(action==="swap"&&item){
      work??=createGenerator(sourceCatalog(),workouts,today,engineSettings(),state.goals,state.excluded);
      const alt=work.alternatives(items,index,plan.goals);
      const box=el('[data-gen-alts="'+index+'"]');
      box.replaceChildren();
      if(!alt.length){box.textContent="Подходящих замен с текущими ограничениями нет.";return;}
      for(const row of alt){
        const replacement=document.createElement("button");
        replacement.type="button";replacement.className="button";replacement.textContent=row.name;
        replacement.addEventListener("click",()=>{
          const key=state.choice+"/"+plan.day;
          state.locks.set(key,(state.locks.get(key)||[]).filter(x=>x.id!==item.id));
          const newItems=items.map((e,i)=>i===index?row:{...e,superset:undefined,supersetRest:undefined});
          plan.items=work.decorate(newItems);plan.minutes=work.estimate(plan.items);
          plan.id=crypto.randomUUID();paintResult();
        });box.append(replacement);
      }
      return;
    }
    if(action==="info"&&item){onDetails(item.id);return;}
    if(action==="progress"&&item){onProgress(item.id);return;}
    if(["edit","workout","calendar"].includes(action)&&items.length){
      const kind=action==="edit"?"template":action==="workout"?"workout":"plan";
      onEdit(kind,recordFrom(plan,resultName(plan)),state.generated.start);return;
    }
    if(action==="calendarWeek"){
      if(!navigator.onLine){message("Для сохранения плана потребуется подключение.");return;}
      const field=el("[data-gen-calendar]");
      if(!field.querySelector("[data-gen=confirmWeek]")){
        const n=state.plans[state.choice].filter(r=>r.items.length).length*state.generated.weeks;
        field.innerHTML=`<p>Добавить занятий в календарь: ${n}. Пустые дни будут пропущены.</p>${btn("confirmWeek","Подтвердить добавление")}`;
      }
      return;
    }
    if(action==="confirmWeek"){
      b.disabled=true;message("");
      const {start,weeks}=state.generated;
      const first=(new Date(start+"T12:00:00Z").getUTCDay()+6)%7;
      const rows=state.plans[state.choice].filter(row=>row.items.length).map(row=>{
        const date=plus(start,(row.day-first+7)%7);
        const until=plus(date,(weeks-1)*7);
        return {...recordFrom(row,resultName(row),row.id),date,...(weeks>1?{recurrence:{frequency:"weekly",interval:1,weekdays:[row.day],until}}:{})};
      });
      try{await onWeek(rows);}catch(e){message(e.message);b.disabled=false;}
    }
  });
  form.elements.warmup.readOnly=settings.autoWarmup;
  paintPicker();paintTargets();paintPlaces();showStep(state.step);if(state.place==="gym"&&gymStatus==="idle")loadGyms();
}
