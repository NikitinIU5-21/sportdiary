import {occurrenceDates,recurrenceWeekday} from './recurrence.js';
import {workoutStats} from './model.js?v=20261213-workout1';
const plus=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const fmt=new Intl.NumberFormat('ru',{maximumFractionDigits:2});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=(id,day)=>JSON.stringify([id,day]);
export function weeklySummary(diary,today){
 const start=plus(today,-recurrenceWeekday(today)),end=plus(start,6);
 const inWeek=d=>typeof d==='string'&&d>=start&&d<=end;
 const workouts=(diary.workouts??[]).filter(w=>inWeek(w.date)&&w.date<=today);
 const planned=new Set((diary.plans??[]).flatMap(p=>occurrenceDates(p.date,p.recurrence).filter(inWeek).map(day=>key(p.id,day))));
 // Completed slots may have been removed from the current plan; retain their recorded dates.
 const completed=new Set();
 for(const w of diary.workouts??[])if(w.date<=today&&w.planId&&inWeek(w.planDate)){const k=key(w.planId,w.planDate);planned.add(k);completed.add(k);}
 const totals=workouts.reduce((s,w)=>{
  const stat=workoutStats(w);s.sets+=stat.sets;s.volume+=stat.volume;
  if(Number.isFinite(w.durationMinutes)&&w.durationMinutes>0){s.minutes+=w.durationMinutes;s.timed++;}
  return s;
 },{sets:0,volume:0,minutes:0,timed:0});
 return {start,end,count:workouts.length,planned:planned.size,completed:completed.size,...totals,
  days:Array.from({length:7},(_,i)=>{const date=plus(start,i);return {date,count:workouts.filter(w=>w.date===date).length,future:date>today,today:date===today};})};
}
export function weeklyMarkup(s){
 const duration=s.timed?fmt.format(s.minutes)+' мин':'—';
 const cards=[['Тренировки',fmt.format(s.count),'Завершено за неделю'],['Выполнение плана',s.planned?s.completed+' / '+s.planned:'—',s.planned?'Занятий по плану':'План не задан'],['Подходы',fmt.format(s.sets),'Записанные подходы'],['Тоннаж',fmt.format(s.volume)+' кг','Вес × повторы'],['Время',duration,s.timed?s.timed+' из '+s.count+' с длительностью':'Нет записанной длительности']];
 const max=Math.max(1,...s.days.map(d=>d.count));
 const dayNames=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
 return `<section class="panel stack training-week" data-training-week><div class="section-head"><div><h2>Итоги недели</h2><small>${esc(s.start.slice(8)+'.'+s.start.slice(5,7))} — ${esc(s.end.slice(8)+'.'+s.end.slice(5,7))}</small></div><a class="button" href="#progress">Прогресс</a></div><div class="training-kpis">${cards.map(([label,value,note])=>`<article><small>${label}</small><strong>${esc(value)}</strong><small>${esc(note)}</small></article>`).join('')}</div><div class="training-activity"><h3>Активность по дням</h3><div class="training-bars">${s.days.map((d,i)=>`<div class="training-day" ${d.today?'aria-current="date"':''}><span class="training-count">${d.future?'·':d.count}</span><div class="training-track"><span class="training-bar b${d.count?Math.max(1,Math.round(d.count/max*10)):0}"></span></div><small>${dayNames[i]}</small></div>`).join('')}</div><small>Количество завершённых тренировок</small></div></section>`;
}
