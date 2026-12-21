import {validateRecoveryJournal} from './recovery-journal.mjs?v=1';
const fields=[['sleepMinutes','Сон, минут',0,1440],['sleepQuality','Качество сна',1,5],['fatigue','Усталость',1,5],['soreness','Болезненность мышц',1,5],['stress','Стресс',1,5],['energy','Энергия',1,5]];
export function mountJournalForm(host,{record=null,onSave,onCancel,onDelete,onReload}){
 const form=document.createElement('form');
 form.className='journal-form';
 for(const [key,label,min,max] of fields){
  const row=document.createElement('label');row.textContent=label+' ';
  const input=document.createElement('input');input.type='number';input.name=key;input.min=String(min);input.max=String(max);input.step='1';input.value=record?.data?.[key]??'';row.append(input);form.append(row);
 }
 const message=document.createElement('p');message.setAttribute('role','status');
 const button=(label,type,fn)=>{const b=document.createElement('button');b.type=type;b.textContent=label;if(fn)b.onclick=fn;form.append(b);return b;};
 const save=button('Сохранить','submit');const cancel=button('Отмена','button',onCancel);
 const reload=button('Загрузить актуальную запись','button',()=>{if(onReload&&confirm('Сбросить несохранённые изменения и загрузить актуальную запись?'))run(onReload);});reload.hidden=true;
 let conflicted=false;
 const run=async fn=>{if(reload.disabled)return;for(const el of form.elements)el.disabled=true;message.textContent='';try{await fn();}catch(e){if(e.status===409){conflicted=true;reload.hidden=false;}message.textContent=e.status===409?'Запись изменена на другом устройстве. Загрузите актуальную запись. Несохранённые изменения будут сброшены.':'Не удалось сохранить изменения.';}finally{for(const el of form.elements)el.disabled=false;if(conflicted){save.disabled=true;for(const el of form.querySelectorAll('button'))if(el!==reload&&el!==cancel)el.disabled=true;}}};
 if(record&&onDelete)button('Удалить запись','button',()=>{if(confirm('Удалить запись за этот день?'))run(()=>onDelete(record.revision));});
 form.append(message);form.onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(fields.map(([key])=>[key,form.elements.namedItem(key).value===''?null:Number(form.elements.namedItem(key).value)]));run(()=>onSave(validateRecoveryJournal(data),record?.revision??0));};
 host.replaceChildren(form);form.querySelector('input')?.focus();
}
