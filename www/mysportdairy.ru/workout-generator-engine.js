import {typeOf,fields as trackingFields} from './smart-editor.js?v=1';
import {classification} from "./muscle-classification.js?v=20261220-anatomy2";
import {muscles,anatomicalAreas,anatomicalAreaByMuscle} from "./muscle-classification-data.js?v=20261220-anatomy2";

import {weights as roleWeight,calculate,projectMuscleLoad} from './plan-map-engine.js?v=4-anatomy2';
export const targets = muscles;
export const areaGroup=area=>'area:'+area;
const areaId=group=>typeof group==='string'&&group.startsWith('area:')&&Object.hasOwn(anatomicalAreas,group.slice(5))?group.slice(5):null;
export const groupName=group=>areaId(group)?anatomicalAreas[areaId(group)]:group;
export const groups = [...Object.keys(anatomicalAreas).map(areaGroup),"Кардио"];
export function targetMuscles(group,subgroup=''){
 const area=areaId(group);
 return Object.entries(muscles).filter(([key,m])=>(area?anatomicalAreaByMuscle[key]===area:m.group===group)&&(!subgroup||m.subgroup===subgroup));
}
export function targetAreas(target){return [...new Set((target.key?[target.key]:targetMuscles(target.group,target.subgroup).map(([k])=>k)).map(k=>anatomicalAreaByMuscle[k]).filter(Boolean))];}
export const gear = ["Собственный вес","Турник","Брусья","Гантели","Штанга","Гиря","Скамья","Стойки","Резинка","Блок","Тренажёр","Кардиотренажёр","Степ","Ролик","Фитбол","Кольца","Скакалка","Другое"];
export const weekdays = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];

const prescriptions = {
  strength:[3,5,180], muscle:[3,10,120], endurance:[2,15,75], general:[2,10,90]
};
export const nameOf = target => target.key ? muscles[target.key]?.name : target.subgroup || groupName(target.group);
const identity = target => target.key || [target.group,target.subgroup].filter(Boolean).join("/");
const subgroupKey = muscle => "sub:"+muscle.group+"/"+muscle.subgroup;
const order = (a,b) => a.localeCompare(b,"ru");
const num = (x,lo,hi) => Math.min(hi,Math.max(lo,Number(x)||lo));
const norm = name => name.toLowerCase().replaceAll("ё","е");

export function equipmentFor(exercise) {
  const name = norm(exercise.name);
  const items = new Set();
  for(const [label,re] of [
    ["Резинка",/резин|эспандер/],["Кольца",/кольцах|кольца/],["Штанга",/штанг|трэп.?гриф|ez.?гриф|ez.?штанг/],
    ["Гантели",/гантел/],["Гиря",/гир[еяьи]/],["Блок",/блок|кроссовер/],["Тренажёр",/тренажер|смите|бабочка|гравитрон|жим ногами|гакк|рычаж/],
    ["Брусья",/брусь/],["Турник",/в висе|подтягиван/],["Скамья",/скамь|скамей|гиперэкстензия/],
    ["Стойки",/с упоров/],["Степ",/степ.платформ|зашагиван/],["Ролик",/роликом/],["Фитбол",/фитбол/],["Скакалка",/скакалк/],
    ["Кардиотренажёр",/дорожк|велотренаж|степпер|эллипс|гребн.*тренаж|лыжн.*тренаж/]
  ]) if(re.test(name))items.add(label);
  if(["bench","default-incline-barbell","default-close-grip-bench","default-overhead-press","default-front-squat","squat"].includes(exercise.id))items.add("Стойки");
  if(/отягощением|с дополнительным весом/.test(name)&&!["Штанга","Гантели","Гиря"].some(x=>items.has(x)))items.add("Другое");
  if(exercise.id==="bench")items.add("Скамья");
  if(items.has("Кардиотренажёр"))items.delete("Тренажёр");
  if(/гравитрон|австралийские|кольцах/.test(name))items.delete("Турник");
  if(!items.size)items.add(/планк|приседания с собственным|отжиман.*пол|скручиван|птица.собака|мертвый жук|лодочк|ягодичный мост на полу|отжимания с опорой на колени/.test(name)?"Собственный вес":"Другое");
  return [...items];
}

