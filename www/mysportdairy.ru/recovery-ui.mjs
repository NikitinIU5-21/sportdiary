import {recoveryRecommendations} from './recovery-recommendations.mjs?v=1';
import {describeRecoveryAreas} from './recovery-model.mjs?v=1';
import {mountJournalForm} from './recovery-journal-form.mjs?v=1';
import {createRecoveryState,selectRecoveryPeriod} from './recovery-state.mjs?v=1';
import {shapes,silhouette,femaleSilhouette} from './recovery-map.mjs?v=1';
import {aggregateRecoveryLoad} from './recovery-load.mjs?v=1';
// Original prototype structure; readiness and private diary remain unavailable.
export const markup = `<div id="today" class="heading section"><div><h1>Восстановление (beta)</h1><div class="muted" id="dateLabel"></div></div><div class="controls"><button id="theme" type="button">☀ Светлая</button><button class="primary" id="logBtn" disabled>+ Самочувствие</button></div></div><div class="grid overview"><section class="card hero"><div class="dial" id="dial"><div class="dial-inner"><div class="big" id="score">—</div><div class="small muted">Готовность</div></div></div><div><h2 id="status">Недостаточно данных</h2><p id="statusText" class="muted">Оценка готовности пока недоступна.</p><div class="small muted">Не является медицинским измерением</div></div></section><div class="grid metrics"><section class="card metric"><div class="muted">☾ Сон</div><div class="big" id="sleepValue">—</div><span class="small muted" id="sleepQuality">Нет записи</span></section><section class="card metric"><div class="muted">▥ Нагрузка</div><div class="big" id="loadValue">—</div><span class="small muted">Условные силовые подходы</span></section></div></div>
<section id="muscles" class="section"><h2>Карта восстановления мышц</h2><div class="grid mapgrid"><div class="card"><div class="panelhead"><h3>Анатомические области</h3><div class="controls"><button id="male" class="active">М</button><button id="female">Ж</button></div></div><div class="bodybox" id="bodybox"><figure><svg id="front" viewBox="0 0 160 320" aria-label="Вид спереди"></svg><figcaption class="small muted">Спереди</figcaption></figure><figure><svg id="back" viewBox="0 0 160 320" aria-label="Вид сзади"></svg><figcaption class="small muted">Сзади</figcaption></figure></div><div class="legend">Серый — нет учтённой силовой нагрузки · красный — нагрузка есть</div><p class="note">Схематические модели М/Ж, не анатомический атлас. Выберите область на схеме. Числа отражают условную нагрузку, не готовность мышц.</p></div><div class="card"><h3>По группам мышц</h3><div class="musclelist" id="muscleList"></div><div class="detail" id="muscleDetail" aria-live="polite"></div></div></div></section>
<section class="section" id="history"><h2>Нагрузка и сон</h2><div class="grid history"><div class="card"><div class="panelhead"><h3>История нагрузки</h3><div class="controls"><button id="week" class="active">7 дней</button><button id="month">30 дней</button></div></div><div class="chart" id="loadChart" aria-label="Нагрузка по дням"></div><p class="note">Учитываются завершённые тренировки за выбранный период.</p><div id="sessions" class="sessions"></div></div><div class="card"><div class="panelhead"><h3>Сон</h3><button id="sleepBtn" disabled>Изменить</button></div><div class="big" id="sleepBig">—</div><div class="small muted" id="sleepSource">Дневник сна пока не подключён.</div><div id="sleepStats"></div><div class="detail"><b>Спортивные часы</b><div class="small muted">Zepp/Amazfit — будущая интеграция. Ручной дневник доступен при подключении к сети.</div></div></div></div></section>
<section class="section" id="recommend"><h2>Рекомендации на выбранный день</h2><div class="grid recommend" id="recs"></div><p class="note">Рекомендации основаны на зарегистрированной нагрузке и самочувствии, не являются оценкой физиологической готовности.</p></section><section class="section" id="calendar"><h2>Календарь</h2><div class="grid calendar-wrap"><div class="card"><div class="panelhead"><h3 id="monthLabel"></h3><div class="controls"><button id="prev" aria-label="Предыдущий месяц">‹</button><button id="next" aria-label="Следующий месяц">›</button></div></div><div id="calendarGrid" class="calendar"></div><div class="legend">Точка — завершённая тренировка</div></div><div class="card"><h3>Дневник самочувствия</h3><div id="dayLog"></div><button id="editLog" class="primary" disabled>+ Записать самочувствие</button></div></div></section><div id="journalEditor"></div><p class="note" id="journalNotice">Дневник сна и самочувствия временно недоступен: защищённое хранение ещё не подключено.</p>`;
export const dayKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export function monthDays(date) {
 const year=date.getFullYear(), month=date.getMonth();
 return {offset:(new Date(year,month,1,12).getDay()+6)%7,days:Array.from({length:new Date(year,month+1,0).getDate()},(_,i)=>new Date(year,month,i+1,12))};
}
export function selectRecoveryArea(state,index) {
 if(!Number.isInteger(index)||index<0||index>=state.areas.length) throw new RangeError('Unsupported recovery area');
 return {...state,selectedArea:index};
}
export function mapMarkup(areas,selected,model,side) {
 return `<path class="silhouette" d="${model==='f'?femaleSilhouette:silhouette}"/>`+shapes[side].map(([i,p])=>`<path class="zone ${areas[i].load>0?'loaded':''} ${selected===i?'selected':''}" tabindex="0" role="button" aria-pressed="${selected===i}" aria-label="${areas[i].name}" data-zone="${i}" d="${p}"><title>${areas[i].name}: ${areas[i].load===null?"нет данных":areas[i].load+" усл. подх."}</title></path>`).join('');
}
export function mountRecovery(host,{today=new Date(),loadSource=null,journalApi=null,readOnly=false}={}) {
 if(!host)return;
 const shadow=host.shadowRoot??host.attachShadow({mode:'open'});
 const current=new Date(today.getFullYear(),today.getMonth(),today.getDate(),12);
 let selected=new Date(current),view=new Date(current.getFullYear(),current.getMonth(),1,12),model='m',state=createRecoveryState(),observations={};
 host.dataset.theme='dark';
 shadow.innerHTML='<link rel="stylesheet" href="./recovery.css?v=1">'+markup;
 const $=id=>shadow.getElementById(id); const fmt=d=>d.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
 function chooseArea(i){state=selectRecoveryArea(state,i);renderMap();}
 function renderMap(){
  for(const side of ['front','back']){$(side).innerHTML=mapMarkup(state.areas,state.selectedArea,model,side);$(side).querySelectorAll('[data-zone]').forEach(el=>{el.addEventListener('click',()=>chooseArea(Number(el.dataset.zone)));el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseArea(Number(el.dataset.zone));$(side).querySelector(`[data-zone="${el.dataset.zone}"]`)?.focus();}});});}
  $('bodybox').classList.toggle('model-f',model==='f');
  for(const [id,value] of [['male','m'],['female','f']]){$(id).classList.toggle('active',model===value);$(id).setAttribute('aria-pressed',String(model===value));}
  $('muscleList').innerHTML=state.areas.map((a,i)=>`<button class="muscle ${i===state.selectedArea?'sel':''}" data-muscle="${i}" aria-pressed="${i===state.selectedArea}"><span>${a.name}</span><svg class="bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect width="${Math.min(100,100*(a.load??0)/Math.max(1,...state.areas.map(x=>x.load??0)))}" height="6" fill="#dc5555" rx="3"/></svg><b>${a.load??"—"}</b></button>`).join('');
  $('muscleList').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{chooseArea(Number(b.dataset.muscle));$('muscleList').querySelector(`[data-muscle="${b.dataset.muscle}"]`)?.focus();}));
  $('muscleDetail').textContent=state.selectedArea===null?'Выберите анатомическую область.':state.areas[state.selectedArea].name+' — '+(state.areas[state.selectedArea].load===null?'нет данных о нагрузке':state.areas[state.selectedArea].load+' усл. силовых подходов');
  const area=state.areas[state.selectedArea];const observed=area&&observations[area.name];if(observed)$('muscleDetail').textContent+=' · '+(observed.daysSinceLoad===null?'Нет зарегистрированной нагрузки за 30 дней':'Последняя нагрузка: '+observed.daysSinceLoad+' дн. назад')+' · За 7 дней: '+observed.recentLoad+' усл. подх.';
 }
 function renderCalendar(){
  const {offset,days}=monthDays(view);$('monthLabel').textContent=view.toLocaleDateString('ru-RU',{month:'long',year:'numeric'});
  $('calendarGrid').innerHTML=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>`<span class="weekday">${x}</span>`).join('')+'<span></span>'.repeat(offset)+days.map(d=>`<button class="day ${loadSource?.workouts.some(w=>w.date===dayKey(d))?'trained':''} ${dayKey(d)===dayKey(selected)?'selected':''}" data-day="${d.getDate()}" aria-label="${fmt(d)}" aria-pressed="${dayKey(d)===dayKey(selected)}" ${d>current?'disabled':''}>${d.getDate()}</button>`).join('');
  $('calendarGrid').querySelectorAll('button:not(:disabled)').forEach(b=>b.addEventListener('click',()=>{selected=new Date(view.getFullYear(),view.getMonth(),Number(b.dataset.day),12);renderDate();renderCalendar();renderPeriod();$('calendarGrid').querySelector(`[data-day="${b.dataset.day}"]`)?.focus();}));
  $('next').disabled=view.getFullYear()===current.getFullYear()&&view.getMonth()===current.getMonth();
 }
 let journalRecord=null,journalEpoch=0;
 const journalButtons=['logBtn','sleepBtn','editLog'];
 if(readOnly)for(const id of journalButtons)$(id).hidden=true;
 function renderRecommendations(){const items=recoveryRecommendations({areas:observations,journal:journalRecord?.data??null,historyAvailable:!!loadSource});$('recs').replaceChildren(...items.map(item=>{const el=document.createElement('div');el.className='card';el.textContent=item.text;return el;}));}
 function showJournal(record){
  journalRecord=record;const data=record?.data??{};
  const minutes=data.sleepMinutes;
  const sleep=minutes==null?'—':Math.floor(minutes/60)+' ч '+minutes%60+' мин';
  $('sleepValue').textContent=sleep;$('sleepBig').textContent=sleep;
  $('sleepQuality').textContent=data.sleepQuality==null?'Нет оценки качества':'Качество: '+data.sleepQuality+'/5';
  $('sleepSource').textContent=record?'Ручная запись':'Нет записи';
  $('dayLog').textContent=record?['Усталость: '+(data.fatigue??'—'),'Болезненность: '+(data.soreness??'—'),'Стресс: '+(data.stress??'—'),'Энергия: '+(data.energy??'—')].join(' · '):'Нет записи за выбранный день.';renderRecommendations();
 }
 async function refreshJournal(){
  const epoch=++journalEpoch;const day=dayKey(selected);
  $('journalEditor').replaceChildren();showJournal(null);
  for(const id of journalButtons)$(id).disabled=true;
  $('journalNotice').textContent='Загрузка дневника…';
  try{const record=await journalApi.read(day);if(epoch!==journalEpoch||!host.isConnected)return;showJournal(record);$('journalNotice').textContent=readOnly?'Дневник подопечного · только просмотр':'Личный дневник';if(!readOnly)for(const id of journalButtons)$(id).disabled=false;}
  catch{if(epoch===journalEpoch&&host.isConnected)$('journalNotice').textContent='Дневник недоступен. Обновите страницу при подключении к сети.';}
 }
 function openJournal(){
  if(readOnly)return;
  const day=dayKey(selected),epoch=journalEpoch;
  mountJournalForm($('journalEditor'),{record:journalRecord,onReload:async()=>{if(epoch===journalEpoch&&host.isConnected)await refreshJournal();},onCancel:()=>$('journalEditor').replaceChildren(),onSave:async(data,revision)=>{await journalApi.save(day,data,revision);if(epoch===journalEpoch&&host.isConnected)await refreshJournal();},onDelete:async revision=>{await journalApi.remove(day,revision);if(epoch===journalEpoch&&host.isConnected)await refreshJournal();}});
  $('journalEditor').scrollIntoView({block:'nearest'});
 }
 if(journalApi&&!readOnly)for(const id of journalButtons)$(id).onclick=openJournal;
 function renderDate(){$('dateLabel').textContent=(dayKey(selected)===dayKey(current)?'Сегодня · ':'')+fmt(selected);$('dayLog').textContent=fmt(selected)+' — дневник самочувствия пока недоступен.';if(journalApi)void refreshJournal();}
 function renderPeriod(){for(const [id,p] of [['week',7],['month',30]]){$(id).classList.toggle('active',state.period===p);$(id).setAttribute('aria-pressed',String(state.period===p));}$('loadChart').textContent=`Нет данных за ${state.period} дней`;$('sessions').textContent='История тренировок пока не подключена.';if(loadSource){const result=aggregateRecoveryLoad({...loadSource,today:dayKey(selected),period:state.period});const ids=new Map(loadSource.areaOptions.map(([id,name])=>[name,id]));state={...state,areas:state.areas.map(a=>({...a,load:result.areas[ids.get(a.name)]?.strength??null}))};$('loadValue').textContent=String(state.areas.reduce((sum,a)=>sum+(a.load??0),0));const allDaily=Array.from({length:30},(_,i)=>{const d=new Date(selected);d.setDate(d.getDate()-29+i);const key=dayKey(d);const day=aggregateRecoveryLoad({...loadSource,workouts:loadSource.workouts.filter(w=>w.date===key),today:key,period:7});return {key,daysAgo:29-i,areas:day.areas,value:Object.values(day.areas).reduce((sum,a)=>sum+a.strength,0),sessions:day.sessions};});const byId=describeRecoveryAreas({areaOptions:loadSource.areaOptions,dailyLoads:allDaily,historyAvailable:true});observations=Object.fromEntries(loadSource.areaOptions.map(([id,name])=>[name,byId[id]]));const daily=allDaily.slice(-state.period);const max=Math.max(1,...daily.map(d=>d.value));$('loadChart').innerHTML=daily.map(d=>`<div class="recovery-daybar" title="${d.key}: ${d.value} усл. подх., тренировок: ${d.sessions}"><svg viewBox="0 0 20 100" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="${100-100*d.value/max}" width="20" height="${100*d.value/max}" rx="3" fill="#dc5555"/></svg><small>${d.key.slice(8)}</small></div>`).join('');$('sessions').textContent=`Без анатомической привязки: ${result.unmapped}`;renderMap();}renderRecommendations();}
 $('theme').onclick=()=>{host.dataset.theme=host.dataset.theme==='dark'?'light':'dark';$('theme').textContent=host.dataset.theme==='dark'?'☀ Светлая':'☾ Тёмная';};
 for(const [id,m] of [['male','m'],['female','f']])$(id).onclick=()=>{model=m;renderMap();};
 for(const [id,p] of [['week',7],['month',30]])$(id).onclick=()=>{state=selectRecoveryPeriod(state,p);renderPeriod();};
 $('prev').onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()-1,1,12);renderCalendar();};$('next').onclick=()=>{if(!$('next').disabled){view=new Date(view.getFullYear(),view.getMonth()+1,1,12);renderCalendar();}};
 $('recs').innerHTML='<div class="card">Недостаточно данных для рекомендаций.</div>';
 renderMap();renderCalendar();renderDate();renderPeriod();
}
