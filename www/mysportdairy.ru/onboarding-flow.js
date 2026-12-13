import './onboarding-engine.js?v=5';
import {onboardingSettings,onboardingClient} from './onboarding-settings.js?v=5';
import {createTutorialGuide} from './onboarding-guide.js?v=2';
import './onboarding-practice.js?v=1';
import {setTableHead,setMetricInput} from './workout-set-ui.js?v=1';
import {setCompletionMark} from './set-completion.js?v=1';
import {filterPicker,pickerRow,pickerSearch,tutorialPickerAction} from './workout-picker-ui.js?v=1';
import {restMarkup,formatTime} from './rest-ui.js?v=1';
const engineAPI=globalThis.LiftOnboarding, practiceAPI=globalThis.LiftOnboardingPractice;
export const mainSteps=Object.freeze([
 ['create','Начнём тренировку','Нажми «Начать тренировку». Это учебный режим: настоящие результаты не изменятся.'],
 ['add-exercise','Добавим упражнение','Нажми «Выбрать из каталога».'],
 ['choose-exercise','Выбери упражнение','Для примера выбери любое из показанных силовых упражнений.'],
 ['record-set','Запиши подход','Укажи вес и повторы, затем поставь отметку выполнения справа.'],
 ['add-set','Второй подход','Нажми «Добавить подход», укажи вес и повторы, затем поставь отметку выполнения.'],
 ['rest','Отдых между подходами','Нажми «Старт» на учебном таймере отдыха. Ждать окончания не нужно.'],
 ['finish','Заверши тренировку','Посмотри, как сохраняются результаты. Учебная тренировка не попадёт в историю.'],
 ['summary','Твои результаты','В настоящем дневнике результаты появятся в истории и прогрессе. Заверши знакомство.']
].map(([id,title,text])=>Object.freeze({id,target:'practice-'+id,title,text,advance:'action'})));
let active=null;
export const isOnboardingActive=()=>!!active;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(text,action,cls='button primary')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',action);return b;};
function getStore(accountId){try{return practiceAPI.createDraftStore(window.localStorage,accountId);}catch{return null;}}
function initial(store){
 const remote=onboardingClient()?.progress.read('main');
 if(remote){if(remote.status!=='in_progress'||!remote.draft)return undefined;try{return practiceAPI.createSession({snapshot:remote.draft}).serialize();}catch{return undefined;}}
 const loaded=store?.load();return loaded?.ok&&loaded.snapshot?loaded.snapshot:undefined;
}
export function selectPracticeExercises(catalog,typeOf){
 const result=[],seen=new Set();
 for(const e of catalog||[]){
  if(!e||e.removed||e.archived||typeof e.id!=='string'||!e.id.trim()||e.id.length>160||typeof e.name!=='string'||!e.name.trim()||e.name.length>200||seen.has(e.id)||typeOf(e)!=='strength')continue;
  seen.add(e.id);result.push({id:e.id,name:e.name,tracking:'strength',group:typeof e.group==='string'?e.group:'',personal:!!e.personal});
 }
 return result.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
}
export function reconcileOnboarding(accountId){if(active&&active.accountId!==accountId)active.close();}
export function pauseOnboarding(){active?.pause();}
function launch(opts){
 if(active||!onboardingSettings().intro||!opts.canStart())return false;
 const store=getStore(opts.accountId),progress=onboardingClient()?.progress;
 let saved=initial(store);
 if(saved?.stage===mainSteps.length)saved=undefined;
 const session=practiceAPI.createSession(saved?{snapshot:saved}:{});
 const choices=selectPracticeExercises(opts.catalog,opts.typeOf);
 if(session.view().stage<3&&!choices.length){opts.onError('Нет доступных силовых упражнений для обучения.');return false;}
 const previous=document.activeElement,root=opts.appRoot;
 const host=el('div','ld-practice');host.setAttribute('role','region');host.setAttribute('aria-label','Учебный режим');
 const inner=el('div','ld-practice-inner');host.append(inner);
 let engine,guide,timer=null,closed=false,storageWarning=false;
 const priorInert=root.inert;
 function save(){if(!store||!store.save(session.serialize()))storageWarning=true;}
 function track(event){
  const view=session.view(),status=event.type==='skipped'?'skipped':event.type==='complete'?'completed':'in_progress';
  const stepId=status==='in_progress'?(view.nextStep??'summary'):event.step.id;
  // Last step completion is followed immediately by complete; keep the draft valid.
  if(status==='in_progress'&&view.completed){
   if(event.type==='step_complete')progress?.record('main',{status:'completed',stepId:'summary'},'step_complete','summary',event.elapsedMs);
   return;
  }
  progress?.record('main',{status,stepId,draft:session.serialize()},event.type,event.completedStepId??event.step.id,event.elapsedMs);
  if(['step_view','paused','skipped','complete'].includes(event.type))void progress?.flush();
 }
 function close(){
  if(closed)return;closed=true;clearInterval(timer);guide?.destroy();engine?.destroy();host.remove();root.inert=priorInert;
  if(active?.close===close)active=null;
  if(previous?.isConnected)previous.focus({preventScroll:true});
  opts.refresh?.();
 }
 function complete(id,payload){
  if(closed||!opts.canStart()){close();return;}
  try{session.dispatch(id,payload);save();engine.complete(id);}
  catch(error){const alert=inner.querySelector('[role="alert"]');if(alert)alert.textContent='Проверь введённые данные. '+(id==='record-set'||id==='add-set'?'Вес — от 0 до 1000 кг, повторы — целое число от 1 до 1000.':'Попробуй ещё раз.');}
 }
 function render(id){
  clearInterval(timer);timer=null;
  inner.replaceChildren();
  const header=el('header','ld-practice-header');
  header.append(el('span','ld-practice-label','УЧЕБНЫЙ РЕЖИМ'),button('Выйти',()=>engine.pause(),'button quiet'));
  inner.append(header,el('p','muted','Данные не попадут в историю тренировок и достижения.'));
  if(storageWarning)inner.append(el('p','ld-practice-error','Локальное сохранение недоступно. После закрытия страницы прогресс может потеряться.'));
  const panel=el('section','panel stack');
  const view=session.view(),item=view.workout?.items[0],sets=item?.sets||[];
  const titles={create:'Обзор тренировок','add-exercise':'Учебная тренировка','choose-exercise':'Каталог упражнений','record-set':'Первый подход','add-set':'Второй подход',rest:'Таймер отдыха',finish:'Учебная тренировка',summary:'Учебный результат'};
  panel.append(el('h1','',titles[id]||'Обучение'));
  const target=el('div','ld-practice-target stack');target.dataset.tourId='practice-'+id;
  const action=(text,payload)=>button(text,()=>complete(id,payload));
  if(id==='create')target.append(action('Начать тренировку'));
  if(id==='add-exercise')target.append(action('Выбрать из каталога'));
  if(id==='choose-exercise'){
   const shown=item?[choices.find(e=>e.id===item.id)??item]:choices;
   const filters=el('div','picker-filters');
   const search=el('div');search.innerHTML=pickerSearch('tutorial-picker-search');
   const groupLabel=el('label','','Группа мышц'),group=el('select');
   group.setAttribute('aria-label','Группа мышц');
   const all=el('option','','Все группы');all.value='';group.append(all);
   for(const name of [...new Set(shown.map(e=>e.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'))){const o=el('option','',name);o.value=name;group.append(o);}
   groupLabel.append(group);filters.append(groupLabel);
   const count=el('small','muted');count.setAttribute('role','status');
   const list=el('div','list ld-practice-choices');
   const input=search.querySelector('input');
   const redraw=()=>{
    const found=filterPicker(shown,{search:input.value,group:group.value,sort:'name'});
    count.textContent='Найдено: '+found.length;
    list.innerHTML=found.map(e=>pickerRow(e,{action:tutorialPickerAction(e)})).join('')||'<p class="muted">Упражнения не найдены. Попробуй изменить фильтры.</p>';
   };
   input.addEventListener('input',redraw);group.addEventListener('change',redraw);
   list.addEventListener('click',event=>{const b=event.target.closest('[data-tutorial-choice]');if(!b||!list.contains(b))return;const e=shown.find(e=>e.id===b.dataset.tutorialChoice);if(e)complete(id,e);});
   target.append(search,filters,count,list);redraw();
  }
  if(item&&id!=='choose-exercise')panel.append(el('h2','',item.name));
  if(['add-set','rest','finish','summary'].includes(id)){
   const count=id==='add-set'?1:sets.length;
   for(const [i,s] of sets.slice(0,count).entries())panel.append(el('p','', 'Подход '+(i+1)+' · '+s.kg+' кг × '+s.reps));
  }
  if(id==='record-set'||id==='add-set'){
   const previousSet=sets[id==='record-set'?0:1]||sets[0];
   const form=el('form','stack'),table=el('table','sets active-sets');
   const ordinal=id==='record-set'?1:2,key='tutorial-'+ordinal;
   const name=item?.name??'Учебное упражнение';
   // Same table, numeric inputs and completion mark as the production editor.
   // No production form ID, data-action, or event delegation.
   table.innerHTML=setTableHead(['kg','reps'])+'<tbody><tr><th scope="row">'+ordinal+'</th><td>'+setMetricInput('kg',key,previousSet?.kg,name,ordinal,{required:true,max:1000})+'</td><td>'+setMetricInput('reps',key,previousSet?.reps,name,ordinal,{required:true,max:1000})+'</td><td class="set-actions"><div class="set-actions-inner">'+setCompletionMark(key,false,name,ordinal)+'</div></td></tr></tbody>';
   const kg=table.querySelector('[name="kg-'+key+'"]'),reps=table.querySelector('[name="reps-'+key+'"]'),mark=table.querySelector('[name="done-'+key+'"]');
   const confirm=()=>{if(!form.reportValidity()){mark.checked=false;return;}complete(id,{kg:kg.value,reps:reps.value});};
   mark.addEventListener('change',()=>{if(mark.checked)confirm();});
   form.append(table);form.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();confirm();});
   if(id==='add-set'){
    const add=button('Добавить подход',()=>{add.remove();target.append(form);kg.focus({preventScroll:true});},'button');
    target.append(add);
   }else target.append(form);
  }
  if(id==='rest'){
   const rest=el('section','rest-panel rest-compact');
   rest.innerHTML=restMarkup({mode:'timer'},true);
   // Only the confirmed start is taught here; other controls remain for visual familiarity.
   for(const b of rest.querySelectorAll('button,input'))if(b.dataset.rest!=='start')b.disabled=true;
   rest.querySelector('[data-rest-clock]').textContent=formatTime(90000,'timer');
   rest.querySelector('[data-rest-status]').textContent='Учебный таймер · готов';
   const start=rest.querySelector('[data-rest="start"]');
   start.addEventListener('click',event=>{event.stopPropagation();complete(id);});
   target.append(rest);
  }
  if(id==='finish'){
   const clock=el('p','muted');const tick=()=>{const s=session.restRemaining();clock.textContent='Отдых: '+formatTime(s*1000,'timer');};
   tick();timer=setInterval(tick,1000);panel.append(clock);target.append(action('Завершить тренировку'));
  }
  if(id==='summary'){
   const summary=session.summary();
   if(summary)panel.append(el('p','',summary.exercises+' упражнение · '+summary.sets+' подхода · '+summary.volume+' кг объёма'));
   target.append(action('Завершить знакомство'));
  }
  const alert=el('p','ld-practice-error');alert.setAttribute('role','alert');panel.append(target,alert);inner.append(panel);
  host.scrollTop=0;
 }
 try{
  engine=engineAPI.createEngine({decorateCard:card=>{
   const figure=el('div','ld-tour-guide');figure.setAttribute('aria-hidden','true');card.prepend(figure);
   guide=createTutorialGuide(figure,{owner:opts.characterOwner??opts.accountId,allowCharacter:onboardingSettings().mascot});
  },onEvent:event=>{
   track(event);
   if(event.type==='step_view'){render(event.step.id);guide?.showStep(event.step.id);}
   else if(event.type==='skipped'){store?.clear();close();}
   else if(event.type==='paused'){save();close();}
   else if(event.type==='complete'){save();close();opts.onComplete?.();}
  }});
  active={accountId:opts.accountId,close,pause:()=>engine.pause()};
  root.inert=true;document.body.append(host);
  const stepId=session.view().nextStep||mainSteps[0].id;
  render(stepId);engine.start(mainSteps,{stepId:saved?stepId:undefined});
  return true;
 }catch(error){close();opts.onError('Не удалось открыть обучение. Попробуй ещё раз.');return false;}
}
export function mountOnboardingEntry(container,opts){
 if(!container||!onboardingSettings().intro||!opts.canStart()||container.querySelector('.ld-practice-entry'))return;
 const settingsSurface=opts.surface==='settings',section=el('div',settingsSurface?'ld-practice-entry actions':'panel stack ld-practice-entry');
 const error=el('p','ld-practice-error');error.setAttribute('role','status');
 const store=getStore(opts.accountId);
 function attach(){if(!section.isConnected){if(settingsSurface)container.append(section);else container.prepend(section);}}
 function refresh(){
  if(!onboardingSettings().intro){section.remove();return;}
  const snap=initial(store),client=onboardingClient(),remote=client?.progress.read('main');
  const completed=remote?.status==='completed'||snap?.stage===mainSteps.length,skipped=remote?.status==='skipped';
  const paused=remote?.status==='in_progress'||!!(snap&&snap.stage<mainSteps.length);
  const accepted=client?.get()?.welcome==='accepted';
  start.textContent=paused?'Продолжить обучение':completed||skipped?'Пройти обучение заново':'Начать знакомство';
  if(settingsSurface||paused||(!completed&&!skipped&&accepted)){attach();}
  else section.remove();
  if(client?.progress.conflicted('main'))error.textContent='Использовано состояние с другого устройства.';
 }
 function open(){
  if(!onboardingSettings().intro||!opts.canStart())return false;
  error.textContent='';
  return launch({...opts,refresh,onError:message=>{error.textContent=message;attach();},onComplete:()=>{
   // A one-time success action, never a recurring repeat-learning prompt.
   if(!onboardingSettings().intro)return;
   if(settingsSurface){refresh();error.textContent='Обучение завершено.';return;}
   section.replaceChildren(el('p','','Обучение завершено!'));
   if(typeof opts.startReal==='function')section.append(button('Начать настоящую тренировку',()=>{if(opts.canStart()){section.remove();opts.startReal();}}));
   section.append(button('Закрыть',()=>section.remove(),'button quiet'));
   attach();
  }});
 }
 const start=button('Начать знакомство',open);start.dataset.onboardingStart='';
 if(settingsSurface)section.append(start,error);
 else section.append(el('h2','','Интерактивное обучение'),el('p','muted','8 шагов · учебная тренировка без изменения статистики.'),start,error);
 refresh();return open;
}
