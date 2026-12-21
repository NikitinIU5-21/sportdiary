import {request,getAthlete} from './account.js?v=20261204-video7';
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const opt=(v,l)=>`<option value="${esc(v)}">${esc(l)}</option>`;
export function coachBar(info,actor){
 if(!info?.role)return getAthlete()?'<p class="panel">Доступ отозван. Вернись в личный дневник.</p>':"";
 return `<section class="panel coach-bar"><label>Просматриваемый спортсмен<select id="coach-athlete" data-tour-id="coach-switch">${opt("","Мой дневник · "+actor.login)}${info.athletes.map(a=>opt(a.id,a.login+(Number(a.consent)?" · замеры доступны":" · замеры закрыты"))).join("")}</select></label>${getAthlete()?'<p class="coach-warning">Дневник подопечного — изменения сохраняются у выбранного спортсмена.</p>':""}</section>`;
}
export function mountCoachSummary(host,onSelect){
 if(!host)return;
 request("coach/summary").then(({athletes})=>{
 if(!host.isConnected)return;
 let filter="";
 function draw(){
 const selected=athletes.filter(a=>!filter||a.id===filter);
 const workouts=selected.flatMap(a=>a.workouts.map(w=>({...w,athlete:a.login,idOwner:a.id}))).sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
 const plans=selected.flatMap(a=>a.plans.map(w=>({...w,athlete:a.login,idOwner:a.id}))).sort((a,b)=>a.date.localeCompare(b.date));
 host.innerHTML=`<section class="panel stack"><h2>Подопечные</h2><label>Фильтр<select data-coach-filter data-tour-id="coach-filter">${opt("","Все подопечные")}${athletes.map(a=>opt(a.id,a.login)).join("")}</select></label><div class="coach-list" data-tour-id="coach-list">${selected.map(a=>`<div class="panel"><strong>${esc(a.login)}</strong><p>${a.workouts.length} тренировок · ${a.plans.length} планов</p><p><small>${Number(a.consent)?"Замеры доступны":"Замеры закрыты"}</small></p><div class="actions"><button class="button" data-coach-open="${esc(a.id)}">Открыть дневник</button><button class="button quiet" data-coach-open="${esc(a.id)}" data-coach-page="body">Замеры</button><button class="button quiet" data-coach-open="${esc(a.id)}" data-coach-page="recovery">Восстановление</button></div></div>`).join("")||"<p>Нет подопечных.</p>"}</div></section><section class="panel stack"><h2>Последние завершённые тренировки</h2>${workouts.slice(0,100).map(w=>`<div class="coach-entry"><span>${esc(w.date)} · <strong>${esc(w.athlete)}</strong> · ${esc(w.name)}</span><button class="button quiet" data-coach-open="${esc(w.idOwner)}" data-coach-page="history">История</button></div>`).join("")||"<p>Нет тренировок.</p>"}</section><section class="panel stack"><h2>Назначенные планы</h2>${plans.slice(0,100).map(w=>`<div class="coach-entry"><span>${esc(w.date)} · <strong>${esc(w.athlete)}</strong> · ${esc(w.name)}</span><button class="button quiet" data-coach-open="${esc(w.idOwner)}" data-coach-page="plan">План</button></div>`).join("")||"<p>Нет планов.</p>"}</section>`;
 host.querySelector("[data-coach-filter]").value=filter;
 }
 draw();host.addEventListener("change",e=>{if(e.target.matches("[data-coach-filter]")){filter=e.target.value;draw();}});
 host.addEventListener("click",e=>{const b=e.target.closest("[data-coach-open]");if(b)onSelect(b.dataset.coachOpen,b.dataset.coachPage||"overview");});
 }).catch(e=>{if(host.isConnected)host.textContent=e.message;});
}
export function mountCoachAdmin(host){
 if(!host)return;
 request("coach/admin").then(data=>{if(!host.isConnected)return;
 let selected=data.accounts[0]?.id||"";
 function draw(){
 const links=data.links.filter(l=>l.coach===selected).map(l=>l.athlete);
 const trainers=data.accounts.filter(a=>data.roles.includes(a.id)).sort((a,b)=>a.login.localeCompare(b.login,"ru"));
 host.innerHTML=`<section class="panel stack"><h2>Назначенные тренеры · ${trainers.length}</h2><input placeholder="Поиск тренера" data-trainer-search><div class="coach-list">${trainers.map(a=>`<div class="coach-entry" data-trainer-name="${esc(a.login.toLocaleLowerCase("ru"))}"><span><strong>${esc(a.login)}</strong><br><small>Подопечных: ${data.links.filter(l=>l.coach===a.id).length}</small><br><small>${data.links.filter(l=>l.coach===a.id).map(l=>esc(data.accounts.find(u=>u.id===l.athlete)?.login||l.athlete)).join(" · ")}</small></span><button type="button" class="button ${selected===a.id?"primary":"quiet"}" data-coach-edit="${esc(a.id)}">Настроить</button></div>`).join("")||"<p>Тренеры пока не назначены.</p>"}</div></section><form class="panel stack"><h2>Роли тренеров</h2><label>Пользователь<select name="coach">${data.accounts.map(a=>opt(a.id,a.login)).join("")}</select></label><label class="body-check"><input type="checkbox" name="enabled" ${data.roles.includes(selected)?"checked":""}>Назначить тренером</label><h3>Подопечные</h3><input placeholder="Поиск пользователя" data-coach-search><div class="coach-list">${data.accounts.filter(a=>a.id!==selected).map(a=>`<label class="body-check" data-coach-name="${esc(a.login.toLocaleLowerCase('ru'))}"><input type="checkbox" name="athletes" value="${esc(a.id)}" ${links.includes(a.id)?"checked":""}>${esc(a.login)}</label>`).join("")}</div><button class="button primary" type="submit" ${selected?"":"disabled"}>Сохранить назначения</button><p class="error" role="alert"></p></form>`;
 host.querySelector("[name=coach]").value=selected;
 }
 draw();host.addEventListener("click",e=>{const button=e.target.closest("[data-coach-edit]");if(!button)return;selected=button.dataset.coachEdit;draw();host.querySelector("form").scrollIntoView({block:"start",behavior:"smooth"});});host.addEventListener("change",e=>{if(e.target.name==="coach"){selected=e.target.value;draw();}});
 host.addEventListener("input",e=>{if(e.target.matches("[data-trainer-search]"))for(const el of host.querySelectorAll("[data-trainer-name]"))el.hidden=!el.dataset.trainerName.includes(e.target.value.toLocaleLowerCase("ru"));if(e.target.matches("[data-coach-search]"))for(const el of host.querySelectorAll("[data-coach-name]"))el.hidden=!el.dataset.coachName.includes(e.target.value.toLocaleLowerCase('ru'));});
 host.addEventListener("submit",async e=>{e.preventDefault();const f=e.target;const d=new FormData(f);const b=f.querySelector("button[type=submit]");if(data.roles.includes(selected)&&!d.has("enabled")&&!confirm("Снять роль тренера и открепить подопечных?"))return;b.disabled=true;try{await request("coach/admin",{coach:selected,enabled:d.has("enabled"),athletes:d.getAll("athletes")});data=await request("coach/admin");draw();host.querySelector("[role=alert]").textContent="Сохранено";}catch(err){f.querySelector("[role=alert]").textContent=err.message;}finally{b.disabled=false;}});
 }).catch(e=>{if(host.isConnected)host.textContent=e.message;});
}
export function mountCoachConsent(host,{audit=false}={}){
 if(!host||getAthlete())return;
 host.innerHTML='<h2>Доступ тренеров к моим замерам</h2><p class="muted">Доступ к тренировкам включает просмотр восстановления (сон и самочувствие) без права изменения. Разрешение на замеры действует отдельно для каждого назначенного тренера. Фотографии требуют отдельного согласия.</p><div data-consent-list class="stack">Проверяем разрешения…</div><p data-consent-status role="status" aria-live="polite"></p>';
 const list=host.querySelector("[data-consent-list]"),status=host.querySelector("[data-consent-status]");
 const active=()=>host.isConnected&&!getAthlete();
 let busy=false;
 function draw(coaches){
  if(!Array.isArray(coaches))throw Error("Не удалось получить разрешения.");
  if(!active())return;
  list.innerHTML=coaches.length?coaches.map(c=>`<label class="body-check"><input type="checkbox" data-consent="${esc(c.id)}" ${Number(c.consent)?"checked":""}>Разрешить ${esc(c.login)} просмотр замеров и профиля тела</label>`).join(""):"<p>Тренер не назначен.</p>";
 }
 async function refresh(){
  if(!active()||busy)return;
  busy=true;list.textContent="Проверяем разрешения…";
  try{const data=await request("coach/consent");draw(data.coaches);if(active())status.textContent="";}
  catch(err){if(active()){list.innerHTML='<p>Не удалось проверить разрешения.</p><button type="button" class="button" data-consent-retry>Повторить</button>';status.textContent=err.message;}}
  finally{busy=false;}
 }
 host.addEventListener("click",e=>{if(e.target.closest("[data-consent-retry]"))void refresh();});
 host.addEventListener("change",async e=>{
  const input=e.target;if(!input.dataset.consent||busy||!active())return;
  busy=true;for(const control of list.querySelectorAll("input"))control.disabled=true;
  status.textContent="Сохраняем…";
  try{const data=await request("coach/consent",{coach:input.dataset.consent,consent:input.checked});draw(data.coaches);if(active())status.textContent="Разрешения сохранены.";}
  catch(err){if(active()){list.innerHTML='<p>Состояние не подтверждено сервером.</p><button type="button" class="button" data-consent-retry>Проверить снова</button>';status.textContent=err.message;}}
  finally{busy=false;}
 });
 void refresh();
 const onFocus=()=>{if(!active()){window.removeEventListener("focus",onFocus);return;}void refresh();};
 window.addEventListener("focus",onFocus);
 if(audit)request("coach/audit").then(({entries})=>{if(!active()||!entries?.length)return;const section=document.createElement("div");section.innerHTML=`<h3>Изменения тренера</h3>${entries.map(x=>`<p><small>${esc(new Date(Number(x.at_ms)).toLocaleString("ru-RU"))} · ${esc(x.coach)} · ${esc(({create:"Добавление",edit:"Изменение",delete:"Удаление"})[x.action])} · ${esc(({plan:"план",workout:"тренировка",template:"шаблон"})[x.kind])}</small></p>`).join("")}`;host.append(section);}).catch(()=>{});
}
