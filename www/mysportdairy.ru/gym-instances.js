import {request} from "./account.js?v=20261204-video7";
import {qrUrl} from "./gym-qr.js?v=1";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function registryCount(quantity,active){return {missing:Math.max(0,quantity-active),excess:Math.max(0,active-quantity)};}
export async function mountGymInstances(host,equipmentId){
 if(!host)return;
 const endpoint="gym/instances/admin";let state,busy=false,pending=null,passports=[],qrReady=false,selected=new Set();
 const toastPresence=message=>{let el=host.querySelector("[data-presence-toast]");if(!el){el=document.createElement("p");el.dataset.presenceToast="";el.className="success";host.prepend(el);}el.textContent=message;};
 const error=message=>{const el=host.querySelector("[data-registry-error]");if(el)el.textContent=message;};
 function render(){
  if(!host.isConnected)return;
  const {missing,excess}=registryCount(state.quantity,state.activeCount),gp=state.permissions.gym,mp=state.permissions.model;
  const chosen=state.instances.filter(i=>selected.has(i.id)&&!i.archived),toConfirm=chosen.filter(i=>!i.confirmed),toUnconfirm=chosen.filter(i=>i.confirmed);
  const all=state.instances.filter(i=>!i.archived),allPending=all.filter(i=>!i.confirmed),allConfirmed=all.filter(i=>i.confirmed);
  const photo=(i)=>'<img class="gym-instance-photo" loading="lazy" decoding="async" src="./api/gym/photo?id='+encodeURIComponent(equipmentId)+'&position=0" alt="'+esc(i.code)+' · фото оборудования" onerror="this.hidden=true">';
  host.innerHTML='<section class="panel stack"><h3>Физические экземпляры</h3><p class="muted">У каждого экземпляра свой постоянный номер. Подтверждение наличия управляет доступностью карточки, но не меняет выпущенный QR-код.</p><p><strong>'+state.activeCount+' / '+state.quantity+'</strong> учтено · <strong>'+state.confirmedCount+'</strong> подтверждено · <strong>'+state.pendingCount+'</strong> ожидает</p>'+
   (missing?'<p>Осталось учесть: '+missing+'</p>':excess?'<p class="error">Количество в карточке меньше числа учтённых экземпляров на '+excess+'. Проверь инвентаризацию.</p>':'<p class="muted">Количество совпадает.</p>')+
   (state.available&&missing?'<form class="stack" data-registry-form="create"><label>Количество подтверждённых экземпляров<input name="count" type="number" min="1" max="'+missing+'" value="1" required></label><label>Зона (необязательно)<input name="zone" maxlength="100"></label><button class="button primary" type="submit">Учесть экземпляры</button></form>':'')+
   '<section class="record stack"><strong>Массовое управление</strong><label class="inline"><input type="checkbox" data-presence-select-all '+(all.length&&all.every(i=>selected.has(i.id))?'checked':'')+'> Выбрать все активные экземпляры</label><small>Выбрано: '+chosen.length+' · к подтверждению: '+toConfirm.length+' · к снятию: '+toUnconfirm.length+'</small><div class="actions"><button type="button" class="button primary" data-presence-batch="true" data-confirmed="true" '+(!toConfirm.length||busy?'disabled':'')+'>Подтвердить ('+toConfirm.length+')</button><button type="button" class="button" data-presence-batch="true" data-confirmed="false" '+(!toUnconfirm.length||busy?'disabled':'')+'>Снять подтверждение ('+toUnconfirm.length+')</button></div><div class="actions"><button type="button" class="button" data-presence-all="true" data-confirmed="true" '+(!allPending.length||busy?'disabled':'')+'>Подтвердить всё ожидающее ('+allPending.length+')</button><button type="button" class="button" data-presence-all="true" data-confirmed="false" '+(!allConfirmed.length||busy?'disabled':'')+'>Снять все подтверждения ('+allConfirmed.length+')</button></div></section>'+
   state.instances.map(i=>{const qr=passports.find(p=>p.instanceId===i.id),link=qrUrl(qr?.token),disabled=i.archived?'disabled':'';return '<article class="record gym-instance-row">'+photo(i)+'<div class="stack"><label class="inline"><input type="checkbox" data-presence-select="'+esc(i.id)+'" '+(selected.has(i.id)?'checked':'')+' '+disabled+'> <strong>'+esc(i.code)+'</strong></label><small>'+(i.archived?'В архиве':i.confirmed?'<span class="success">Подтверждён</span>':'<span class="warning">Ожидает подтверждения</span>')+'</small><label>Зона<input form="zone-'+esc(i.id)+'" name="zone" maxlength="100" value="'+esc(i.zone)+'"></label></div><div class="stack"><form id="zone-'+esc(i.id)+'" data-registry-form="instance" data-id="'+esc(i.id)+'"><button type="submit" class="button" value="edit">Сохранить зону</button><button type="submit" class="button" value="toggle">'+(i.archived?'Восстановить':'В архив')+'</button></form>'+(!i.archived?'<button type="button" class="button '+(i.confirmed?'':'primary')+'" data-presence-one="'+esc(i.id)+'" data-confirmed="'+(!i.confirmed)+'" '+(busy?'disabled':'')+'>'+(i.confirmed?'Снять подтверждение':'Подтвердить наличие')+'</button>':'')+'</div>'+(qrReady?'<div class="stack"><small>'+(link?'QR выпущен':'QR не выпущен')+(link?' · '+(i.confirmed?'доступен':'временно недоступен'):'')+'</small>'+(link?'<a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">Открыть QR</a><div class="actions"><button class="button" form="qr-'+esc(i.id)+'" value="revoke">Отозвать</button><button class="button" form="qr-'+esc(i.id)+'" value="replace" '+(!mp.textAllowed||i.archived||!state.available?'disabled':'')+'>Заменить QR</button></div>':(!i.archived&&i.confirmed&&state.available&&mp.textAllowed?'<button class="button primary" form="qr-'+esc(i.id)+'" value="issue">Выпустить QR</button>':'<small>QR можно выпустить после подтверждения наличия и разрешения материалов.</small>'))+'<form id="qr-'+esc(i.id)+'" data-registry-form="qr" data-id="'+esc(i.id)+'" hidden></form></div>':'')+'</article>';}).join("")+
   (state.history?.length?'<section class="record stack"><strong>История подтверждений</strong>'+state.history.slice(0,8).map(h=>'<small>'+esc(h.created_at)+' · '+esc(h.actor_login)+' · '+esc(Number(h.was_confirmed)===1?'Подтверждение снято':'Наличие подтверждено')+' · '+esc(h.instance_id)+'</small>').join('')+'</section>':'')+'<h3>Разрешение на публичный QR-паспорт</h3><p class="muted">Публичная карточка открывается только по выпущенному QR. Название и инструкции разрешены по умолчанию. Фотографии требуют отдельной проверки.</p><form class="stack" data-registry-form="gym-policy"><strong>Зал: '+esc(state.gymName)+'</strong><label><input type="checkbox" name="allowed" '+(gp.allowed?'checked':'')+'> Владелец зала разрешил публикацию QR-карточек</label><button type="submit" class="button">Применить разрешение зала</button></form>'+
   '<form class="stack" data-registry-form="model-policy"><strong>Материалы тренажёра</strong><p class="muted">'+(mp.textAllowed?'Название и инструкции разрешены автоматически.':'Публикация текста ограничена настройками клуба или карточки.')+'</p>'+(!mp.textAllowed&&gp.allowed?'<label><input type="checkbox" name="restoreText"> Снять ранее установленный запрет на текст</label>':'')+'<label><input type="checkbox" name="photos" '+(mp.photosAllowed?'checked':'')+'> Разрешены проверенные фотографии без посторонних людей</label><button class="button" type="submit">Применить разрешение материалов</button></form><p data-registry-error role="alert" class="error"></p></section>';
 }
 async function load(){state=await request(endpoint+"?equipment="+encodeURIComponent(equipmentId));try{passports=(await request("gym/qr/admin?equipment="+encodeURIComponent(equipmentId))).passports;qrReady=Array.isArray(passports);}catch{passports=[];qrReady=false;}render();}
 host.innerHTML='<p role="status">Загрузка экземпляров…</p><p data-registry-error class="error" role="alert"></p>';
 host.addEventListener("change",e=>{
  if(e.target.matches("[data-presence-select-all]")){selected=new Set(e.target.checked?state.instances.filter(i=>!i.archived).map(i=>i.id):[]);render();return;}
  if(e.target.matches("[data-presence-select]")){const id=e.target.dataset.presenceSelect;e.target.checked?selected.add(id):selected.delete(id);render();}
 });
 host.addEventListener("click",async e=>{
  const one=e.target.closest("[data-presence-one]"),batch=e.target.closest("[data-presence-batch]"),all=e.target.closest("[data-presence-all]");
  if(!one&&!batch&&!all)return;
  if(busy||!state)return;
  let targets=[];
  if(one){const row=state.instances.find(i=>i.id===one.dataset.presenceOne);if(row&&!row.archived)targets=[row];}
  else if(batch)targets=state.instances.filter(i=>selected.has(i.id)&&!i.archived&&i.confirmed!==(batch.dataset.confirmed==="true"));
  else targets=state.instances.filter(i=>!i.archived&&i.confirmed!==(all.dataset.confirmed==="true"));
  const confirmed=(one?one.dataset.confirmed:(batch||all).dataset.confirmed)==="true";
  if(!targets.length)return;
  const verb=confirmed?"подтвердить наличие":"снять подтверждение";
  if(!confirm("Вы собираетесь "+verb+" у "+targets.length+" экземпляров. Выпущенные QR-коды сохранятся; при снятии подтверждения публичная карточка временно станет недоступна. Продолжить?"))return;
  busy=true;render();
  try{
   const changes=targets.map(i=>({id:i.id,revision:i.revision,confirmed}));
   if(one)await request(endpoint,{equipmentId,action:"presence",...changes[0]});
   else await request(endpoint,{equipmentId,action:"presence-batch",changes});
   selected.clear();await load();toastPresence(confirmed?"Наличие подтверждено":"Подтверждение снято");
  }catch(err){if(err.status===409)try{await load();}catch{}error(err.message||"Не удалось изменить подтверждение.");}
  finally{busy=false;render();}
 });
 host.addEventListener("submit",async e=>{
  const form=e.target;if(!form.matches("[data-registry-form]"))return;e.preventDefault();e.stopPropagation();if(busy||!state)return;
  const action=form.dataset.registryForm,fd=new FormData(form),body={action,equipmentId};
  if(action==="qr"){
   const row=state.instances.find(i=>i.id===form.dataset.id),current=passports.find(p=>p.instanceId===form.dataset.id),operation=e.submitter?.value;
   if(!row||!["issue","revoke","replace"].includes(operation))return;
   if(operation!=="issue"&&!confirm("Старый QR-код перестанет работать. Продолжить?"))return;
   busy=true;form.querySelectorAll("button").forEach(b=>b.disabled=true);
   try{await request("gym/qr/admin",{equipmentId,instanceId:row.id,action:operation,expectedToken:current?.token??null});await load();}catch(e){if(e.status===409)try{await load();}catch{}error(e.message||"Не удалось изменить паспорт.");}finally{busy=false;form.querySelectorAll("button").forEach(b=>b.disabled=false);}return;
  }
  if(action==="create"){
   const count=Number(fd.get("count")),zone=String(fd.get("zone"));
   if(!Number.isInteger(count)||count<1||count>registryCount(state.quantity,state.activeCount).missing)return;
   if(!confirm("Подтверждаешь наличие "+count+" физ. экземпляров?"))return;
   if(!pending||pending.count!==count||pending.zone!==zone)pending={count,zone,requestId:crypto.randomUUID()};
   Object.assign(body,pending);
  }else if(action==="instance"){
   const row=state.instances.find(i=>i.id===form.dataset.id);if(!row)return;
   const toggle=e.submitter?.value==="toggle";
   if(toggle&&!confirm(row.archived?"Восстановить этот экземпляр?":"Архивировать экземпляр? Номер не будет использован повторно."))return;
   Object.assign(body,{id:row.id,revision:row.revision,zone:String(fd.get("zone")),archived:toggle?!row.archived:row.archived});
  }else if(action==="gym-policy"){
   const allowed=fd.has("allowed"),gp=state.permissions.gym;
   if(allowed&&!confirm("Подтверждаешь разрешение владельца зала на публичные карточки?"))return;
   Object.assign(body,{allowed,confirmed:allowed,revision:gp.revision,catalogRevision:gp.catalogRevision});
  }else if(action==="model-policy"){
   const mp=state.permissions.model,textAllowed=mp.textAllowed||fd.has("restoreText"),photosAllowed=fd.has("photos");
   if(photosAllowed&&!textAllowed){error("Сначала разреши название и инструкции.");return;}
   if((photosAllowed||fd.has("restoreText"))&&!confirm("Подтверждаешь право на публикацию выбранных материалов?"))return;
   Object.assign(body,{textAllowed,photosAllowed,confirmed:textAllowed,revision:mp.revision,catalogRevision:mp.catalogRevision,gymPolicyRevision:state.permissions.gym.revision});
  }else return;
  busy=true;form.querySelectorAll("button").forEach(b=>b.disabled=true);
  try{const next=await request(endpoint,body);if(action==="create")pending=null;state=next;await load();}
  catch(e){if(e.status===409){try{await load();}catch{} }error(e.message||"Не удалось сохранить.");}
  finally{busy=false;form.querySelectorAll("button").forEach(b=>b.disabled=false);}
 });
 try{await load();}catch(e){host.querySelector('[role="status"]')?.remove();error(e.message||"Реестр недоступен.");}
}
