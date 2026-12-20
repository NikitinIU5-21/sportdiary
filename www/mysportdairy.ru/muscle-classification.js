import {muscles,commonMap,anatomicalAreaByMuscle,anatomicalAreas} from './muscle-classification-data.js?v=20261220-anatomy2';
const roles={primary:'Целевые',secondary:'Вспомогательные',stabilizer:'Стабилизирующие'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const subgroupKey=(group,subgroup)=>'sub:'+group+'/'+subgroup;
const allEntries={...muscles,...Object.fromEntries(Object.values(muscles).map(x=>[subgroupKey(x.group,x.subgroup),{group:x.group,subgroup:x.subgroup,name:x.subgroup,latin:''}]))};
const norm=x=>String(x??'').trim().toLowerCase().replaceAll('ё','е');
export function classification(exercise){
 if(!exercise)return [];
 if(Array.isArray(exercise.muscleDetail))return exercise.muscleDetail.filter(x=>Object.hasOwn(allEntries,x.key)&&Object.hasOwn(roles,x.role));
 const entry=Object.hasOwn(commonMap,exercise.id)?commonMap[exercise.id]:null;
 return !exercise.personal&&entry&&norm(entry.name)===norm(exercise.name)&&entry.group===exercise.group?Object.entries(entry.muscles).map(([key,role])=>({key,role})):[];
}
// Mobility links describe stretch targets or motion, not strength loading. Preserve
// legacy stored roles and personal overrides; never infer subtype for personal records.
const autoMobility=exercise=>{if(exercise?.personal||Array.isArray(exercise?.muscleDetail)||exercise?.group!=='Растяжка и мобильность')return null;const e=Object.hasOwn(commonMap,exercise.id)?commonMap[exercise.id]:null;return e&&norm(e.name)===norm(exercise.name)&&e.group===exercise.group?e:null;};
export function mobilityKind(exercise){return autoMobility(exercise)?.mobilityKind??null;}
export function mobilityMuscleRole(exercise,key,role){if(exercise?.group!=='Растяжка и мобильность')return role;return autoMobility(exercise)?.mobilityRoles?.[key]??'mobilityTarget';}
const mobilityTitles={stretch:'Растягиваемые мышцы',motion:'Мышцы, участвующие в движении',mobilityTarget:'Растяжка и мобильность (роль не уточнена)'};
// Exact muscle links only. Broad legacy subgroup links are intentionally not
// promoted to a new anatomical region: a subgroup can span several regions.
export function exerciseAnatomicalAreas(exercise,role=null){
 return [...new Set(classification(exercise).filter(x=>!role||x.role===role).map(x=>anatomicalAreaByMuscle[x.key]).filter(Boolean))];
}
export const areaOptions=Object.entries(anatomicalAreas);
export const activityOptions=[['strength','Силовые'],['cardio','Кардио'],['mobility','Растяжка и мобильность']];
export const roleOptions=Object.entries(roles);
export function activityKind(exercise){return exercise?.group==='Кардио'?'cardio':exercise?.group==='Растяжка и мобильность'?'mobility':'strength';}
export function areaLabels(exercise){const primary=exerciseAnatomicalAreas(exercise,'primary');return (primary.length?primary:exerciseAnatomicalAreas(exercise)).map(k=>anatomicalAreas[k]).join(' · ');}
export function matchesClassification(exercise,subgroup='',muscle='',area='',role=''){
 return !subgroup&&!muscle&&!area&&!role||classification(exercise).some(x=>(!subgroup||allEntries[x.key].subgroup===subgroup)&&(!muscle||x.key===muscle)&&(!area||anatomicalAreaByMuscle[x.key]===area)&&(!role||x.role===role));
}
export function matchesAnatomyFilter(exercise,filters={}){return (!filters.activity||activityKind(exercise)===filters.activity)&&matchesClassification(exercise,filters.subgroup,filters.muscle,filters.area,filters.role);}
export function muscleLabels(exercise){
 const entries=classification(exercise), primary=entries.filter(x=>x.role==='primary');
 const chosen=primary.length?primary:entries;
 return [...new Set(chosen.map(x=>allEntries[x.key].subgroup))].join(' · ');
}
const opts=(entries,placeholder)=>'<option value="">'+esc(placeholder)+'</option>'+entries.map(([key,label])=>`<option value="${esc(key)}">${esc(label)}</option>`).join('');
const subgroups=(group,area='')=>[...new Set(Object.entries(muscles).filter(([k,x])=>area?anatomicalAreaByMuscle[k]===area:!group||['Растяжка и мобильность','Кардио'].includes(group)||x.group===group).map(([k,x])=>x.subgroup))].sort((a,b)=>a.localeCompare(b,'ru'));
const muscleOptions=(group,sub,search='',area='')=>Object.entries(muscles).filter(([key,x])=>(area?anatomicalAreaByMuscle[key]===area:!group||['Растяжка и мобильность','Кардио'].includes(group)||x.group===group)&&(!sub||x.subgroup===sub)&&(!search||norm(x.name+' '+x.latin).includes(norm(search)))).sort((a,b)=>a[1].name.localeCompare(b[1].name,'ru')).map(([key,x])=>[key,x.name]);
export function classificationFilter(filters){
 const selected=(html,value)=>value?html.replace('value="'+esc(value)+'"','value="'+esc(value)+'" selected'):html;
 return '<details class="muscle-classification" data-muscle-filter'+(filters.subgroup||filters.muscle?' open':'')+'><summary>Уточнить мышцы</summary><label>Подгруппа<select name="catalog-subgroup">'+selected(opts(subgroups(filters.group,filters.area).map(x=>[x,x]),'Все подгруппы'),filters.subgroup)+'</select></label><label>Мышца<select name="catalog-muscle">'+selected(opts(muscleOptions(filters.group,filters.subgroup,'',filters.area),'Все мышцы'),filters.muscle)+'</select></label></details>';
}
export function updateClassificationFilter(root,filters,field){
 if(field==='group'||field==='area')filters.subgroup='';filters.muscle='';
 const el=root.querySelector('[data-muscle-filter]');if(!el)return;
 const sub=el.querySelector('[name="catalog-subgroup"]'),m=el.querySelector('[name="catalog-muscle"]');
 sub.innerHTML=opts(subgroups(filters.group,filters.area).map(x=>[x,x]),'Все подгруппы');sub.value=filters.subgroup;
 m.innerHTML=opts(muscleOptions(filters.group,filters.subgroup,'',filters.area),'Все мышцы');
}
export function classificationFields(){return `<details class="muscle-classification" data-classification><summary>Уточнить мышцы (необязательно)</summary><small>Основная группа обязательна. Подгруппы и конкретные мышцы выбираются из списка. Можно добавить подгруппу без выбора конкретной мышцы. Можно указать несколько мышц.</small><label>Область дополнительных мышц<select data-region></select></label><label>Подгруппа<select data-subgroup></select></label><label>Поиск в списке мышц<input type="search" data-muscle-search placeholder="Русское или латинское название"></label><div class="muscle-choice"><label>Мышца<select data-muscle></select></label><label>Роль<select data-role>${Object.entries(roles).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label><button class="button" type="button" data-muscle-add>Добавить</button></div><div data-selected-muscles aria-live="polite"></div></details>`}
const formState=new WeakMap();
export function mountClassification(form,exercise){
 if(!form)return;const box=form.querySelector('[data-classification]');if(!box)return;
 let chosen=classification(exercise).map(x=>({...x})),changed=false;
 const group=form.elements.namedItem('group');group.required=true;
 const region=box.querySelector('[data-region]'),sub=box.querySelector('[data-subgroup]'),muscle=box.querySelector('[data-muscle]'),search=box.querySelector('[data-muscle-search]'),role=box.querySelector('[data-role]'),list=box.querySelector('[data-selected-muscles]');
 const fillRegions=()=>{region.innerHTML=opts([...new Set(Object.values(muscles).map(x=>x.group))].map(x=>[x,x]),'Все области');region.value=group.value;};
 const fillSub=()=>{sub.innerHTML=opts(subgroups(region.value).map(x=>[x,x]),'Без уточнения');};
 const fillMuscles=()=>{muscle.innerHTML=opts(muscleOptions(region.value,sub.value,search.value),'Без уточнения (подгруппа)');};
 const paint=()=>{list.replaceChildren();if(!chosen.length){list.textContent='Подробная классификация не задана';return;}for(const x of chosen){const row=document.createElement('div');row.className='actions';const label=document.createElement('span');label.textContent=allEntries[x.key].group+' → '+allEntries[x.key].name+' · '+roles[x.role];const del=document.createElement('button');del.type='button';del.className='button quiet';del.textContent='Удалить';del.setAttribute('aria-label','Удалить '+allEntries[x.key].name);del.onclick=()=>{chosen=chosen.filter(a=>a.key!==x.key);changed=true;paint();};row.append(label,del);list.append(row);}};
 group.addEventListener('change',()=>{fillRegions();fillSub();fillMuscles();});region.onchange=()=>{fillSub();fillMuscles();};sub.onchange=fillMuscles;search.oninput=fillMuscles;
 box.querySelector('[data-muscle-add]').onclick=()=>{const key=muscle.value||sub.value&&region.value&&subgroupKey(region.value,sub.value);if(!key||!Object.hasOwn(allEntries,key))return;chosen=chosen.filter(x=>x.key!==key);chosen.push({key,role:role.value});changed=true;paint();};
 // Only send on explicit edit, so unchanged shared automatic classification is not frozen.
 formState.set(form,()=>changed?chosen:undefined);fillRegions();fillSub();fillMuscles();paint();
}
export function readClassification(form){return formState.get(form)?.();}
export function recommendations(muscleId,catalog){
 const key=String(muscleId).replace(/_(left|right)$/,'');if(!Object.hasOwn(muscles,key))return [];
 return catalog.filter(e=>!e.archived&&!e.removed).flatMap(e=>classification(e).filter(x=>x.key===key).map(x=>({exercise:e,role:x.role}))).sort((a,b)=>a.exercise.name.localeCompare(b.exercise.name,'ru'));
}
export function mountMuscleExercises(host,muscle,catalog,openExercise){
 const el=document.createElement('section');el.className='muscle-exercise-results';const h=document.createElement('h3');h.textContent='Упражнения для мышцы';el.append(h);
 const hint=document.createElement('small');hint.textContent='Связи основаны на механике движений, а не измеренной активации. Правая и левая стороны используют общий список.';el.append(hint);
 const rec=recommendations(muscle.id,catalog);if(!rec.length){const p=document.createElement('p');p.textContent='Точных связей с доступными упражнениями каталога пока нет.';el.append(p);}
 for(const [role,title] of Object.entries({...roles,...mobilityTitles,mobilityStabilizer:'Стабилизаторы при мобильности'})){const rows=rec.filter(x=>{const r=mobilityMuscleRole(x.exercise,String(muscle.id).replace(/_(left|right)$/,''),x.role);return (x.exercise.group==='Растяжка и мобильность'&&r==='stabilizer'?'mobilityStabilizer':r)===role;});if(!rows.length)continue;const heading=document.createElement('h4');heading.textContent=title+' ('+rows.length+')';el.append(heading);for(const {exercise} of rows){const btn=document.createElement('button');btn.type='button';btn.className='button quiet';btn.textContent=exercise.name+(exercise.personal?' · личное':'');btn.disabled=typeof openExercise!=='function';btn.onclick=()=>openExercise?.(exercise.id);el.append(btn);}}
 host.append(el);
}
