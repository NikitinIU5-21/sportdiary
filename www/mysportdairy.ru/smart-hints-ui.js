/* Small, explicit help controls. No overlay or automatic prompt in this module. */
import {normalizeHintMode} from './smart-hints-engine.js?v=1';
import {onboardingClient} from './onboarding-settings.js?v=6';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const explanations=Object.freeze({
 'superset':['Суперсет','Назначь двум или более упражнениям одну группу, одинаковое число обычных подходов и отдых после круга.'],
 'drop-set':['Дроп-сет','Ступень дроп-сета — продолжение подхода с меньшим весом. Добавляй её после обычного подхода.'],
 'awards':['Награды','Уровень зависит от числа завершённых тренировок. У каждой медали свой показатель и порог. Нажми на награду, чтобы узнать условие.'],
 'progress-metric':['О показателях','Максимальный вес — наибольший вес в записанных подходах. Объём нагрузки — сумма веса × повторений для учитываемых подходов. Время и дистанция показываются для соответствующих упражнений.'],
 'rest-mode':['Режим таймера','Таймер отсчитывает заданное время до нуля, секундомер считает прошедшее время.'],
 'rest-auto':['Запуск отдыха','При включении этой настройки можно начать отдых кнопкой после подхода.'],
 'rest-compact':['Компактная панель','Уменьшает панель таймера во время тренировки. Настройки звука и вибрации не меняются.']
});
export function mountHintSettings(container,{refresh}={}){
 const c=onboardingClient();
 if(!container||!c?.get()||container.querySelector('.ld-hint-settings'))return;
 const section=el('section','panel stack ld-hint-settings'),status=el('p','muted');
 status.setAttribute('role','status');
 section.append(el('h2','','Умный помощник'));
 const label=el('label','','Режим подсказок'),select=el('select');select.name='smart-hints-mode';
 for(const [id,title] of [['off','Без подсказок'],['smart','Умные подсказки'],['full','Расширенная помощь']]){
  const option=el('option','',title);option.value=id;select.append(option);
 }
 select.value=normalizeHintMode(c.get().hints?.mode);label.append(select);
 const note=el('small','muted');
 const describe=()=>{note.textContent=({off:'Не показывать дополнительные советы и пояснения.',smart:'Редкие советы по текущим действиям, не более двух новых за день.',full:'Дополнительные пояснения к незнакомым функциям, с теми же ограничениями.'})[select.value];};
 select.addEventListener('change',describe);describe();
 const save=el('button','button quiet','Сохранить режим');save.type='button';
 const allowed=c.settings().intro===true;
 select.disabled=save.disabled=!allowed||!c.connected();
 if(!allowed)section.append(el('small','muted','Интерактивное обучение выключено. Подсказки не показываются.'));
 else if(!c.connected())section.append(el('small','muted','Для изменения режима требуется интернет.'));
 save.addEventListener('click',async()=>{
  if(c!==onboardingClient()||!c.settings().intro||!c.connected())return;
  select.disabled=save.disabled=true;status.textContent='';
  try{await c.send({kind:'hint_mode',mode:select.value});status.textContent='Режим сохранён в аккаунте.';refresh?.();}
  catch(e){select.value=normalizeHintMode(c.get()?.hints?.mode);describe();status.textContent=e.message||'Не удалось сохранить режим.';}
  finally{select.disabled=save.disabled=!c.settings().intro||!c.connected();}
 });
 section.append(label,note,save,status);
 container.prepend(section);return section;
}
export function mountInfoHints(container){
 const c=onboardingClient(),state=c?.get();
 if(!container||!state||!state.settings.intro||state.hints?.mode==='off')return;
 for(const target of container.querySelectorAll('[data-hint-info]')){
  const entry=explanations[target.dataset.hintInfo];
  if(!entry||target.querySelector('.ld-info-hint'))continue;
  const details=el('details','ld-info-hint'),summary=el('summary','','ⓘ');
  summary.setAttribute('aria-label',entry[0]);summary.title=entry[0];
  details.append(summary,el('p','ld-info-text',entry[1]));target.append(details);
 }
}
