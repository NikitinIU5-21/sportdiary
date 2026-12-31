// UI workflow and strict equipment availability. No server preference schema changes.
export const stagesFor=(flow,weekly)=>["start",...(flow==="detail"?["goal"]:[]),"muscles",...(flow==="detail"?["place","load"]:["quickload"]),...(weekly?["schedule"]:[]),"review","result"];
export const stepNames={start:"Формат",goal:"Цель и опыт",muscles:"Мышцы",place:"Оборудование",load:"Нагрузка",quickload:"Место и время",schedule:"Расписание",review:"Проверка",result:"Результат"};
export const placeNames={any:"Любой зал",home:"Дома",bodyweight:"Без оборудования",custom:"Свой набор",gym:"Мой зал"};
export const presets={any:[],home:["Собственный вес","Гантели","Резинка"],bodyweight:["Собственный вес"]};
export function gymChoices(data,catalog){
 const ids=new Set(catalog.filter(e=>!e.archived&&!e.removed&&!e.personal).map(e=>e.id));
 return (Array.isArray(data?.gyms)?data.gyms:[]).filter(g=>g&&!g.archived&&typeof g.id==="string").map(g=>{
  const machines=(Array.isArray(data?.machines)?data.machines:[]).filter(m=>m&&m.gymId===g.id&&!m.archived&&m.verified===true&&Array.isArray(m.exerciseIds));
  const links=new Map(),accessories=new Map();
  for(const m of machines)for(const id of m.exerciseIds)if(ids.has(id)){
    const list=links.get(id)??[];links.set(id,list);
    if(m.displayClass==='standard_loadable_plate'&&!(m.displayExerciseIds??[]).includes(id))continue;
    if(['dumbbell','standard_loadable_plate'].includes(m.displayClass)){
      const key=id+'|'+m.displayClass;
      if(!accessories.has(key))accessories.set(key,{id,type:m.displayClass,weights:new Set()});
      const w=m.characteristics?.weight_kg;
      if(m.quantity>0&&typeof w==='number'&&Number.isFinite(w)&&w>0)accessories.get(key).weights.add(w);
    }else list.push(m.name);
  }
  for(const {id,type,weights} of accessories.values()){
   const values=[...weights].sort((a,b)=>a-b).map(w=>w.toLocaleString('ru-RU'));
   links.get(id).push((type==='dumbbell'?'Гантели':'Диски (блины)')+(values.length?' ('+values.join(', ')+' кг)':''));
  }
  return {id:g.id,name:g.name,links,machines:machines.length};
 });
}
export function availableCatalog(catalog,place,gym){if(place!=="gym")return catalog;return gym?catalog.filter(e=>!e.archived&&!e.removed&&!e.personal&&gym.links.has(e.id)):[];}
export function stepError(step,state,gym,today){
 const s=state.settings;
 const number=(v,min,max)=>v!==""&&v!=null&&Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
 if(step==="muscles"&&!state.goals.length)return "Выбери хотя бы одну мышечную группу или мышцу.";
 if(["place","quickload"].includes(step)){
  if(state.place==="gym"&&(!gym||!gym.links.size))return "Выбери зал с подтверждёнными упражнениями. Без данных об оборудовании подбор по залу невозможен.";
  if(state.place==="custom"&&!s.equipment.length)return "Выбери хотя бы один вид оборудования.";
 }
 if(["load","quickload"].includes(step)){
  if(!number(s.minutes,15,120))return "Продолжительность — от 15 до 120 минут.";
  if(s.count!==""&&s.count!=null&&!number(s.count,1,10))return "Количество упражнений — от 1 до 10 или автоматически.";
  if(!number(s.rest,0,360))return "Отдых — от 0 до 360 секунд.";
  if(!s.autoWarmup&&(!number(s.warmup,0,20)||Number(s.warmup)>=Number(s.minutes)))return "Разминка должна быть короче тренировки (0–20 минут).";
 }
 if(step==="schedule"&&state.weekly&&(!s.days.length||!number(s.weeks,1,12)||!/^\d{4}-\d{2}-\d{2}$/.test(state.start??"")||state.start<today||!Number.isFinite(Date.parse(state.start))))return "Укажи будущую дату начала, дни и длительность программы (1–12 недель).";
 return "";
}
