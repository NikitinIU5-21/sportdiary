import {classification,mobilityKind,mobilityMuscleRole} from './muscle-classification.js?v=20261220-anatomy2';
import {muscles,anatomicalAreaByMuscle,anatomicalAreas} from './muscle-classification-data.js?v=20261220-anatomy2';
import {occurrenceDates} from './recurrence.js';
export const weights={primary:1,secondary:.5,stabilizer:.25};
export const roleNames={primary:'Основная',secondary:'Вспомогательная',stabilizer:'Стабилизатор',group:'Только группа'};
export const zones={
 chestUpper:['Верх груди','Грудь',['pectoralis_major_clavicular']],
 chest:['Грудь','Грудь',['pectoralis_major_sternocostal','pectoralis_major_abdominal']],
 frontDelt:['Передняя дельта','Плечи',['deltoid_anterior']],
 sideDelt:['Средняя дельта','Плечи',['deltoid_lateral']],
 rearDelt:['Задняя дельта','Плечи',['deltoid_posterior']],
 biceps:['Бицепс','Руки',['biceps_brachii_long','biceps_brachii_short']],
 brachialis:['Плечевая мышца','Руки',['brachialis']],
 triceps:['Трицепс','Руки',['triceps_long','triceps_lateral','triceps_medial']],
 flexors:['Сгибатели предплечья','Руки',['flexor_carpi_radialis','palmaris_longus_muscle','flexor_digitorum_profundus']],
 extensors:['Разгибатели предплечья','Руки',['extensor_digitorum','extensor_carpi_radialis_longus']],
 brachioradialis:['Плечелучевая','Руки',['brachioradialis_muscle']],
 abs:['Прямая мышца живота','Корпус',['rectus_abdominis']],
 obliques:['Наружные косые','Корпус',['external_oblique']],
 serratus:['Передняя зубчатая','Грудь',['serratus_anterior']],
 neck:['Грудино-ключично-сосцевидная','Корпус',['sternocleidomastoid']],
 quadCenter:['Прямая мышца бедра','Ноги',['rectus_femoris']],
 quadOuter:['Латеральная широкая','Ноги',['vastus_lateralis']],
 quadInner:['Медиальная широкая','Ноги',['vastus_medialis']],
 adductors:['Приводящие бедра','Ноги',['adductor_longus','adductor_magnus','gracilis']],
 sartorius:['Портняжная','Ноги',['sartorius']],
 shin:['Передняя большеберцовая','Ноги',['tibialis_anterior']],
 trapUpper:['Верх трапеции','Спина',['trapezius_upper']],
 trapMiddle:['Средняя трапеция','Спина',['trapezius_middle']],
 trapLower:['Низ трапеции','Спина',['trapezius_lower']],
 lats:['Широчайшие','Спина',['latissimus_dorsi']],
 teres:['Большая круглая','Спина',['teres_major']],
 infra:['Подостная','Плечи',['infraspinatus']],
 erectors:['Разгибатели спины','Спина',['iliocostalis_lumborum','longissimus_thoracis']],
 gluteMax:['Большая ягодичная','Ноги',['gluteus_maximus']],
 gluteMed:['Средняя ягодичная','Ноги',['gluteus_medius']],
 hamOuter:['Двуглавая бедра','Ноги',['biceps_femoris_long','biceps_femoris_short']],
 hamInner:['Медиальные мышцы задней поверхности бедра','Ноги',['semitendinosus','semimembranosus']],
 calfOuter:['Латеральная головка икроножной','Ноги',['gastrocnemius_lateral']],
 calfInner:['Медиальная головка икроножной','Ноги',['gastrocnemius_medial']],
 soleus:['Камбаловидная','Ноги',['soleus']]
};
export const zoneArea=Object.fromEntries(Object.entries(zones).map(([z,[,,keys]])=>[z,anatomicalAreaByMuscle[keys[0]]]));
export const zoneFor=new Map(Object.entries(zones).flatMap(([z,[,,keys]])=>keys.map(k=>[k,z])));
export const dateShift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
export const weekStart=d=>dateShift(d,-((new Date(d).getUTCDay()+6)%7));
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function validRange(from,to){return validDate(from)&&validDate(to)&&from<=to&&(Date.parse(to)-Date.parse(from))/86400000<=365;}
export function periodRange(day,period,cycle){if(period==='day')return [day,day];if(period==='cycle'&&validRange(...cycle))return cycle;const start=weekStart(day);return [start,dateShift(start,6)];}
export function collect(diary,from,to,mode){
 if(!validRange(from,to))return [];
 const includes=d=>validDate(d)&&d>=from&&d<=to;
 if(mode==='fact')return (diary.workouts??[]).filter(w=>includes(w.date)).flatMap(w=>w.items??[]);
 return (diary.plans??[]).flatMap(p=>occurrenceDates(p.date,p.recurrence).filter(includes).flatMap(()=>p.items??[]));
}
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:0;
const empty=()=>({sets:0,score:0,reps:0,volume:0,seconds:0,meters:0,exercises:new Map()});
function metrics(sets){
 const m={sets:0,reps:0,volume:0,seconds:0,meters:0};
 for(const s of sets){if(!s.drop)m.sets++;m.reps+=pos(s.reps);m.volume+=pos(s.kg)*pos(s.reps);m.seconds+=pos(s.seconds);m.meters+=pos(s.meters);}
 return m;
}
function strongest(map,key,role){if(!map.has(key)||weights[role]>weights[map.get(key)])map.set(key,role);}
function add(target,key,role,m,item,name){
 const r=target.get(key)??empty();target.set(key,r);const score=m.sets*(weights[role]??1);
 for(const k of ['sets','reps','volume','seconds','meters'])r[k]+=m[k];r.score+=score;
 const id=JSON.stringify([item.id,role]),e=r.exercises.get(id)??{name,role,sets:0,score:0,reps:0,volume:0,seconds:0,meters:0};r.exercises.set(id,e);for(const k of ['sets','reps','volume','seconds','meters'])e[k]+=m[k];e.score+=score;
}
export function calculate(items,getExercise){
 const groups=new Map(),areas=new Map(),detail=new Map(),surface=new Map(),unmapped=[],total=empty();let classifiedSets=0;
 const mobility={sets:0,seconds:0,reps:0,classifiedSets:0,groups:new Set(),areas:new Set(),stretchAreas:new Set(),motionAreas:new Set(),stretchGroups:new Set(),motionGroups:new Set(),unmapped:[],byKind:{stretch:0,mobility:0,unknown:0}};
 const cardio={intervals:0,seconds:0,meters:0,classifiedIntervals:0,groups:new Set(),areas:new Set(),unmapped:[]};
 for(const item of items){
  const m=metrics(item.sets??[]);if(!m.sets)continue;
  const e=getExercise(item.id),name=e?.name??'Недоступное упражнение',group=e?.group??(item.tracking==='cardio'?'Кардио':'Без группы'),links=classification(e),exact=new Map(),groupRoles=new Map(),areaRoles=new Map(),zoneRoles=new Map();
  if(group==='Растяжка и мобильность'){
   mobility.sets+=m.sets;mobility.seconds+=m.seconds;mobility.reps+=m.reps;
   mobility.byKind[mobilityKind(e)??'unknown']+=m.sets;
   const known=links.filter(l=>Object.hasOwn(muscles,l.key));
   if(known.length)mobility.classifiedSets+=m.sets;
   for(const l of known){const g=muscles[l.key].group,role=mobilityMuscleRole(e,l.key,l.role);mobility.groups.add(g);const a=anatomicalAreaByMuscle[l.key];if(a)mobility.areas.add(a);if(role==='stretch'){mobility.stretchGroups.add(g);if(a)mobility.stretchAreas.add(a);}if(role==='motion'){mobility.motionGroups.add(g);if(a)mobility.motionAreas.add(a);}}
   if(!known.length||known.length!==links.length)mobility.unmapped.push({name,sets:m.sets,partial:known.length>0});
   continue;
  }
  if(group==='Кардио'){
   cardio.intervals+=m.sets;cardio.seconds+=m.seconds;cardio.meters+=m.meters;
   const known=links.filter(l=>Object.hasOwn(muscles,l.key));
   if(known.length)cardio.classifiedIntervals+=m.sets;
   for(const l of known){cardio.groups.add(muscles[l.key].group);const a=anatomicalAreaByMuscle[l.key];if(a)cardio.areas.add(a);}
   if(!known.length||known.length!==links.length)cardio.unmapped.push({name,intervals:m.sets,partial:known.length>0});
   continue;
  }
  for(const k of ['sets','reps','volume','seconds','meters'])total[k]+=m[k];
  for(const {key,role} of links){if(!Object.hasOwn(weights,role))continue;if(Object.hasOwn(muscles,key)){strongest(exact,key,role);strongest(groupRoles,muscles[key].group,role);const a=anatomicalAreaByMuscle[key];if(a)strongest(areaRoles,a,role);const zone=zoneFor.get(key);if(zone)strongest(zoneRoles,zone,role);}else if(key.startsWith('sub:')){const region=key.slice(4).split('/')[0];strongest(groupRoles,region,role);}}
  if(!exact.size||links.some(l=>!Object.hasOwn(muscles,l.key)))unmapped.push({name,sets:m.sets,partial:exact.size>0});
  if(exact.size)classifiedSets+=m.sets;
  if(!groupRoles.size)groupRoles.set(group,'group');
  for(const [key,role] of exact)add(detail,key,role,m,item,name);
  for(const [key,role] of zoneRoles)add(surface,key,role,m,item,name);
  for(const [key,role] of groupRoles)add(groups,key,role,m,item,name);
  for(const [key,role] of areaRoles)add(areas,key,role,m,item,name);
 }
 return {groups,areas,detail,surface,total,classifiedSets,unmapped,cardio,mobility};
}
export function level(score,max){return score<=0?0:score/max<=.25?1:score/max<=.5?2:score/max<=.75?3:4;}
export const loadColors=['#484850','#f1b3ba','#ed7887','#e83b53','#ad122b'];
export const loadLabels=['Нет учтённой','Низкая','Средняя','Высокая','Очень высокая'];
export const loadMax=values=>Math.max(0,...values)||1;
export const loadColor=(score,max)=>loadColors[level(score,max)];
export const baseMuscleId=id=>String(id??'').replace(/_(left|right)$/,'');
export function calculatePeriodLoad(workouts,getExercise,end,days){
 if(!validDate(end)||!Number.isInteger(days)||days<1||days>366)return calculate([],getExercise);
 return calculate(collect({workouts},dateShift(end,1-days),end,'fact'),getExercise);
}
// Adapter for 3D surfaces. Uses the same underlying exact muscle contributions.
export function projectMuscleLoad(result){
 const scores=Object.fromEntries([...result.detail].map(([key,r])=>[key,r.score]));
 const max=loadMax(Object.values(scores));
 const detail=Object.fromEntries([...result.detail].map(([key,r])=>{
  const exercises=[...r.exercises.values()],counts={primary:0,secondary:0,stabilizer:0};
  for(const e of exercises)if(Object.hasOwn(counts,e.role))counts[e.role]+=e.sets;
  return [key,{...counts,score:r.score,level:level(r.score,max),exercises}];
 }));
 return {detail,scores,total:result.total.sets,areas:result.areas,groups:result.groups,cardio:result.cardio,mobility:result.mobility,unmapped:result.unmapped,classifiedSets:result.classifiedSets};
}
export function activityLines(result){
 const fmt=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n);
 const names=ids=>[...ids].map(id=>anatomicalAreas[id]).filter(Boolean).join(', ')||'не указаны';
 const out=[];
 if(result.cardio.intervals)out.push('Кардио: '+fmt(result.cardio.intervals)+' интервалов · '+fmt(result.cardio.seconds/60)+' мин · '+fmt(result.cardio.meters)+' м. Области: '+names(result.cardio.areas)+'.');
 if(result.mobility.sets)out.push('Растяжка и мобильность: '+fmt(result.mobility.sets)+' подх. · '+fmt(result.mobility.seconds/60)+' мин · '+fmt(result.mobility.reps)+' повт. Области: '+names(result.mobility.areas)+'.');
 return out;
}
export {muscles,anatomicalAreas,anatomicalAreaByMuscle};
