import {classification} from './muscle-classification.js?v=20261204-muscles1';
import {muscles} from './muscle-classification-data.js?v=20261204-muscles1';
const strength={primary:1,secondary:.4,stabilizer:.12};
const roles={primary:'Основная',secondary:'Вспомогательная',stabilizer:'Стабилизирующая'};
const colors=['#55555b','#eab308','#f97316','#ef4444'];
const levels=['Нет учтённой нагрузки','Низкая','Средняя','Высокая'];
const keyOf=id=>String(id??'').replace(/_(left|right)$/,'');
export function calculatePlanLoad(items,getExercise){
 const detail=Object.create(null),unmapped=[],groups=Object.create(null);
 let total=0;
 for(const item of items){
  const e=getExercise(item.id),n=(item.sets??[]).filter(s=>!s.drop).length;
  total+=n;
  const name=e?.name??'Упражнение недоступно', group=e?.group??'Без группы';
  groups[group]=(groups[group]??0)+n;
  const links=classification(e), exact=links.filter(l=>Object.hasOwn(muscles,l.key));
  if(!exact.length||links.some(l=>!Object.hasOwn(muscles,l.key)))unmapped.push({name,group,sets:n});
  const strongest=new Map();
  for(const l of exact)if(!strongest.has(l.key)||strength[l.role]>strength[strongest.get(l.key)])strongest.set(l.key,l.role);
  for(const [key,role] of strongest){
   const r=detail[key]??={score:0,primary:0,secondary:0,stabilizer:0,exercises:[]};
   r[role]+=n;r.score+=n*strength[role];r.exercises.push({name,role,sets:n});
  }
 }
 const max=Math.max(0,...Object.values(detail).map(r=>r.score));
 const scores={};
 for(const [key,r] of Object.entries(detail)){r.level=!r.score?0:r.score/max>=.67?3:r.score/max>=.34?2:1;scores[key]=r.score;}
 return {detail,unmapped,groups,total,scores};
}
function node(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function button(text,fn){const b=node('button',text,'button quiet');b.type='button';b.onclick=fn;return b;}
function select(label,options){const l=node('label',label),s=node('select');s.setAttribute('aria-label',label);for(const [value,text] of options){const o=node('option',text);o.value=value;s.append(o);}l.append(s);return [l,s];}
const states=new WeakMap();
export function mountPlanLoad(host,draft,getExercise){
 if(!host)return;
 const state=states.get(draft)??{open:false,sex:'male',deep:false,selected:''};states.set(draft,state);
 const data=calculatePlanLoad(draft.items,getExercise);
 const details=node('details');details.open=state.open;details.className='panel stack';
 details.append(node('summary','Карта мышечной нагрузки · '+data.total+' подх.'));
 const body=node('div',null,'stack');details.append(body);host.append(details);
 body.append(node('p','Ориентировочная нагрузка по запланированным подходам. Дроп-ступени не считаются отдельными рабочими подходами; цвета относительные, не оценка риска или восстановления.','muted'));
 const legend=node('div',null,'actions');for(let i=0;i<4;i++){const label=node('span',levels[i]);label.style.borderLeft='8px solid '+colors[i];label.style.paddingLeft='.4rem';legend.append(label);}body.append(legend);
 const [modelLabel,model]=select('Модель',[['male','Мужская'],['female','Женская']]);model.value=state.sex;
 const [layerLabel,layer]=select('Слой',[['surface','Поверхностный'],['deep','Глубокий']]);layer.value=state.deep?'deep':'surface';
 const [muscleLabel,muscle]=select('Мышца',[['','Выбрать мышцу'],...Object.entries(muscles).map(([k,m])=>[k,m.name]).sort((a,b)=>a[1].localeCompare(b[1],'ru'))]);muscle.value=keyOf(state.selected);
 body.append(modelLabel,layerLabel,muscleLabel);
 const controls=node('div',null,'actions'),viewport=node('div',null,'avatar-view'),info=node('div',null,'stack'),list=node('div',null,'stack');
 viewport.style.height='clamp(300px,48vh,450px)';info.setAttribute('aria-live','polite');let viewer,serial=0,ended=false;
 const paintInfo=()=>{info.replaceChildren();const k=keyOf(state.selected),r=data.detail[k];if(!k){info.append(node('p','Выбери мышцу на модели или в списке.'));return;}info.append(node('strong',muscles[k]?.name??k));if(!r){info.append(node('p','Нет точных связей с запланированными упражнениями.'));return;}info.append(node('p',r.primary+' основных · '+r.secondary+' вспомогательных · '+r.stabilizer+' стабилизирующих подходов'));for(const e of r.exercises)info.append(node('p',e.name+' · '+roles[e.role]+' · '+e.sets+' подх.'));};
 const stop=()=>{serial++;viewer?.dispose();viewer=null;viewport.replaceChildren();};
 async function draw(){
  paintInfo();if(!details.open||ended)return;const ticket=++serial;
  try{const mod=await import('./avatar/scene.js?v=20261204-generator1');if(ticket!==serial||ended||!host.isConnected)return;
   viewer??=mod.viewer(viewport,id=>{state.selected=id;muscle.value=keyOf(id);draw();});
   const structures=await viewer.update({model:state.sex},null,'load',{muscleScores:data.scores,planPalette:true},state.selected,state.deep,'low');
   if(ticket===serial&&state.selected&&!structures?.some(s=>s.id===state.selected&&s.deep===state.deep)){const match=structures?.find(s=>keyOf(s.id)===keyOf(state.selected)&&s.deep===state.deep);if(match){state.selected=match.id;await viewer.update({model:state.sex},null,'load',{muscleScores:data.scores,planPalette:true},match.id,state.deep,'low');viewer.aim(match.id);}}
  }catch{if(ticket===serial){stop();viewport.textContent='3D-модель недоступна. Список мышц и упражнений работает без неё.';}}
 }
 const choose=k=>{state.selected=k;muscle.value=k;draw();};
 model.onchange=()=>{state.sex=model.value;draw();};layer.onchange=()=>{state.deep=layer.value==='deep';draw();};muscle.onchange=()=>choose(muscle.value);
 controls.append(button('Спереди',()=>viewer?.angle(0)),button('Сзади',()=>viewer?.angle(180)),button('−',()=>viewer?.zoom(1.2)),button('+',()=>viewer?.zoom(.83)),button('Сброс вида',()=>viewer?.reset()));
 body.append(controls,viewport,info,node('h3','Нагрузка по мышцам'),list);
 for(const [k,r] of Object.entries(data.detail).sort((a,b)=>b[1].score-a[1].score)){
  const b=button(muscles[k].name+' · '+levels[r.level]+' · '+r.primary+' осн. / '+r.secondary+' всп. / '+r.stabilizer+' стаб.',()=>choose(k));b.style.borderLeft='8px solid '+colors[r.level];b.style.textAlign='left';b.style.whiteSpace='normal';list.append(b);
 }
 if(!Object.keys(data.detail).length)list.append(node('p','Нет упражнений с точной классификацией мышц.'));
 if(data.unmapped.length){body.append(node('h3','Неполная классификация'));for(const e of data.unmapped)body.append(node('p',e.name+' · '+e.group+' · '+e.sets+' подх.'));body.append(node('small','Эти связи не распределяются по отдельным мышцам без подтверждённой классификации.'));}
 details.addEventListener('toggle',()=>{state.open=details.open;if(details.open)draw();else stop();});
 const observer=new MutationObserver(()=>{if(!host.isConnected){ended=true;observer.disconnect();stop();}});observer.observe(document.documentElement,{childList:true,subtree:true});
 if(details.open)draw();
}
