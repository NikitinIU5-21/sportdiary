import {calculate,projectMuscleLoad,muscles,loadColors as colors,loadLabels as levels,roleNames as roles,baseMuscleId as keyOf,activityLines,anatomicalAreas} from './plan-map-engine.js?v=4-anatomy2';
export function calculatePlanLoad(items,getExercise){return projectMuscleLoad(calculate(items,getExercise));}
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
 body.append(node('p','Ориентировочная силовая нагрузка по запланированным подходам. Кардио, растяжка и мобильность учитываются отдельно. Дроп-ступени не считаются отдельными рабочими подходами; цвета относительные, не оценка риска или восстановления.','muted'));
 const legend=node('div',null,'actions');for(let i=0;i<colors.length;i++){const label=node('span',levels[i]);label.style.borderLeft='8px solid '+colors[i];label.style.paddingLeft='.4rem';legend.append(label);}body.append(legend);for(const line of activityLines(data))body.append(node('p',line));
 const summary=node('details');summary.append(node('summary','10 анатомических областей'));for(const [id,title] of Object.entries(anatomicalAreas))summary.append(node('p',title+' · '+(data.areas.get(id)?.score??0)+' усл. подх.'));body.append(summary);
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
  try{const mod=await import('./avatar/scene.js?v=20261220-anatomy2f');if(ticket!==serial||ended||!host.isConnected)return;
   viewer??=mod.viewer(viewport,id=>{state.selected=id;muscle.value=keyOf(id);draw();});
   const structures=await viewer.update({model:state.sex},null,'load',{muscleScores:data.scores},state.selected,state.deep,'low');
   if(ticket===serial&&state.selected&&!structures?.some(s=>s.id===state.selected&&s.deep===state.deep)){const match=structures?.find(s=>keyOf(s.id)===keyOf(state.selected)&&s.deep===state.deep);if(match){state.selected=match.id;await viewer.update({model:state.sex},null,'load',{muscleScores:data.scores},match.id,state.deep,'low');viewer.aim(match.id);}}
  }catch{if(ticket===serial){stop();viewport.textContent='3D-модель недоступна. Список мышц и упражнений работает без неё.';}}
 }
 const choose=k=>{state.selected=k;muscle.value=k;draw();};
 model.onchange=()=>{state.sex=model.value;draw();};layer.onchange=()=>{state.deep=layer.value==='deep';draw();};muscle.onchange=()=>choose(muscle.value);
 controls.append(button('Спереди',()=>viewer?.angle(0)),button('Сзади',()=>viewer?.angle(180)),button('−',()=>viewer?.zoom(1.2)),button('+',()=>viewer?.zoom(.83)),button('Сброс вида',()=>viewer?.reset()));
 body.append(controls,viewport,info,node('h3','Нагрузка по мышцам'),list);
 for(const [k,r] of Object.entries(data.detail).sort((a,b)=>b[1].score-a[1].score)){
  const b=button(muscles[k].name+' · '+levels[r.level]+' · '+r.score+' усл. подх. · '+r.primary+' осн. / '+r.secondary+' всп. / '+r.stabilizer+' стаб.',()=>choose(k));b.style.borderLeft='8px solid '+colors[r.level];b.style.textAlign='left';b.style.whiteSpace='normal';list.append(b);
 }
 if(!Object.keys(data.detail).length)list.append(node('p','Нет упражнений с точной классификацией мышц.'));
 if(data.unmapped.length){body.append(node('h3','Неполная классификация'));for(const e of data.unmapped)body.append(node('p',e.name+' · '+e.sets+' подх.'));body.append(node('small','Эти связи не распределяются по отдельным мышцам без подтверждённой классификации.'));}
 details.addEventListener('toggle',()=>{state.open=details.open;if(details.open)draw();else stop();});
 const observer=new MutationObserver(()=>{if(!host.isConnected){ended=true;observer.disconnect();stop();}});observer.observe(document.documentElement,{childList:true,subtree:true});
 if(details.open)draw();
}
