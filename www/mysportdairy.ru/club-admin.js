import {request} from "./account.js?v=20261204-video7";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const option=(v,label,selected)=>'<option value="'+esc(v)+'" '+(v===selected?'selected':'')+'>'+esc(label)+'</option>';
const date=v=>{if(!v)return"—";const raw=String(v).replace(" ","T").replace(/(\.\d{3})\d+/,"$1");const d=new Date(raw.endsWith("Z")?raw:raw+"Z");return Number.isNaN(d.getTime())?String(v):d.toLocaleString("ru-RU",{dateStyle:"short",timeStyle:"short"});};
const codeStatus={available:"Действует",used:"Использован",expired:"Истёк",revoked:"Отозван"};
const memberStatus={active:"Активно",suspended:"Приостановлено",revoked:"Закрыто"};
function errorText(host,message){const el=host.querySelector("[data-club-error]");if(el)el.textContent=message||"Не удалось выполнить операцию.";}
export function mountClubAdmin(host){
 if(!host)return;
 let gyms=[],selected="",state=null,newCodes=[],busy=false;
 host.innerHTML='<p class="muted" role="status">Загружаем клубы…</p><p class="error" role="alert" data-club-error></p>';
 function draw(){
  if(!host.isConnected)return;
  if(!gyms.length){host.innerHTML='<section class="panel stack"><h2>Кабинет клуба</h2><p>Для аккаунта пока не назначен ни один клуб.</p><p class="muted">Если доступ должен быть, попросите главного администратора проверить назначение роли.</p></section><p class="error" role="alert" data-club-error></p>';return;}
  const gym=gyms.find(g=>g.id===selected);
  const codes=state?.codes??[],members=state?.memberships??[];
  host.innerHTML='<section class="panel stack"><div class="section-head"><div><h2>Кабинет клуба</h2><small>Управление доступом и участниками</small></div><a class="button" href="#gym-admin">Оборудование и QR</a></div><label>Клуб<select data-club-gym>'+gyms.map(g=>option(g.id,g.name+(g.archived?" · архив":""),selected)).join("")+'</select></label><p class="muted">'+esc(gym?.location||"Адрес не указан")+'</p></section>'+
   '<section class="panel stack"><h2>Коды доступа</h2><p class="muted">Каждый код из 6 символов одноразовый. Его можно активировать в течение 30 дней после выпуска. После активации доступ участника действует без ограничения срока, пока администратор не приостановит его. Полные коды хранятся в зашифрованном виде и доступны администраторам клуба.</p><form data-club-issue class="stack"><label>Сколько кодов выпустить<input name="count" type="number" min="1" max="100" step="1" value="1" required></label><button class="button primary" type="submit" '+(busy||gym?.archived?"disabled":"")+'>Выпустить коды</button></form>'+
   (newCodes.length?'<div class="record stack"><h3>Новые коды — сохраните сейчас</h3>'+newCodes.map(c=>'<p><code>'+esc(c.code)+'</code><small> · до '+esc(date(c.expiresAt))+'</small></p>').join("")+'<button type="button" class="button" data-club-copy>Скопировать все коды</button></div>':"")+
   '<div class="stack"><h3>Выданные коды</h3>'+ (codes.length?codes.map(c=>'<div class="coach-entry"><span><strong><code>'+esc(c.code||"Старый код — полный код не сохранён")+'</code></strong><br><small>'+esc(codeStatus[c.status]||c.status)+' · выпущен '+esc(date(c.issued_at))+' · срок активации до '+esc(date(c.expires_at))+'</small></span>'+(c.status==="available"||c.status==="expired"?'<button type="button" class="button quiet" data-club-revoke="'+esc(c.id)+'">Отозвать</button>':"")+'</div>').join(""):'<p class="muted">Коды ещё не выпускались.</p>')+'</div></section>'+
   '<section class="panel stack"><h2>Участники клуба · '+members.length+'</h2><p class="muted">Здесь отображаются никнейм, дата подключения и код, по которому участник активировал доступ. Личные тренировки, замеры и фотографии участников недоступны.</p>'+ (members.length?members.map(m=>'<div class="coach-entry"><span><strong>'+esc(m.display_login||"Участник")+'</strong><br><small>'+esc(memberStatus[m.status]||m.status)+' · подключён '+esc(date(m.activatedAt))+' · код: <code>'+esc(m.accessCode||"старый код недоступен")+'</code></small></span><button type="button" class="button quiet" data-club-member-status="'+esc(m.membershipId)+'" data-next-status="'+(m.status==="active"?"suspended":"active")+'">'+(m.status==="active"?"Отключить доступ":"Восстановить доступ")+'</button></div>').join(""):'<p class="muted">Участников пока нет.</p>')+'</section><p class="error" role="alert" data-club-error></p><p class="muted" role="status" aria-live="polite" data-club-status></p>';
 }
 async function loadState(){state=await request("gym/access/admin?gym="+encodeURIComponent(selected));}
 async function load(){const data=await request("gym/admin");gyms=Array.isArray(data.gyms)?data.gyms:[];if(!gyms.some(g=>g.id===selected))selected=gyms[0]?.id||"";if(selected)await loadState();draw();}
 host.addEventListener("change",async e=>{if(!e.target.matches("[data-club-gym]")||busy)return;selected=e.target.value;newCodes=[];busy=true;try{await loadState();draw();}catch(err){errorText(host,err.message);}finally{busy=false;const issue=host.querySelector("[data-club-issue] button");if(issue)issue.disabled=!!gyms.find(g=>g.id===selected)?.archived;}});
 host.addEventListener("submit",async e=>{if(!e.target.matches("[data-club-issue]"))return;e.preventDefault();if(busy||!selected)return;const count=Number(new FormData(e.target).get("count"));if(!Number.isInteger(count)||count<1||count>100){errorText(host,"Укажи количество от 1 до 100.");return;}busy=true;const button=e.target.querySelector("button");button.disabled=true;try{const result=await request("gym/access/admin",{action:"issue-batch",gymId:selected,count});newCodes=result.codes??[];draw();try{await loadState();draw();}catch(refreshError){errorText(host,"Коды выпущены, но список не обновился. Сохрани полные коды сейчас. "+refreshError.message);}const status=host.querySelector("[data-club-status]");if(status)status.textContent="Выпущено кодов: "+result.issued+". Сохрани полные коды сейчас."; }catch(err){errorText(host,err.message);}finally{busy=false;const b=host.querySelector('[data-club-issue] button');if(b)b.disabled=!!gyms.find(g=>g.id===selected)?.archived;}});
 host.addEventListener("click",async e=>{const revoke=e.target.closest("[data-club-revoke]");if(revoke){if(busy||!confirm("Отозвать этот неиспользованный код?"))return;busy=true;revoke.disabled=true;try{await request("gym/access/admin",{action:"revoke-code",gymId:selected,codeId:revoke.dataset.clubRevoke});newCodes=[];await loadState();draw();const status=host.querySelector("[data-club-status]");if(status)status.textContent="Код отозван.";}catch(err){errorText(host,err.message);}finally{busy=false;const next=host.querySelector('[data-club-revoke="'+revoke.dataset.clubRevoke+'"]');if(next)next.disabled=false;const issue=host.querySelector("[data-club-issue] button");if(issue)issue.disabled=!!gyms.find(g=>g.id===selected)?.archived;}return;}
  const memberStatusButton=e.target.closest("[data-club-member-status]");
  if(memberStatusButton){
   if(busy)return;
   const next=memberStatusButton.dataset.nextStatus;
   const message=next==="suspended"?"Отключить доступ участника к оборудованию клуба?":"Восстановить доступ участника к оборудованию клуба?";
   if(!confirm(message))return;
   busy=true;memberStatusButton.disabled=true;
   try{await request("gym/access/admin",{action:"membership-status",gymId:selected,membershipId:memberStatusButton.dataset.clubMemberStatus,status:next});await loadState();draw();const status=host.querySelector("[data-club-status]");if(status)status.textContent=next==="suspended"?"Доступ участника приостановлен.":"Доступ участника восстановлен.";}
   catch(err){errorText(host,err.message);}
   finally{busy=false;}
   return;
  }
  if(e.target.closest("[data-club-copy]")){try{await navigator.clipboard.writeText(newCodes.map(c=>c.code).join("\n"));const status=host.querySelector("[data-club-status]");if(status)status.textContent="Коды скопированы.";}catch{errorText(host,"Не удалось скопировать. Выдели и скопируй коды вручную.");}}
 });
 load().catch(err=>{if(host.isConnected){host.innerHTML='<section class="panel stack"><h2>Кабинет клуба</h2><p>Нет доступа к управлению клубом.</p></section><p class="error" role="alert" data-club-error>'+esc(err.message)+'</p>'; }});
}
export function mountClubStaffAdmin(host){
 if(!host)return;
 let gyms=[],selected="",state=null,busy=false,credentials=null;
 host.innerHTML='<p class="muted" role="status">Загружаем клубы…</p>';
 function draw(){
  if(!host.isConnected)return;
  if(!gyms.length){host.innerHTML='<section class="panel stack"><h2>Администраторы клубов</h2><p>Клубы пока не созданы.</p></section>';return;}
  const staff=state?.staff??[];
  host.innerHTML='<section class="panel stack"><h2>Администраторы клубов</h2><p class="muted">Только SUPER_ADMIN создаёт отдельные учётные записи CLUB_ADMIN. Такая учётная запись не является спортсменом и не открывает спортивный дневник.</p><label>Клуб<select data-staff-gym>'+gyms.map(g=>option(g.id,g.name+(g.archived?" · архив":""),selected)).join("")+'</select></label></section>'+
   '<form class="panel stack" data-staff-create><h3>Создать администратора клуба</h3><label>Логин новой учётной записи<input name="login" maxlength="48" minlength="3" autocomplete="off" required></label><button type="submit" class="button primary" '+(busy||gyms.find(g=>g.id===selected)?.archived?"disabled":"")+'>'+"Создать отдельную учётную запись"+'</button><small>Будет создан новый административный аккаунт, не связанный с дневником спортсмена. Временный пароль появится после создания; при первом входе его нужно сменить.</small></form>'+
   (credentials?'<section class="panel stack"><h3>Данные для первого входа</h3><p><strong>Логин:</strong> <code>'+esc(credentials.displayLogin||credentials.login)+'</code></p><p><strong>Временный пароль:</strong> <code>'+esc(credentials.temporaryPassword)+'</code></p><button type="button" class="button" data-staff-copy>Скопировать данные</button><small class="muted">Пароль показывается только сейчас. Передай его администратору безопасным способом.</small></section>':"")+
   '<section class="panel stack"><h3>Назначенные администраторы</h3>'+(staff.length?staff.map(s=>'<div class="coach-entry"><span><strong>'+esc(s.displayLogin||"Администратор клуба")+'</strong><br><small>'+esc(s.role)+' · '+(s.revokedAt?'назначение отозвано '+esc(date(s.revokedAt)):'назначение активно')+' · '+(s.accountActive?'аккаунт активен':'аккаунт заблокирован')+(s.temporary?' · ожидает смены пароля':'')+' · назначен '+esc(date(s.grantedAt))+'</small></span><div class="actions">'+(s.revokedAt?'':'<button type="button" class="button quiet" data-staff-revoke="'+esc(s.login)+'">Отозвать права клуба</button>')+'<button type="button" class="button quiet" data-staff-account-status="'+esc(s.login)+'" data-active="'+(!s.accountActive)+'">'+(s.accountActive?'Заблокировать аккаунт':'Восстановить аккаунт')+'</button><button type="button" class="button quiet" data-staff-reset="'+esc(s.login)+'">Сбросить пароль</button></div></div>').join(""):'<p class="muted">Назначений пока нет.</p>')+'</section><p class="error" role="alert" data-staff-error></p><p class="muted" role="status" aria-live="polite" data-staff-status></p>';
 }
 async function loadStaff(){state=await request("gym/staff/admin?gym="+encodeURIComponent(selected));}
 async function load(){const data=await request("gym/admin");gyms=Array.isArray(data.gyms)?data.gyms:[];if(!gyms.some(g=>g.id===selected))selected=gyms[0]?.id||"";if(selected)await loadStaff();draw();}
 host.addEventListener("change",async e=>{if(!e.target.matches("[data-staff-gym]")||busy)return;selected=e.target.value;credentials=null;busy=true;try{await loadStaff();draw();}catch(err){const el=host.querySelector("[data-staff-error]");if(el)el.textContent=err.message;}finally{busy=false;}});
 host.addEventListener("submit",async e=>{
  if(!e.target.matches("[data-staff-create]"))return;
  e.preventDefault();if(busy||!selected)return;
  const login=String(new FormData(e.target).get("login")||"").trim();if(!login)return;
  busy=true;e.target.querySelector("button").disabled=true;
  try{credentials=await request("gym/staff/admin",{action:"create",gymId:selected,login});await loadStaff();draw();const status=host.querySelector("[data-staff-status]");if(status)status.textContent="Учётная запись администратора клуба создана.";}
  catch(err){const el=host.querySelector("[data-staff-error]");if(el)el.textContent=err.message;}
  finally{busy=false;}
 });
 host.addEventListener("click",async e=>{
  const copy=e.target.closest("[data-staff-copy]");
  if(copy&&credentials){try{await navigator.clipboard.writeText("Логин: "+(credentials.displayLogin||credentials.login)+"\nВременный пароль: "+credentials.temporaryPassword);const status=host.querySelector("[data-staff-status]");if(status)status.textContent="Данные скопированы.";}catch{const el=host.querySelector("[data-staff-error]");if(el)el.textContent="Не удалось скопировать данные."; }return;}
  const revoke=e.target.closest("[data-staff-revoke]");
  const account=e.target.closest("[data-staff-account-status]");
  const reset=e.target.closest("[data-staff-reset]");
  if(!revoke&&!account&&!reset||busy)return;
  const accountLogin=revoke?.dataset.staffRevoke||account?.dataset.staffAccountStatus||reset?.dataset.staffReset;
  if(revoke&&!confirm("Отозвать права администратора этого клуба? Учётная запись останется административной и не станет аккаунтом спортсмена."))return;
  if(account&&!confirm(account.dataset.active==="true"?"Заблокировать эту учётную запись во всех клубах?":"Восстановить учётную запись администратора?"))return;
  busy=true;(revoke||account||reset).disabled=true;
  try{
   if(revoke)await request("gym/staff/admin",{action:"revoke",gymId:selected,accountLogin});
   if(account)await request("gym/staff/admin",{action:"account-status",gymId:selected,accountLogin,active:account.dataset.active==="true"});
   if(reset)credentials=await request("gym/staff/admin",{action:"reset-password",gymId:selected,accountLogin});
   await loadStaff();draw();
   const status=host.querySelector("[data-staff-status]");
   if(status)status.textContent=revoke?"Права клуба отозваны.":account?"Статус аккаунта изменён.":"Временный пароль сформирован.";
  }catch(err){const el=host.querySelector("[data-staff-error]");if(el)el.textContent=err.message;}
  finally{busy=false;}
 });
 load().catch(err=>{if(host.isConnected)host.innerHTML='<section class="panel stack"><h2>Администраторы клубов</h2><p class="error">'+esc(err.message)+'</p></section>';});
}
