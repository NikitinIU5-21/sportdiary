import {clubPromoHTML,bindPromoMetrics} from "./gym-qr.js?v=promo2";
import {confirmedSetupExercises,setupChecklistHTML,setupNotesHTML,bindSetupNotes} from './gym-setup.js?v=1';
import {matchingEquipment,machineAreaLabels} from './gym-anatomy.js?v=1';
import {areaOptions,areaLabels,matchesAnatomyFilter} from './muscle-classification.js?v=20261220-anatomy2';
export {matchingEquipment};
import {resolveAdminGymSelection} from "./gym-admin-selection.js?v=1";
import {readTrainingGym,saveTrainingGym} from './gym-workout-fit.js?v=2-anatomy2';
import {request,getAthlete} from "./account.js?v=20261204-video7";
import {mountQrCenter} from "./gym-qr-center.js?v=10-presence";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const groups=["Грудь","Спина","Ноги","Плечи","Руки","Корпус","Кардио","Другое"];
const resistance=["Свободные диски","Весовой стек","Собственный вес","Свободные веса","Кардио","Другое"];
const opt=(v,label,sel)=>'<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(label)+'</option>';
const btn=(action,label,id="",cls="")=>'<button type="button" class="button '+cls+'" data-gym-action="'+action+'" data-id="'+esc(id)+'">'+label+'</button>';
const input=(label,name,value="",max=120)=>'<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'"'+(name==="name"?' required':'')+'></label>';
const area=(label,name,value="")=>'<label>'+label+'<textarea name="'+name+'" maxlength="1200" rows="3">'+esc(value)+'</textarea></label>';
const factLabels={weight_kg:"Масса одного предмета, кг",bar_shape:"Форма грифа",handle_type:"Тип рукояти",has_safety_stops:"Страховочные упоры",has_back_support:"Опора спины",has_forearm_support:"Опора предплечий"};
const factValues={straight:"Прямой",ez:"EZ",trap:"Трэп",v:"V-образный",w:"W-образный",single:"Одиночная",rope:"Канатная",wide:"Широкая",neutral:"Нейтральная",ankle_cuff:"Манжета"};
const profileKey=p=>p?p.id+":"+p.revision:"";
export function profileEditorHTML(editor){
 const meta=editor.profileEditor;if(!meta?.available)return '<fieldset><legend>Подбор упражнений</legend><p class="muted">Профили недоступны. Остальные поля можно сохранить без изменения подбора.</p></fieldset>';
 const current=meta.current,key=current?.status==="confirmed"&&meta.profiles.some(p=>profileKey(p)===profileKey(current))?profileKey(current):"";
 return '<fieldset><legend>Подбор упражнений</legend><label>Профиль оборудования<select data-equipment-profile>'+opt("","Не выбран",key)+meta.profiles.map(p=>opt(profileKey(p),p.name+" · ред. "+p.revision,key)).join("")+'</select></label>'+(current&&!key?'<p class="muted">Предыдущий профиль не подтверждён или недоступен. Выбери утверждённый профиль и проверь режимы.</p>':"")+'<div data-equipment-facts></div><p class="muted">После сохранения подбор проверит профиль, режимы и наличие необходимых физических предметов.</p></fieldset>';
}
export function renderProfileFields(form,editor,changed=false){
 const select=form.querySelector("[data-equipment-profile]"),slot=form.querySelector("[data-equipment-facts]");
 if(!select||!slot)return;
 const meta=editor.profileEditor,p=meta.profiles.find(p=>profileKey(p)===select.value);
 if(!p){slot.innerHTML="";return;}
 const current=meta.current,existing=!changed&&current?.status==="confirmed"&&profileKey(current)===profileKey(p);
 const facts=existing?editor.value.characteristics??{}:{};
 slot.innerHTML='<h3>Поддерживаемые режимы</h3>'+p.modes.map(m=>'<label class="gym-check"><input type="checkbox" data-equipment-mode value="'+esc(m.id)+'" '+(existing&&current.modes.includes(m.id)?"checked":"")+'>'+esc(m.name)+'</label>').join("")+
 (Object.keys(p.fields).length?'<h3>Фактические характеристики</h3>':"")+Object.entries(p.fields).map(([key,values])=>{
  const label=esc(factLabels[key]??key),v=facts[key];
  if(key==="weight_kg")return '<label>'+label+'<input type="number" step="any" min="0.000001" placeholder="Неизвестно" data-equipment-fact="'+key+'" value="'+esc(typeof v==="number"&&v>0?v:"")+'"></label>';
  const items=key.startsWith("has_")?[["true","Да"],["false","Нет"]]:values.map(v=>[v,factValues[v]??v]);
  const selected=typeof v==="boolean"?String(v):typeof v==="string"?v:"";
  return '<label>'+label+'<select data-equipment-fact="'+esc(key)+'">'+opt("","Неизвестно",selected)+items.map(([v,t])=>opt(v,t,selected)).join("")+'</select></label>';
 }).join("");
}
export function collectProfileEdits(form,editor){
 const select=form.querySelector("[data-equipment-profile]");if(!select)return {};
 const meta=editor.profileEditor,p=meta.profiles.find(p=>profileKey(p)===select.value);
 if(!p){if(meta.current?.status==="confirmed"&&editor.profileChanged)throw Error("Нельзя снять подтверждённый профиль этим редактором. Выбери профиль.");return {};}
 const result={},attrs={},changed=editor.profileChanged||meta.current?.status!=="confirmed"||profileKey(meta.current)!==profileKey(p);
 if(changed||editor.modesChanged)result.equipmentProfile={id:p.id,revision:p.revision,modes:[...form.querySelectorAll("[data-equipment-mode]:checked")].map(x=>x.value)};
 for(const el of form.querySelectorAll("[data-equipment-fact]")){
  const key=el.dataset.equipmentFact;if(!changed&&!editor.factChanges?.has(key))continue;
  const v=el.value;attrs[key]=v===""?null:key==="weight_kg"?Number(v):key.startsWith("has_")?v==="true":v;
 }
 if(Object.keys(attrs).length)result.characteristics=attrs;
 return result;
}
export function removeGymPhoto(photos,index){
 if(!Array.isArray(photos)||!Number.isInteger(index)||index<0||index>=photos.length)return false;
 photos.splice(index,1);return true;
}
const photoURL=(id,i)=>"./api/gym/photo?id="+encodeURIComponent(id)+"&position="+i;
const blankMachine=gymId=>({id:crypto.randomUUID(),gymId,revision:0,archived:false,name:"",brand:"",model:"",zone:"",groups:[],resistance:resistance[0],quantity:1,verified:false,notes:"",setup:"",exerciseIds:[],photos:[]});
// Presentation only: never replace physical IDs in the source catalogue.
export function athleteEquipmentGroups(rows,admin=false){
 const result=[],groups=new Map();
 for(const m of rows){
  if(!['dumbbell','standard_loadable_plate'].includes(m.displayClass)){result.push(m);continue;}
  if(!admin&&!(m.quantity>0))continue;
  const key=m.gymId+'|'+m.displayClass;
  let g=groups.get(key);
  if(!g){g={...m,id:key,displayGroup:true,name:m.displayClass==='dumbbell'?'Гантели':'Диски (блины)',quantity:0,exerciseIds:[],members:[],weights:new Map()};groups.set(key,g);result.push(g);}
  g.members.push(m);if(!m.archived)g.quantity+=m.quantity;
  const w=m.characteristics?.weight_kg;
  if(!m.archived&&typeof w==='number'&&Number.isFinite(w)&&w>0)g.weights.set(w,(g.weights.get(w)||0)+m.quantity);
  g.exerciseIds=[...new Set([...g.exerciseIds,...(m.displayClass==='dumbbell'?m.exerciseIds:(m.displayExerciseIds??[]))])];
 }
 return result;
}
const weightSummary=g=>[...g.weights].sort((a,b)=>a[0]-b[0]).map(([w,n])=>w.toLocaleString('ru-RU')+' кг × '+n).join(' · ');
function photoHTML(m,i){return '<img loading="lazy" decoding="async" src="'+esc(photoURL(m.id,i))+'" alt="'+esc(m.name+" · фото "+(i+1))+'">';}
function displayError(host,error){if(host.isConnected)host.querySelector("[data-gym-error]").textContent=error.message||"Не удалось выполнить запрос.";}
export async function compressGymPhoto(file){
 if(!file||!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>25*1024*1024)throw Error("Выбери JPEG, PNG или WebP до 25 МБ.");
 const src=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>no(Error("Не удалось прочитать фото."));reader.readAsDataURL(file);});
 const img=new Image();img.src=src;await img.decode();
 const canvas=document.createElement("canvas");
 for(const size of [1000,800,640,480,320]){
  const scale=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext("2d");ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const q of [.8,.65,.5,.35]){const data=canvas.toDataURL("image/jpeg",q);if(data.startsWith("data:image/jpeg;base64,")&&data.length<=133300)return data;}
 }
 throw Error("Не удалось сжать фотографию.");
}
export async function mountSimplePresence(host,m,initial=null){
 const endpoint='gym/instances/admin';let busy=false;
 async function load(){
  let model=initial??(await request(endpoint+'?gym='+encodeURIComponent(m.gymId))).models.find(x=>x.equipmentId===m.id);initial=null;
  if(!model||model.archived)throw Error('Карточка недоступна.');
  if(!host.isConnected)return;
  if(model.missingCount){
   await request(endpoint,{action:'ensure-instances',gymId:m.gymId,equipmentId:m.id,revision:model.revision});
   model=(await request(endpoint+'?gym='+encodeURIComponent(m.gymId))).models.find(x=>x.equipmentId===m.id);
  }
  if(!host.isConnected)return;
  const units=model.instances.filter(i=>!i.archived),n=units.filter(i=>i.confirmed).length;
  host.presenceModel=model;
  const toggle=i=>'<button type="button" data-presence="'+esc(i.id)+'" aria-pressed="'+i.confirmed+'">'+(i.confirmed?'✓ Подтверждён':'Не подтверждён')+'</button>';
  host.innerHTML='<div class="stack"><div class="actions"><strong>Подтверждено '+n+' из '+model.quantity+'</strong><button type="button" data-add-one aria-label="Добавить один подтверждённый экземпляр">+</button><input type="number" min="1" max="100" step="1" value="1" data-add-count-input aria-label="Сколько экземпляров добавить"><button type="button" data-add-count>Добавить</button></div>'+(units.length?'<details'+(units.length===1?'':'')+'><summary>Экземпляры ('+units.length+')</summary>'+units.map(i=>'<div class="actions"><small>'+esc(i.code)+'</small>'+toggle(i)+'</div>').join('')+'</details>':'<small>Экземпляров пока нет.</small>')+'<small role="status"></small></div>';
  host.onclick=async e=>{
   const addOne=e.target.closest('[data-add-one]'),addCount=e.target.closest('[data-add-count]');
   const b=e.target.closest('[data-presence],[data-presence-all]');
   if(!addOne&&!addCount&&!b||busy)return;e.stopPropagation();
   if(addOne||addCount){
    const input=host.querySelector('[data-add-count-input]'),count=addOne?1:Number(input?.value);
    if(!Number.isInteger(count)||count<1||count>100){host.querySelector('[role=status]').textContent='Укажи количество от 1 до 100.';return;}
    busy=true;host.inert=true;
    try{await request(endpoint,{action:'add-confirmed',gymId:m.gymId,equipmentId:m.id,count,revision:model.revision,requestId:crypto.randomUUID()});await load();}
    catch(err){host.querySelector('[role=status]').textContent=err.message;}
    finally{busy=false;host.inert=false;}
    return;
   }
   const all=b.hasAttribute('data-presence-all'),i=units.find(x=>x.id===b.dataset.presence);if(!all&&!i)return;
   const changes=(all?units:[i]).map(x=>({id:x.id,revision:x.revision,confirmed:all?n!==model.quantity:!x.confirmed}));if(!changes.length)return;
   busy=true;host.inert=true;
   try{await request(endpoint,{action:'club-presence-batch',gymId:m.gymId,changes});await load();}
   catch(err){host.querySelector('[role=status]').textContent=err.message;}
   finally{busy=false;host.inert=false;}
  };
 }
 host.textContent='Загрузка наличия…';
 try{await load();}catch(err){host.textContent=err.message;}
}
export async function mountGym(host,{owner,fitScope,admin=false,platformAdmin=admin,showMemberships=!admin,catalog=[],onExercise=()=>{}}={}){
 if(!host)return;
 if(getAthlete()){host.textContent="Оборудование доступно в личном дневнике. Вернись к своему профилю.";return;}
 if(!admin&&owner)mountPass(host,owner);
 const endpoint=admin?"gym/admin":"gym",exercises=new Map(catalog.filter(x=>!x.personal&&!x.archived&&!x.removed).map(x=>[x.id,x]));
 let data,memberships=[],gymId=admin?"":readTrainingGym(fitScope),search="",group="",muscleArea="",detail="",editor=null,busy=false,qrMode=false;
 host.innerHTML='<p class="muted" role="status">Загрузка оборудования…</p><p data-gym-error role="alert" class="error"></p>';
 const load=async()=>{data=await request(endpoint);if(!admin&&showMemberships){try{memberships=(await request("gym/access/mine")).gyms??[];}catch{memberships=[];}}if(!host.isConnected)return;if(gymId&&!data.gyms.some(g=>g.id===gymId))gymId="";gymId=resolveAdminGymSelection({admin,platformAdmin,gymId,gyms:data.gyms});render();};
 function render(){
  if(!host.isConnected)return;
  host.innerHTML='<p class="error" data-gym-error role="alert"></p>';
  if(editor){renderEditor();return;}
  if(qrMode&&admin&&gymId){host.insertAdjacentHTML("beforeend",btn("qr-back","← К оборудованию"));const section=document.createElement("div");host.append(section);void mountQrCenter(section,gymId,{onEquipment:id=>{if(!section.isConnected||!data.machines.some(m=>m.id===id&&m.gymId===gymId))return;qrMode=false;detail=id;render();}});return;}
  const machine=data.machines.find(m=>m.id===detail);
  const aggregate=athleteEquipmentGroups(data.machines,admin).find(m=>m.displayGroup&&m.id===detail);
  if(aggregate){renderAggregate(aggregate);return;}
  if(machine){renderDetail(machine);return;}
  if(!admin&&showMemberships){
   const cards=memberships.map(m=>'<div class="coach-entry"><span><strong>'+esc(m.name)+'</strong><br><small>'+esc(m.status==="active"?"Членство активно":"Членство приостановлено")+' · подключён '+esc(m.activatedAt||"")+'</small></span>'+(m.status==="active"&&data.gyms.some(g=>g.id===m.id)?btn("member-gym","Оборудование клуба",m.id,"primary"):"")+'</div>').join("");
   host.insertAdjacentHTML("beforeend",'<section class="panel stack"><div class="section-head"><h2>Мои клубы</h2>'+btn("join-club","Подключить клуб","","primary")+'</div>'+(cards||'<p class="muted">Подключённых клубов пока нет. Получи код приглашения у администратора своего зала.</p>')+'</section>');
  }
  if(!admin&&!data.gyms.length){
   host.insertAdjacentHTML("beforeend",'<section class="panel stack"><h2>Оборудование клуба недоступно</h2><p class="muted">Для просмотра тренажёров и подбора упражнений и программ по оборудованию необходимо активное членство в клубе. Получи код у администратора зала.</p>'+(!showMemberships?btn("join-club","Подключить клуб","","primary"):"")+'</section>');
   return;
  }
  host.insertAdjacentHTML("beforeend",'<section class="panel stack"><div class="section-head"><h2>Оборудование залов</h2>'+(platformAdmin?btn("new-gym","Добавить зал","","primary"):"")+'</div><label>Зал<select data-gym-filter="gymId">'+opt("","Все залы",gymId)+data.gyms.map(g=>opt(g.id,g.name+(g.archived?" (архив)":""),gymId)).join("")+'</select></label><div class="filters"><label>Поиск<input type="search" data-gym-filter="search" value="'+esc(search)+'" placeholder="Название, модель, зона"></label><label>Категория оборудования<select data-gym-filter="group">'+opt("","Все группы",group)+groups.map(g=>opt(g,g,group)).join("")+'</select></label><label>Целевая область мышц<select data-gym-filter="area">'+opt("","Все области",muscleArea)+areaOptions.map(([k,v])=>opt(k,v,muscleArea)).join("")+'</select></label></div>'+(admin?'<div class="actions">'+btn("new-machine","Добавить тренажёр","","primary")+(gymId?(platformAdmin?btn("edit-gym","Редактировать зал",gymId):"")+btn("qr-center","QR-паспорта",gymId,"primary")+(!data.gyms.find(g=>g.id===gymId)?.archived?btn("floor-map","Планировка зала",gymId):""):"")+'</div>':'')+'<p class="muted" data-gym-count></p><div class="cards" data-gym-list></div></section>');
  if(!admin&&fitScope){
   const selected=data.gyms.find(g=>g.id===readTrainingGym(fitScope));
   host.insertAdjacentHTML('beforeend','<section class="panel stack"><h3>Зал для тренировок</h3><p class="muted">'+(selected?'Выбран: '+esc(selected.name):'Зал пока не выбран')+'. Используется в каталоге тренировок на этом устройстве.</p><div class="actions">'+(gymId&&data.gyms.some(g=>g.id===gymId)&&selected?.id!==gymId?btn('fit-gym','Выбрать для тренировок',gymId,'primary'):'')+(selected?btn('fit-clear','Сбросить выбор'):'')+'</div></section>');
  }
  if(!admin){const chosen=data.gyms.find(g=>g.id===gymId)||(data.gyms.length===1?data.gyms[0]:null);const promo=clubPromoHTML(chosen?.promotion);if(promo){host.querySelector('[data-gym-count]').insertAdjacentHTML('beforebegin',promo);bindPromoMetrics(host,{placement:'gym',gym:chosen.id},body=>request('gym/promo/event',body));}}
  renderList();
 }
 function renderList(){
  const rawRows=matchingEquipment(admin&&!muscleArea?data.machines.map(m=>({...m,archived:false})):data.machines,{gymId,search,group,area:muscleArea,catalog:exercises});
  const rows=athleteEquipmentGroups(admin?rawRows.map(m=>data.machines.find(x=>x.id===m.id)??m):rawRows,admin);
  host.querySelector("[data-presence-toolbar]")?.remove();const list=host.querySelector("[data-gym-list]");host.querySelector("[data-gym-count]").textContent="Тренажёров: "+rows.length;
  list.innerHTML=rows.map(m=>{if(m.displayGroup)return '<article class="record gym-card"><h3>'+esc(m.name)+'</h3><small>'+esc(data.gyms.find(g=>g.id===m.gymId)?.name)+' · '+m.quantity+' шт.</small><p>'+esc(weightSummary(m))+'</p>'+btn("detail","Открыть",m.id)+'</article>';const original=data.machines.find(x=>x.id===m.id);return '<article class="record gym-card">'+(m.photoCount?photoHTML(m,0):'<div class="gym-photo-placeholder">Фото пока нет</div>')+'<small>'+esc(data.gyms.find(g=>g.id===m.gymId)?.name)+' · '+esc(m.id)+'</small><h3>'+esc(m.name)+'</h3><span class="pill">'+esc(machineAreaLabels(original,exercises)||"Область не уточнена")+'</span><small>'+esc(original.archived?"В архиве":m.verified?"":"Модель требует уточнения")+' · '+m.exerciseIds.length+' упр.</small>'+(admin&&!original.archived?'<label><input type="checkbox" data-presence-select> Выбрать</label><div data-simple-presence="'+esc(m.id)+'"></div>':"")+btn("detail","Открыть",m.id)+'</article>';}).join("")||'<p class="muted">Тренажёры не найдены.</p>';
  if(admin){
   const bar=document.createElement('div');bar.className='actions';
   bar.innerHTML='<button type="button" data-bulk="select">Выбрать все</button><button type="button" data-bulk="yes">Подтвердить выбранные</button><button type="button" data-bulk="no">Снять подтверждение</button><small role="status"></small>';
   list.before(bar);bar.dataset.presenceToolbar='1';
   bar.onclick=async e=>{
    const op=e.target.dataset.bulk;if(!op)return;
    const checks=[...list.querySelectorAll('[data-presence-select]')];
    if(op==='select'){const value=checks.some(c=>!c.checked);checks.forEach(c=>c.checked=value);return;}
    const slots=checks.filter(c=>c.checked).map(c=>c.closest('article').querySelector('[data-simple-presence]'));
    const status=bar.querySelector('[role=status]');if(!slots.length)return;
    if(slots.some(x=>!x.presenceModel||x.inert)){status.textContent='Дождитесь загрузки наличия.';return;}
    const models=slots.map(x=>({slot:x,m:data.machines.find(m=>m.id===x.dataset.simplePresence)}));
    const clubs=new Set(models.map(x=>x.m.gymId));if(clubs.size!==1){status.textContent='Выберите оборудование одного клуба.';return;}
    const changes=slots.flatMap(x=>x.presenceModel.instances.filter(i=>!i.archived&&i.confirmed!==(op==='yes')).map(i=>({id:i.id,revision:i.revision,confirmed:op==='yes'})));
    if(changes.length>100){status.textContent='Не более 100 экземпляров за операцию.';return;}
    if(!changes.length){status.textContent='Статусы уже установлены.';return;}
    bar.inert=true;slots.forEach(x=>x.inert=true);
    try{await request('gym/instances/admin',{action:'club-presence-batch',gymId:[...clubs][0],changes});renderList();}
    catch(err){status.textContent=err.message;}
    finally{bar.inert=false;slots.forEach(x=>x.inert=false);}
   };
  }
  if(admin){const slots=[...list.querySelectorAll('[data-simple-presence]')];const clubs=new Map();for(const slot of slots){const m=data.machines.find(x=>x.id===slot.dataset.simplePresence);if(!m)continue;if(!clubs.has(m.gymId))clubs.set(m.gymId,[]);clubs.get(m.gymId).push({slot,m});slot.textContent='Загрузка наличия…';}for(const [id,items] of clubs)void (async()=>{try{const result=await request('gym/instances/admin?gym='+encodeURIComponent(id));for(const {slot,m} of items){if(!slot.isConnected)continue;const model=result.models.find(x=>x.equipmentId===m.id);if(model)await mountSimplePresence(slot,m,model);else slot.textContent='Карточка недоступна.';}}catch(err){for(const {slot} of items)if(slot.isConnected)slot.textContent=err.message;}})();}
 }
 function renderAggregate(m){
  const buckets=new Map();
  for(const item of m.members){const w=item.characteristics?.weight_kg;const key=typeof w==='number'&&Number.isFinite(w)&&w>0?w:null;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(item);}
  const members=[...buckets].sort((a,b)=>(a[0]??Infinity)-(b[0]??Infinity)).map(([w,items])=>'<details class="record stack"><summary>'+esc(w===null?'Вес не указан':w.toLocaleString('ru-RU')+' кг')+' · '+items.length+' карточек</summary>'+(admin?'<div class="actions"><button type="button" data-nominal-presence="yes">Подтвердить все</button><button type="button" data-nominal-presence="no">Снять подтверждение</button><small role="status"></small></div>':'')+items.map(item=>'<div class="record stack"><strong>'+esc(item.name)+'</strong>'+(item.archived?'<small>В архиве</small>':'')+btn('detail','Открыть экземпляр',item.id)+(item.archived?'':'<div data-category-presence="'+esc(item.id)+'"></div>')+'</div>').join('')+'</details>').join('');
  host.insertAdjacentHTML("beforeend",'<section class="panel stack">'+btn("back","К списку")+'<h2>'+esc(m.name)+'</h2><p>'+m.quantity+' шт.</p><p>'+esc(weightSummary(m))+'</p>'+(admin?members:m.exerciseIds.filter(id=>exercises.has(id)).map(id=>btn("exercise",esc(exercises.get(id).name),id)).join(""))+'</section>');
  if(admin){
   const qrPanel=document.createElement('section');qrPanel.className='record stack';host.append(qrPanel);
   const endpoint='gym/qr/admin',target={gymId:m.gymId,category:m.displayClass};
   const loadQr=async()=>{
    qrPanel.textContent='Загрузка QR…';
    try{
     const {token}=await request(endpoint+'?gym='+encodeURIComponent(m.gymId)+'&category='+encodeURIComponent(m.displayClass));
     if(!qrPanel.isConnected)return;
     qrPanel.innerHTML='<h3>Общий QR категории</h3>'+(token?'<a href="#gym-qr/'+esc(token)+'">Открыть паспорт</a><button data-category-qr="print">Печать / PDF</button><button data-category-qr="category-replace">Перевыпустить</button><button data-category-qr="category-revoke">Отключить</button>':'<button data-category-qr="category-issue">Выпустить QR</button>')+'<p role="status"></p>';
     qrPanel.onclick=async e=>{
      const action=e.target.closest('[data-category-qr]')?.dataset.categoryQr;if(!action)return;e.stopPropagation();
      if(['category-replace','category-revoke'].includes(action)&&!confirm('Прежняя наклейка перестанет работать. Продолжить?'))return;
      qrPanel.inert=true;
      try{
       if(action==='print'){const {printLabels}=await import('./gym-qr-labels.js?v=5-label-sizes');printLabels([{token,name:m.name,gymName:data.gyms.find(g=>g.id===m.gymId)?.name}],'50x70','brand');}
       else{await request(endpoint,{...target,action,expectedToken:token});await loadQr();}
      }catch(err){qrPanel.querySelector('[role=status]').textContent=err.message;}finally{qrPanel.inert=false;}
     };
    }catch(err){qrPanel.textContent=err.message;}
   };
   void loadQr();
   const slots=[...host.querySelectorAll('[data-category-presence]')];
   for(const button of host.querySelectorAll('[data-nominal-presence]'))button.onclick=async e=>{
    e.stopPropagation();
    const section=button.closest('details'),status=section.querySelector('[role=status]'),confirmed=button.dataset.nominalPresence==='yes';
    const groupSlots=[...section.querySelectorAll('[data-category-presence]')];
    if(groupSlots.some(x=>!x.presenceModel||x.inert)){status.textContent='Дождитесь загрузки экземпляров.';return;}
    const changes=groupSlots.flatMap(x=>x.presenceModel.instances.filter(i=>!i.archived&&i.confirmed!==confirmed).map(i=>({id:i.id,revision:i.revision,confirmed})));
    if(!changes.length){status.textContent='Статусы уже установлены.';return;}
    if(changes.length>100){status.textContent='Не более 100 экземпляров за операцию.';return;}
    section.inert=true;
    try{await request('gym/instances/admin',{action:'club-presence-batch',gymId:m.gymId,changes});await load();}
    catch(err){status.textContent=err.message;}finally{section.inert=false;}
   };

   void (async()=>{try{
    const result=await request('gym/instances/admin?gym='+encodeURIComponent(m.gymId));
    for(const slot of slots){
     if(!slot.isConnected)continue;
     const item=m.members.find(x=>x.id===slot.dataset.categoryPresence);
     const model=result.models.find(x=>x.equipmentId===item?.id);
     if(item&&model&&!model.missingCount)await mountSimplePresence(slot,item,model);
     else slot.textContent='Уточните экземпляры в индивидуальной карточке.';
    }
   }catch(err){for(const slot of slots)if(slot.isConnected)slot.textContent=err.message;}})();
  }

 }
 function renderDetail(m){
  const linked=confirmedSetupExercises(m,exercises),scope=admin?null:fitScope;
  host.insertAdjacentHTML("beforeend",'<section class="panel stack">'+btn("back","К списку")+'<h2>'+esc(m.name)+'</h2><p class="muted">'+esc(m.brand+" "+m.model)+'</p><p class="pill">'+esc(m.verified?"Модель проверена":"Модель требует уточнения")+'</p>'+(m.photoCount?'<div class="exercise-gallery">'+Array.from({length:m.photoCount},(_,i)=>photoHTML(m,i)).join("")+'</div>':'<p class="muted">Фотографии ещё не добавлены.</p>')+'<p>'+esc(m.zone)+' · '+esc(m.resistance)+' · '+m.quantity+' шт.</p><p>Категория: '+esc(m.groups.join(", "))+'</p><p>Целевые области: '+esc(machineAreaLabels(m,exercises)||"Не уточнены")+'</p>'+ (m.setup?'<h3>Инструкция клуба по настройке</h3><p>'+esc(m.setup)+'</p>':'')+(m.notes?'<h3>Примечание</h3><p>'+esc(m.notes)+'</p>':'')+'<h3>Связанные упражнения</h3>'+linked.map(e=>'<details class="record stack"><summary>'+esc(e.name)+'</summary>'+setupChecklistHTML(e)+setupNotesHTML(m,e,scope)+btn("exercise","Открыть упражнение",e.id)+'</details>').join("")+(!linked.length?'<p class="muted">Подтверждённых упражнений пока нет.</p>':'')+(scope&&m.quantity!==1&&linked.length?'<small>Личные положения доступны для записей с одним экземпляром тренажёра; иначе экземпляр необходимо уточнить.</small>':'')+(admin?btn("edit-machine","Редактировать",m.id,"primary"):"")+'</section>');
  if(!admin){const b=document.createElement('button');b.className='button';b.textContent='Где находится тренажёр?';b.onclick=()=>import('./gym-floor-map-view.mjs').then(x=>x.showEquipmentMap(m.gymId,m.id));host.querySelector('section.panel:last-of-type')?.append(b);}
  bindSetupNotes(host,[m],exercises,scope);
  if(admin){const section=document.createElement("div");host.append(section);void mountSimplePresence(section,m);}
 }
 function renderEditor(){
  const m=editor.value,isGym=editor.kind==="gym";
  const choices=[...exercises.values()].sort((a,b)=>a.name.localeCompare(b.name,"ru"));
  host.insertAdjacentHTML("beforeend",'<form data-gym-form class="panel stack"><h2>'+ (isGym?"Зал":"Тренажёр")+'</h2>'+input("Название","name",m.name)+
   (isGym?input("Адрес / расположение","location",m.location,200):
    (platformAdmin?'<label>Зал<select name="gymId" required>'+data.gyms.map(g=>opt(g.id,g.name,m.gymId)).join("")+'</select></label>':'<input type="hidden" name="gymId" value="'+esc(m.gymId)+'"><p class="muted">Клуб: '+esc(data.gyms.find(g=>g.id===m.gymId)?.name)+'</p>')+input("Производитель","brand",m.brand,100)+input("Модель","model",m.model)+input("Зона","zone",m.zone,100)+
    '<label>Сопротивление<select name="resistance">'+resistance.map(r=>opt(r,r,m.resistance)).join("")+'</select></label><label>Количество<input type="number" name="quantity" min="1" max="100" required value="'+m.quantity+'"></label><fieldset><legend>Категории оборудования (совместимость)</legend><div class="choices">'+groups.map(g=>'<label><input type="checkbox" name="groups" value="'+esc(g)+'" '+(m.groups.includes(g)?"checked":"")+'>'+esc(g)+'</label>').join("")+'</div></fieldset>'+
    profileEditorHTML(editor)+area("Примечание","notes",m.notes)+area("Инструкция клуба по настройке конкретной модели","setup",m.setup)+'<label class="gym-check"><input name="verified" type="checkbox" '+(m.verified?"checked":"")+'> Назначение модели проверено</label><fieldset><legend>Привязки к общему каталогу</legend><small>Ручные связи не обходят обязательные глобальные требования. Подтверди назначение перед сохранением связей.</small><label>Поиск упражнения<input type="search" data-gym-exercise-search></label><label>Целевая область<select data-gym-exercise-area>'+opt("","Все области","")+areaOptions.map(([k,v])=>opt(k,v,"")).join("")+'</select></label><div class="gym-exercise-options">'+choices.map(e=>'<label class="gym-check" data-gym-option="'+esc(e.name.toLocaleLowerCase("ru"))+'"><input name="exerciseIds" type="checkbox" value="'+esc(e.id)+'" '+(m.exerciseIds.includes(e.id)?"checked":"")+'>'+esc(e.name)+' · '+esc(areaLabels(e)||e.group)+'</label>').join("")+'</div></fieldset><h3>Фотографии (до 5)</h3><p class="muted">Перед загрузкой обрежь посторонних людей. Файлы сжимаются и очищаются от метаданных в браузере. Удаление фото применяется только после сохранения карточки.</p><div class="exercise-gallery" data-gym-photos></div><label>Добавить фото<input type="file" data-gym-upload accept="image/jpeg,image/png,image/webp" multiple></label>')+
   '<label class="gym-check"><input type="checkbox" name="archived" '+(m.archived?"checked":"")+'> В архиве</label><div class="actions"><button type="submit" class="button primary">Сохранить</button>'+btn("cancel","Отмена")+'</div></form>');
  if(!isGym){renderPhotos();renderProfileFields(host.querySelector("[data-gym-form]"),editor);}
 }
 function renderPhotos(){const node=host.querySelector("[data-gym-photos]");if(node)node.innerHTML=editor.value.photos.map((src,i)=>'<figure><img src="'+esc(src)+'" alt="Фото '+(i+1)+'">'+btn("remove-photo","Удалить фото",String(i))+'</figure>').join("");}
 function filterExerciseOptions(){const q=(host.querySelector("[data-gym-exercise-search]")?.value||"").toLocaleLowerCase("ru");const area=host.querySelector("[data-gym-exercise-area]")?.value||"";for(const el of host.querySelectorAll("[data-gym-option]")){const e=exercises.get(el.querySelector("input").value);el.hidden=!el.dataset.gymOption.includes(q)||!matchesAnatomyFilter(e,{area,role:area?"primary":""});}}
 host.addEventListener("input",e=>{
  if(e.target.dataset.gymFilter==="search"){search=e.target.value;renderList();}
  if(e.target.hasAttribute("data-gym-exercise-search"))filterExerciseOptions();
  if(editor&&e.target.hasAttribute("data-equipment-fact"))(editor.factChanges??=new Set()).add(e.target.dataset.equipmentFact);
 });
 host.addEventListener("change",async e=>{
  const k=e.target.dataset.gymFilter;
  if(k==="gymId"||k==="group"||k==="area"){if(k==="gymId")gymId=e.target.value;else if(k==="group")group=e.target.value;else muscleArea=e.target.value;render();}
  if(e.target.hasAttribute("data-gym-exercise-area"))filterExerciseOptions();
  if(editor&&e.target.hasAttribute("data-equipment-profile")){editor.profileChanged=true;editor.factChanges=new Set();renderProfileFields(e.target.form,editor,true);}
  if(editor&&e.target.hasAttribute("data-equipment-mode"))editor.modesChanged=true;
  if(editor&&e.target.hasAttribute("data-equipment-fact"))(editor.factChanges??=new Set()).add(e.target.dataset.equipmentFact);
  if(e.target.hasAttribute("data-gym-upload")&&editor&&!busy){
   const current=editor;busy=true;e.target.disabled=true;const form=e.target.form;form.querySelector('[type="submit"]').disabled=true;
   try{for(const file of [...e.target.files].slice(0,5-current.value.photos.length)){const src=await compressGymPhoto(file);if(editor!==current||!host.isConnected)return;current.value.photos.push(src);}renderPhotos();}catch(err){displayError(host,err);}finally{busy=false;e.target.value="";e.target.disabled=false;form.querySelector('[type="submit"]').disabled=false;}
  }
 });
 host.addEventListener("click",async e=>{
  const control=e.target.closest("[data-gym-action]");if(!control||busy)return;
  const {gymAction:a,id}=control.dataset;
  try{
   if(!admin&&fitScope&&(a==='fit-gym'||a==='fit-clear')){
    if(a==='fit-gym'&&!data.gyms.some(g=>g.id===id&&!g.archived))return;
    if(!saveTrainingGym(fitScope,a==='fit-gym'?id:''))throw Error('Не удалось сохранить выбор зала.');
    render();return;
   }
   if(a==="floor-map"&&admin&&data.gyms.some(g=>g.id===id&&!g.archived)){window.location.assign('./boomerang-floor-plan-v8-5-club-equipment-photos.html?gym='+encodeURIComponent(id));return;}
   if(a==="qr-center"&&admin&&data.gyms.some(g=>g.id===id)){gymId=id;qrMode=true;render();}
    if(a==="join-club"){location.hash="#club-join";return;}
    if(a==="member-gym"&&data.gyms.some(g=>g.id===id)){gymId=id;detail="";render();}
   if(a==="qr-back"){qrMode=false;render();}
   if(a==="detail"){detail=id;render();}
   if(a==="back"){detail="";render();}
   if(a==="exercise"){onExercise(id);return;}
   if(a==="cancel"){editor=null;render();}
   if(a==="new-gym"&&platformAdmin){editor={kind:"gym",value:{id:crypto.randomUUID(),name:"",location:"",revision:0,archived:false}};render();}
   if(a==="edit-gym"&&platformAdmin){editor={kind:"gym",value:{...data.gyms.find(g=>g.id===id)}};render();}
   if(a==="new-machine"&&admin){if(!data.gyms.length)throw Error("Сначала добавь зал.");busy=true;control.disabled=true;try{const result=await request("gym/admin?profiles=1");if(!host.isConnected)return;editor={kind:"machine",value:blankMachine(gymId||data.gyms[0].id),profileEditor:result.profileEditor};render();}finally{busy=false;control.disabled=false;}}
   if(a==="edit-machine"&&admin){busy=true;control.disabled=true;try{const result=await request("gym/admin?id="+encodeURIComponent(id));if(!host.isConnected)return;editor={kind:"machine",value:{...data.machines.find(m=>m.id===id),photos:result.photos},profileEditor:result.profileEditor};render();}finally{busy=false;control.disabled=false;}}
   if(a==="remove-photo"&&editor?.kind==="machine"&&removeGymPhoto(editor.value.photos,Number(id)))renderPhotos();
  }catch(err){displayError(host,err);}
 });
 host.addEventListener("submit",async e=>{
  if(!e.target.matches("[data-gym-form]"))return;e.preventDefault();if(busy||!editor)return;
  const form=e.target,fd=new FormData(form),m=editor.value,record={action:editor.kind,id:m.id,revision:m.revision,name:String(fd.get("name")),archived:fd.has("archived")};
  if(editor.kind==="gym")record.location=String(fd.get("location"));
  else Object.assign(record,Object.fromEntries(["gymId","brand","model","zone","resistance","notes","setup"].map(k=>[k,String(fd.get(k))])),{groups:fd.getAll("groups"),quantity:Number(fd.get("quantity")),verified:fd.has("verified"),exerciseIds:fd.getAll("exerciseIds"),photos:m.photos});
  if(editor.kind==="machine"){try{Object.assign(record,collectProfileEdits(form,editor));}catch(err){displayError(host,err);return;}}
  busy=true;form.querySelector('[type="submit"]').disabled=true;
  try{await request(endpoint,record);editor=null;detail="";await load();}catch(err){displayError(host,err);}finally{busy=false;form.querySelector('[type="submit"]').disabled=false;}
 });
 try{await load();}catch(err){displayError(host,err);host.querySelector('[role="status"]')?.remove();}
}
export async function mountGymExercise(host,exerciseId,{exercise,scope,workoutContext=false}={}){
 if(!host||getAthlete())return;
 try{const data=await request("gym");if(!host.isConnected)return;
  const preferredGym=workoutContext?readTrainingGym(scope):'';
  const matches=athleteEquipmentGroups(matchingEquipment(data.machines,{exerciseId}).filter(m=>(!preferredGym||m.gymId===preferredGym)&&(m.displayClass!=='standard_loadable_plate'||(m.displayExerciseIds??[]).includes(exerciseId))));
  if(!matches.length)return;
  host.innerHTML='<section class="panel stack"><h3>На чём выполнять</h3>'+matches.map(m=>m.displayGroup?'<div class="gym-link"><div><strong>'+esc(m.name)+'</strong><p class="muted">'+esc(data.gyms.find(g=>g.id===m.gymId)?.name)+' · '+esc(weightSummary(m))+'</p></div></div>':'<div class="gym-link">'+(m.photoCount?photoHTML(m,0):'')+'<div><strong>'+esc(m.name)+'</strong><p class="muted">'+esc(data.gyms.find(g=>g.id===m.gymId)?.name)+' · '+esc(m.model)+'</p></div></div>'+(m.setup?'<p><strong>Инструкция клуба:</strong> '+esc(m.setup)+'</p>':'')+(exercise?.id===exerciseId&&confirmedSetupExercises(m,[exercise]).length?'<details><summary>Настройка тренажёра</summary>'+setupChecklistHTML(exercise)+setupNotesHTML(m,exercise,scope)+(scope&&m.quantity!==1?'<small>Для личных положений необходимо уточнить конкретный экземпляр.</small>':'')+'</details>':'')).join("")+'</section>';
  host.querySelectorAll('.gym-link').forEach((el,i)=>{const m=matches[i];if(!m||m.displayGroup)return;const b=document.createElement('button');b.className='button';b.textContent='Где находится?';b.onclick=()=>import('./gym-floor-map-view.mjs').then(x=>x.showEquipmentMap(m.gymId,m.id));el.append(b);});
  if(exercise?.id===exerciseId)bindSetupNotes(host,matches.filter(m=>!m.displayGroup),[exercise],scope);
 }catch{/* The gym is optional; offline exercise technique remains available. */}
}

