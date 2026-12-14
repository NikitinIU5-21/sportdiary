import {exerciseProgress,workoutStats} from "./model.js?v=20261213-workout1";
import {periods,exerciseMetrics,measurementFields} from "./overview-builder.js?v=3.1";
import {metricHistory,sparkPoints} from "./body-overview.js?v=1";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const n=v=>Number(v).toLocaleString("ru",{maximumFractionDigits:2});
export function periodStart(today,period){
 const day=new Date(today+"T00:00:00Z");
 const offset=period==="week"?(day.getUTCDay()+6)%7:Number(period)-1;
 day.setUTCDate(day.getUTCDate()-offset);return day.toISOString().slice(0,10);
}
export function periodStats(diary,today,period){
 const start=periodStart(today,period),rows=(diary.workouts??[]).filter(w=>w.date>=start&&w.date<=today);
 return rows.reduce((a,w)=>{const s=workoutStats(w);a.sets+=s.sets;a.volume+=s.volume;if(Number.isFinite(w.durationMinutes)&&w.durationMinutes>0){a.timed++;a.minutes+=w.durationMinutes;}return a;},{count:rows.length,sets:0,volume:0,timed:0,minutes:0});
}
export function exerciseSeries(diary,settings,today){
 if(!settings.exerciseId)return [];
 const start=periodStart(today,settings.period);
 return exerciseProgress(diary,settings.exerciseId,settings.metric).filter(p=>p.date>=start&&p.date<=today&&Number.isFinite(p.value)).map(p=>({day:p.date,value:p.value}));
}
export function graphMarkup(label,points,period,link,emptyText="Нет записей за выбранный период."){
 const last=points.at(-1),first=points[0],coords=sparkPoints(points,320,100);
 const chart=points.length>1?'<svg class="overview-spark" viewBox="0 0 320 100" role="img" aria-label="'+esc(label)+'"><polyline points="'+coords.map(p=>p.join(",")).join(" ")+'" fill="none" stroke="currentColor" stroke-width="2.5"/>'+coords.map((p,i)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3" fill="currentColor"><title>'+esc(points[i].day)+': '+n(points[i].value)+'</title></circle>').join("")+'</svg>':"";
 const delta=last&&first&&points.length>1?last.value-first.value:null;
 return '<section class="panel stack overview-graph"><small>'+esc(label)+'</small><strong>'+(last?n(last.value):"—")+'</strong><small>'+esc(periods[period])+(last?" · "+esc(last.day):"")+'</small>'+(delta===null?"":'<small>Изменение: '+(delta>0?"+":"")+n(delta)+'</small>')+chart+(last?"":'<p class="muted">'+esc(emptyText)+'</p>')+'<a class="button" href="#'+link+'">Подробнее</a></section>';
}
export function exerciseWidget(diary,row,today,getExercise){
 const s=row.settings,e=s.exerciseId?getExercise(s.exerciseId):null;
 return graphMarkup(e?e.name+" · "+exerciseMetrics[s.metric]:"График упражнения",e?exerciseSeries(diary,s,today):[],s.period,"progress",s.exerciseId?"Упражнение недоступно или нет записей.":"Выбери упражнение в настройках виджета.");
}
export function measurementWidget(data,row,today){
 const s=row.settings,enabled=Array.isArray(data.profile?.fields)?data.profile.fields.includes(s.field):true;
 const start=periodStart(today,s.period);
 const points=enabled?metricHistory(data.measurements??[],s.field,today).filter(p=>p.day>=start):[];
 return graphMarkup(measurementFields[s.field],points,s.period,"body",enabled?"Нет замеров за выбранный период.":"Этот замер отключён в разделе «Моё тело».");
}
