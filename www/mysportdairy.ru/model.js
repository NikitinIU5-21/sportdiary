import { occurrenceDates } from "./recurrence.js";

const dateSort = (a,b) => b.date.localeCompare(a.date) || (b.createdAt||"").localeCompare(a.createdAt||"");

export const sortedWorkouts = diary => diary.workouts.slice().sort(dateSort);

export function plannedDates(diary) {
 const done=new Set(diary.workouts.filter(row=>row.planId).map(row=>JSON.stringify([row.planId,row.planDate])));
 return diary.plans.flatMap(plan=>occurrenceDates(plan.date,plan.recurrence)
  .filter(date=>!done.has(JSON.stringify([plan.id,date])))
  .map(date=>({date,plan}))).sort((a,b)=>a.date.localeCompare(b.date));
}

export function lastExercise(diary,id,date,except) {
 return sortedWorkouts(diary).filter(row=>row.date<=date&&row.id!==except)
  .flatMap(row=>row.items).find(item=>item.id===id)??null;
}
export function lastSets(diary,id,date,except) {
 return lastExercise(diary,id,date,except)?.sets||[];
}

export function fillMissingSets(diary,items,date) {
 return items.map(item=>{
  const previous=lastSets(diary,item.id,date);
  return {...item,sets:item.sets.map((set,index)=>({
   ...set,...Object.fromEntries((({strength:["kg","reps"],reps:["reps"],time:["seconds"],weightedTime:["kg","seconds"],cardio:["seconds","meters"],carry:["kg","seconds","meters"],timedReps:["seconds","reps"]})[item.tracking||"strength"]).map(k=>[k,set[k]??previous[index]?.[k]??null]))
  }))};
 });
}

export function workoutStats(workout) {
 const sets=workout.items.flatMap(item=>item.sets);
 return { sets:sets.length, reps:sets.reduce((n,set)=>n+(set.reps??0),0),
  volume:sets.reduce((n,set)=>n+(set.kg??0)*(set.reps??0),0),
  seconds:sets.reduce((n,set)=>n+(set.seconds??0),0), meters:sets.reduce((n,set)=>n+(set.meters??0),0), weight:sets.reduce((n,set)=>Math.max(n,set.kg??0),0) };
}

export function exerciseProgress(diary,id,metric) {
 return sortedWorkouts(diary).reverse().flatMap(workout=>{
  const item=workout.items.find(entry=>entry.id===id);
  const sets=item?.sets;
  if (!sets?.length) return [];
  if(metric==="difficulty")return Number.isInteger(item.difficulty)&&item.difficulty>=1&&item.difficulty<=5
   ? [{date:workout.date,value:item.difficulty,comment:item.comment}] : [];
  if(metric==="seconds"&&!sets.some(s=>s.seconds!=null)||metric==="meters"&&!sets.some(s=>s.meters!=null)||metric==="weight"&&!sets.some(s=>s.kg!=null)||metric==="reps"&&!sets.some(s=>s.reps!=null)||metric==="volume"&&!sets.some(s=>s.kg!=null&&s.reps!=null))return [];
  const best=sets.reduce((a,b)=>b.kg>a.kg||b.kg===a.kg&&b.reps>a.reps?b:a);
  const numbers=workoutStats({items:[{sets}]});
  return [{date:workout.date,value:numbers[metric],reps:best.reps,comment:item.comment}];
 });
}
