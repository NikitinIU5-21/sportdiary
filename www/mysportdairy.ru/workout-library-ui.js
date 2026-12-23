import {mountLoadMap,createMapState} from './plan-map.js?v=4-anatomy2';
import {previewWorkout} from './workout-library-map.js?v=1';
import {categories,describe,filterLibrary,readLibrary,saveLibrary,keyOf} from './workout-library.js?v=1';
import {fitGyms,workoutFit,adaptedWorkout,readTrainingGym,saveTrainingGym} from './gym-workout-fit.js?v=2-anatomy2';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const emptyFilters=()=>({search:'',category:'',group:'',level:'',minutes:'',home:false,favorite:false,recent:false,fit:'',sort:'fit'});
const statusText={fit:'Все упражнения доступны',adapt:'Подходит с заменами',unknown:'Не проверено полностью',empty:'Нет доступных упражнений'};
const levelText={beginner:'Начальный',intermediate:'Ориентир: средний',unknown:'Уровень не задан'};
const opts=(values,selected)=>values.map(([id,n])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(n)+'</option>').join('');
export function mountWorkoutLibrary(host,{scope,catalog,sources,load,valid,actions,apply}){
 if(!host||!valid())return;
 const ordinary=host.parentElement.querySelector('[data-gym-fit-ordinary]');
 const prefs=readLibrary(scope),f=emptyFilters(),byId=new Map(catalog.map(e=>[e.id,e]));
 let gymId=readTrainingGym(scope),gyms=[],status='loading',entries=[],opened=new Set(),filtersOpen=false;
 const mapOpened=new Set(),mapVariants=new Map(),mapStates=new Map();
 const selected=()=>gyms.find(g=>g.id===gymId);
 const live=()=>host.isConnected&&valid();
 const save=()=>saveLibrary(scope,prefs);
 // Keep the original fallback until the first successful render; remove duplicate controls afterwards.
 const section=(name,body)=>'<label>'+name+body+'</label>';
 function rebuild(){
  if(!live())return;
  const gym=selected();
  entries=sources().map(entry=>{const e=describe(entry,byId);return {...e,fit:gym?workoutFit(e.record,catalog,gym):null};});
 }
 function shell(){
  if(!live())return;
  rebuild();
  const gym=selected(),allGroups=[...new Set(entries.flatMap(e=>e.groups))].sort((a,b)=>a.localeCompare(b,'ru'));
  const counts=entries.reduce((a,e)=>(a[e.category]=(a[e.category]||0)+1,a),{});
  host.innerHTML='<section class="panel stack workout-library"><div class="wl-views" aria-label="Вид каталога">'+[['showcase','Витрина'],['list','Список'],['gym','Мой зал']].map(([id,label])=>'<button type="button" class="button '+(prefs.view===id?'primary':'')+'" data-wl-view="'+id+'" aria-pressed="'+(prefs.view===id)+'">'+label+'</button>').join('')+'</div>'+
  '<div class="wl-gym">'+section('Где тренируемся?','<select data-wl-gym '+(status!=='ready'||!gyms.length?'disabled':'')+'>'+opts([['','Без привязки к залу'],...gyms.map(g=>[g.id,g.name])],gymId)+'</select>')+
  (status==='loading'?'<small>Загрузка оборудования…</small>':status==='error'?'<small>Справочник залов недоступен. Исходный каталог работает.</small><button type="button" class="button quiet" data-wl-retry>Повторить</button>':gym?'<small>'+esc(gym.name)+' · '+gym.links.size+' подтверждённых упражнений на оборудовании</small>':!gyms.length?'<small>Подбор по клубу недоступен. Введи код администратора в разделе «Мой зал». Обычный каталог доступен.</small>':'<small>Выбери зал или ищи тренировки без спортивного инвентаря.</small>')+'</div>'+
  '<div class="wl-search"><label>Поиск<input type="search" data-wl-field="search" value="'+esc(f.search)+'" placeholder="Название, мышцы, упражнение"></label><button type="button" class="button" data-wl-filters aria-expanded="'+filtersOpen+'">Фильтры</button></div>'+
  '<div class="wl-quick"><button type="button" class="button '+(f.favorite?'primary':'')+'" data-wl-toggle="favorite" aria-pressed="'+f.favorite+'">☆ Избранное</button><button type="button" class="button '+(f.recent?'primary':'')+'" data-wl-toggle="recent" aria-pressed="'+f.recent+'">Недавно начатые</button><button type="button" class="button '+(f.home?'primary':'')+'" data-wl-toggle="home" aria-pressed="'+f.home+'">Без инвентаря</button></div>'+
  '<div class="wl-filters" '+(filtersOpen?'':'hidden')+'>'+
  section('Категория','<select data-wl-field="category">'+opts([['','Все'],...categories.map(([id,label])=>[id,label])],f.category)+'</select>')+
  section('Мышцы','<select data-wl-field="group">'+opts([['','Все'],...allGroups.map(x=>[x,x])],f.group)+'</select>')+
  section('Уровень','<select data-wl-field="level">'+opts([['','Любой'],['beginner','Начальный'],['intermediate','Ориентир: средний'],['unknown','Не задан']],f.level)+'</select>')+
  section('Время (оценка)','<select data-wl-field="minutes">'+opts([['','Любое'],['20','До 20 мин'],['30','До 30 мин'],['60','До 60 мин']],f.minutes)+'</select>')+
  section('Сортировка','<select data-wl-field="sort">'+opts([['fit','По совместимости'],['name','По названию'],['duration','По времени'],['recent','Недавно начатые']],f.sort)+'</select>')+
  '<button type="button" class="button quiet" data-wl-reset>Сбросить фильтры</button></div>'+
  (gym?section('Совместимость','<select data-wl-field="fit">'+opts([['','Все'],['ready','Подходящие, включая замены'],['fit','Без замен'],['adapt','С заменами'],['unknown','Не проверены']],f.fit)+'</select>'):'')+
  (prefs.view==='showcase'?'<div class="wl-categories" aria-label="Категории">'+categories.filter(([id])=>counts[id]).map(([id,label,symbol],i)=>'<button type="button" class="wl-category" data-wl-category="'+id+'" data-color="'+(i%5)+'" aria-pressed="'+(f.category===id)+'"><span class="wl-cover" aria-hidden="true"><span class="wl-cover-mark">'+symbol+'</span><span class="wl-cover-athlete"></span><span class="wl-cover-count">'+counts[id]+'</span></span><span class="wl-category-label"><strong>'+esc(label)+'</strong><small>Тренировок: '+counts[id]+'</small></span></button>').join('')+'</div>':'')+
  (prefs.view==='gym'&&gym?'<div class="wl-summary">'+['fit','adapt','unknown'].map(s=>'<div data-fit="'+s+'"><strong>'+entries.filter(e=>e.fit?.status===s).length+'</strong><small>'+({fit:'Подходят',adapt:'С заменами',unknown:'Не проверены'}[s])+'</small></div>').join('')+'</div>':'')+
  (prefs.view==='showcase'&&!f.category&&!f.search&&!f.favorite&&!f.recent?'<p class="muted">Для вас: '+(gym?'сначала полностью доступные тренировки.':'выберите категорию или зал для подбора.')+'</p>':'')+
  '<div data-wl-results class="stack"></div></section>';
  results();
  if(ordinary?.isConnected)ordinary.remove();
 }
 function results(){
  if(!live())return;
  const target=host.querySelector('[data-wl-results]');if(!target)return;
  const gym=selected(),rows=filterLibrary(entries,f,prefs);
  target.innerHTML='<h3>'+rows.length+' из '+entries.length+' тренировок</h3>'+(rows.map(e=>{
   const fit=e.fit,c=fit?.counts,fav=prefs.favorites.includes(e.key),category=categories.find(x=>x[0]===e.category);
   const detail=fit?fit.rows.map(r=>'<li>'+esc(byId.get(r.item.id)?.name||'Недоступное упражнение')+(r.status==='replace'?' → '+esc(r.replacement.name):r.status==='fit'?' — доступно':' — не подтверждено')+(r.machines?.length?' <small>'+esc(r.machines.join(', '))+'</small>':'')+'</li>').join(''):e.record.items.map(i=>'<li>'+esc(byId.get(i.id)?.name||'Недоступное упражнение')+' · '+i.sets.length+' подх.</li>').join('');
   const fitActions=fit&&['fit','adapt'].includes(fit.status)?'<button type="button" class="button primary" data-wl-start="'+esc(e.key)+'">'+(fit.status==='adapt'?'Принять замены и начать':'Начать тренировку')+'</button>':'';
   return '<article class="record wl-card"><div class="wl-card-top"><span class="wl-symbol" aria-hidden="true">'+category[2]+'</span><div><h3>'+esc(e.record.name)+'</h3><small>'+esc(e.groups.join(' · ')||'Мышцы не уточнены')+'</small><br><small>'+e.record.items.length+' упр. · '+(e.minutes===null?'Время не задано':'≈ '+e.minutes+' мин')+' · '+esc(levelText[e.level])+'</small></div><button type="button" class="button quiet wl-star" data-wl-favorite="'+esc(e.key)+'" aria-label="Избранное: '+esc(e.record.name)+'" aria-pressed="'+fav+'">'+(fav?'★':'☆')+'</button></div>'+
   (fit?'<div class="wl-fit" data-fit="'+fit.status+'"><svg class="wl-track" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="6" class="wl-track-bg"/><rect width="'+Math.round(c.fit/Math.max(1,fit.total)*100)+'" height="6" class="wl-track-fit"/><rect x="'+Math.round(c.fit/Math.max(1,fit.total)*100)+'" width="'+Math.min(100-Math.round(c.fit/Math.max(1,fit.total)*100),Math.round(c.replace/Math.max(1,fit.total)*100))+'" height="6" class="wl-track-adapt"/></svg><small>'+esc(statusText[fit.status])+' · '+c.fit+'/'+fit.total+(c.replace?' · '+c.replace+' замен':'')+'</small></div>':'')+
   '<details data-wl-detail="'+esc(e.key)+'" '+(opened.has(e.key)?'open':'')+'><summary>Состав и действия</summary><ul>'+detail+'</ul><details class="wl-map-details" data-wl-map="'+esc(e.key)+'" '+(mapOpened.has(e.key)?'open':'')+'><summary>Карта мышц тренировки</summary><div data-wl-map-body></div></details><div class="actions">'+(fit?fitActions:'')+'</div>'+
   (fit?'<details><summary>Действия с исходным набором (без адаптации)</summary><div class="actions">'+actions(e.record,e.origin)+'</div></details>':'<div class="actions">'+actions(e.record,e.origin)+'</div>')+'</details></article>';
  }).join('')||'<p class="muted">Нет тренировок по выбранным условиям.</p>');
  host.querySelectorAll('[data-wl-detail]').forEach(el=>el.addEventListener('toggle',()=>{if(el.open){opened.add(el.dataset.wlDetail);const m=el.querySelector('[data-wl-map][open]');if(m)drawMap(m);}else opened.delete(el.dataset.wlDetail);}));
  host.querySelectorAll('[data-wl-map]').forEach(el=>{
   el.addEventListener('toggle',()=>{if(el.open){mapOpened.add(el.dataset.wlMap);if(el.closest('[data-wl-detail]').open)drawMap(el);}else{mapOpened.delete(el.dataset.wlMap);const body=el.querySelector('[data-wl-map-body]');body.replaceChildren();delete body.dataset.rendered;}});
   if(el.open&&el.closest('[data-wl-detail]').open)drawMap(el);
  });
 }
 function drawMap(el){
  if(!live()||!el.isConnected||!el.open)return;
  const entry=entries.find(e=>e.key===el.dataset.wlMap);if(!entry)return;
  const body=el.querySelector('[data-wl-map-body]');
  if(body.dataset.rendered==='true')return;
  body.dataset.rendered='true';
  const canAdapt=entry.fit?.status==='adapt',day=new Date().toISOString().slice(0,10);
  let variant=canAdapt?(mapVariants.get(entry.key)||'adapted'):'original';
  const intro=document.createElement('p');intro.className='muted';
  const mapHost=document.createElement('div');
  const paint=()=>{
   const stateKey=entry.key+':'+variant,state=mapStates.get(stateKey)??createMapState(day);mapStates.set(stateKey,state);
   intro.textContent=variant==='adapted'?'Предложенный вариант с заменами. Состав изменится только после подтверждения.':entry.fit?.status==='unknown'?'Исходный набор: часть оборудования не подтверждена.':'Исходный набор упражнений.';
   mountLoadMap(mapHost,{day,diary:{},getExercise:id=>byId.get(id),state,preview:previewWorkout(entry.record,entry.fit,variant)});
  };
  if(canAdapt){
   const label=document.createElement('label'),select=document.createElement('select');label.textContent='Вариант карты';
   for(const [id,name] of [['original','Исходная тренировка'],['adapted','С заменами под зал']]){const opt=document.createElement('option');opt.value=id;opt.textContent=name;select.append(opt);}
   select.value=variant;select.onchange=()=>{if(!live())return;variant=select.value;mapVariants.set(entry.key,variant);paint();};label.append(select);body.append(label);
  }
  body.append(intro,mapHost);paint();
 }
 function used(key){prefs.recent=[key,...prefs.recent.filter(x=>x!==key)].slice(0,20);save();}
 async function refresh(){
  status='loading';shell();
  try{const data=await load();if(!live())return;gyms=fitGyms(data,catalog);status='ready';if(gymId&&!selected()){gymId='';saveTrainingGym(scope,'');}}
  catch{if(!live())return;gyms=[];status='error';f.fit='';}
  shell();
 }
 host.addEventListener('input',event=>{if(!live()||event.target.dataset.wlField!=='search')return;f.search=event.target.value;results();});
 host.addEventListener('change',event=>{
  if(!live())return;const el=event.target;
  if(el.hasAttribute('data-wl-gym')){gymId=el.value;saveTrainingGym(scope,gymId);f.fit='';shell();return;}
  if(el.dataset.wlField&&el.dataset.wlField!=='search'){f[el.dataset.wlField]=el.value;shell();}
 });
 host.addEventListener('click',event=>{
  if(!live())return;const b=event.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.wlView){prefs.view=d.wlView;save();f.fit='';f.category='';shell();return;}
  if(b.hasAttribute('data-wl-filters')){filtersOpen=!filtersOpen;shell();return;}
  if(b.hasAttribute('data-wl-retry')){void refresh();return;}
  if(b.hasAttribute('data-wl-reset')){Object.assign(f,emptyFilters());shell();return;}
  if(d.wlCategory){
   f.category=f.category===d.wlCategory?'':d.wlCategory;shell();
   requestAnimationFrame(()=>{
    if(!live())return;
    host.querySelector('[data-wl-results]')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
   });
   return;
  }
  if(d.wlToggle){f[d.wlToggle]=!f[d.wlToggle];if(d.wlToggle==='recent')f.sort=f.recent?'recent':'fit';shell();return;}
  if(d.wlFavorite){const key=d.wlFavorite;prefs.favorites=prefs.favorites.includes(key)?prefs.favorites.filter(x=>x!==key):[key,...prefs.favorites].slice(0,200);save();results();return;}
  if(d.wlStart){
   const source=sources().find(s=>keyOf(s)===d.wlStart),gym=selected();if(!source||!gym)return;
   try{const record=adaptedWorkout(source.record,workoutFit(source.record,catalog,gym));apply(record);used(d.wlStart);}
   catch(err){const p=document.createElement('p');p.className='error';p.setAttribute('role','alert');p.textContent=err.message;b.after(p);}return;
  }
  if(['start','shared-start'].includes(d.action)){const key=b.closest('[data-wl-detail]')?.dataset.wlDetail;if(key)used(key);}
 });
 void refresh();
}
