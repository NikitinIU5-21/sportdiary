import {calculate,collect,periodRange,validRange,level,zones,muscles,zoneFor,roleNames,zoneArea,anatomicalAreas,anatomicalAreaByMuscle} from './plan-map-engine.js?v=2-anatomy2';
import {outline,front,back} from './plan-map-art.js?v=1';
const colors=['#484850','#f1b3ba','#ed7887','#e83b53','#ad122b'];
const labels=['Нет учтённой','Низкая','Средняя','Высокая','Очень высокая'];
const fmt=x=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(x);
const ns='http://www.w3.org/2000/svg';
function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
function svg(tag,attrs){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
function button(text,fn,pressed){const b=node('button',text,'button quiet');b.type='button';if(pressed!=null)b.setAttribute('aria-pressed',String(pressed));b.onclick=fn;return b;}
function toggle(label,entries,value,fn){const group=node('div',null,'loadmap-toggle');group.setAttribute('role','group');group.setAttribute('aria-label',label);for(const [id,name] of entries)group.append(button(name,()=>fn(id),value===id));return group;}
function monthRange(day){const d=new Date(day.slice(0,7)+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+1,0);return [day.slice(0,7)+'-01',d.toISOString().slice(0,10)];}
function maxOf(map){return Math.max(1,...Array.from(map.values(),r=>r.score));}
function actualMax(map){return Math.max(0,...Array.from(map.values(),r=>r.score))||1;}
const nameOf=(type,key)=>type==='groups'?anatomicalAreas[key]:type==='surface'?zones[key]?.[0]:muscles[key]?.name;
const mapFor=(data,type)=>type==='groups'?data.areas:data[type];
const areaNames=set=>[...set].map(k=>anatomicalAreas[k]).filter(Boolean).sort((a,b)=>a.localeCompare(b,'ru')).join(', ')||'не указаны';
function detailsText(r){return [fmt(r.score)+' усл. подх.',fmt(r.sets)+' рабочих подх.',r.reps?fmt(r.reps)+' повт.':'',r.volume?fmt(r.volume)+' кг·повт.':'',r.seconds?fmt(r.seconds)+' с':'',r.meters?fmt(r.meters)+' м':''].filter(Boolean).join(' · ');}
export function createMapState(day){return {period:'week',mode:'plan',type:'surface',view:'front',cycle:monthRange(day),selected:null,expanded:false};}
export function mountLoadMap(host,{diary,day,getExercise,state,workout=null,preview=null}){
 if(!host)return;state??=createMapState(day);const single=preview??workout;const planned=!!preview;if(single){state.mode='fact';state.period='day';}
 function update(key,value){state[key]=value;if(key==='type')state.selected=null;draw();}
 function select(type,key){state.selected={type,key};draw();}
 function draw(){
  const [from,to]=periodRange(day,state.period,state.cycle),plan=single?null:calculate(collect(diary,from,to,'plan'),getExercise),fact=calculate(single?(single.items??[]):collect(diary,from,to,'fact'),getExercise),data=state.mode==='plan'?plan:fact,source=mapFor(data,state.type);
  const max=actualMax(source),focus=document.activeElement?.dataset?.mapFocus;
  host.replaceChildren();host.className='panel stack loadmap'+(planned?' loadmap-preview':'');
  host.append(node('h2',planned?'Карта мышц тренировки':workout?'Нагрузка за тренировку':'Карта нагрузки'),node('small',planned?'Предпросмотр: запланированные подходы, а не выполненная нагрузка':workout?'Только сохранённые подходы этой тренировки':'Период: '+from+' — '+to));
  const controls=node('div',null,'loadmap-controls');
  controls.append(toggle('Детализация',[['groups','Группы'],['surface','Мышцы']],state.type,v=>update('type',v)),toggle('Ракурс',[['front','Спереди'],['back','Сзади']],state.view,v=>update('view',v)));if(!single)controls.append(toggle('Период',[['day','День'],['week','Неделя'],['cycle','Цикл']],state.period,v=>update('period',v)),toggle('Источник',[['plan','План'],['fact','Факт']],state.mode,v=>update('mode',v)));host.append(controls);
  if(state.period==='cycle'){
   const range=node('div',null,'loadmap-controls'),error=node('small','Выбери даты цикла (не более 366 дней).');
   const fields=state.cycle.map((v,i)=>{const label=node('label',i?'До':'От'),input=node('input');input.type='date';input.value=v;label.append(input);range.append(label);return input;});
   range.append(button('Применить',()=>{const values=fields.map(f=>f.value);if(!validRange(...values)){error.textContent='Некорректный диапазон: максимум 366 дней.';return;}update('cycle',values);}));host.append(range,error);
  }
  const stats=node('div',null,'loadmap-stats');for(const [title,r] of (single?[[planned?'Запланировано':'Выполнено',fact]]:[['План',plan],['Факт',fact]])){const el=node('div',null,'loadmap-stat');el.append(node('small',title),node('strong',fmt(r.total.sets)+' подх.'));if(r.cardio.intervals)el.append(node('small','Кардио: '+fmt(r.cardio.intervals)+' интервалов · '+fmt(r.cardio.seconds/60)+' мин · '+fmt(r.cardio.meters)+' м'));if(r.mobility.sets)el.append(node('small','Растяжка и мобильность: '+fmt(r.mobility.sets)+' подх. · '+fmt(r.mobility.seconds/60)+' мин · '+fmt(r.mobility.reps)+' повт.'));stats.append(el);}host.append(stats);
  const layout=node('div',null,'loadmap-layout'),art=node('div',null,'loadmap-art'),side=node('div',null,'stack loadmap-side');
  const picture=svg('svg',{viewBox:'0 0 260 600',role:'group','aria-label':'Интерактивная карта мышц '+(state.view==='front'?'спереди':'сзади')});
  const base=svg('g',{fill:'#92929b',stroke:'#c3c3ca','stroke-width':'.8','aria-hidden':'true'});base.append(svg('path',{d:outline}),svg('path',{d:outline,transform:'translate(260 0) scale(-1 1)'}),svg('path',{d:'M130 9 C106 9 105 26 107 44 Q110 62 130 69 Q150 62 153 44 C155 26 154 9 130 9Z'}));picture.append(base);
  for(const [zone,path] of Object.entries(state.view==='front'?front:back)){
   const key=state.type==='groups'?zoneArea[zone]:zone,r=source.get(key),l=level(r?.score??0,max);
   const selected=state.selected?.type==='detail'?zoneFor.get(state.selected.key)===zone:state.selected?.type===state.type&&state.selected.key===key;
   const title=nameOf(state.type,key)+' · '+labels[l]+' · '+fmt(r?.score??0)+' усл. подх.';
   const g=svg('g',{class:'loadmap-zone'+(selected?' selected':''),fill:colors[l],role:'button',tabindex:'0','aria-label':title,'aria-pressed':String(selected),'data-map-focus':'zone-'+zone});
   const tip=svg('title',{});tip.textContent=title;g.append(tip,svg('path',{d:path}),svg('path',{d:path,transform:'translate(260 0) scale(-1 1)'}));g.addEventListener('click',()=>select(state.type,key));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(state.type,key);}});picture.append(g);
  }
  art.append(picture);const legend=node('div',null,'loadmap-legend');labels.forEach((v,i)=>{const n=node('span');const sw=svg('svg',{viewBox:'0 0 12 12','aria-hidden':'true'});sw.append(svg('rect',{width:12,height:12,rx:2,fill:colors[i]}));n.append(sw,node('span',v));legend.append(n);});art.append(legend,node('small',planned?'Цвет — относительное число условных подходов на этой карте. Кардио, растяжка и мобильность учитываются отдельно. Не оценка интенсивности, перегрузки или восстановления.':'Цвет — относительно максимальной нагрузки на карте. Не оценка перегрузки или восстановления.'));
  const selected=state.selected,info=node('section',null,'loadmap-info stack');info.setAttribute('aria-live','polite');
  if(selected){const r=mapFor(data,selected.type).get(selected.key);info.append(node('h3',nameOf(selected.type,selected.key)??'Мышца'),node('p',r?detailsText(r):'Нет учтённой нагрузки в выбранных данных.'));
   if(selected.type==='surface'||selected.type==='groups'){const keys=selected.type==='groups'?Object.keys(muscles).filter(k=>anatomicalAreaByMuscle[k]===selected.key):zones[selected.key]?.[2]??[];const list=node('div',null,'loadmap-muscle-links');for(const k of keys)list.append(button(muscles[k].name,()=>select('detail',k)));info.append(list);}
   if(selected.type==='detail'&&!zoneFor.has(selected.key))info.append(node('small','Мышца не выделена на поверхностном силуэте; данные доступны здесь.'));
   if(r){info.append(node('h3','Вклад упражнений'));for(const e of [...r.exercises.values()].sort((a,b)=>b.score-a.score)){const row=node('div',null,'loadmap-contribution');row.append(node('strong',e.name),node('small',roleNames[e.role]+' · '+fmt(e.sets)+' подх. · '+fmt(r.score?e.score/r.score*100:0)+'%'),node('small',detailsText(e)));info.append(row);}}
   info.append(button('Снять выбор',()=>{state.selected=null;draw();}));
  }else info.append(node('p','Нажми на мышцу или выбери её в списке, чтобы увидеть упражнения и вклад в нагрузку.'));
  side.append(info,node('h3',planned?(state.type==='groups'?'Задействованные группы':'Основные зоны'):state.type==='groups'?'Нагрузка по группам':'Наиболее нагруженные зоны'));
  const list=node('div',null,'loadmap-ranking');
  const ranked=(state.type==='groups'?Object.keys(anatomicalAreas).map(k=>[k,source.get(k)??{score:0}]):[...source.entries()].filter(([,r])=>r.score>0)).sort((a,b)=>b[1].score-a[1].score||a[0].localeCompare(b[0]));
  for(const [key,r] of (state.type==='groups'||state.expanded?ranked:ranked.slice(0,6))){const b=button('',()=>select(state.type,key),selected?.type===state.type&&selected.key===key);b.classList.add('loadmap-rank');b.dataset.mapFocus='rank-'+key;const p=node('progress');p.max=max;p.value=r.score;b.append(node('strong',nameOf(state.type,key)),node('span',fmt(r.score)+' усл. подх.'),p);list.append(b);}
  if(!ranked.length)list.append(node('p','Нет учтённых подходов.'));
  side.append(list);if(state.type!=='groups'&&ranked.length>6)side.append(button(state.expanded?'Свернуть список':'Все зоны',()=>update('expanded',!state.expanded)));
  layout.append(art,side);host.append(layout);
  if(state.type==='surface'){
   const label=node('label','Все мышцы, включая глубокие'),s=node('select');s.setAttribute('aria-label','Выбрать отдельную мышцу');const empty=node('option','Выбрать мышцу');empty.value='';s.append(empty);
   for(const [key,m] of Object.entries(muscles).sort((a,b)=>a[1].name.localeCompare(b[1].name,'ru'))){const o=node('option',m.name+' · '+fmt(data.detail.get(key)?.score??0));o.value=key;s.append(o);}s.value=selected?.type==='detail'?selected.key:'';s.onchange=()=>{if(s.value)select('detail',s.value);};label.append(s);host.append(label);
  }
  host.append(node('small','Подробно классифицировано '+data.classifiedSets+' из '+data.total.sets+' рабочих подходов. Основная мышца = 1, вспомогательная = 0,5, стабилизатор = 0,25. Одна зона или область учитывается один раз на подход по самой сильной роли. При отсутствии точной связи область не угадывается. Дроп-ступени не увеличивают число подходов; их повторения, вес и время включены в отдельные показатели. '+(planned?'Предпросмотр — только запланированные подходы выбранного набора. Условные баллы не измеряют физиологическую нагрузку; цвета разных вариантов нельзя напрямую сравнивать.':workout?'Факт — подходы только этой сохранённой тренировки.':'План — актуальные сохранённые планы, факт — сохранённые тренировки по фактической дате.')));
  if(data.cardio.intervals){const c=data.cardio;host.append(node('small','Кардио учитывается отдельно и не окрашивает карту силовых подходов. Области мышц: '+(areaNames(c.areas))+'. Классифицировано '+c.classifiedIntervals+' из '+c.intervals+' интервалов.'));if(c.unmapped.length){const d=node('details');d.append(node('summary','Кардио с неполной классификацией ('+c.unmapped.length+')'));for(const e of c.unmapped)d.append(node('p',e.name+' · '+e.intervals+' интервалов'));host.append(d);}}
  if(data.mobility.sets){const m=data.mobility;host.append(node('small','Растяжка и мобильность отдельно от силовой карты: '+m.byKind.stretch+' подх. растяжки, '+m.byKind.mobility+' подх. мобильности'+(m.byKind.unknown?', '+m.byKind.unknown+' без уточнения вида':'')+'. Области: '+areaNames(m.areas)+'. Растягиваются: '+areaNames(m.stretchAreas)+'. Участвуют в движении: '+areaNames(m.motionAreas)+'. Классифицировано '+m.classifiedSets+' из '+m.sets+' подходов.'));if(m.unmapped.length){const d=node('details');d.append(node('summary','Растяжка и мобильность с неполной классификацией ('+m.unmapped.length+')'));for(const e of m.unmapped)d.append(node('p',e.name+' · '+e.sets+' подх.'));host.append(d);}}
  if(data.unmapped.length){const d=node('details');d.append(node('summary','Упражнения с неполной классификацией ('+data.unmapped.length+')'));for(const e of data.unmapped)d.append(node('p',e.name+' · '+e.sets+' подх. · '+(e.partial?'частично':'без точных мышц')));host.append(d);}
  if(focus){for(const el of host.querySelectorAll('[data-map-focus]'))if(el.dataset.mapFocus===focus){el.focus({preventScroll:true});break;}}
 }
 draw();
}
