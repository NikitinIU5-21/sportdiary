/* Admin-only aggregate report. No personal identifiers or workout details. */
const labels={main:'Основное знакомство',plan:'Мой план',catalog:'Каталог',history:'История',progress:'Прогресс',achievements:'Достижения',body:'Моё тело',coach:'Тренер',templates:'Шаблоны',character:'Подходыч'};
const stepLabels={create:'Начать тренировку','add-exercise':'Открыть добавление','choose-exercise':'Выбрать упражнение','record-set':'Записать подход','add-set':'Второй подход',rest:'Таймер',finish:'Завершить тренировку',summary:'Завершить обучение','plan-create':'Планирование','plan-calendar':'Календарь','plan-load':'Карта нагрузки','catalog-search':'Поиск','catalog-filters':'Фильтры','catalog-results':'Каталог','catalog-custom':'Своё упражнение','history-new':'Новая запись','history-record':'История','progress-exercise':'Упражнение','progress-metric':'Показатели','progress-chart':'График','award-level':'Уровень','award-next':'Ближайшая награда','award-collection':'Коллекция','body-tabs':'Вкладки','body-measure':'Замеры','body-progress':'Сравнение','body-avatar':'Аватар','coach-switch':'Дневник спортсмена','coach-filter':'Фильтр','coach-list':'Подопечные','template-new':'Шаблон','template-list':'Применение','template-generator':'Генератор','character-settings':'Настройки','character-preview':'Предпросмотр'};
const count=v=>Number.isSafeInteger(v)&&v>=0?v:0;
export const ratio=(n,d)=>count(d)>0&&count(n)<=count(d)?count(n)/count(d):null;
export const percent=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1?new Intl.NumberFormat('ru',{style:'percent',maximumFractionDigits:1}).format(v):'—';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
function metric(label,value,detail){
 const n=el('div','stat');n.append(el('dt','',label),el('dd','',value));if(detail)n.append(el('small','muted',detail));return n;
}
export function mountOnboardingReport(host,request){
 if(!host)return;
 const header=el('section','panel stack'),status=el('p','muted','Загрузка…'),body=el('div','stack');
 status.setAttribute('role','status');
 const refresh=el('button','button quiet','Обновить');refresh.type='button';
 header.append(el('p','','Агрегированные показатели обучения. Логины и учебные веса не отображаются.'),refresh,status);
 host.replaceChildren(header,body);
 let version=0,selected='main';
 function render(report){
  body.replaceChildren();
  const cohort=report.cohort??{},grid=el('dl','stat-grid');
  grid.append(metric('Новые аккаунты с первым входом',count(cohort.eligibleAccounts)),
   metric('Первая реальная тренировка',percent(cohort.activationRate),count(cohort.activated)+' / '+count(cohort.eligibleAccounts)),
   metric('Активация за 7 суток',percent(cohort.activation7?.rate),count(cohort.activation7?.activated)+' / '+count(cohort.activation7?.eligible)),
   metric('Медиана до первой записи',typeof cohort.medianHoursToWorkout==='number'?new Intl.NumberFormat('ru',{maximumFractionDigits:1}).format(cohort.medianHoursToWorkout)+' ч':'—','Среди активированных'));
  const r=el('section','panel stack');r.append(el('h2','','Активация'),grid,el('small','muted','Новые аккаунты после внедрения функции. Считается первое серверное сохранение собственной тренировки, не импорт или учебная запись.'));body.append(r);
  const retention=el('section','panel stack'),days=el('dl','stat-grid');retention.append(el('h2','','Удержание'));
  for(const d of [1,7,30]){const v=cohort.retention?.['d'+d]??{};days.append(metric('D'+d,percent(v.rate),count(v.active)+' / '+count(v.eligible)+' аккаунтов'));}
  retention.append(days,el('small','muted','Посещение личного дневника в целевой день UTC. В знаменателе только аккаунты с полностью прошедшим днём. «—» означает недостаточно данных.'));body.append(retention);
  if(report.smartHints){
   const h=report.smartHints,section=el('section','panel stack'),m=el('dl','stat-grid');
   m.append(metric('Аккаунты с сохранёнными данными',count(h.accounts)),metric('Без подсказок',count(h.modes?.off)),metric('Умный режим',count(h.modes?.smart)),metric('Расширенный режим',count(h.modes?.full)),metric('Обучение выключено',count(h.learningDisabled)));
   section.append(el('h2','','Умный помощник'),m,el('small','muted','Среди обычных аккаунтов с сохранённым состоянием обучения. Отключение обучения и выбранный режим могут пересекаться. Резервирование слота не гарантирует показ: подсказка может быть отменена при смене страницы.'));
   const names={'catalog-empty':'Своё упражнение','plan-map':'Карта мышц','template-reuse':'Повторяющиеся тренировки','timer-adjust':'Настройка таймера','superset':'Суперсеты','template-plan':'Шаблон в план','insight-weight':'Динамика веса','insight-plan':'Выполнение плана','insight-load':'Распределение подходов','insight-level':'Следующий уровень'};
   for(const [id,v] of Object.entries(h.hints??{})){
    const row=el('div','ld-report-row');
    row.append(el('strong','',names[id]??id),el('small','muted','Резервировали: '+count(v.claimed)+' · закрыли: '+count(v.dismissed)+' · нажали действие: '+count(v.acted)+' · использовали функцию: '+count(v.used)));
    section.append(row);
   }
   body.append(section);
  }
  const tour=el('section','panel stack'),select=el('select');select.setAttribute('aria-label','Сценарий обучения');
  for(const [id,title] of Object.entries(labels)){const opt=el('option','',title);opt.value=id;select.append(opt);}
  select.value=selected;select.addEventListener('change',()=>{selected=select.value;render(report);});
  const data=report.tours?.[selected]??{},stats=el('dl','stat-grid');
  stats.append(metric('Начали',count(data.started)),metric('Завершили сейчас',count(data.completed)),metric('Пропустили сейчас',count(data.skipped)),metric('В процессе',count(data.inProgress)),metric('Доля завершивших сейчас',percent(ratio(data.completed,data.started))));
  tour.append(el('h2','','Воронка обучения'),select,stats,el('p','muted','Текущие статусы и накопленные уникальные просмотры/завершения. Разница показывает незавершённые шаги, но не подтверждает окончательный уход: пользователь может вернуться.'));
  for(const [id,v] of Object.entries(data.steps??{})){
   const row=el('div','ld-report-row'),title=el('strong','',stepLabels[id]??id),info=el('small','muted','Просмотрели: '+count(v.viewedAccounts)+' · завершили: '+count(v.completedAccounts)+' · разница: '+Math.max(0,count(v.viewedAccounts)-count(v.completedAccounts)));
   const bar=el('progress');bar.max=Math.max(1,count(data.started),count(v.completedAccounts));bar.value=count(v.completedAccounts);bar.setAttribute('aria-label','Завершили шаг '+(stepLabels[id]??id));
   row.append(title,bar,info);
   if(count(v.timedSamples)>0)row.append(el('small','muted','Среднее время завершённого шага: '+new Intl.NumberFormat('ru',{maximumFractionDigits:1}).format(count(v.totalElapsedMs)/count(v.timedSamples)/1000)+' с · '+count(v.timedSamples)+' измерений'));
   tour.append(row);
  }
  body.append(tour);
 }
 async function load(){
  const v=++version;refresh.disabled=true;status.textContent='Загрузка…';
  try{const result=await request('onboarding/report');if(!host.isConnected||v!==version)return;render(result.report);status.textContent='Обновлено: '+new Date(result.report.asOf).toLocaleString('ru');}
  catch(e){if(host.isConnected&&v===version){body.replaceChildren();status.textContent=e.message||'Не удалось загрузить отчёт.';}}
  finally{if(v===version)refresh.disabled=false;}
 }
 refresh.addEventListener('click',load);void load();
}
