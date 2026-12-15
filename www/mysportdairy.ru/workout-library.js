import {typeOf} from './smart-editor.js?v=2-hms';
import {classification} from './muscle-classification.js?v=20261204-muscles1';
import {muscles} from './muscle-classification-data.js?v=20261204-muscles1';
import {isNoGearExercise} from './gym-workout-fit.js?v=1';
export const categories=[
 ['muscle','По мышцам','◈'],['full','Всё тело','◎'],['beginner','Начинающим','↗'],['home','Дома','⌂'],['upper','Верх / низ','⇅'],['express','Экспресс','⚡'],['cardio','Кардио','♡'],['core','Корпус','◇'],['functional','Функциональные','✦'],['stretch','Растяжка','↔'],['other','Другие','·']
];
const prefix='9f5b5a41-e605-4c33-8ec4-';
export const keyOf=entry=>entry.origin+':'+entry.record.id;
export function categoryOf(entry){
 if(entry.origin!=='shared')return 'other';
 const id=entry.record.id;
 if(typeof id!=='string'||!id.startsWith(prefix))return 'other';
 const date=id.slice(prefix.length,prefix.length+8),n=Number(id.slice(-4));
 if(date==='20261203'&&n>=1&&n<=6)return 'muscle';
 if(date==='20261216'&&n>=1&&n<=5)return 'stretch';
 if(date!=='20261215')return 'other';
 return [[7,18,'muscle'],[19,24,'full'],[25,29,'beginner'],[30,34,'home'],[35,38,'upper'],[39,42,'express'],[43,45,'cardio'],[46,48,'core'],[49,50,'functional']].find(([a,b])=>n>=a&&n<=b)?.[2]??'other';
}
export function estimateMinutes(record,catalog){
 if(!record.items.length)return null;
 let seconds=0,previous=false,hasStrength=false;
 for(const i of record.items){
  const ex=catalog.get(i.id);if(!ex||ex.archived||ex.removed||!i.sets.length)return null;
  const type=i.tracking??typeOf(ex);
  if(previous)seconds+=30;previous=true;
  for(let n=0;n<i.sets.length;n++){
   const s=i.sets[n];
   if(['time','cardio','weightedTime','timedReps','carry'].includes(type)){
    if(!Number.isFinite(s.seconds)||s.seconds<=0)return null;
    seconds+=s.seconds;
   }else{seconds+=(s.reps>0?s.reps:10)*4;hasStrength||=type==='strength';}
   if(n<i.sets.length-1)seconds+=i.restSeconds??(ex.group==='Растяжка и мобильность'?10:75);
  }
 }
 seconds+=Number.isFinite(record.warmupMinutes)?record.warmupMinutes*60:hasStrength?300:0;
 return Math.max(1,Math.ceil(seconds/60));
}
export function describe(entry,catalog){
 const category=categoryOf(entry),groups=new Set(),names=[];
 for(const item of entry.record.items){
  const e=catalog.get(item.id);if(!e)continue;names.push(e.name);
  if(e.group==='Растяжка и мобильность'){
   for(const link of classification(e)){const g=muscles[link.key]?.group;if(link.role==='primary'&&g)groups.add(g);}
  }else if(e.group)groups.add(e.group);
 }
 return {...entry,key:keyOf(entry),category,groups:[...groups],names,minutes:estimateMinutes(entry.record,catalog),level:category==='beginner'?'beginner':category==='other'?'unknown':['stretch','cardio','core'].includes(category)?'unknown':'intermediate',noGear:entry.record.items.length>0&&entry.record.items.every(i=>isNoGearExercise(catalog.get(i.id)))};
}
const norm=v=>String(v??'').toLocaleLowerCase('ru').replaceAll('ё','е').trim();
export function filterLibrary(entries,f,prefs){
 const fav=new Set(prefs.favorites),recent=new Map(prefs.recent.map((k,i)=>[k,i]));
 const words=norm(f.search).split(/\s+/).filter(Boolean);
 const result=entries.filter(e=>(!f.category||e.category===f.category)&&(!f.group||e.groups.includes(f.group))&&(!f.level||e.level===f.level)&&(!f.minutes||e.minutes!==null&&e.minutes<=Number(f.minutes))&&(!f.home||e.noGear)&&(!f.favorite||fav.has(e.key))&&(!f.recent||recent.has(e.key))&&(!f.fit||f.fit==='ready'&&['fit','adapt'].includes(e.fit?.status)||e.fit?.status===f.fit)&&words.every(word=>norm([e.record.name,...e.names,...e.groups].join(' ')).includes(word)));
 const rank=e=>({fit:0,adapt:1,unknown:2,empty:3}[e.fit?.status]??4);
 return result.sort((a,b)=>(f.sort==='recent'?(recent.get(a.key)??9999)-(recent.get(b.key)??9999):f.sort==='duration'?(a.minutes??Infinity)-(b.minutes??Infinity):f.sort==='name'?a.record.name.localeCompare(b.record.name,'ru'):rank(a)-rank(b))||a.record.name.localeCompare(b.record.name,'ru'));
}
export function readLibrary(scope,storage){
 try{const x=JSON.parse((storage??globalThis.localStorage).getItem('lift.catalog-library:'+scope)||'{}');
 const clean=v=>Array.isArray(v)?[...new Set(v.filter(x=>typeof x==='string'&&x.length<180))].slice(0,200):[];
 return {favorites:clean(x.favorites),recent:clean(x.recent).slice(0,20),view:['showcase','list','gym'].includes(x.view)?x.view:'showcase'};}catch{return {favorites:[],recent:[],view:'showcase'};}
}
export function saveLibrary(scope,prefs,storage){
 if(!scope)return false;
 try{(storage??globalThis.localStorage).setItem('lift.catalog-library:'+scope,JSON.stringify(prefs));return true;}catch{return false;}
}
