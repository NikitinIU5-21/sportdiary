import {request} from "./account.js?v=20261204-video7";
import {clubPromoHTML,bindPromoMetrics} from "./gym-qr.js?v=promo2";
import {fitGyms,workoutFit,adaptedWorkout,readTrainingGym,saveTrainingGym} from './gym-workout-fit.js?v=3-category258';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const labels={all:'Все',fit:'Подходящие',adapt:'С заменами',unknown:'Не проверены'};
export async function mountWorkoutGymFit(host,{scope,catalog,sources,existing=[],load,valid,apply,mode='start'}){
 if(!host||!valid())return;
 const ordinary=host.parentElement.querySelector('[data-gym-fit-ordinary]');
 let gymId=readTrainingGym(scope),filter='all',gyms=[],status='loading',rows=[],promos=new Map();
 function selected(){return gyms.find(g=>g.id===gymId);}
 function save(){saveTrainingGym(scope,gymId);}
 function render(){
  if(!host.isConnected||!valid())return;
  const gym=selected(),active=!!gym;
  if(ordinary)ordinary.hidden=active;
  if(status==='ready'&&!gyms.length){
   rows=[];
   host.innerHTML='<section class="panel stack"><h3>Подбор по оборудованию клуба</h3><p class="muted">Для этой функции необходимо активное членство. Введи код администратора в разделе «Мой зал». Обычный каталог тренировок доступен.</p></section>';
   return;
  }
  rows=active?sources().map(s=>({...s,fit:workoutFit(s.record,catalog,gym,{existing})})):[];
  const count=rows.filter(r=>r.fit.status==='fit').length;
  host.innerHTML='<section class="panel stack"><h3>Тренировка под оборудование зала</h3><label>Где тренируемся?<select data-fit-gym '+(status!=='ready'?'disabled':'')+'><option value="">Без привязки к залу</option>'+gyms.map(g=>'<option value="'+esc(g.id)+'" '+(g.id===gymId?'selected':'')+'>'+esc(g.name)+'</option>').join('')+'</select></label>'+
   (status==='loading'?'<small>Загрузка оборудования…</small>':status==='error'?'<p class="muted">Справочник залов недоступен. Можно выбрать исходную тренировку.</p><button type="button" class="button" data-fit-retry>Повторить</button>':'')+
   (mode==='start'&&active&&rows.length?clubPromoHTML(promos.get(gymId)):'')+
   (active?'<p class="muted">'+count+' полностью подходящих · '+gym.links.size+' подтверждённых упражнений на оборудовании. Неполные сведения не означают, что оборудования нет.</p><label>Совместимость<select data-fit-filter>'+Object.entries(labels).map(([v,n])=>'<option value="'+v+'" '+(v===filter?'selected':'')+'>'+n+'</option>').join('')+'</select></label><div class="stack">'+
    (rows.map((entry,i)=>({entry,i})).filter(({entry})=>entry.fit.status!=='empty'&&(filter==='all'||entry.fit.status===filter)).sort((a,b)=>['fit','adapt','unknown'].indexOf(a.entry.fit.status)-['fit','adapt','unknown'].indexOf(b.entry.fit.status)).map(({entry,i})=>{
     const {record,fit,origin}=entry,c=fit.counts,can=['fit','adapt'].includes(fit.status);
     return '<details class="record"><summary><strong>'+esc(record.name)+'</strong><br><small>'+esc(origin==='shared'?'Готовая':'Личная')+' · '+c.fit+'/'+fit.total+' подтверждено'+(c.replace?' · '+c.replace+' замен':'')+'</small><br><small>'+esc(fit.status==='fit'?'Полностью подходит':fit.status==='adapt'?'Подходит с заменами':'Не проверено полностью')+'</small></summary><ul>'+fit.rows.map(row=>{
      const name=catalog.find(e=>e.id===row.item.id)?.name||'Недоступное упражнение';
      return '<li>'+esc(name)+' — '+(row.status==='fit'?'доступно':row.status==='replace'?'предлагаем: '+esc(row.replacement.name):row.status==='duplicate'?'уже добавлено':row.status==='unavailable'?'недоступно в каталоге':'не подтверждено')+(row.machines?.length?' <small>('+esc(row.machines.join(', '))+')</small>':'')+'</li>';
     }).join('')+'</ul>'+(can?'<button type="button" class="button primary" data-fit-apply="'+i+'">'+(fit.status==='adapt'?'Принять замены и ':'')+(mode==='append'?'добавить':'начать')+'</button>':'<small>Выбери другую тренировку или открой исходный каталог без привязки к залу.</small>')+'</details>';
    }).join('')||'<p class="muted">Нет тренировок с таким статусом.</p>')+'</div>':'')+'</section>';
  if(mode==='start'&&active)bindPromoMetrics(host,{placement:'program',gym:gymId},body=>request('gym/promo/event',body));
 }
 async function refresh(){
  status='loading';render();
  try{const data=await load();if(!valid()||!host.isConnected)return;gyms=fitGyms(data,catalog);promos=new Map(data.gyms.map(g=>[g.id,g.programPromotion]));status='ready';if(gymId&&!selected()){gymId='';save();}}
  catch{if(!valid()||!host.isConnected)return;gyms=[];status='error';}
  render();
 }
 host.addEventListener('change',e=>{
  if(!valid())return;
  if(e.target.matches('[data-fit-gym]')){gymId=e.target.value;filter='all';save();render();}
  if(e.target.matches('[data-fit-filter]')){filter=e.target.value;render();}
 });
 host.addEventListener('click',e=>{
  const control=e.target.closest('button');
  if(!control||!valid())return;
  if(control.hasAttribute('data-fit-retry')){void refresh();return;}
  if(!control.hasAttribute('data-fit-apply'))return;
  const row=rows[Number(control.dataset.fitApply)],gym=selected();if(!row||!gym)return;
  // Re-evaluate the exact record and draft at the moment of selection.
  const source=sources().find(s=>s.origin===row.origin&&s.record.id===row.record.id);
  if(!source)return;
  try{const result=workoutFit(source.record,catalog,gym,{existing});apply(adaptedWorkout(source.record,result),source.origin);}
  catch(err){const p=document.createElement('p');p.className='error';p.setAttribute('role','alert');p.textContent=err.message||'Не удалось применить тренировку.';control.after(p);}
 });
 await refresh();
}
