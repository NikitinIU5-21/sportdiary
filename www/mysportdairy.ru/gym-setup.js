import {setupProfilesById,setupProfiles} from './gym-setup-data.js?v=1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function setupChecklist(exercise){
 if(!exercise||exercise.personal||exercise.archived||exercise.removed)return [];
 const entry=setupProfilesById[exercise.id];
 return [...setupProfiles[entry&&entry.name===exercise.name?entry.profile:'general']];
}
export function confirmedSetupExercises(machine,catalog){
 if(machine?.verified!==true||machine.archived)return [];
 const byId=catalog instanceof Map?catalog:new Map(catalog.map(e=>[e.id,e]));
 return [...new Set(machine.exerciseIds||[])].map(id=>byId.get(id)).filter(e=>e&&!e.personal&&!e.archived&&!e.removed);
}
export function personalSetupKey(scope,machine,exercise){
 if(typeof scope!=='string'||!scope||!machine?.id||!machine.gymId||!exercise?.id||machine.quantity!==1||!confirmedSetupExercises(machine,[exercise]).length)return null;
 return 'lift.gym-setup:v1:'+JSON.stringify([scope,machine.gymId,machine.id,machine.brand||'',machine.model||'',exercise.id]);
}
export function readPersonalSetup(scope,machine,exercise,storage){
 const key=personalSetupKey(scope,machine,exercise);if(!key)return '';
 try{return (storage??globalThis.localStorage).getItem(key)?.slice(0,500)||'';}catch{return '';}
}
export function savePersonalSetup(scope,machine,exercise,value,storage){
 const key=personalSetupKey(scope,machine,exercise);if(!key||typeof value!=='string'||value.length>500)return false;
 try{const s=storage??globalThis.localStorage;value=value.trim();if(value)s.setItem(key,value);else s.removeItem(key);return true;}catch{return false;}
}
export function setupChecklistHTML(exercise){
 const fields=setupChecklist(exercise);if(!fields.length)return '';
 return '<h4>Перед выполнением проверь</h4><ul>'+fields.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul><small>Только если регулировка предусмотрена конкретной моделью. Используй её инструкцию; точные положения приложение не назначает.</small>';
}
export function setupNotesHTML(machine,exercise,scope,storage){
 if(!personalSetupKey(scope,machine,exercise))return '';
 return '<div class="stack" data-setup-notes data-machine="'+esc(machine.id)+'" data-exercise="'+esc(exercise.id)+'"><label>Мои настройки<textarea rows="2" maxlength="500" data-setup-value placeholder="Запиши свои проверенные положения регулировок">'+esc(readPersonalSetup(scope,machine,exercise,storage))+'</textarea></label><small>Запись относится к указанной модели в этом зале, не к QR-экземпляру. Только в этом браузере, без синхронизации и передачи клубу. Проверь положения перед повторным использованием.</small><div class="actions"><button type="button" class="button" data-setup-save>Сохранить</button><button type="button" class="button quiet" data-setup-delete>Удалить</button></div><small role="status" data-setup-status></small></div>';
}
export function bindSetupNotes(host,machines,catalog,scope){
 if(!host||!scope)return;
 for(const node of host.querySelectorAll('[data-setup-notes]')){
  if(node.dataset.boundSetup==='1')continue;node.dataset.boundSetup='1';
  const m=machines.find(m=>m.id===node.dataset.machine),e=catalog instanceof Map?catalog.get(node.dataset.exercise):catalog.find(e=>e.id===node.dataset.exercise);
  if(!personalSetupKey(scope,m,e))continue;
  const value=node.querySelector('[data-setup-value]'),status=node.querySelector('[data-setup-status]');
  const save=remove=>{if(!node.isConnected)return;const ok=savePersonalSetup(scope,m,e,remove?'':value.value);if(ok&&remove)value.value='';status.textContent=ok?(remove?'Удалено':'Сохранено в этом браузере'):'Не удалось сохранить. Проверь доступ к локальному хранилищу.';};
  node.querySelector('[data-setup-save]').addEventListener('click',()=>save(false));
  node.querySelector('[data-setup-delete]').addEventListener('click',()=>save(true));
 }
}