function pattern(name) {
  const text = norm(name);
  for(const [key,re] of [
    ["outer-delt",/подъем.*в сторон|отведен.*рук/],["rear-delt",/обратн.*развед|обратная бабочка|развед.*наклон|тяга.*к лицу/],
    ["elbow-extension",/разгибан.*рук|французский жим/],["elbow-flexion",/сгибан.*рук|бицепс|молотков/],
    ["vertical-push",/жим.*стоя|жим.*сидя|жим арнольда|жим.*ландмайн/],["chest-push",/жим.*леж|отжиман|жим.*груди|жим.*скамь|жим одной рукой.*рычаж/],
    ["chest-fly",/сведен.*рук|разведен.*лежа|кроссовер/],["vertical-pull",/подтягиван|верхнего блока|тяга сверху.*рычаж/],
    ["hinge",/румынск|становая|тяга штанги с упоров|гиперэкстенз/],["row",/тяга.*гриф|тяга.*гантел|тяга.*блока|тяга.*пояс/],
    ["knee",/присед|выпад|жим ногами|зашаг|разгибан.*ног/],["knee-flexion",/сгибан.*ног|нордическ/],
    ["hip",/ягодичн|разведен.*ног|приведен.*ног/],["calf",/носки|икр/],["core",/планк|скручив|палоф|корпус|птица.собака/]
  ]) if(re.test(text))return key;
  return text;
}
const compound = new Set(["vertical-push","chest-push","vertical-pull","row","hinge","knee"]);
function relation(entry,target) {
  if(target.group==="Кардио")return entry.exercise.group==="Кардио"?1:0;
  if(target.key)return Math.max(0,...entry.links.filter(x=>x.key===target.key).map(x=>roleWeight[x.role]||0));
  const area=areaId(target.group), keys=new Set(targetMuscles(target.group,target.subgroup).map(([k])=>k));
  const links=entry.links.filter(x=>keys.has(x.key)||(!area&&target.subgroup&&x.key===subgroupKey(target)));
  const val=Math.max(0,...links.map(x=>roleWeight[x.role]||0));
  // Legacy targets can still select unclassified exercises by category; never override known anatomy.
  if(!area&&!target.subgroup&&!entry.links.length&&entry.exercise.group===target.group)return 1;
  return val;
}
function cleanGoals(list) {
  return [...new Map(list.filter(t=>nameOf(t)&&(!String(t.group).startsWith('area:')||areaId(t.group))).map(t=>[identity(t),t])).values()];
}
const goalKeys=t=>new Set(t.key?[t.key]:targetMuscles(t.group,t.subgroup).map(([k])=>k));
function contribution(entry,target,goals) {
  if(entry.exercise.group==="Кардио"&&target.group!=="Кардио")return 0;
  const value=relation(entry,target);
  if(!value||target.key)return value;
  const keys=goalKeys(target);
  const moreSpecific=goals.some(t=>{if(t===target||!relation(entry,t))return false;const narrower=goalKeys(t);return narrower.size>0&&narrower.size<keys.size&&[...narrower].every(k=>keys.has(k));});
  return moreSpecific?0:value;
}
function historyIndex(workouts,catalog,today) {
  const history=new Map(), recent=new Map(), byId=new Map(catalog.map(e=>[e.id,e]));
  for(const session of [...workouts].sort((a,b)=>b.date.localeCompare(a.date))){
    const age=(Date.parse(today)-Date.parse(session.date))/86400000;
    if(!Number.isFinite(age)||age<0)continue;
    for(const entry of session.items){
      const sets=entry.sets.filter(s=>!s.drop&&Number.isFinite(s.kg)&&Number.isInteger(s.reps)&&s.reps>0);
      if(!sets.length)continue;
      if(!history.has(entry.id))history.set(entry.id,{sets,difficulty:entry.difficulty,date:session.date,age});
      const e=byId.get(entry.id);
      if(age<=2&&e&&!['Кардио','Растяжка и мобильность'].includes(e.group))for(const link of classification(e)){
        recent.set(link.key,(recent.get(link.key)||0)+sets.length*(roleWeight[link.role]||0)*(1-age/3));
      }
    }
  }
  return {history,recent};
}
const movementType = ex=>ex.group==="Кардио"?"cardio":pattern(ex.name);

