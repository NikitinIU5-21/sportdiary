import {classification} from './muscle-classification.js?v=20261204-muscles1';
import {muscles} from './muscle-classification-data.js?v=20261204-muscles1';
export const categories=Object.freeze({chest:'Грудь',back:'Спина',legs:'Ноги',shoulders:'Плечи',arms:'Руки',glutes:'Ягодицы',core:'Пресс и кор',full:'Всё тело',cardio:'Кардио',other:'Без группы'});
const mapping={'Грудь':'chest','Спина':'back','Ноги':'legs','Плечи':'shoulders','Руки':'arms','Корпус':'core','Кардио':'cardio','Ягодицы':'glutes'};
const norm=s=>String(s??'').toLocaleLowerCase('ru').replaceAll('ё','е').trim();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function describeWorkout(template,getExercise){
 const scores=new Map();let count=0,sets=0;const names=[];
 for(const item of template.items??[]){
  count++;const n=Array.isArray(item.sets)?item.sets.length:0;sets+=n;
  const e=getExercise(item.id);if(!e)continue;names.push(e.name);
  const primary=classification(e).filter(x=>x.role==='primary');
  const groups=new Set(primary.map(x=>muscles[x.key]?.group??(x.key.startsWith('sub:')?x.key.slice(4).split('/')[0]:'')).map(x=>mapping[x]).filter(Boolean));
  if(!groups.size&&mapping[e.group])groups.add(mapping[e.group]);
  if(groups.has('legs')&&primary.some(x=>/^gluteus_/.test(x.key)||x.key.includes('Ягодич'))){const leg=primary.some(x=>muscles[x.key]?.group==='Ноги'&&!/^gluteus_/.test(x.key));if(!leg)groups.delete('legs');groups.add('glutes');}
  const weight=Math.max(1,n)/Math.max(1,groups.size);
  for(const g of groups)scores.set(g,(scores.get(g)??0)+weight);
 }
 const ranked=[...scores].sort((a,b)=>b[1]-a[1]);const max=ranked[0]?.[1]??0;
 const major=ranked.filter(([g,n])=>n>=max*.55).map(([g])=>g);
 const upper=major.some(g=>['chest','back','arms','shoulders'].includes(g)),lower=major.some(g=>['legs','glutes'].includes(g));
 const group=major.length>=3&&upper&&lower?'full':ranked[0]?.[0]??'other';
 return {group,groups:ranked.map(([g])=>g),count,sets,search:norm([template.name,...names,...ranked.map(([g])=>categories[g])].join(' '))};
}
export function catalogEntries(personal,shared,getExercise){return [...personal.map(t=>({t,mode:'personal'})),...shared.map(t=>({t,mode:'shared'}))].map(({t,mode})=>({template:t,mode,key:mode+':'+t.id,...describeWorkout(t,getExercise)}));}
export function visibleEntries(rows,{source='all',group='all',query='',favorites=new Set()}={}){return rows.filter(r=>(source==='all'||source===r.mode||source==='favorite'&&favorites.has(r.key))&&(group==='all'||r.group===group||r.groups.includes(group))&&(!norm(query)||r.search.includes(norm(query))));}
const favoriteKey=scope=>'lift-workout-catalog-favorites:'+scope;
export function readFavorites(scope,storage){try{if(!scope)return new Set();const v=JSON.parse(storage.getItem(favoriteKey(scope))??'[]');return new Set(Array.isArray(v)?v.filter(x=>typeof x==='string'):[]);}catch{return new Set();}}
export function saveFavorites(scope,storage,favorites){try{if(!scope)return false;storage.setItem(favoriteKey(scope),JSON.stringify([...favorites]));return true;}catch{return false;}}
const plural=(n,one,few,many)=>n+' '+(n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many);
const cover=g=>'/workout-covers/'+(Object.hasOwn(categories,g)?g:'other')+'.svg';
export const realisticCovers=Object.freeze(["chest","back","shoulders","arms","legs","glutes","core","full"]);
const artwork=g=>realisticCovers.includes(g)?'<span aria-hidden="true" class="wc-art wc-art-'+g+'"></span>':'<img src="'+cover(g)+'" alt="" loading="lazy" decoding="async">';
export function mountWorkoutCatalog(host,{personal=[],shared=[],getExercise,scope,actions,details,storage}){
 if(!host)return;try{storage??=globalThis.localStorage;}catch{}
 const rows=catalogEntries(personal,shared,getExercise),favorites=readFavorites(scope,storage),state={source:'all',group:'all',query:'',favorites};
 host.innerHTML='<div class="wc-toolbar"><label class="wc-search">Поиск тренировок<input type="search" placeholder="Название или упражнение" data-wc-query></label><div class="wc-tabs" role="group" aria-label="Источник тренировок"></div></div><div class="wc-groups" role="group" aria-label="Группы мышц"></div><div class="wc-results-head"><h2 data-wc-title></h2><small data-wc-count aria-live="polite"></small></div><div class="wc-cards" data-wc-results></div><small data-wc-notice role="status"></small>';
 const tabs=host.querySelector('.wc-tabs'),groups=host.querySelector('.wc-groups'),results=host.querySelector('[data-wc-results]'),notice=host.querySelector('[data-wc-notice]');
 function draw(){
  tabs.innerHTML=[['all','Все'],['personal','Мои'],['shared','Готовые'],['favorite','Избранное']].map(([k,label])=>'<button type="button" class="button wc-tab" data-wc-source="'+k+'" aria-pressed="'+(state.source===k)+'">'+label+'</button>').join('');
  const base=visibleEntries(rows,{...state,group:'all'});
  groups.innerHTML='<button type="button" class="button wc-all" data-wc-group="all" aria-pressed="'+(state.group==='all')+'">Все группы</button>'+Object.entries(categories).filter(([g])=>g!=='other'||base.some(r=>r.group==='other')).map(([g,label])=>{const n=base.filter(r=>r.group===g||r.groups.includes(g)).length;return '<button type="button" class="wc-group" data-wc-group="'+g+'" aria-pressed="'+(state.group===g)+'">'+artwork(g)+'<span class="wc-copy"><strong>'+label+'</strong><small>'+plural(n,'тренировка','тренировки','тренировок')+'</small></span><i aria-hidden="true">›</i></button>';}).join('');
  const filtered=visibleEntries(rows,state);host.querySelector('[data-wc-title]').textContent=state.group==='all'?'Тренировки':categories[state.group];host.querySelector('[data-wc-count]').textContent=plural(filtered.length,'тренировка','тренировки','тренировок');
  results.innerHTML=filtered.length?filtered.map(r=>'<article class="record wc-card"><div class="wc-cover">'+artwork(r.group)+'<div class="wc-cover-text"><small>'+categories[r.group]+' · '+(r.mode==='personal'?'Личная':'Готовая')+'</small><h3>'+esc(r.template.name)+'</h3></div><button class="wc-favorite" type="button" data-wc-favorite="'+esc(r.key)+'" aria-pressed="'+favorites.has(r.key)+'" aria-label="'+(favorites.has(r.key)?'Убрать из избранного':'В избранное')+'">'+(favorites.has(r.key)?'♥':'♡')+'</button></div><div class="wc-body"><p class="record-meta">'+plural(r.count,'упражнение','упражнения','упражнений')+' · '+plural(r.sets,'подход','подхода','подходов')+'</p><details class="wc-details"><summary>Упражнения</summary>'+details(r.template)+'</details><div class="actions">'+actions(r.template,r.mode)+'</div></div></article>').join(''):'<div class="panel empty"><h3>Тренировки не найдены</h3><p>Измени фильтры или создай свою тренировку.</p></div>';
 }
 host.querySelector('[data-wc-query]').addEventListener('input',e=>{state.query=e.target.value;draw();});
 host.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;let key;if(d.wcSource){state.source=d.wcSource;state.group='all';key='wc-source';}else if(d.wcGroup){state.group=d.wcGroup;key='wc-group';}else if(d.wcFavorite){if(!rows.some(r=>r.key===d.wcFavorite))return;if(favorites.has(d.wcFavorite))favorites.delete(d.wcFavorite);else favorites.add(d.wcFavorite);notice.textContent=saveFavorites(scope,storage,favorites)?'Избранное сохранено на этом устройстве.':'Избранное доступно только до закрытия страницы.';key='wc-favorite';}else return;draw();const value=key==='wc-source'?d.wcSource:key==='wc-group'?d.wcGroup:d.wcFavorite;[...host.querySelectorAll('[data-'+key+']')].find(x=>x.getAttribute('data-'+key)===value)?.focus({preventScroll:true});});
 draw();
}
