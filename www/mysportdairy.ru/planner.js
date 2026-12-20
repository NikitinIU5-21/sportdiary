import {mountLoadMap,createMapState} from './plan-map.js?v=3-anatomy2';
import {occurrenceDates} from "./recurrence.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
export const monday=d=>shift(d,-((new Date(d).getUTCDay()+6)%7));
export function planEntries(diary,today){
 const done=new Map(diary.workouts.filter(w=>w.planId&&w.planDate).map(w=>[w.planId+"|"+w.planDate,w]));
 const result=diary.plans.flatMap(plan=>occurrenceDates(plan.date,plan.recurrence).map(date=>({plan,date,workout:done.get(plan.id+"|"+date),status:done.has(plan.id+"|"+date)?"done":date<today?"missed":"planned"})));
 const keys=new Set(result.map(x=>x.plan.id+"|"+x.date));
 for(const w of diary.workouts)if(w.planId&&w.planDate&&!keys.has(w.planId+"|"+w.planDate))result.push({plan:w,date:w.planDate,workout:w,status:"done"});
 return result.sort((a,b)=>a.date.localeCompare(b.date));
}
export function loadGroups(rows,getExercise){
 const groups=Object.create(null);for(const {plan} of rows)for(const item of plan.items){const g=getExercise(item.id)?.group||"Без группы";groups[g]=(groups[g]||0)+item.sets.length;}return groups;
}
const fmt=d=>new Intl.DateTimeFormat("ru",{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(d));
const statusLabel={done:"Выполнено",missed:"Пропущено",planned:"Запланировано"};
const statusDot=status=>'<i class="plan-status-dot" data-status="'+status+'" title="'+statusLabel[status]+'" aria-hidden="true"></i>';
const statusLegend='<div class="plan-legend" aria-label="Обозначения календаря">'+["planned","done","missed"].map(status=>'<span>'+statusDot(status)+statusLabel[status]+'</span>').join("")+'<span>Пусто — отдых / нет плана</span></div>';
const b=(action,label,attrs="")=>'<button type="button" class="button quiet" data-planner="'+action+'" '+attrs+'>'+label+'</button>';
export function mountPlanner(host,{diary,today,getExercise,templates=[],onTemplate,onMove}){
 if(!host)return;
 let mode="week",selected=today,anchor=today,filter="all",all=planEntries(diary,today);const mapState=createMapState(today);
 const draw=()=>{
 const start=mode==="week"?monday(anchor):monday(anchor.slice(0,7)+"-01"),days=mode==="week"?7:42;
 const dates=Array.from({length:days},(_,i)=>shift(start,i));
 const range=all.filter(x=>x.date>=start&&x.date<=dates.at(-1)&& (mode==="week"||x.date.slice(0,7)===anchor.slice(0,7)));
 const finished=range.filter(x=>x.status==="done").length;
 const dayRows=all.filter(x=>x.date===selected&&(filter==="all"||x.status===filter));
 const next=all.find(x=>x.status==="planned");
 host.innerHTML='<section class="panel stack"><div class="coach-entry"><div><h2>Календарь тренировок</h2><small>'+esc(fmt(start))+' — '+esc(fmt(dates.at(-1)))+'</small></div><div class="actions">'+b("mode","Неделя",'data-value="week" aria-pressed="'+(mode==="week")+'"')+b("mode","Месяц",'data-value="month" aria-pressed="'+(mode==="month")+'"')+'</div></div><div class="actions">'+b("prev","←")+b("today","Сегодня")+b("next","→")+'</div><div class="plan-stats"><strong>'+finished+' / '+range.length+' выполнено</strong><progress max="'+Math.max(1,range.length)+'" value="'+finished+'"></progress><small>'+(next?"Следующая: "+esc(next.plan.name)+" · "+fmt(next.date):"Нет предстоящих тренировок")+'</small></div><div class="plan-calendar" data-tour-id="plan-calendar">'+["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(x=>'<small>'+x+'</small>').join("")+dates.map(d=>{const rows=all.filter(x=>x.date===d);return '<button type="button" class="plan-day '+(d===selected?"selected":"")+'" data-planner="date" data-value="'+d+'" '+(d===today?'aria-current="date"':'')+'><strong>'+Number(d.slice(-2))+'</strong><span>'+rows.map(x=>statusDot(x.status)).join("")+'</span></button>';}).join("")+'</div>'+statusLegend+'</section><section class="panel stack"><h2>'+esc(fmt(selected))+'</h2><div class="actions"><button class="button primary" data-action="new" data-value="plan" data-day="'+selected+'">+ Запланировать</button><select data-template><option value="">Из каталога тренировок…</option>'+templates.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("")+'</select><select data-plan-filter>'+[["all","Все"],...Object.entries(statusLabel)].map(([k,v])=>'<option value="'+k+'" '+(k===filter?"selected":"")+'>'+v+'</option>').join("")+'</select></div>'+ (dayRows.map(x=>'<article class="record"><small>'+statusLabel[x.status]+(x.plan.coachAssigned?" · От тренера":"")+(x.plan.recurrence?" · Серия":"")+'</small><h3>'+(x.workout?esc(x.plan.name):'<button class="button quiet" data-action="open-plan" data-value="'+esc(x.plan.id)+'" data-day="'+x.date+'">'+esc(x.plan.name)+'</button>')+'</h3><p>'+x.plan.items.map(i=>esc(getExercise(i.id)?.name||"Упражнение")).join(" · ")+'</p><div class="actions">'+(x.workout?'<button class="button" data-action="detail" data-value="'+esc(x.workout.id)+'">Результат</button>':'<button class="button" data-action="open-plan" data-value="'+esc(x.plan.id)+'" data-day="'+x.date+'">Открыть</button><button class="button primary" data-action="start" data-value="'+esc(x.plan.id)+'" data-day="'+x.date+'">Начать</button><button class="button" data-action="edit" data-value="'+esc(x.plan.id)+'" data-day="plan">Изменить</button>'+(!x.plan.recurrence?'<label>Перенести <input type="date" data-move="'+esc(x.plan.id)+'" value="'+x.date+'"></label>':""))+'</div></article>').join("")||"<p>Нет занятий по выбранному фильтру.</p>")+'</section><section data-detailed-loadmap data-tour-id="plan-load"></section>';
 mountLoadMap(host.querySelector('[data-detailed-loadmap]'),{diary,day:selected,getExercise,state:mapState});
 };
 host.addEventListener("click",e=>{const el=e.target.closest("[data-planner]");if(!el)return;const a=el.dataset.planner;if(a==="date")selected=el.dataset.value;if(a==="mode")mode=el.dataset.value;if(a==="today")anchor=selected=today;if(a==="prev"||a==="next"){const dir=a==="prev"?-1:1;if(mode==="week")anchor=shift(anchor,dir*7);else{const d=new Date(anchor.slice(0,7)+"-01");d.setUTCMonth(d.getUTCMonth()+dir);anchor=d.toISOString().slice(0,10);}selected=anchor;}draw();});
 host.addEventListener("change",e=>{if(e.target.matches("[data-plan-filter]")){filter=e.target.value;draw();}if(e.target.matches("[data-template]")&&e.target.value)onTemplate(e.target.value,selected);if(e.target.matches("[data-move]")&&e.target.value)onMove(e.target.dataset.move,e.target.value);});
 draw();
}