export function createGenerator(catalog,workouts,today,settings,goals,excluded) {
  const {history,recent}=historyIndex(settings.history?workouts:[],catalog,today);
  const goalsClean=cleanGoals(goals);
  const excludedIds=new Set(settings.excludedExercises||[]);
  const favorites=new Set(settings.favorites||[]);
  const novice=settings.level==="beginner";
  const entries=catalog.filter(ex=>!ex.archived&&!ex.removed&&ex.group!=="Растяжка и мобильность"&&!excludedIds.has(ex.id)).map(exercise=>{
    const links=classification(exercise);
    const equipment=equipmentFor(exercise);
    const move=movementType(exercise);
    return {exercise,links,equipment,move,compound:compound.has(move)};
  }).filter(e=>{
    if(settings.equipment.length&&!e.equipment.every(g=>settings.equipment.includes(g)))return false;
    if(e.move==="cardio"&&settings.type!=="mixed"&&!goalsClean.some(t=>t.group==="Кардио"))return false;
    if(novice&&/становая.*дефицит|нордическ|с отягощением|швунг|рывок/.test(norm(e.exercise.name)))return false;
    if(settings.strict&&excluded.length){
      if(!e.links.length||e.links.some(l=>l.key.startsWith("sub:")))return false;
      if(excluded.some(t=>relation(e,t)>0))return false;
    }
    return true;
  });
  const warmup=settings.autoWarmup?(Number(settings.minutes)>=60?8:Number(settings.minutes)>=30?5:3):num(settings.warmup,0,20);
  let [sets,reps,rest]=prescriptions[settings.goal]||prescriptions.general;
  if(novice)sets=Math.min(2,sets);
  if(settings.intensity==="light")sets=Math.max(1,sets-1);
  if(settings.intensity==="high"&&!novice)sets=Math.min(4,sets+1);
  if(settings.type==="circuit"){sets=Math.min(3,sets);rest=Math.min(rest,90);}
  if(settings.rest>0)rest=num(settings.rest,1,360);
  const minutes=num(settings.minutes,15,120);
  const makeItem=e=>{
    const tracking=typeOf(e.exercise);
    const previous=history.get(e.exercise.id);
    const comparable=previous?.sets.filter(s=>s.reps>=reps&&s.reps<=reps+2);
    const safe=previous?.age<=90&&!(previous.difficulty>=4)&&settings.intensity!=="light";
    const weight=tracking==="strength"&&e.move!=="cardio"&&safe&&comparable?.length?Math.min(...comparable.map(s=>s.kg)):null;
    const progression=weight!=null&&settings.goal!=="strength"&&previous.difficulty<=3&&previous.difficulty>=1&&
      comparable.every(s=>s.reps>=reps+1)?reps+1:null;
    return {id:e.exercise.id,name:e.exercise.name,equipment:e.equipment,move:e.move,group:e.exercise.group,
      tracking,sets:tracking==="strength"?(e.move==="cardio"?[{kg:null,reps:null}]:Array.from({length:sets},()=>({kg:weight,reps}))):Array.from({length:e.move==="cardio"?1:sets},()=>Object.fromEntries(trackingFields[tracking].map(k=>[k,k==="reps"?reps:null]))),
      restSeconds:rest, previous:previous?.difficulty||null, historyDate:weight!=null?previous.date:null,progression,
      related:goalsClean.filter(t=>contribution(e,t,goalsClean)>0).map(t=>({name:nameOf(t),direct:contribution(e,t,goalsClean)===1})),
      links:e.links, compound:e.compound, cardioMinutes:e.move==="cardio"?5:0};
  };
  const timeFor=item=>{
    if(item.cardioMinutes)return item.cardioMinutes;
    return (item.sets.reduce((sum,s)=>sum+(s.reps||10)*3,0)+
      Math.max(0,item.sets.filter(s=>!s.drop).length-1)*item.restSeconds)/60+1;
  };
  function decorate(items) {
    const result=items.map(({superset,supersetRest,...x})=>({...x,sets:x.sets.filter(s=>!s.drop).map(s=>({...s}))}));
    if(!novice&&(settings.superset||settings.type==="circuit")){
      for(let pos=0;pos<result.length-1;pos++){
        const a=result[pos],b=result[pos+1];
        if(a.cardioMinutes||b.cardioMinutes||a.group===b.group||a.sets.length!==b.sets.length||
          a.links.some(x=>x.role==="primary"&&b.links.some(y=>y.key===x.key&&y.role==="primary")))continue;
        a.superset=b.superset=1;
        a.supersetRest=b.supersetRest=Math.max(a.restSeconds,b.restSeconds);
        const c=result[pos+2];
        if(settings.type==="circuit"&&c&&!c.cardioMinutes&&c.sets.length===a.sets.length&&
          c.group!==a.group&&c.group!==b.group&&c.links.every(x=>x.role!=="primary"||
            ![...a.links,...b.links].some(y=>y.key===x.key&&y.role==="primary"))){
          c.superset=1;
          a.supersetRest=b.supersetRest=c.supersetRest=Math.max(c.restSeconds,a.supersetRest);
        }
        break;
      }
    }
    if(!novice&&settings.drop){
      const item=result.findLast(x=>x.tracking==="strength"&&!x.cardioMinutes&&!x.compound&&!x.superset&&x.sets.length>1);
      if(item)item.sets.push({kg:null,reps:item.sets.at(-1).reps,drop:true});
    }
    return result;
  }
  function rank(goalsDay,used,loads,distinct,variant) {
    return entries.filter(e=>!used.has(e.exercise.id)&&goalsDay.some(t=>contribution(e,t,goalsDay)>0))
      .map(e=>{
        const old=history.get(e.exercise.id);
        const benefit=goalsDay.reduce((score,t)=>{
          const effect=contribution(e,t,goalsDay);
          const preferred = (t.key==="deltoid_lateral"&&e.move==="outer-delt") ||
            (t.key==="deltoid_posterior"&&e.move==="rear-delt") ||
            (t.key==="pectoralis_major_clavicular"&&/жим.*наклонной/.test(norm(e.exercise.name))&&!/отрицател|вниз/.test(norm(e.exercise.name)));
          const benefit = effect===1?(preferred?14:10):4;
          const assigned=loads.get(identity(t))||0;
          return score+(t.priority||2)*effect*benefit/(1+assigned*.31)+(effect===1&&!assigned?8:0);
        },0);
        const fatigue=e.links.reduce((v,l)=>Math.max(v,(recent.get(l.key)||0)*(roleWeight[l.role]||0)),0);
        const unwanted=excluded.reduce((s,t)=>s+relation(e,t),0);
        const random=[...e.exercise.id].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,variant*749);
        const variation=(random%101)/100*(variant?3:0);
        return {entry:e,score:benefit + variation + (favorites.has(e.exercise.id)?2:0) +
          (old?(variant===1?2:1):0)+(e.compound&&settings.goal==="strength"?2:0) -
          fatigue*.7 - unwanted*12 - (distinct.has(e.move)?4:0) -
          (old?.difficulty>=4?1.5:0)};
      }).sort((a,b)=>b.score-a.score||order(a.entry.exercise.id,b.entry.exercise.id));
  }
  function alternatives(items,index,dayGoals=goalsClean) {
    const item=items[index];
    const current=entries.find(x=>x.exercise.id===item?.id);
    if(!current)return [];
    const goalSubset=dayGoals.filter(t=>relation(current,t)>0);
    const used=new Set(items.map(x=>x.id));
    return rank(goalSubset,used,new Map(),new Set(),0).filter(x=>goalSubset.some(t=>
      relation(x.entry,t)>=relation(current,t))&&fits(makeItem(x.entry),items.filter((_,i)=>i!==index)))
      .slice(0,8).map(x=>makeItem(x.entry));
  }
  function fits(item,items) {
    return warmup+items.reduce((sum,x)=>sum+timeFor(x),0)+timeFor(item)+(settings.drop&&!novice?1:0)<=minutes;
  }
  function generate(dayGoals=goalsClean,variant=0,locked=[],previous=[],weekMoves=[]) {
    const goalList=cleanGoals(dayGoals);
    const used=new Set(), loads=new Map(), distinct=new Set(weekMoves), result=[];
    const requested=Math.round(num(settings.count||Math.floor((minutes-warmup)/7),1,10));
    function add(entry) {
      const value=makeItem(entry);
      const item={...value,related:goalList.filter(t=>contribution(entry,t,goalList)>0)
        .map(t=>({name:nameOf(t),direct:contribution(entry,t,goalList)===1}))};
      if(used.has(item.id)||!fits(item,result))return false;
      used.add(item.id);distinct.add(entry.move);result.push(item);
      for(const target of goalList){
        const id=identity(target);
        loads.set(id,(loads.get(id)||0)+contribution(entry,target,goalList)*item.sets.filter(s=>!s.drop).length);
      }
      return true;
    }
    for(const item of locked){const entry=entries.find(e=>e.exercise.id===item.id);if(entry)add(entry);}
    const budget=Math.max(requested,result.length);
    while(result.length<budget){
      const ranked=rank(goalList,used,loads,distinct,variant).filter(x=>fits(makeItem(x.entry),result));
      if(!ranked.length)break;
      const prefer=result.length===0?ranked.find(x=>!previous.includes(x.entry.exercise.id)):null;
      add((prefer||ranked[0]).entry);
    }
    result.sort((a,b)=>Number(a.cardioMinutes>0)-Number(b.cardioMinutes>0)||Number(b.compound)-Number(a.compound));
    const items=decorate(result);
    const warnings=[];
    for(const target of goalList){
      const options=entries.filter(e=>contribution(e,target,goalList)===1);
      const direct=items.some(i=>options.some(e=>e.exercise.id===i.id));
      if(!options.length)warnings.push(!target.key&&goalList.some(t=>t.key&&t.group===target.group)
        ?"Для остальных мышц цели не хватает отдельных упражнений: "+nameOf(target)
        :"Нет подходящих целевых упражнений: "+nameOf(target));
      else if(!direct)warnings.push("В варианте нет отдельного целевого упражнения: "+nameOf(target));
    }
    if(locked.some(x=>!items.some(y=>x.id===y.id)))warnings.push("Часть закреплённых упражнений конфликтует с новыми фильтрами или временем.");
    if(items.length<requested)warnings.push("Подобрано "+items.length+" из "+requested+" упражнений. Проверь время, оборудование и ограничения.");
    if(!novice&&settings.drop&&!items.some(x=>x.sets.some(s=>s.drop)))warnings.push("Подходящего упражнения для дроп-сета в этом варианте нет.");
    if(!novice&&settings.superset&&!items.some(x=>x.superset))warnings.push("Подходящей пары для суперсета в этом варианте нет.");
    if(settings.history&&items.some(i=>i.links.some(x=>x.role==="primary"&&(recent.get(x.key)||0)>=2)))warnings.push("Часть мышц уже получала нагрузку за последние два дня.");
    return {items,warnings,warmup,minutes:estimate(items),goals:goalList};
  }
  function estimate(items){
    const paired=new Map();
    for(const item of items)if(item.superset){
      const group=paired.get(item.superset)||[];
      group.push(item);
      paired.set(item.superset,group);
    }
    const before=warmup+items.reduce((s,x)=>s+timeFor(x),0);
    const saved=[...paired.values()].reduce((s,group)=>s+(group[0].sets.length-1)*
      (group.reduce((v,i)=>v+i.restSeconds,0)-group[0].supersetRest)/60,0);
    return Math.ceil(before-saved);
  }
  return {generate,alternatives,decorate,estimate,goals:goalsClean};
}

