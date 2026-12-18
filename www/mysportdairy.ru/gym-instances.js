import {request} from "./account.js?v=20261204-video7";
import {qrUrl} from "./gym-qr.js?v=1";
import {labelSvg,downloadLabel,printLabels} from "./gym-qr-labels.js?v=2";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function registryCount(quantity,active){return {missing:Math.max(0,quantity-active),excess:Math.max(0,active-quantity)};}
export function registryQrMarkup(instance,token,equipmentName="Тренажёр",clubName="Бумеранг"){
 if(!instance||typeof token!=="string")return "";
 const item={token,name:equipmentName||"Тренажёр",gymName:clubName||"Бумеранг"};
 return '<div class="qr-label-preview registry-qr-preview">'+labelSvg(item,"50x70","brand",clubName)+'</div><div class="actions"><button type="button" class="button" data-registry-qr-action="download" data-id="'+esc(instance.id)+'">Скачать PNG</button><button type="button" class="button" data-registry-qr-action="print" data-id="'+esc(instance.id)+'">Печать 50 × 70 мм</button></div>';
}
export async function mountGymInstances(host,equipmentId,equipmentName="Тренажёр",clubName="Бумеранг"){
 if(!host)return;
 const endpoint="gym/instances/admin";let state,busy=false,pending=null,passports=[],qrReady=false;
 const error=message=>{const el=host.querySelector("[data-registry-error]");if(el)el.textContent=message;};
 function render(){
  if(!host.isConnected)return;
  const {missing,excess}=registryCount(state.quantity,state.activeCount),gp=state.permissions.gym,mp=state.permissions.model;
  host.innerHTML='<section class="panel stack"><h3>Физические экземпляры</h3><p class="muted">У каждого экземпляра свой постоянный номер. QR-паспорт можно выпустить после подтверждения публичных материалов.</p><p><strong>'+state.activeCount+' / '+state.quantity+'</strong> учтено</p>'+
   (missing?'<p>Осталось учесть: '+missing+'</p>':excess?'<p class="error">Количество в карточке меньше числа учтённых экземпляров на '+excess+'. Проверь инвентаризацию.</p>':'<p class="muted">Количество совпадает.</p>')+
   (state.available&&missing?'<form class="stack" data-registry-form="create"><label>Количество подтверждённых экземпляров<input name="count" type="number" min="1" max="'+missing+'" value="1" required></label><label>Зона (необязательно)<input name="zone" maxlength="100"></label><button class="button primary" type="submit">Учесть экземпляры</button></form>':'')+
   state.instances.map(i=>{const qr=passports.find(p=>p.instanceId===i.id),link=qrUrl(qr?.token);return '<form class="record stack" data-registry-form="instance" data-id="'+esc(i.id)+'"><strong>'+esc(i.code)+'</strong><small>'+(i.archived?'В архиве':'Активен')+'</small><label>Зона<input name="zone" maxlength="100" value="'+esc(i.zone)+'"></label><div class="actions"><button type="submit" class="button" value="edit">Сохранить зону</button><button type="submit" class="button" value="toggle">'+(i.archived?'Восстановить':'В архив')+'</button></div></form>'+(qrReady?'<form class="stack" data-registry-form="qr" data-id="'+esc(i.id)+'"><small>'+(link?'QR выпущен':'QR не выпущен')+'</small>'+(link?registryQrMarkup(i,qr.token,equipmentName,clubName)+'<a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">'+esc(link)+'</a><div class="actions"><button class="button" value="revoke">Отозвать</button><button class="button" value="replace" '+(!mp.textAllowed||i.archived||!state.available?'disabled':'')+'>Заменить QR</button></div>':(!i.archived&&state.available&&mp.textAllowed?'<button class="button primary" value="issue">Выпустить QR</button>':'<small>Требуется активный экземпляр и разрешение материалов.</small>'))+'</form>':'');}).join("")+
   '<h3>Разрешение на публичный QR-паспорт</h3><p class="muted">Публичная карточка открывается только по действующему QR. После изменения материалов разрешение проверяется повторно.</p><form class="stack" data-registry-form="gym-policy"><strong>Зал: '+esc(state.gymName)+'</strong><label><input type="checkbox" name="allowed" '+(gp.allowed?'checked':'')+'> Владелец зала разрешил публикацию QR-карточек</label><button type="submit" class="button">Применить разрешение зала</button></form>'+
   '<form class="stack" data-registry-form="model-policy"><strong>Материалы тренажёра</strong><label><input type="checkbox" name="text" '+(mp.textAllowed?'checked':'')+'> Разрешены название и инструкции</label><label><input type="checkbox" name="photos" '+(mp.photosAllowed?'checked':'')+'> Разрешены проверенные фотографии без посторонних людей</label><button class="button" type="submit">Применить разрешение материалов</button></form><p data-registry-error role="alert" class="error"></p></section>';
 }
 async function load(){state=await request(endpoint+"?equipment="+encodeURIComponent(equipmentId));try{passports=(await request("gym/qr/admin?equipment="+encodeURIComponent(equipmentId))).passports;qrReady=Array.isArray(passports);}catch{passports=[];qrReady=false;}render();}
 host.innerHTML='<p role="status">Загрузка экземпляров…</p><p data-registry-error class="error" role="alert"></p>';
 host.addEventListener("click",async e=>{
  const button=e.target.closest("[data-registry-qr-action]");
  if(!button||busy||!state)return;
  const action=button.dataset.registryQrAction,id=button.dataset.id;
  if(!["download","print"].includes(action))return;
  const row=state.instances.find(i=>i.id===id),before=passports.find(p=>p.instanceId===id);
  if(!row||row.archived||!before?.token)return;
  busy=true;
  try{
   await load();
   const freshRow=state.instances.find(i=>i.id===id),fresh=passports.find(p=>p.instanceId===id);
   if(!freshRow||freshRow.archived||!fresh?.token||fresh.token!==before.token)throw Error("QR-паспорт изменился. Обнови список перед экспортом.");
   const item={token:fresh.token,name:equipmentName||"Тренажёр",gymName:clubName||state.gymName};
   if(action==="download")downloadLabel(item,"50x70","brand","png",clubName||state.gymName);
   else printLabels([item],"50x70","brand",clubName||state.gymName);
  }catch(err){error(err.message||"Не удалось подготовить QR-код.");}
  finally{busy=false;}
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
   const textAllowed=fd.has("text"),photosAllowed=fd.has("photos"),mp=state.permissions.model;
   if(photosAllowed&&!textAllowed){error("Сначала разреши название и инструкции.");return;}
   if(textAllowed&&!confirm("Подтверждаешь право на публикацию выбранных материалов?"))return;
   Object.assign(body,{textAllowed,photosAllowed,confirmed:textAllowed,revision:mp.revision,catalogRevision:mp.catalogRevision,gymPolicyRevision:state.permissions.gym.revision});
  }else return;
  busy=true;form.querySelectorAll("button").forEach(b=>b.disabled=true);
  try{const next=await request(endpoint,body);if(action==="create")pending=null;state=next;await load();}
  catch(e){if(e.status===409){try{await load();}catch{} }error(e.message||"Не удалось сохранить.");}
  finally{busy=false;form.querySelectorAll("button").forEach(b=>b.disabled=false);}
 });
 try{await load();}catch(e){host.querySelector('[role="status"]')?.remove();error(e.message||"Реестр недоступен.");}
}
