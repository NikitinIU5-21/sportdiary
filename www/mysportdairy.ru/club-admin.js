import {clubPromoHTML} from "./gym-qr.js?v=promo1";
import {request} from "./account.js?v=20261204-video7";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const option=(v,label,selected)=>'<option value="'+esc(v)+'" '+(v===selected?'selected':'')+'>'+esc(label)+'</option>';
const date=v=>{if(!v)return"—";const raw=String(v).replace(" ","T").replace(/(\.\d{3})\d+/,"$1");const d=new Date(raw.endsWith("Z")?raw:raw+"Z");return Number.isNaN(d.getTime())?String(v):d.toLocaleString("ru-RU",{dateStyle:"short",timeStyle:"short"});};
const codeStatus={available:"Действует",used:"Использован",expired:"Истёк",revoked:"Отозван"};
const memberStatus={active:"Активно",suspended:"Приостановлено",revoked:"Закрыто"};
function mountPromoReport(host,gym){
 if(!host||!gym||gym.archived)return;
 host.innerHTML='<h2>Статистика продвижения</h2><label>Период<select data-promo-days><option value="7">7 дней</option><option value="30" selected>30 дней</option><option value="90">90 дней</option></select></label><div data-promo-report role="status"></div><small>Показы и переходы с согласия посетителей. Переходы не означают продажи или уникальных клиентов.</small>';
 const select=host.querySelector("select"),out=host.querySelector("[data-promo-report]");
 let generation=0;
 async function load(){
  const seq=++generation;out.textContent="Загрузка…";
  try{
   const data=await request("gym/promo/report?gym="+encodeURIComponent(gym.id)+"&days="+encodeURIComponent(select.value));
   if(!host.isConnected||seq!==generation)return;
   const names={qr:"QR-карточки",program:"Подбор программ",gym:"Мой зал"};
   const rows=data.rows,impressions=rows.reduce((n,r)=>n+Number(r.impressions),0),clicks=rows.reduce((n,r)=>n+Number(r.clicks),0);
   const fmt=n=>Number(n).toLocaleString("ru-RU");
   out.innerHTML='<p><strong>'+fmt(impressions)+'</strong> показов · <strong>'+fmt(clicks)+'</strong> переходов · CTR '+(impressions?fmt(Math.round(clicks/impressions*10000)/100)+"%":"—")+'</p>'+rows.map(r=>'<div class="record stack"><strong>'+esc(names[r.placement]||r.placement)+'</strong><small>'+fmt(r.impressions)+' показов · '+fmt(r.clicks)+' переходов · CTR '+(r.ctr===null?"—":fmt(r.ctr)+"%")+'</small></div>').join("");
  }catch(err){if(host.isConnected&&seq===generation)out.textContent=err.message||"Статистика недоступна.";}
 }
 select.addEventListener("change",load);void load();
}
function mountPromoEditor(host,gym){
 if(!host||!gym||gym.archived)return;
 const endpoint="gym/promo/admin";
 let revision=0;
 const switches={enabled:"Включить рекламу",show_qr:"QR-карточки",show_program:"Подбор программ",show_gym:"Мой зал"};
 const fields={title:["Заголовок",160],body:["Текст",1000],cta:["Призыв к действию",160],contact:["Контакты",255],link:["HTTPS-ссылка",512]};
 const draw=v=>{
  revision=v.revision;
  host.innerHTML='<form class="stack"><h2>Продвижение услуг</h2>'+Object.entries(switches).map(([k,l])=>'<label class="gym-check"><input type="checkbox" name="'+k+'" '+(v[k]?'checked':'')+'>'+l+'</label>').join("")+Object.entries(fields).map(([k,[l,n]])=>'<label>'+l+'<textarea name="'+k+'" maxlength="'+n+'" '+(['title','body','cta'].includes(k)?'required':'')+'>'+esc(v[k])+'</textarea></label>').join("")+'<h3>Предпросмотр</h3><div data-promo-preview></div><button class="button primary" type="submit">Сохранить рекламу</button><p role="status" data-promo-status></p></form>';
  const form=host.querySelector("form"),status=form.querySelector("[data-promo-status]");
  const values=()=>Object.fromEntries([...Object.keys(switches).map(k=>[k,form.elements[k].checked]),...Object.keys(fields).map(k=>[k,form.elements[k].value])]);
  const preview=()=>{form.querySelector("[data-promo-preview]").innerHTML=clubPromoHTML(values());};
  form.addEventListener("input",preview);preview();
  form.addEventListener("submit",async e=>{
   e.preventDefault();e.stopPropagation();
   const button=form.querySelector("button");if(button.disabled)return;button.disabled=true;
   try{const saved=await request(endpoint,{gym:gym.id,revision,settings:values()});if(host.isConnected){draw(saved);host.querySelector("[data-promo-status]").textContent="Настройки сохранены.";}}
   catch(err){status.textContent=err.message||"Не удалось сохранить.";}finally{button.disabled=false;}
  });
 };
 request(endpoint+"?gym="+encodeURIComponent(gym.id)).then(v=>{if(host.isConnected)draw(v);}).catch(()=>{if(host.isConnected)host.textContent="Настройки продвижения пока недоступны.";});
}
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
   '<section class="panel stack"><h2>Коды доступа</h2><p class="muted">Каждый код из 6 символов (русские заглавные буквы и цифры) одноразовый и действует 30 дней. Полный код можно повторно посмотреть в этом защищённом кабинете. Передавайте его участнику безопасным способом.</p><form data-club-issue class="stack"><label>Сколько кодов выпустить<input name="count" type="number" min="1" max="100" step="1" value="1" required></label><button class="button primary" type="submit" '+(busy||gym?.archived?"disabled":"")+'>Выпустить коды</button></form>'+
   (newCodes.length?'<div class="record stack"><h3>Новые коды — сохраните сейчас</h3>'+newCodes.map(c=>'<p><code>'+esc(c.code)+'</code><small> · до '+esc(date(c.expiresAt))+'</small></p>').join("")+'<button type="button" class="button" data-club-copy>Скопировать все коды</button></div>':"")+
   '<div class="stack"><h3>Выданные коды</h3>'+ (codes.length?codes.map(c=>'<div class="coach-entry"><span><strong>'+(c.code?esc(c.code):'Код выдан до обновления · '+esc(c.code_hint))+'</strong><br><small>'+esc(codeStatus[c.status]||c.status)+' · выдан '+esc(date(c.issued_at))+' · до '+esc(date(c.expires_at))+'</small></span>'+(c.status==="available"||c.status==="expired"?'<button type="button" class="button quiet" data-club-revoke="'+esc(c.id)+'">Отозвать</button>':"")+'</div>').join(""):'<p class="muted">Коды ещё не выпускались.</p>')+'</div></section>'+
   '<section class="panel stack"><h2>Участники клуба · '+members.length+'</h2><p class="muted">Здесь отображаются никнейм, дата подключения и код активации. Личные тренировки, замеры и фотографии участников недоступны.</p>'+ (members.length?members.map(m=>'<div class="coach-entry"><span><strong>'+esc(m.display_login||"Участник")+'</strong><br><small>'+esc(memberStatus[m.status]||m.status)+' · подключён '+esc(date(m.activatedAt))+' · '+esc(m.activationCode||'Код выдан до обновления')+'</small></span></div>').join(""):'<p class="muted">Участников пока нет.</p>')+'</section><section class="panel stack" data-club-promo></section><section class="panel stack" data-club-promo-report></section><p class="error" role="alert" data-club-error></p><p class="muted" role="status" aria-live="polite" data-club-status></p>';
  mountPromoEditor(host.querySelector('[data-club-promo]'),gym);
  mountPromoReport(host.querySelector('[data-club-promo-report]'),gym);
 }
 async function loadState(){state=await request("gym/access/admin?gym="+encodeURIComponent(selected));}
 async function load(){const data=await request("gym/admin");gyms=Array.isArray(data.gyms)?data.gyms:[];if(!gyms.some(g=>g.id===selected))selected=gyms[0]?.id||"";if(selected)await loadState();draw();}
 host.addEventListener("change",async e=>{if(!e.target.matches("[data-club-gym]")||busy)return;selected=e.target.value;newCodes=[];busy=true;try{await loadState();draw();}catch(err){errorText(host,err.message);}finally{busy=false;const issue=host.querySelector("[data-club-issue] button");if(issue)issue.disabled=!!gyms.find(g=>g.id===selected)?.archived;}});
 host.addEventListener("submit",async e=>{if(!e.target.matches("[data-club-issue]"))return;e.preventDefault();if(busy||!selected)return;const count=Number(new FormData(e.target).get("count"));if(!Number.isInteger(count)||count<1||count>100){errorText(host,"Укажи количество от 1 до 100.");return;}busy=true;const button=e.target.querySelector("button");button.disabled=true;try{const result=await request("gym/access/admin",{action:"issue-batch",gymId:selected,count});newCodes=result.codes??[];draw();try{await loadState();draw();}catch(refreshError){errorText(host,"Коды выпущены, но список не обновился. Сохрани полные коды сейчас. "+refreshError.message);}const status=host.querySelector("[data-club-status]");if(status)status.textContent="Выпущено кодов: "+result.issued+". Сохрани полные коды сейчас."; }catch(err){errorText(host,err.message);}finally{busy=false;const b=host.querySelector('[data-club-issue] button');if(b)b.disabled=!!gyms.find(g=>g.id===selected)?.archived;}});
 host.addEventListener("click",async e=>{const revoke=e.target.closest("[data-club-revoke]");if(revoke){if(busy||!confirm("Отозвать этот неиспользованный код?"))return;busy=true;revoke.disabled=true;try{await request("gym/access/admin",{action:"revoke-code",gymId:selected,codeId:revoke.dataset.clubRevoke});newCodes=[];await loadState();draw();const status=host.querySelector("[data-club-status]");if(status)status.textContent="Код отозван.";}catch(err){errorText(host,err.message);}finally{busy=false;const next=host.querySelector('[data-club-revoke="'+revoke.dataset.clubRevoke+'"]');if(next)next.disabled=false;const issue=host.querySelector("[data-club-issue] button");if(issue)issue.disabled=!!gyms.find(g=>g.id===selected)?.archived;}return;}
  if(e.target.closest("[data-club-copy]")){try{await navigator.clipboard.writeText(newCodes.map(c=>c.code).join("\n"));const status=host.querySelector("[data-club-status]");if(status)status.textContent="Коды скопированы.";}catch{errorText(host,"Не удалось скопировать. Выдели и скопируй коды вручную.");}}
 });
 load().catch(err=>{if(host.isConnected){host.innerHTML='<section class="panel stack"><h2>Кабинет клуба</h2><p>Нет доступа к управлению клубом.</p></section><p class="error" role="alert" data-club-error>'+esc(err.message)+'</p>'; }});
}
const staffActions={create:"Создание и назначение клуба",disable:"Деактивация",enable:"Повторная активация",reset_password:"Сброс пароля"};
export function mountClubStaffAdmin(host){
 if(!host)return;
 let state={gyms:[],admins:[]},view="accounts",query="",club="",status="",historyAction="",busy=false,history=[],before=null;
 host.innerHTML='<p class="muted" role="status">Загружаем администраторов…</p>';
 const setMessage=(kind,message)=>{const el=host.querySelector("[data-staff-"+kind+"]");if(el)el.textContent=message||"";};
 const gymOptions=(selected,includeAll=true)=> (includeAll?option("","Все клубы",selected)+option("unassigned","Клуб не назначен",selected):option("","Выберите клуб",selected))+state.gyms.filter(g=>includeAll||!g.archived).map(g=>option(g.id,g.name+(g.archived?" · архив":""),selected)).join("");
 const clubNames=a=>a.clubs?.map(c=>c.name).join(", ")||"Клуб не назначен";
 const statusName=a=>!a.active?"Деактивирован":a.temporary?"Временный пароль":"Активен";
 function rows(){
  const target=host.querySelector("[data-staff-rows]");if(!target)return;
  const matching=state.admins.filter(a=>(!query||String(a.displayLogin||a.login).toLocaleLowerCase("ru").includes(query.toLocaleLowerCase("ru")))&&(!club||(club==="unassigned"?!a.clubs?.length:a.clubs?.some(c=>c.id===club)))&&(!status||(status==="active"?a.active:!a.active)));
  target.innerHTML=matching.length?matching.map(a=>'<div class="coach-entry"><div><strong>'+esc(a.displayLogin||a.login)+'</strong><br><small>'+esc(clubNames(a))+' · '+esc(statusName(a))+'</small></div><div class="actions"><button type="button" class="button quiet" data-staff-reset="'+esc(a.login)+'">Сбросить пароль</button><button type="button" class="button '+(a.active?'danger':'quiet')+'" data-staff-access="'+esc(a.login)+'" data-active="'+(!a.active)+'">'+(a.active?"Деактивировать":"Активировать")+'</button></div></div>').join(""):'<p class="muted">Администраторы не найдены.</p>';
  const count=host.querySelector("[data-staff-count]");if(count)count.textContent=matching.length+" из "+state.admins.length;
 }
 function historyRows(){
  const el=host.querySelector("[data-staff-history-rows]");if(!el)return;
  el.innerHTML=history.length?history.map(e=>'<div class="coach-entry"><div><strong>'+esc(staffActions[e.action]||e.action)+'</strong><br><small>'+esc(date(e.createdAt))+' · '+esc(e.actor)+' → '+esc(e.target)+'<br>'+esc(clubNames(e))+'</small></div><span class="muted">Выполнено</span></div>').join(""):'<p class="muted">Операций пока нет. Журнал ведётся с момента подключения новой версии.</p>';
  const more=host.querySelector("[data-staff-more]");if(more)more.hidden=!before;
 }
 function draw(){
  if(!host.isConnected)return;
  const tabs='<div class="actions"><button type="button" class="button '+(view==="accounts"?"primary":"quiet")+'" data-staff-view="accounts" aria-pressed="'+(view==="accounts")+'">Администраторы</button><button type="button" class="button '+(view==="history"?"primary":"quiet")+'" data-staff-view="history" aria-pressed="'+(view==="history")+'">История операций</button></div>';
  const filters='<div class="stack"><label>Поиск<input data-staff-search value="'+esc(query)+'" placeholder="Логин"></label><label>Клуб<select data-staff-filter-club>'+gymOptions(club)+'</select></label>'+ (view==="accounts"?'<label>Статус<select data-staff-filter-status>'+option("","Все статусы",status)+option("active","Активные",status)+option("inactive","Деактивированные",status)+'</select></label>':'<label>Операция<select data-staff-filter-action>'+option("","Все операции",historyAction)+Object.entries(staffActions).map(([v,l])=>option(v,l,historyAction)).join("")+'</select></label><button type="button" class="button" data-staff-history-search>Найти</button>')+'</div>';
  host.innerHTML='<section class="panel stack"><div class="section-head"><h2>'+(view==="accounts"?"Администраторы клубов":"История операций")+'</h2>'+(view==="accounts"?'<button type="button" class="button primary" data-staff-open '+(!state.gyms.some(g=>!g.archived)?"disabled":"")+'>Создать администратора</button>':'')+'</div>'+tabs+filters+(view==="accounts"?'<small class="muted" data-staff-count></small><div class="stack" data-staff-rows></div>':'<div class="stack" data-staff-history-rows></div><button type="button" class="button" data-staff-more hidden>Показать ещё</button>')+'</section><p class="error" role="alert" data-staff-error></p><p class="muted" role="status" aria-live="polite" data-staff-status></p><dialog data-staff-dialog></dialog>';
  if(view==="accounts")rows();else historyRows();
 }
 function dialog(kind,id){
  const el=host.querySelector("[data-staff-dialog]");const account=state.admins.find(a=>a.login===id);
  if(kind==="reset"&&!account)return;
  el.innerHTML='<form class="dialog-body stack" data-staff-form="'+kind+'" '+(id?'data-account="'+esc(id)+'"':'')+'><h3>'+(kind==="create"?"Создать администратора клуба":"Сбросить пароль · "+esc(account.displayLogin))+'</h3>'+(kind==="create"?'<label>Клуб<select name="gymId" required>'+gymOptions(state.gyms.filter(g=>!g.archived).length===1?state.gyms.find(g=>!g.archived).id:"",false)+'</select></label><label>Логин<input name="login" maxlength="48" autocomplete="off" required></label>':'')+'<label>Временный пароль<input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><small>Передайте пароль сотруднику отдельно. При первом входе потребуется его сменить.</small><p class="error" data-staff-form-error role="alert"></p><div class="actions"><button type="button" class="button quiet" data-staff-cancel>Отмена</button><button type="submit" class="button primary">'+(kind==="create"?"Создать и назначить":"Сбросить пароль")+'</button></div></form>';
  el.showModal();
  el.addEventListener("cancel",e=>{if(busy)e.preventDefault();},{once:true});
 }
 async function load(){state=await request("gym/staff/admin");draw();}
 async function loadHistory(append=false){
  const params=new URLSearchParams({view:"history",q:query,club,action:historyAction});
  if(append&&before)params.set("before",before);
  const result=await request("gym/staff/admin?"+params.toString());history=append?[...history,...result.events]:result.events;before=result.nextBefore;historyRows();
 }
 async function refresh(message){try{await load();setMessage("status",message);}catch(err){setMessage("status",message);setMessage("error","Сохранено, но список не обновился. Откройте раздел повторно. "+err.message);}}
 host.addEventListener("input",e=>{if(e.target.matches("[data-staff-search]")){query=e.target.value;if(view==="accounts")rows();}});
 host.addEventListener("change",e=>{if(e.target.matches("[data-staff-filter-club]"))club=e.target.value;else if(e.target.matches("[data-staff-filter-status]"))status=e.target.value;else if(e.target.matches("[data-staff-filter-action]"))historyAction=e.target.value;else return;if(view==="accounts")rows();});
 host.addEventListener("submit",async e=>{
  const form=e.target;if(!form.matches("[data-staff-form]"))return;e.preventDefault();if(busy)return;
  const values=Object.fromEntries(new FormData(form)),kind=form.dataset.staffForm;const error=form.querySelector("[data-staff-form-error]");
  busy=true;form.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);error.textContent="";
  try{
   if(kind==="create"){
    const result=await request("accounts/club-admin",{gymId:values.gymId,login:String(values.login).trim(),password:values.password});
    if(result.granted!==true||result.gymId!==values.gymId)throw new Error("Сервер не подтвердил назначение клуба. Проверьте список перед повтором.");
   }else await request("gym/staff/admin",{action:"reset",accountId:form.dataset.account,password:values.password});
   form.reset();host.querySelector("[data-staff-dialog]").close();await refresh(kind==="create"?"Учётная запись создана, роль администратора назначена.":"Временный пароль установлен.");
  }catch(err){error.textContent=err.message;}
  finally{busy=false;form.querySelectorAll("button,input,select").forEach(el=>el.disabled=false);}
 });
 host.addEventListener("click",async e=>{
  const button=e.target.closest("button");if(!button||busy)return;
  if(button.matches("[data-staff-open]")){dialog("create");return;}
  if(button.matches("[data-staff-cancel]")){host.querySelector("[data-staff-dialog]").close();return;}
  if(button.matches("[data-staff-reset]")){dialog("reset",button.dataset.staffReset);return;}
  busy=true;button.disabled=true;setMessage("error","");
  try{
   if(button.matches("[data-staff-view]")){view=button.dataset.staffView;query="";club="";historyAction="";history=[];before=null;draw();if(view==="history")await loadHistory();}
   else if(button.matches("[data-staff-history-search]"))await loadHistory();
   else if(button.matches("[data-staff-more]"))await loadHistory(true);
   else if(button.matches("[data-staff-access]")){
    const active=button.dataset.active==="true";
    if(!active&&!confirm("Деактивировать администратора? Его действующие сессии будут завершены."))return;
    await request("gym/staff/admin",{action:"access",accountId:button.dataset.staffAccess,active});await refresh(active?"Доступ восстановлен.":"Доступ отключён.");
   }
  }catch(err){setMessage("error",err.message);}
  finally{busy=false;button.disabled=false;}
 });
 load().catch(err=>{if(host.isConnected)host.innerHTML='<section class="panel stack"><h2>Администраторы клубов</h2><p class="error">'+esc(err.message)+'</p></section>';});
}
