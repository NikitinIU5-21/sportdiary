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
const muscles=[["Грудь","M34 48 Q46 38 59 48 V68 Q45 73 34 62 Z M61 48 Q74 38 86 48 V62 Q75 73 61 68 Z"],["Плечи","M24 43 Q32 37 38 49 L31 66 21 60 Z M96 43 Q88 37 82 49 L89 66 99 60 Z"],["Руки","M19 62 L31 66 24 104 15 110 Z M101 62 L89 66 96 104 105 110 Z"],["Пресс","M46 72 H74 L70 111 H50 Z"],["Ноги","M39 116 L58 119 55 175 45 207 31 207 35 168 Z M81 116 L62 119 65 175 75 207 89 207 85 168 Z"],["Спина","M154 45 Q180 35 206 45 L195 90 180 112 165 90 Z"],["Ягодицы","M160 111 Q170 104 180 116 Q190 104 200 111 L201 132 180 142 159 132 Z"]];
function map(groups){
 const sum=Object.values(groups).reduce((a,b)=>a+b,0);
 const max=Math.max(1,...Object.values(groups));
 const count=k=>Object.entries(groups).filter(([g])=>g.toLowerCase().includes(k.toLowerCase())||(k==="Руки"&&/бицепс|трицепс|предплеч/i.test(g))).reduce((a,[,v])=>a+v,0);
 return '<div class="plan-muscles"><svg viewBox="0 0 240 225" role="img" aria-label="Карта нагрузки по группам мышц"><g fill="#36363c" stroke="#777"><circle cx="60" cy="20" r="13"/><circle cx="180" cy="20" r="13"/><path d="M47 33 L28 40 14 110 24 120 38 84 39 115 30 210 49 215 60 145 71 215 90 210 81 115 82 84 96 120 106 110 92 40 73 33Z M167 33 L148 40 134 110 144 120 158 84 159 115 150 210 169 215 180 145 191 215 210 210 201 115 202 84 216 120 226 110 212 40 193 33Z"/></g>'+muscles.map(([k,d])=>'<path d="'+d+'" fill="'+(count(k)?"#ef4055":"#48484f")+'" opacity="'+(count(k)?Math.max(.35,Math.min(1,count(k)/max)):.45)+'"><title>'+k+': '+count(k)+' подходов</title></path>').join("")+'</svg><div><strong>'+sum+' подходов по плану</strong>'+Object.entries(groups).sort((a,b)=>b[1]-a[1]).map(([g,n])=>'<div class="plan-load"><span>'+esc(g)+' · '+n+'</span><progress max="'+max+'" value="'+n+'"></progress></div>').join("")+'</div></div>';
}
export function mountPlanner(host,{diary,today,getExercise,templates=[],onTemplate,onMove}){
 if(!host)return;
 let mode="week",selected=today,anchor=today,filter="all",all=planEntries(diary,today);
 const draw=()=>{
 const start=mode==="week"?monday(anchor):monday(anchor.slice(0,7)+"-01"),days=mode==="week"?7:42;
 const dates=Array.from({length:days},(_,i)=>shift(start,i));
 const range=all.filter(x=>x.date>=start&&x.date<=dates.at(-1)&& (mode==="week"||x.date.slice(0,7)===anchor.slice(0,7)));
 const finished=range.filter(x=>x.status==="done").length;
 const dayRows=all.filter(x=>x.date===selected&&(filter==="all"||x.status===filter));
 const next=all.find(x=>x.status==="planned");
 host.innerHTML='<section class="panel stack"><div class="coach-entry"><div><h2>Календарь тренировок</h2><small>'+esc(fmt(start))+' — '+esc(fmt(dates.at(-1)))+'</small></div><div class="actions">'+b("mode","Неделя",'data-value="week" aria-pressed="'+(mode==="week")+'"')+b("mode","Месяц",'data-value="month" aria-pressed="'+(mode==="month")+'"')+'</div></div><div class="actions">'+b("prev","←")+b("today","Сегодня")+b("next","→")+'</div><div class="plan-stats"><strong>'+finished+' / '+range.length+' выполнено</strong><progress max="'+Math.max(1,range.length)+'" value="'+finished+'"></progress><small>'+(next?"Следующая: "+esc(next.plan.name)+" · "+fmt(next.date):"Нет предстоящих тренировок")+'</small></div><div class="plan-calendar">'+["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(x=>'<small>'+x+'</small>').join("")+dates.map(d=>{const rows=all.filter(x=>x.date===d);return '<button type="button" class="plan-day '+(d===selected?"selected":"")+'" data-planner="date" data-value="'+d+'" '+(d===today?'aria-current="date"':'')+'><strong>'+Number(d.slice(-2))+'</strong><span>'+rows.map(x=>statusDot(x.status)).join("")+'</span></button>';}).join("")+'</div>'+statusLegend+'</section><section class="panel stack"><h2>'+esc(fmt(selected))+'</h2><div class="actions"><button class="button primary" data-action="new" data-value="plan" data-day="'+selected+'">+ Запланировать</button><select data-template><option value="">Из шаблона…</option>'+templates.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("")+'</select><select data-plan-filter>'+[["all","Все"],...Object.entries(statusLabel)].map(([k,v])=>'<option value="'+k+'" '+(k===filter?"selected":"")+'>'+v+'</option>').join("")+'</select></div>'+ (dayRows.map(x=>'<article class="record"><small>'+statusLabel[x.status]+(x.plan.coachAssigned?" · От тренера":"")+(x.plan.recurrence?" · Серия":"")+'</small><h3>'+(x.workout?esc(x.plan.name):'<button class="button quiet" data-action="open-plan" data-value="'+esc(x.plan.id)+'" data-day="'+x.date+'">'+esc(x.plan.name)+'</button>')+'</h3><p>'+x.plan.items.map(i=>esc(getExercise(i.id)?.name||"Упражнение")).join(" · ")+'</p><div class="actions">'+(x.workout?'<button class="button" data-action="detail" data-value="'+esc(x.workout.id)+'">Результат</button>':'<button class="button" data-action="open-plan" data-value="'+esc(x.plan.id)+'" data-day="'+x.date+'">Открыть</button><button class="button primary" data-action="start" data-value="'+esc(x.plan.id)+'" data-day="'+x.date+'">Начать</button><button class="button" data-action="edit" data-value="'+esc(x.plan.id)+'" data-day="plan">Изменить</button>'+(!x.plan.recurrence?'<label>Перенести <input type="date" data-move="'+esc(x.plan.id)+'" value="'+x.date+'"></label>':""))+'</div></article>').join("")||"<p>Нет занятий по выбранному фильтру.</p>")+'</section><section class="panel stack"><h2>Мышечная нагрузка за неделю</h2>'+map(loadGroups(all.filter(x=>x.date>=monday(selected)&&x.date<=shift(monday(selected),6)),getExercise))+'<small>По основной группе упражнений, не оценка фактической нагрузки или восстановления.</small></section>';
 };
 host.addEventListener("click",e=>{const el=e.target.closest("[data-planner]");if(!el)return;const a=el.dataset.planner;if(a==="date")selected=el.dataset.value;if(a==="mode")mode=el.dataset.value;if(a==="today")anchor=selected=today;if(a==="prev"||a==="next"){const dir=a==="prev"?-1:1;if(mode==="week")anchor=shift(anchor,dir*7);else{const d=new Date(anchor.slice(0,7)+"-01");d.setUTCMonth(d.getUTCMonth()+dir);anchor=d.toISOString().slice(0,10);}selected=anchor;}draw();});
 host.addEventListener("change",e=>{if(e.target.matches("[data-plan-filter]")){filter=e.target.value;draw();}if(e.target.matches("[data-template]")&&e.target.value)onTemplate(e.target.value,selected);if(e.target.matches("[data-move]")&&e.target.value)onMove(e.target.dataset.move,e.target.value);});
 draw();
}
