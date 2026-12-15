export const settingsRoutes=["settings-account","settings-timer","settings-notifications","settings-body","settings-learning","settings-coaches","settings-privacy","settings-backup","settings-sync","settings-extra","settings-navigation","settings-motion"];
export function settingsMenu({login,rest,coachCount,learning,winterRow="",lastBackup,pendingCount,online,icon,esc,logout}){
 const row=(id,label,description,symbol,tone)=>'<a class="settings-row" href="#'+id+'"><span class="settings-icon '+tone+'">'+icon(symbol)+'</span><span class="settings-copy"><strong>'+label+'</strong><small>'+esc(description)+'</small></span><span class="settings-chevron" aria-hidden="true">›</span></a>';
 const group=(title,rows)=>'<section class="settings-group"><h2>'+title+'</h2><div class="settings-card">'+rows.join("")+'</div></section>';
 const last=lastBackup&&Number.isFinite(Date.parse(lastBackup))?new Date(lastBackup).toLocaleDateString("ru-RU"):"Копия ещё не создана";
 return '<div class="settings-menu">'+group("Аккаунт",[row("settings-account","Мой аккаунт",login,"lock","red")])+group("Тренировки",[row("settings-timer","Таймер и секундомер",rest.enabled?(rest.mode==="stopwatch"?"Секундомер":rest.seconds+" сек отдыха"):"Выключен","clock","amber"),row("settings-notifications","Уведомления","Напоминания и тихие часы","bell","red"),row("settings-body","Замеры тела","Параметры, профиль и периодичность","body","green")])+group("Персонализация",[row("settings-motion","Управление движением","Быстрый пропуск и датчики телефона","repeat","blue"),row("settings-navigation","Нижняя панель","Разделы, порядок и готовые панели","menu","blue"),row("character","Подходыч","Персонаж, одежда и поведение","athletes","red"),winterRow,row("settings-learning","Обучение и подсказки",learning?"Обучение включено":"Обучение выключено","bookOpen","purple")])+group("Данные и конфиденциальность",[row("settings-privacy","Конфиденциальность и мои данные","Доступ, аналитика и управление данными","lock","blue"),row("settings-coaches","Мои тренеры",coachCount?"Назначено: "+coachCount:"Тренер не назначен","users","blue"),row("settings-backup","Резервное копирование",last,"backup","green"),row("settings-sync","Синхронизация",pendingCount?"Ожидают отправки: "+pendingCount:online?"Подключено":"Нет сети","repeat","blue")])+group("Приложение",[row("help","О приложении","Инструкции и справка","bookOpen","neutral"),row("settings-extra","Дополнительные возможности","Доступные режимы","extraAccess","neutral")])+'<div class="settings-logout">'+logout+'</div><small class="settings-footer">MySportDairy</small></div>';
}
export function mountTimerSettings(form,{save}){
 if(!form)return;const status=form.querySelector("[data-timer-status]"),error=form.querySelector("[role=alert]"),controls=[...form.querySelectorAll("input,button")];
 const read=()=>({enabled:form.elements.enabled.checked,mode:form.elements.mode.value,seconds:Number(form.elements.seconds.value),...Object.fromEntries(["auto","sound","vibration","compact"].map(k=>[k,form.elements[k].checked]))});
 let committed=read(),busy=false;
 function draw(){form.querySelector("[data-timer-options]").hidden=!form.elements.enabled.checked;form.querySelector("[data-timer-duration]").hidden=form.elements.mode.value!=="timer";for(const b of form.querySelectorAll("[data-timer-preset]"))b.setAttribute("aria-pressed",String(Number(b.dataset.timerPreset)===Number(form.elements.seconds.value)));}
 function restore(v){for(const k of ["enabled","auto","sound","vibration","compact"])form.elements[k].checked=!!v[k];form.elements.mode.value=v.mode;form.elements.seconds.value=v.seconds;draw();}
 async function commit(){if(busy)return;draw();if(!form.elements.seconds.checkValidity()){status.textContent="Укажи время от 1 до 3600 секунд.";return;}const value=read();if(JSON.stringify(value)===JSON.stringify(committed))return;busy=true;controls.forEach(c=>c.disabled=true);status.textContent="Сохранение…";error.textContent="";try{committed=await save(value);if(form.isConnected){restore(committed);status.textContent="Сохранено в аккаунте.";}}catch(e){if(form.isConnected){restore(committed);status.textContent="Изменения не сохранены.";error.textContent=e.message;}}finally{busy=false;controls.forEach(c=>c.disabled=false);}}
 form.addEventListener("change",commit);form.addEventListener("submit",e=>{e.preventDefault();e.stopPropagation();void commit();});
 form.addEventListener("click",e=>{const b=e.target.closest("[data-timer-preset]");if(b&&!busy){form.elements.seconds.value=b.dataset.timerPreset;void commit();}});draw();
}