// Code 128 module widths, including the stop symbol.
const widths=["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"];
function symbols(number){
 const codes=[105];
 for(let i=0;i+1<number.length;i+=2)codes.push(Number(number.slice(i,i+2)));
 if(number.length%2)codes.push(100,16+Number(number.slice(-1)));
 codes.push(codes.reduce((s,n,i)=>s+n*(i||1),0)%103,106);
 return codes;
}
function readLine(pixels){
 const runs=[];
 let dark=false;
 for(let i=0;i<pixels.length;i+=4){
  const next=pixels[i]<85&&pixels[i+3]>200;
  if(next!==dark){runs.push(0);dark=next;}
  if(runs.length)runs[runs.length-1]++;
 }
 if(!dark)runs.pop();
 if(runs.length<31||runs.length>85||(runs.length-7)%6)return;
 const codes=[];
 for(let i=0;i<runs.length;){
  const end=i===runs.length-7, part=runs.slice(i,i+(end?7:6));
  const unit=part.reduce((a,b)=>a+b)/(end?13:11);
  codes.push(widths.indexOf(part.map(n=>Math.round(n/unit)).join('')));
  i+=part.length;
 }
 let number='';
 for(let i=1;i<codes.length-2;i++){
  if(codes[i]===100&&i===codes.length-4)number+=String(codes[++i]-16);
  else number+=String(codes[i]).padStart(2,'0');
 }
 if(/^\d{4,18}$/.test(number)&&symbols(number).join()===codes.join())return number;
}
async function scanPass(file){
 const image=await createImageBitmap(file);
 try{

  if(image.width*image.height>20000000)return;
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=1;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  for(let y=0;y<image.height;y+=Math.max(1,Math.floor(image.height/120))){
   ctx.drawImage(image,0,y,image.width,1,0,0,image.width,1);
   const result=readLine(ctx.getImageData(0,0,image.width,1).data);
   if(result)return result;
  }
 }finally{image.close();}
}
export function readGymPass(owner,storage){
 if(!owner)return '';
 try{const value=(storage??globalThis.localStorage).getItem('gym-pass:v1:'+owner)||'';return /^\d{4,18}$/.test(value)?value:'';}catch{return '';}
}
export function drawGymPass(canvas,value){
 if(!/^\d{4,18}$/.test(value))throw Error('Неверный номер пропуска.');
  const bars=symbols(value).map(n=>widths[n]).join('');
  const w=24+[...bars].reduce((s,n)=>s+Number(n),0);
  canvas.width=w*8;canvas.height=480;canvas.classList.add('gym-pass-barcode');
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,480);ctx.fillStyle='black';
  let x=96;[...bars].forEach((n,i)=>{if(!(i%2))ctx.fillRect(x,16,n*8,448);x+=n*8;});

}
function mountPass(host,owner){
 const key='gym-pass:v1:'+owner;
 const section=document.createElement('section');
 section.className='panel stack';
 section.setAttribute('aria-label','Пропуск в зал');
 const title=document.createElement('h2');
 title.textContent='Пропуск в зал';
 const hint=document.createElement('p');
 hint.className='muted';
 hint.textContent='Добавь штрихкод абонемента со скриншота или введи номер карты. Пропуск сохранится на этом устройстве.';
 section.append(title,hint);
 host.before(section);
 const button=document.createElement('button');
 button.type='button';button.className='button primary';
 const dialog=document.createElement('dialog');
 dialog.setAttribute('aria-label','Пропуск в зал');
 section.append(button,dialog);
 let value=readGymPass(owner);
 function label(){hint.hidden=!!value;button.textContent=value?'Показать штрихкод':'Добавить пропуск в зал';}
 function save(n){
  if(!section.isConnected||getAthlete())return;
  try{if(n)localStorage.setItem(key,n);else localStorage.removeItem(key);}
  catch{alert('Не удалось сохранить изменения. Проверь доступ к памяти браузера.');return;}
  value=n;label();if(n)show();else dialog.close();
 }
 function edit(){
  dialog.innerHTML='<div class="stack"><h2>Пропуск в зал</h2><p>Карта останется только в этом браузере. Выбери скриншот с увеличенным штрихкодом Code 128 или введи номер.</p><label>Скриншот<input type="file" accept="image/*"></label><label>Номер карты<input inputmode="numeric" autocomplete="off" maxlength="18"></label><p role="status"></p><button class="button primary" type="button">Сохранить</button><button type="button" class="button">Отмена</button></div>';
  const [file,input]=dialog.querySelectorAll('input'),status=dialog.querySelector('[role=status]');
  file.onchange=async()=>{
   if(!file.files[0])return;
   input.value='';status.textContent='Читаю штрихкод…';
   try{input.value=await scanPass(file.files[0])||'';}catch{}
   status.textContent=input.value?'Сверь номер и нажми «Сохранить».':'Не удалось прочитать код. Введи номер вручную.';
  };
  const [ok,cancel]=dialog.querySelectorAll('button');
  ok.onclick=()=>{if(/^\d{4,18}$/.test(input.value))save(input.value);else status.textContent='Введи от 4 до 18 цифр.';};
  cancel.onclick=()=>dialog.close();
 }
 function show(){
  dialog.innerHTML='<div class="stack"><h2>Пропуск в зал</h2><canvas aria-label="Штрихкод для сканирования"></canvas><strong></strong><button type="button" class="button primary">Закрыть</button><button type="button" class="button">Заменить</button><button type="button" class="button">Удалить с устройства</button></div>';
  drawGymPass(dialog.querySelector('canvas'),value);
  dialog.querySelector('strong').textContent=value;
  const [close,change,remove]=dialog.querySelectorAll('button');
  close.onclick=()=>dialog.close();change.onclick=edit;
  remove.onclick=()=>{if(confirm('Удалить пропуск с этого устройства?'))save('');};
 }
 dialog.style.cssText='width:min(96vw,640px);max-width:96vw;max-height:94dvh;padding:14px;box-sizing:border-box;border:0;border-radius:20px;margin:auto;background:var(--surface);color:inherit;overflow:auto;text-align:center';
 dialog.onclose=()=>dialog.replaceChildren();
 button.onclick=()=>{if(getAthlete())return;value?show():edit();dialog.showModal();};
 label();
}
