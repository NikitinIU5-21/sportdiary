// Compatibility is evidence-based, not a claim that the gym inventory is exhaustive.
import {match,typeOf,fields} from './smart-editor.js?v=3-anatomy2';
import {audited} from './smart-catalog.js?v=1';
import {gymChoices} from './generator-wizard.js?v=2-category258';
const noGearIds=new Set(['ext-95f1f26afd87386cf136','ext-b4dbc60ac0a37cfa194c','ext-c75b6403c9c20473d108','ext-7ef989768a47fd38ea16','ext-68cf116a8d4da01e3177','ext-b256e814c5d1eccdc2aa','ext-90ba7b81310203173d66','ext-03a848f33fe191756b57','ext-fe3d2b6e1543aaa9e995','ext-535ee67c3355ab84be77','ext-a1847397377b84544b52','ext-96adfec299a0f8cc1f5c','default-reverse-crunch','ext-b6d65693345902172e81']);
const active=e=>e&&!e.archived&&!e.removed;
export function isNoGearExercise(e,metadata=audited){
 if(!active(e)||e.personal)return false;
 const entry=Object.hasOwn(metadata,e.id)?metadata[e.id]:null;
 return noGearIds.has(e.id)||(entry?.equipment==='bodyweight'&&entry.name===e.name);
}
export function readTrainingGym(scope,storage){
 if(!scope)return '';
 try{return (storage??globalThis.localStorage).getItem('lift.workout-gym-fit:'+scope)||'';}catch{return '';}
}
export function saveTrainingGym(scope,id,storage){
 if(!scope)return false;
 try{const store=storage??globalThis.localStorage,key='lift.workout-gym-fit:'+scope;if(id)store.setItem(key,id);else store.removeItem(key);return true;}catch{return false;}
}
export function fitGyms(data,catalog){
 if(!Array.isArray(data?.gyms)||!Array.isArray(data?.machines))throw Error('Некорректный справочник залов.');
 return gymChoices({...data,machines:data.machines.filter(m=>Number.isInteger(m?.quantity)&&m.quantity>0)},catalog);
}
export function workoutFit(source,catalog,gym,{existing=[],compare=match,tracking=typeOf}={}){
 const byId=new Map(catalog.filter(active).map(e=>[e.id,e]));
 const available=e=>active(e)&&!e.personal&&(isNoGearExercise(e)||!!gym?.links.has(e.id));
 const taken=new Set([...existing,...source.items.map(i=>i.id)]);
 const rows=source.items.map(item=>{
  const e=byId.get(item.id);
  if(existing.includes(item.id))return {item,status:'duplicate',alternatives:[]};
  if(!e)return {item,status:'unavailable',alternatives:[]};
  if(available(e))return {item,status:'fit',alternatives:[],machines:gym?.links.get(item.id)??[]};
  if(!gym||e.personal||item.sets.some(s=>s.drop))return {item,status:'unknown',alternatives:[]};
  const type=item.tracking??'strength';
  // Keep the tracking contract of the original set and do not suggest another
  // exercise already present in the template or the current draft.
  const alternatives=[...byId.values()].filter(b=>!taken.has(b.id)&&available(b)&&tracking(b)===type&&compare(e,b).level==='high').sort((a,b)=>a.name.localeCompare(b.name,'ru')||a.id.localeCompare(b.id));
  return {item,status:'unknown',alternatives};
 });
 // Maximum matching avoids assigning the same alternative twice.
 const assigned=new Map();
 function allocate(index,seen){
  for(const candidate of rows[index].alternatives){
   if(seen.has(candidate.id))continue;seen.add(candidate.id);
   const other=assigned.get(candidate.id);
   if(other===undefined||allocate(other,seen)){assigned.set(candidate.id,index);return true;}
  }
  return false;
 }
 rows.forEach((row,i)=>{if(row.status==='unknown')allocate(i,new Set());});
 for(const [id,index] of assigned){const row=rows[index];row.status='replace';row.replacement=byId.get(id);row.machines=gym?.links.get(id)??[];}
 const counts={fit:0,replace:0,unknown:0,unavailable:0,duplicate:0};
 for(const row of rows)counts[row.status]++;
 const total=rows.length-counts.duplicate;
 const status=!total?'empty':counts.unknown||counts.unavailable?'unknown':counts.replace?'adapt':'fit';
 return {rows,counts,total,status};
}
export function adaptedWorkout(source,result){
 if(!['fit','adapt'].includes(result.status))throw Error('Не все упражнения проверены.');
 const items=result.rows.filter(r=>r.status!=='duplicate').map(r=>{
  const item=structuredClone(r.item);
  if(r.status==='replace'){
   item.id=r.replacement.id;
   item.tracking=item.tracking??'strength';
   item.sets=item.sets.map(s=>Object.fromEntries(fields[item.tracking].map(k=>[k,k==='reps'?s[k]??null:null])));
  }
  for(const set of item.sets)delete set.completed;
  delete item.comment;delete item.difficulty;
  return item;
 });
 // A supersetted exercise already present in the draft can be skipped;
 // never carry an incomplete superset into the existing append machinery.
 for(const item of items)if(item.superset&&items.filter(i=>i.superset===item.superset).length!==source.items.filter(i=>i.superset===item.superset).length){
  const group=item.superset;
  for(const other of items)if(other.superset===group){delete other.superset;delete other.supersetRest;}
 }
 return {...source,items};
}