/* Use the existing revision-aware account client. A failed save restores server values. */
export function mountLearningPreferences(host,hintHost,{client,valid,changed}){
 if(!host||!hintHost)return;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
 if(!client?.get()){host.append(el("p","panel","Настройки обучения пока недоступны. Подключись к интернету и открой раздел снова."));return;}
 const section=el("section","panel stack ld-learning-settings settings-detail"),hints=el("section","panel stack ld-hint-settings settings-detail");
 const status=el("p","muted"),hintStatus=el("p","muted");status.setAttribute("role","status");hintStatus.setAttribute("role","status");
 section.append(el("h2","","Интерактивное обучение"));hints.append(el("h2","","Умный помощник"));
 const fields={},labels={intro:"Интерактивное обучение",contextual:"Подсказки в разделах",mascot:"Помощь Подходыча"};
 const dependent=el("div","stack");
 for(const [k,text] of Object.entries(labels)){
  const label=el("label","settings-switch"),input=el("input");input.type="checkbox";input.name=k;fields[k]=input;label.append(el("span","",text),input);(k==="intro"?section:dependent).append(label);
 }
 section.append(dependent,el("small","muted","При выключении предложения и подсказки скрываются во всех разделах. Прогресс обучения сохраняется."),status);
 const label=el("label","","Режим подсказок"),select=el("select");select.name="smart-hints-mode";
 for(const [k,text] of [["off","Без подсказок"],["smart","Умные подсказки"],["full","Расширенная помощь"]]){const opt=el("option","",text);opt.value=k;select.append(opt);}
 label.append(select);const note=el("small","muted");hints.append(label,note,hintStatus);
 host.append(section);hintHost.append(hints);
 let busy=false;
 function draw(){
  const s=client.settings();for(const k of Object.keys(fields))fields[k].checked=s[k];
  dependent.hidden=!s.intro;label.hidden=!s.intro;select.value=client.get()?.hints?.mode??"smart";
  const descriptions={off:"Не показывать дополнительные советы и пояснения.",smart:"Редкие советы по текущим действиям, не более двух новых за день.",full:"Дополнительные пояснения к незнакомым функциям, с теми же ограничениями."};
  note.textContent=s.intro?descriptions[select.value]:"Интерактивное обучение выключено. Подсказки не показываются.";
  for(const [k,input] of Object.entries(fields))input.disabled=busy||!client.connected()||(k!=="intro"&&!s.intro);
  select.disabled=busy||!client.connected()||!s.intro;
 }
 async function save(change,out){
  if(busy||!valid()||!client.connected()){draw();return;}
  busy=true;for(const input of Object.values(fields))input.disabled=true;select.disabled=true;out.textContent="Сохранение…";
  try{await client.send(change);if(valid()&&section.isConnected){out.textContent="Сохранено в аккаунте.";changed?.();}}
  catch(e){if(section.isConnected)out.textContent="Не сохранено: "+(e.message||"проверь соединение");}
  finally{busy=false;if(section.isConnected)draw();}
 }
 for(const input of Object.values(fields))input.addEventListener("change",()=>save({kind:"settings",settings:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.checked]))},status));
 select.addEventListener("change",()=>save({kind:"hint_mode",mode:select.value},hintStatus));
 if(!client.connected())status.textContent="Для изменения настроек требуется интернет.";
 draw();return section;
}
