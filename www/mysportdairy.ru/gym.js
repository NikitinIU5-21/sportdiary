import {request,getAthlete} from "./account.js?v=20261204-video7";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const groups=["Грудь","Спина","Ноги","Плечи","Руки","Корпус","Кардио","Другое"];
const resistance=["Свободные диски","Весовой стек","Собственный вес","Свободные веса","Кардио","Другое"];
const opt=(v,label,sel)=>'<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(label)+'</option>';
const btn=(action,label,id="",cls="")=>'<button type="button" class="button '+cls+'" data-gym-action="'+action+'" data-id="'+esc(id)+'">'+label+'</button>';
const input=(label,name,value="",max=120)=>'<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'"'+(name==="name"?' required':'')+'></label>';
const area=(label,name,value="")=>'<label>'+label+'<textarea name="'+name+'" maxlength="1200" rows="3">'+esc(value)+'</textarea></label>';
const photoURL=(id,i)=>"./api/gym/photo?id="+encodeURIComponent(id)+"&position="+i;
const blankMachine=gymId=>({id:crypto.randomUUID(),gymId,revision:0,archived:false,name:"",brand:"",model:"",zone:"",groups:[],resistance:resistance[0],quantity:1,verified:false,notes:"",setup:"",exerciseIds:[],photos:[]});
function photoHTML(m,i){return '<img loading="lazy" decoding="async" src="'+esc(photoURL(m.id,i))+'" alt="'+esc(m.name+" · фото "+(i+1))+'">';}
function displayError(host,error){if(host.isConnected)host.querySelector("[data-gym-error]").textContent=error.message||"Не удалось выполнить запрос.";}
export function matchingEquipment(machines,{gymId="",search="",group="",exerciseId=""}={}){
 const q=search.trim().toLocaleLowerCase("ru").replaceAll("ё","е");
 return machines.filter(m=>!m.archived&&(!gymId||m.gymId===gymId)&&(!group||m.groups.includes(group))&&(!exerciseId||(m.verified&&m.exerciseIds.includes(exerciseId)))&&
 (!q||[m.name,m.brand,m.model,m.zone,...m.groups].join(" ").toLocaleLowerCase("ru").replaceAll("ё","е").includes(q)));
}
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
export async function mountGym(host,{admin=false,catalog=[],onExercise=()=>{}}={}){
 if(!host)return;
 if(getAthlete()){host.textContent="Оборудование доступно в личном дневнике. Вернись к своему профилю.";return;}
 const endpoint=admin?"gym/admin":"gym",exercises=new Map(catalog.filter(x=>!x.personal&&!x.archived&&!x.removed).map(x=>[x.id,x]));
 let data,gymId="",search="",group="",detail="",editor=null,busy=false;
 host.innerHTML='<p class="muted" role="status">Загрузка оборудования…</p><p data-gym-error role="alert" class="error"></p>';
 const load=async()=>{data=await request(endpoint);if(!host.isConnected)return;if(gymId&&!data.gyms.some(g=>g.id===gymId))gymId="";render();};
 function render(){
  if(!host.isConnected)return;
  host.innerHTML='<p class="error" data-gym-error role="alert"></p>';
  if(editor){renderEditor();return;}
  const machine=data.machines.find(m=>m.id===detail);
  if(machine){renderDetail(machine);return;}
  host.insertAdjacentHTML("beforeend",'<section class="panel stack"><div class="section-head"><h2>Оборудование залов</h2>'+(admin?btn("new-gym","Добавить зал","","primary"):"")+'</div><label>Зал<select data-gym-filter="gymId">'+opt("","Все залы",gymId)+data.gyms.map(g=>opt(g.id,g.name+(g.archived?" (архив)":""),gymId)).join("")+'</select></label><div class="filters"><label>Поиск<input type="search" data-gym-filter="search" value="'+esc(search)+'" placeholder="Название, модель, зона"></label><label>Группа мышц<select data-gym-filter="group">'+opt("","Все группы",group)+groups.map(g=>opt(g,g,group)).join("")+'</select></label></div>'+(admin?'<div class="actions">'+btn("new-machine","Добавить тренажёр","","primary")+(gymId?btn("edit-gym","Редактировать зал",gymId):"")+'</div>':'')+'<p class="muted" data-gym-count></p><div class="cards" data-gym-list></div></section>');
  renderList();
 }
 function renderList(){
  const rows=matchingEquipment(admin?data.machines.map(m=>({...m,archived:false})):data.machines,{gymId,search,group});
  const list=host.querySelector("[data-gym-list]");host.querySelector("[data-gym-count]").textContent="Тренажёров: "+rows.length;
  list.innerHTML=rows.map(m=>{const original=data.machines.find(x=>x.id===m.id);return '<article class="record gym-card">'+(!admin&&m.photoCount?photoHTML(m,0):'<div class="gym-photo-placeholder">'+(m.photoCount?m.photoCount+" фото":"Фото пока нет")+'</div>')+'<small>'+esc(data.gyms.find(g=>g.id===m.gymId)?.name)+' · '+esc(m.id)+'</small><h3>'+esc(m.name)+'</h3><span class="pill">'+esc(m.groups.join(" · "))+'</span><small>'+esc(original.archived?"В архиве":m.verified?"Подтверждён":"Модель требует уточнения")+' · '+m.exerciseIds.length+' упр.</small>'+btn("detail","Открыть",m.id)+'</article>';}).join("")||'<p class="muted">Тренажёры не найдены.</p>';
 }
 function renderDetail(m){
  host.insertAdjacentHTML("beforeend",'<section class="panel stack">'+btn("back","К списку")+'<h2>'+esc(m.name)+'</h2><p class="muted">'+esc(m.brand+" "+m.model)+'</p><p class="pill">'+esc(m.verified?"Подтверждён":"Требует уточнения")+'</p>'+(!admin&&m.photoCount?'<div class="exercise-gallery">'+Array.from({length:m.photoCount},(_,i)=>photoHTML(m,i)).join("")+'</div>':'<p class="muted">'+(m.photoCount?m.photoCount+" фото; доступны в редакторе":"Фотографии ещё не добавлены.")+'</p>')+'<p>'+esc(m.zone)+' · '+esc(m.resistance)+' · '+m.quantity+' шт.</p><p>'+esc(m.groups.join(", "))+'</p>'+ (m.setup?'<h3>Настройка</h3><p>'+esc(m.setup)+'</p>':'')+(m.notes?'<h3>Примечание</h3><p>'+esc(m.notes)+'</p>':'')+'<h3>Связанные упражнения</h3><div class="actions">'+m.exerciseIds.filter(id=>exercises.has(id)).map(id=>btn("exercise",esc(exercises.get(id).name),id)).join("")+'</div>'+(!m.exerciseIds.some(id=>exercises.has(id))?'<p class="muted">Подтверждённых упражнений пока нет.</p>':'')+(admin?btn("edit-machine","Редактировать",m.id,"primary"):"")+'</section>');
 }
 function renderEditor(){
  const m=editor.value,isGym=editor.kind==="gym";
  const choices=[...exercises.values()].sort((a,b)=>a.name.localeCompare(b.name,"ru"));
  host.insertAdjacentHTML("beforeend",'<form data-gym-form class="panel stack"><h2>'+ (isGym?"Зал":"Тренажёр")+'</h2>'+input("Название","name",m.name)+
   (isGym?input("Адрес / расположение","location",m.location,200):
    '<label>Зал<select name="gymId" required>'+data.gyms.map(g=>opt(g.id,g.name,m.gymId)).join("")+'</select></label>'+input("Производитель","brand",m.brand,100)+input("Модель","model",m.model)+input("Зона","zone",m.zone,100)+
    '<label>Сопротивление<select name="resistance">'+resistance.map(r=>opt(r,r,m.resistance)).join("")+'</select></label><label>Количество<input type="number" name="quantity" min="1" max="100" required value="'+m.quantity+'"></label><fieldset><legend>Группы мышц</legend><div class="choices">'+groups.map(g=>'<label><input type="checkbox" name="groups" value="'+esc(g)+'" '+(m.groups.includes(g)?"checked":"")+'>'+esc(g)+'</label>').join("")+'</div></fieldset>'+
    area("Примечание","notes",m.notes)+area("Настройка оборудования","setup",m.setup)+'<label class="gym-check"><input name="verified" type="checkbox" '+(m.verified?"checked":"")+'> Модель и назначение подтверждены</label><fieldset><legend>Привязки к общему каталогу</legend><small>Подтверди назначение перед сохранением связей. Архивные упражнения не предлагаются.</small><label>Поиск упражнения<input type="search" data-gym-exercise-search></label><div class="gym-exercise-options">'+choices.map(e=>'<label class="gym-check" data-gym-option="'+esc(e.name.toLocaleLowerCase("ru"))+'"><input name="exerciseIds" type="checkbox" value="'+esc(e.id)+'" '+(m.exerciseIds.includes(e.id)?"checked":"")+'>'+esc(e.name)+' · '+esc(e.group)+'</label>').join("")+'</div></fieldset><h3>Фотографии (до 5)</h3><p class="muted">Перед загрузкой обрежь посторонних людей. Файлы сжимаются и очищаются от метаданных в браузере.</p><div class="exercise-gallery" data-gym-photos></div><label>Добавить фото<input type="file" data-gym-upload accept="image/jpeg,image/png,image/webp" multiple></label>')+
   '<label class="gym-check"><input type="checkbox" name="archived" '+(m.archived?"checked":"")+'> В архиве</label><div class="actions"><button type="submit" class="button primary">Сохранить</button>'+btn("cancel","Отмена")+'</div></form>');
  if(!isGym)renderPhotos();
 }
 function renderPhotos(){const node=host.querySelector("[data-gym-photos]");if(node)node.innerHTML=editor.value.photos.map((src,i)=>'<figure><img src="'+esc(src)+'" alt="Фото '+(i+1)+'">'+btn("remove-photo","Убрать",String(i))+'</figure>').join("");}
 host.addEventListener("input",e=>{
  if(e.target.dataset.gymFilter==="search"){search=e.target.value;renderList();}
  if(e.target.hasAttribute("data-gym-exercise-search")){const q=e.target.value.toLocaleLowerCase("ru");for(const el of host.querySelectorAll("[data-gym-option]"))el.hidden=!el.dataset.gymOption.includes(q);}
 });
 host.addEventListener("change",async e=>{
  const k=e.target.dataset.gymFilter;
  if(k==="gymId"||k==="group"){if(k==="gymId")gymId=e.target.value;else group=e.target.value;render();}
  if(e.target.hasAttribute("data-gym-upload")&&editor&&!busy){
   const current=editor;busy=true;e.target.disabled=true;const form=e.target.form;form.querySelector('[type="submit"]').disabled=true;
   try{for(const file of [...e.target.files].slice(0,5-current.value.photos.length)){const src=await compressGymPhoto(file);if(editor!==current||!host.isConnected)return;current.value.photos.push(src);}renderPhotos();}catch(err){displayError(host,err);}finally{busy=false;e.target.value="";e.target.disabled=false;form.querySelector('[type="submit"]').disabled=false;}
  }
 });
 host.addEventListener("click",async e=>{
  const control=e.target.closest("[data-gym-action]");if(!control||busy)return;
  const {gymAction:a,id}=control.dataset;
  try{
   if(a==="detail"){detail=id;render();}
   if(a==="back"){detail="";render();}
   if(a==="exercise"){onExercise(id);return;}
   if(a==="cancel"){editor=null;render();}
   if(a==="new-gym"){editor={kind:"gym",value:{id:crypto.randomUUID(),name:"",location:"",revision:0,archived:false}};render();}
   if(a==="edit-gym"){editor={kind:"gym",value:{...data.gyms.find(g=>g.id===id)}};render();}
   if(a==="new-machine"){if(!data.gyms.length)throw Error("Сначала добавь зал.");editor={kind:"machine",value:blankMachine(gymId||data.gyms[0].id)};render();}
   if(a==="edit-machine"){busy=true;control.disabled=true;try{const result=await request("gym/admin?id="+encodeURIComponent(id));if(!host.isConnected)return;editor={kind:"machine",value:{...data.machines.find(m=>m.id===id),photos:result.photos}};render();}finally{busy=false;control.disabled=false;}}
   if(a==="remove-photo"){editor.value.photos.splice(Number(id),1);renderPhotos();}
  }catch(err){displayError(host,err);}
 });
 host.addEventListener("submit",async e=>{
  if(!e.target.matches("[data-gym-form]"))return;e.preventDefault();if(busy||!editor)return;
  const form=e.target,fd=new FormData(form),m=editor.value,record={action:editor.kind,id:m.id,revision:m.revision,name:String(fd.get("name")),archived:fd.has("archived")};
  if(editor.kind==="gym")record.location=String(fd.get("location"));
  else Object.assign(record,Object.fromEntries(["gymId","brand","model","zone","resistance","notes","setup"].map(k=>[k,String(fd.get(k))])),{groups:fd.getAll("groups"),quantity:Number(fd.get("quantity")),verified:fd.has("verified"),exerciseIds:fd.getAll("exerciseIds"),photos:m.photos});
  busy=true;form.querySelector('[type="submit"]').disabled=true;
  try{await request(endpoint,record);editor=null;detail="";await load();}catch(err){displayError(host,err);}finally{busy=false;form.querySelector('[type="submit"]').disabled=false;}
 });
 try{await load();}catch(err){displayError(host,err);host.querySelector('[role="status"]')?.remove();}
}
export async function mountGymExercise(host,exerciseId){
 if(!host||getAthlete())return;
 try{const data=await request("gym");if(!host.isConnected)return;
  const matches=matchingEquipment(data.machines,{exerciseId});
  if(!matches.length)return;
  host.innerHTML='<section class="panel stack"><h3>На чём выполнять</h3>'+matches.map(m=>'<div class="gym-link">'+(m.photoCount?photoHTML(m,0):'')+'<div><strong>'+esc(m.name)+'</strong><p class="muted">'+esc(data.gyms.find(g=>g.id===m.gymId)?.name)+' · '+esc(m.model)+'</p></div></div>').join("")+'</section>';
 }catch{/* The gym is optional; offline exercise technique remains available. */}
}
