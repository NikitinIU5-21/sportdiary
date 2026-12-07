import {sortedWorkouts} from "./model.js";

const key = name => name.trim().toLocaleLowerCase('ru');
export function workoutNames(diary, search="") {
 const seen=new Set(), result=[], needle=key(search);
 for(const row of sortedWorkouts(diary)){
  const name=typeof row.name==="string"?row.name.trim():"";
  if(!name)continue;
  const normalized=key(name);
  if(seen.has(normalized))continue;
  seen.add(normalized);
  if(normalized.includes(needle))result.push(name);
 }
 return result;
}

export function mountWorkoutNames(wrapper,diary){
 if(!wrapper)return;
 const field=wrapper.querySelector('input[name="name"]');
 const toggle=wrapper.querySelector('.workout-name-toggle');
 const list=wrapper.querySelector('.workout-name-options');
 const status=wrapper.querySelector('.workout-name-status');
 let open=false;
 function close(){
  open=false;list.hidden=true;toggle.setAttribute('aria-expanded','false');
 }
 function show(search=""){
  const values=workoutNames(diary,search);
  list.replaceChildren();
  for(const name of values){
   const b=document.createElement('button');b.type='button';b.className='workout-name-option';b.textContent=name;
   b.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse")e.preventDefault();});
   b.addEventListener('click',()=>{
    field.value=name;field.dispatchEvent(new Event('input',{bubbles:true}));close();field.focus();
   });list.append(b);
  }
  if(!values.length){
   const message=document.createElement('p');message.className='workout-name-empty';
   message.textContent='Нет подходящих названий. Можно ввести новое.';list.append(message);
  }
  open=true;list.hidden=false;toggle.setAttribute('aria-expanded','true');
  status.textContent=values.length?'Найдено названий: '+values.length:'Нет подходящих названий';
 }
 toggle.addEventListener('click',()=>{if(open)close();else show();});
 field.addEventListener('input',()=>show(field.value));
 wrapper.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&open){e.preventDefault();close();field.focus();}
  if(e.key==='ArrowDown'&&e.target===field){e.preventDefault();if(!open)show(field.value);list.querySelector('button')?.focus();}
 });
 wrapper.addEventListener('focusout',e=>{if(e.relatedTarget&&!wrapper.contains(e.relatedTarget))close();});
 document.addEventListener('pointerdown',function outside(e){if(!wrapper.isConnected){document.removeEventListener('pointerdown',outside);return;}if(!wrapper.contains(e.target))close();});
}
