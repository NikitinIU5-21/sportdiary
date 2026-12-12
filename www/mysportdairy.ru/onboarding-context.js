/* Read-only contextual tours over real app sections. */
import './onboarding-engine.js?v=5';
import {onboardingSettings,onboardingClient} from './onboarding-settings.js?v=4';
import {createTutorialGuide} from './onboarding-guide.js?v=1';
const make=(id,selector,title,text)=>Object.freeze({id,target:id,selector,title,text,advance:'manual'});
const tours={
 plan:[make('plan-create','.page-head [data-action="new"][data-value="plan"]','Запланируй тренировку','Здесь создаётся тренировка на выбранную дату. Можно открыть план заранее.'),make('plan-calendar','.plan-calendar','Календарь','Выбирай дни, неделю или месяц. Отметки показывают выполненные, пропущенные и будущие занятия.'),make('plan-load','[data-detailed-loadmap]','Карта нагрузки','Показывает распределение нагрузки по мышцам из плана, а не измерение восстановления.')],
 catalog:[make('catalog-search','[name="catalog-search"]','Поиск','Найди упражнение по названию.'),make('catalog-filters','.filters','Фильтры','Уточняй группу мышц, оборудование и источник каталога.'),make('catalog-results','#catalog-list','Каталог','В списке доступны упражнения и их описание, а при наличии — изображения и видео.'),make('catalog-custom','.page-head [data-action="exercise-form"]','Своё упражнение','Если нужного упражнения нет, добавь его в личный каталог.')],
 history:[make('history-new','.page-head [data-action="new"][data-value="workout"]','Новая запись','Здесь можно записать тренировку.'),make('history-record','.record, .empty','История результатов','Завершённые тренировки сгруппированы по месяцам. В карточке можно посмотреть подходы и объём.')],
 progress:[make('progress-exercise','[name="progress-exercise"], .empty','Выбор упражнения','После первой записи выбери упражнение, чтобы увидеть его динамику.'),make('progress-metric','[name="progress-metric"], .empty','Показатели','Сравни рабочий вес, объём, повторы или другой доступный показатель.'),make('progress-chart','#progress-results, .empty','График','Здесь будут результаты реальных тренировок. Учебные подходы сюда не попадут.')],
 achievements:[make('award-level','.award-hero','Уровень','Уровень растёт по мере выполнения тренировок.'),make('award-next','.award-track','Ближайшая награда','Здесь видно, сколько осталось до следующей цели.'),make('award-collection','.award-grid','Коллекция','Медали отражают реальные достижения, а не учебные действия.')],
 body:[make('body-tabs','#body-page .body-tabs','Вкладки','Обзор, замеры, прогресс и аватар — отдельные вкладки раздела.'),make('body-measure','#body-page [data-value="measure"]','Замеры','Во вкладке замеров можно вести контрольные записи.'),make('body-progress','#body-page [data-value="progress"]','Сравнение','Отслеживай динамику показателей и сравнивай даты.'),make('body-avatar','#body-page [data-value="avatar"]','Мой аватар','Здесь можно посмотреть модель тела.')],
 coach:[make('coach-switch','#coach-athlete','Дневник спортсмена','Выбор подопечного меняет контекст. Перед редактированием проверь, чей дневник открыт.'),make('coach-filter','[data-coach-filter]','Фильтр','Выбери спортсмена для просмотра сводки.'),make('coach-list','#coach-summary .coach-list','Подопечные','Открывай дневник спортсмена, если у тебя есть доступ. В обучении переход заблокирован.')],
 templates:[make('template-new','.page-head [data-action="new"][data-value="template"]','Шаблон','Сохрани набор упражнений для повторного использования.'),make('template-list','.record, .empty','Повторное использование','Из шаблона можно начать тренировку или добавить её в план. Суперсеты и дроп-сеты настраиваются в редакторе.'),make('template-generator','.page-head a[href="#generator"], a[href="#generator"]','Генератор','Если генератор доступен, здесь можно подобрать программу тренировок.')],
 character:[make('character-settings','#motivator-settings form, #motivator-settings','Подходыч','Выбери оригинальный образ и настройки поведения персонажа.'),make('character-preview','#motivator-settings .character-preview-model','Предпросмотр','Проверь внешний вид и анимации. Отключение персонажа не отключает само обучение.')]
};
export const contextTours=Object.freeze(Object.fromEntries(Object.entries(tours).map(([k,v])=>[k,Object.freeze(v)])));
const allowedStatuses=new Set(['in_progress','completed','skipped']);
export function normalizeContextState(value,page){
 if(!Object.hasOwn(contextTours,page)||!value||!allowedStatuses.has(value.status)||!contextTours[page].some(s=>s.id===value.stepId))return null;
 return {status:value.status,stepId:value.stepId};
}
export function createContextStore(storage,owner){
 if(typeof owner!=='string'||!owner.trim()||owner.length>200)throw TypeError('Invalid account');
 const key=page=>'lift-diary.onboarding.context.v1.'+encodeURIComponent(owner)+'.'+page;
 return Object.freeze({
  load(page){if(!Object.hasOwn(contextTours,page))return null;try{return normalizeContextState(JSON.parse(storage.getItem(key(page))),page);}catch{return null;}},
  save(page,value){const state=normalizeContextState(value,page);if(!state)return false;try{storage.setItem(key(page),JSON.stringify(state));return true;}catch{return false;}}
 });
}
export function canOfferContext(page,{own=true,coach=false,editing=false}={}){
 return own&&!editing&&Object.hasOwn(contextTours,page)&&(page!=='coach'||coach);
}
let current=null;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export function isContextActive(){return !!current;}
export function pauseContextTour(){current?.pause();}
function storageFor(owner){try{return createContextStore(window.localStorage,owner);}catch{return null;}}
export function mountContextEntry(container,opts){
 const {page,owner,appRoot}=opts;
 if(!container||!canOfferContext(page,opts)||container.querySelector('.ld-context-entry'))return;
 const store=storageFor(owner),steps=contextTours[page];
 const progress=onboardingClient()?.progress;
 let state=normalizeContextState(progress?.read(page),page)||store?.load(page)||null,storageFailed=false;
 const section=el('section','ld-context-entry panel');
 const text=el('span','muted');
 const start=el('button','button quiet');start.type='button';
 const dismiss=el('button','button quiet','Не сейчас');dismiss.type='button';
 function refresh(){
  if(progress?.conflicted(page)){state=normalizeContextState(progress.read(page),page);}
  const first=!state,paused=state?.status==='in_progress';
  text.textContent=(first?'Впервые в этом разделе?':paused?'Можно продолжить знакомство.':'Подсказки по разделу')+(storageFailed?' · Статус не сохранён.':'')+(progress?.conflicted(page)?' · Использовано состояние с другого устройства.':'');
  start.textContent=paused?'Продолжить':first?'Показать возможности':'Пройти заново';
  dismiss.hidden=!first;
 }
 function save(status,stepId,event){state={status,stepId};if(!store?.save(page,state))storageFailed=true;progress?.record(page,state,event);if(status!=='in_progress'||event==='paused'||event==='step_view')void progress?.flush();}
 dismiss.addEventListener('click',()=>{save('skipped',steps[0].id,'skipped');refresh();});
 start.addEventListener('click',()=>{
  if(current||!opts.canStart())return;
  let engine,guide,closed=false;
  const priorInert=appRoot.inert;
  const close=()=>{if(closed)return;closed=true;guide?.destroy();engine?.destroy();appRoot.inert=priorInert;current=null;refresh();if(start.isConnected)start.focus({preventScroll:true});};
  try{
   engine=globalThis.LiftOnboarding.createEngine({readOnly:true,resolveTarget:id=>{
    const s=steps.find(x=>x.id===id);if(!s)return null;
    for(const selector of s.selector.split(',')){const node=[...container.querySelectorAll(selector.trim())].find(n=>n.getClientRects().length&&n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0);if(node)return node;}return null;
   },decorateCard:card=>{
    const figure=el('div','ld-tour-guide');figure.setAttribute('aria-hidden','true');card.prepend(figure);
    guide=createTutorialGuide(figure,{owner:opts.characterOwner??owner,allowCharacter:onboardingSettings().mascot});
   },onEvent:event=>{
    if(event.type==='start'||event.type==='resume'||event.type==='step_complete'){progress?.record(page,{status:'in_progress',stepId:event.step.id},event.type,event.completedStepId??event.step.id,event.elapsedMs);}
    if(event.type==='step_view'){save('in_progress',event.step.id,'step_view');guide?.showStep('choose-exercise');}
    else if(event.type==='paused'){save('in_progress',event.step.id,'paused');close();}
    else if(event.type==='skipped'){save('skipped',event.step.id,'skipped');close();}
    else if(event.type==='complete'){save('completed',event.step.id,'complete');close();}
   }});
   current={pause:()=>engine.pause()};
   appRoot.inert=true;
   engine.start(steps,{stepId:state?.status==='in_progress'?state.stepId:undefined});
  }catch{close();text.textContent='Не удалось открыть подсказки.';}
 });
 section.append(text,start,dismiss);container.prepend(section);refresh();
}
