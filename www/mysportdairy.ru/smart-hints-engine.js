/* Pure smart-hint policy. No DOM, network, timers or diary writes. */
export const modes=Object.freeze(['off','smart','full']);
export const hintCatalog=Object.freeze([
 {id:'catalog-empty',page:'catalog',kind:'learning',level:'smart',priority:90,feature:'custom-exercise',target:'catalog-results',text:'Не нашлось упражнения? Можно добавить своё.',action:'exercise-form'},
 {id:'plan-map',page:'plan',kind:'learning',level:'smart',priority:60,feature:'muscle-map',target:'plan-load',text:'Нажми на мышцу, чтобы увидеть упражнения.'},
 {id:'template-reuse',page:'history',kind:'learning',level:'smart',priority:65,feature:'save-template',target:'history-record',text:'Повторяешь один набор упражнений? Сохрани его в каталог тренировок и используй снова.'},
 {id:'timer-adjust',page:'workout',kind:'learning',level:'full',priority:40,feature:'timer-adjust',target:'rest-controls',text:'Время отдыха можно изменить, не останавливая таймер.'},
 {id:'superset',page:'workout',kind:'learning',level:'full',priority:35,feature:'superset',target:'exercise-actions',text:'Два упражнения можно объединить в суперсет.'},
 {id:'template-plan',page:'templates',kind:'learning',level:'smart',priority:50,feature:'template-plan',target:'template-list',text:'Из каталога тренировок можно добавить готовый набор упражнений в план.'},
 {id:'insight-weight',page:'overview',kind:'insight',level:'smart',priority:80,feature:'insight-weight',target:'overview-insight',text:''},
 {id:'insight-plan',page:'overview',kind:'insight',level:'smart',priority:75,feature:'insight-plan',target:'overview-insight',text:''},
 {id:'insight-load',page:'overview',kind:'insight',level:'smart',priority:70,feature:'insight-load',target:'overview-insight',text:''},
 {id:'insight-level',page:'overview',kind:'insight',level:'smart',priority:65,feature:'insight-level',target:'overview-insight',text:''}
].map(Object.freeze));
const ids=new Set(hintCatalog.map(h=>h.id)),features=new Set(hintCatalog.map(h=>h.feature));
export const dailyLimit=2;
export function normalizeHintMode(value){return modes.includes(value)?value:'smart';}
export function localDay(timestamp,zone='Europe/Moscow'){
 if(!Number.isFinite(timestamp))throw TypeError('Invalid timestamp');
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(timestamp));
 const part=k=>p.find(x=>x.type===k).value;
 return part('year')+'-'+part('month')+'-'+part('day');
}
export function normalizeHintState(value){
 const seen=Object.create(null),used=Object.create(null);
 for(const id of ids){const v=value?.seen?.[id];if(v==='shown'||v==='dismissed'||v==='acted')seen[id]=v;}
 for(const id of features)if(value?.used?.[id]===true)used[id]=true;
 const day=typeof value?.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.day)?value.day:'';
 const count=Number.isInteger(value?.count)?Math.max(0,Math.min(dailyLimit,value.count)):0;
 return {version:1,seen,used,day,count};
}
export function selectHint(state,context={}){
 const s=normalizeHintState(state),mode=normalizeHintMode(context.mode);
 // Fail closed until account and actual state are available.
 if(mode==='off'||context.learningEnabled!==true||context.own!==true||context.ready!==true||context.busy||context.typing||context.timerRunning||context.tourActive||context.dialogOpen||context.visibleHint)return null;
 if(typeof context.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(context.day))return null;
 if(s.day>context.day||(s.day===context.day&&s.count>=dailyLimit))return null;
 const eligible=hintCatalog.filter(h=>h.page===context.page&&!s.seen[h.id]&&!s.used[h.feature]&&(mode==='full'||h.level==='smart')&&context.availableTargets?.includes(h.target)&&context.triggers?.[h.id]===true);
 return eligible.sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id))[0]??null;
}
export function markHintShown(state,id,day){
 const s=normalizeHintState(state);
 if(!ids.has(id)||s.seen[id]||typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||s.day>day||s.day===day&&s.count>=dailyLimit)return s;
 if(s.day!==day){s.day=day;s.count=0;}
 s.seen[id]='shown';s.count++;return s;
}
export function markHintOutcome(state,id,outcome){
 const s=normalizeHintState(state);
 if(!ids.has(id)||!s.seen[id]||!['dismissed','acted'].includes(outcome))return s;
 if(s.seen[id]!=='acted')s.seen[id]=outcome;
 return s;
}
export function markFeatureUsed(state,feature){
 const s=normalizeHintState(state);if(features.has(feature))s.used[feature]=true;return s;
}

// Compare ordered exercise IDs; exclude sessions already represented by a template.
export function hasRepeatedWorkout(workouts,templates){
 const signature=w=>Array.isArray(w?.items)&&w.items.length>0&&w.items.every(i=>typeof i?.id==='string'&&i.id.length)?JSON.stringify(w.items.map(i=>i.id)):null;
 const saved=new Set((templates??[]).map(signature).filter(Boolean)),counts=new Map();
 for(const w of workouts??[]){
  const key=signature(w);if(!key||saved.has(key))continue;
  const n=(counts.get(key)??0)+1;counts.set(key,n);if(n>=3)return true;
 }
 return false;
}
