import { occurrenceDates, recurrenceWeekday } from './recurrence.js';
export const levels = ['Старт','В ритме','Привычка','Дисциплина','Характер','Ветеран зала'].map((name,i)=>({name,number:i+1,target:[0,5,15,30,60,100][i]}));
export const categories = [
 {id:'streak',name:'Без пропусков',unit:'нед.',targets:[2,4,8,12],description:'Завершённые недели подряд, в которых выполнен весь план. Недели без плана не прибавляют серию.'},
 {id:'count',name:'Тренировок за плечами',unit:'трен.',targets:[10,25,50,100],description:'Количество завершённых тренировок за всё время.'},
 {id:'strength',name:'Стал сильнее',unit:'упр.',targets:[1,3,5,10],description:'Упражнения, в которых улучшен предыдущий лучший вес при тех же повторах или число повторов при том же весе.'}
];
export const metals=['Бронза','Серебро','Золото','Платина'];
const plus=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
const monday=date=>plus(date,-recurrenceWeekday(date));
const key=(id,date)=>JSON.stringify([id,date]);
export const defaultThresholds = {levels:levels.map(l=>l.target),...Object.fromEntries(categories.map(c=>[c.id,c.targets.slice()]))};
export function calculateAchievements(diary, today, history=[], thresholds=defaultThresholds){
 const configuredLevels=levels.map((l,i)=>({...l,target:thresholds.levels[i]}));
 const workouts=diary.workouts.filter(w=>w.date<=today).slice().sort((a,b)=>a.date.localeCompare(b.date)||(a.createdAt||'').localeCompare(b.createdAt||'')||a.id.localeCompare(b.id));
 const dates={count:[],strength:[],streak:[]}, best=new Map(), improved=new Set();
 for(const w of workouts){
  dates.count.push(w.date);
  for(const item of w.items){
   const state=best.get(item.id)||{weights:new Map(),reps:new Map()};
   const sets=item.sets.filter(s=>Number.isFinite(s.kg)&&Number.isInteger(s.reps)&&s.reps>0);
   if(!improved.has(item.id)&&sets.some(s=>(state.weights.has(s.reps)&&s.kg>state.weights.get(s.reps))||(state.reps.has(s.kg)&&s.reps>state.reps.get(s.kg)))){
    improved.add(item.id);dates.strength.push(w.date);
   }
   for(const s of sets){
    state.weights.set(s.reps,Math.max(s.kg,state.weights.get(s.reps)??-1));
    state.reps.set(s.kg,Math.max(s.reps,state.reps.get(s.kg)??0));
   }
   best.set(item.id,state);
  }
 }
 const slots=new Map(), cutoffs=new Map(), weeks=new Map();
 const add=(plan,from,until)=>{
  for(const date of occurrenceDates(plan.date,plan.recurrence)){
   if((!from||date>=from)&&(!until||date<until))slots.set(key(plan.id,date),{id:plan.id,date});
  }
 };
 for(const {plan,until} of history){add(plan,cutoffs.get(plan.id),until);cutoffs.set(plan.id,until);}
 for(const plan of diary.plans)add(plan,cutoffs.get(plan.id));
 const done=new Map(workouts.filter(w=>w.planId&&w.planDate).map(w=>[key(w.planId,w.planDate),w]));
 const currentWeek=monday(today);
 for(const [k,slot] of slots){
  const week=monday(slot.date);
  if(week>=currentWeek)continue;
  const list=weeks.get(week)||[];
  const w=done.get(k);
  list.push(!!w&&monday(w.date)===week);
  weeks.set(week,list);
 }
 let streak=0, longest=0;
 for(const [week,results] of [...weeks].sort(([a],[b])=>a.localeCompare(b))){
  if(results.every(Boolean)){
   streak++;
   if(streak>longest){longest=streak;dates.streak.push(plus(week,6));}
  } else streak=0;
 }
 const values={count:workouts.length,strength:improved.size,streak:longest};
 const medals=categories.flatMap(c=>thresholds[c.id].map((target,i)=>({...c,target,tier:i,metal:metals[i],key:c.id+'-'+i,value:values[c.id],earned:values[c.id]>=target,date:dates[c.id][target-1]||null})));
 const level=configuredLevels.filter(l=>l.target<=values.count).at(-1);
 return {level,next:configuredLevels[level.number]||null,medals,values,streak,longest,hasPlan:slots.size>0};
}
