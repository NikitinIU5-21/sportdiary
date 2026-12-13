// Seasonal presentation only. Account opt-out is independent of tutorial settings.
export const winterEnabled=state=>state?.winterTheme!==false;
export const isWinterSeason=day=>/^\d{4}-(?:12-(?:1[5-9]|2[0-9]|3[01])|01-(?:0[1-9]|1[0-4]))$/.test(day);
export const WINTER_GOAL=12;
export function winterCounts(workouts,day){
 const years=new Map(),seen=new Set();
 for(const w of workouts??[]){
  if(!w||typeof w.id!=="string"||seen.has(w.id)||typeof w.date!=="string"||!/^\d{4}-12-(?:0[1-9]|[12][0-9]|3[01])$/.test(w.date)||w.date>day)continue;
  seen.add(w.id);const y=w.date.slice(0,4);years.set(y,(years.get(y)??0)+1);
 }
 return years;
}
export function winterGarland(){
 return '<div class="winter-decoration winter-garland" aria-hidden="true"><svg viewBox="0 0 360 25" preserveAspectRatio="none" focusable="false"><path class="winter-wire" d="M0 1 Q90 26 180 1 Q270 26 360 1"/>'+Array.from({length:18},(_,i)=>{const x=10+i*20,y=1+12.5*(1-Math.pow((x%180-90)/90,2));return '<g class="winter-light winter-light-'+(i%3)+' winter-phase-'+(i%6)+'" transform="translate('+x+' '+y.toFixed(2)+')"><circle r="7" class="winter-glow"/><path d="M-1.6 -2v-3h3.2v3" class="winter-cap"/><ellipse cy="2" rx="2.6" ry="4.3"/></g>';}).join("")+'</svg></div>';
}
export function winterCard(workouts,day,icon){
 if(!isWinterSeason(day))return "";
 const december=day.slice(5,7)==="12",year=String(Number(day.slice(0,4))-(december?0:1)),count=winterCounts(workouts,day).get(year)??0,percent=Math.min(100,Math.floor(count/WINTER_GOAL*100));
 const days=december?Math.round((Date.parse((Number(year)+1)+"-01-01")-Date.parse(day))/86400000):0;
 return '<section class="panel stack winter-decoration winter-card"><div class="section-head"><div><small>НОВОГОДНИЙ ЧЕЛЛЕНДЖ</small><h2>'+(december?"Завершаем год в движении!":"С Новым годом!")+'</h2></div>'+icon("snowflake")+'</div><p>Цель декабря — '+WINTER_GOAL+' тренировок</p><div class="winter-count"><strong>'+count+' из '+WINTER_GOAL+'</strong><span>'+percent+'%</span></div><progress max="'+WINTER_GOAL+'" value="'+Math.min(count,WINTER_GOAL)+'" aria-label="Прогресс декабрьской цели"></progress><small>'+(count>=WINTER_GOAL?"Цель выполнена!":december?"До Нового года: "+days+" дн.":"Итог декабря")+'</small></section>';
}
export function winterAwards(workouts,day,icon){
 const earned=[...winterCounts(workouts,day)].filter(([,n])=>n>=WINTER_GOAL).sort((a,b)=>b[0].localeCompare(a[0]));
 return earned.length?'<section class="panel stack winter-awards"><h2>Сезонные достижения</h2>'+earned.map(([year,n])=>'<div class="winter-earned">'+icon("snowflake")+'<div><strong>Зимняя серия · '+year+'</strong><p>'+n+' тренировок в декабре</p></div></div>').join("")+'</section>':"";
}
export function winterPreferenceRow(icon,enabled,connected){
 return '<div class="winter-settings"><label class="settings-switch"><span class="settings-icon amber">'+icon("snowflake")+'</span><span class="settings-copy"><strong>Новогоднее оформление</strong><small>15 декабря — 14 января</small></span><input type="checkbox" name="winter-theme" '+(enabled?'checked ':'')+(connected?'':'disabled')+'></label><small data-winter-status role="status">'+(connected?"Сохраняется в аккаунте.":"Для изменения требуется интернет.")+'</small></div>';
}
export function mountWinterPreference(host,{client,valid,apply}){
 const input=host?.querySelector('[name="winter-theme"]'),status=host?.querySelector("[data-winter-status]");
 if(!input||!status||!client)return;
 let busy=false;
 input.addEventListener("change",async()=>{
  if(busy||!valid())return;
  const enabled=input.checked;busy=true;input.disabled=true;apply(enabled);status.textContent="Сохранение…";
  try{const state=await client.send({kind:"winter_theme",enabled});if(valid()){apply(winterEnabled(state));if(input.isConnected)status.textContent="Сохранено в аккаунте.";}}
  catch(e){if(valid()){apply(winterEnabled(client.get()));if(input.isConnected)status.textContent="Не сохранено: "+(e.message||"проверь соединение");}}
  finally{busy=false;if(input.isConnected){input.checked=winterEnabled(client.get());input.disabled=!client.connected();}}
 });
}