export function weekTargets(goals,trainingDays,split,byDay={}) {
  const days=[...new Set(trainingDays)].sort((a,b)=>a-b);
  const buckets={
    upper:[["Грудь","Спина","Плечи","Руки","Предплечья и кисти","Шея","Корпус"],["Ноги","Ягодицы","Ягодицы и таз","Бёдра","Голени и стопы","Корпус","Кардио"]],
    ppl:[["Грудь","Плечи","Руки"],["Спина","Шея","Руки","Предплечья и кисти"],["Ноги","Ягодицы","Ягодицы и таз","Бёдра","Голени и стопы","Корпус","Кардио"]]
  };
  const splitGroup=t=>t.key?groupName(areaGroup(anatomicalAreaByMuscle[t.key])):groupName(t.group);
  const byGroup=Array.from(new Set(goals.map(splitGroup)));
  const assignedDays=days.map((day,index)=>{
    const forced=goals.filter(t=>byDay[identity(t)]===day);
    const rotating=goals.filter(t=>byDay[identity(t)]==null);
    const bucket=buckets[split]?.[index%buckets[split].length];
    const assigned=rotating.filter((t,i)=>{
      if(split==="custom")return i%days.length===index;
      if(split==="split")return byGroup.indexOf(splitGroup(t))%days.length===index;
      if(split==="ppl"&&splitGroup(t)==="Руки"&&t.subgroup==="Трицепс")return index%3===0;
      if(split==="ppl"&&splitGroup(t)==="Руки"&&t.subgroup)return index%3===1;
      return !bucket||bucket.includes(splitGroup(t));
    });
    return {day,goals:[...forced,...assigned]};
  });
  for (const goal of goals) {
    if (assignedDays.some(day=>day.goals.includes(goal))) continue;
    const lightest = assignedDays.reduce((min,d)=>!min||d.goals.length<min.goals.length?d:min,null);
    lightest?.goals.push(goal);
  }
  return assignedDays;
}
export function generatedLoad(items){
  // Each generated item has its own immutable link snapshot. Use an ephemeral item ID so
  // repeat entries across days retain their exact snapshot even when exercise IDs repeat.
  const entries=items.map((item,i)=>({id:String(i),name:item.name,group:item.cardioMinutes?'Кардио':item.group,muscleDetail:item.links??[]}));
  return projectMuscleLoad(calculate(items.map((item,i)=>({...item,id:String(i)})),id=>entries[Number(id)]));
}
export function summarize(items){
 return Object.fromEntries(Object.entries(generatedLoad(items).detail).map(([k,r])=>[k,{direct:r.primary,indirect:r.score-r.primary,exercises:new Set(r.exercises.map(e=>e.name))}]));
}
export function recordFrom(plan,name,id=crypto.randomUUID()) {
  return {id,name:name.trim().slice(0,120),warmupMinutes:plan.warmup,items:plan.items.map(i=>({
    id:i.id,tracking:i.tracking||"strength",sets:i.sets,restSeconds:i.restSeconds,...(i.superset?{superset:i.superset,supersetRest:i.supersetRest}:{}),
    ...(i.cardioMinutes?{cardioMinutes:i.cardioMinutes}:{})
  }))};
}
