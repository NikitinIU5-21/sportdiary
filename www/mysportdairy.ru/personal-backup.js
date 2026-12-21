const MAX=12000000;
const labels={exercises:"Личные упражнения",workout:"Тренировки",plan:"Планы",template:"Каталог тренировок",measurements:"Замеры тела",recoveryJournal:"Дневник восстановления",photos:"Фотографии"};
export function parseBackup(text){if(new Blob([text]).size>MAX)throw Error("Файл больше 12 МБ.");const b=JSON.parse(text);if(!b||b.format!=="mysportdairy-personal"||b.version!==1||typeof b.includesPhotos!=="boolean"||!["records","exercises","measurements","photos"].every(k=>Array.isArray(b[k])))throw Error("Это не резервная копия MySportDairy поддерживаемой версии.");return b;}
function element(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function button(text){const b=element("button",text,"button");b.type="button";return b;}
export function mountPersonalBackup(host,{owner,request,valid,pending,refresh}){
 if(!host||host.querySelector("[data-personal-backup]"))return;
 const section=element("section","","panel stack");section.dataset.personalBackup="";
 const key="lift.personal-backup."+encodeURIComponent(owner);let prefs={last:null,reminder:0};
 try{prefs={...prefs,...JSON.parse(localStorage.getItem(key))};}catch{}
 const savePrefs=()=>{try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}};
 const title=element("h2","Резервное копирование"),info=element("p","Сохрани тренировки, планы, записи каталога тренировок, личные упражнения, замеры и дневник восстановления в JSON-файл. Пароли, черновики и настройки доступа не включаются.","muted");
 const photoLabel=element("label","","body-check"),photo=document.createElement("input");photo.type="checkbox";photoLabel.append(photo,document.createTextNode(" Включить фотографии прогресса (до 12 МБ на копию)"));
 const download=button("Скачать резервную копию");download.classList.add("primary");
 const file=document.createElement("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Выбрать резервную копию");
 const restore=button("Восстановить отсутствующие записи");restore.disabled=true;
 const status=element("p","","muted");status.setAttribute("role","status");
 const summary=element("div","","stack"),last=element("small"),reminder=element("label","Напоминание на этом устройстве"),select=document.createElement("select");
 for(const [v,t] of [[0,"Выключено"],[7,"Каждую неделю"],[30,"Каждый месяц"]]){const o=element("option",t);o.value=v;select.append(o);}select.value=String(prefs.reminder);reminder.append(select);
 function updateLast(){const due=prefs.reminder&&(!prefs.last||Date.now()-Date.parse(prefs.last)>=prefs.reminder*86400000);last.textContent=(prefs.last?"Последнее скачивание: "+new Date(prefs.last).toLocaleString("ru-RU"):"На этом устройстве копии ещё не скачивали.")+(due?" · Пора сделать свежую копию.":"");}
 select.onchange=()=>{prefs.reminder=Number(select.value);savePrefs();updateLast();};updateLast();
 let backup=null,busy=false;
 const active=()=>section.isConnected&&valid();
 const online=()=>{if(!active()||!navigator.onLine)throw Error("Войди в свой дневник и подключись к интернету.");if(pending())throw Error("Сначала синхронизируй ожидающие тренировки, чтобы не потерять записи.");};
 const lock=on=>{busy=on;download.disabled=file.disabled=photo.disabled=on;restore.disabled=on||!backup;};
 function show(result,applied=false){summary.replaceChildren();for(const [k,label] of Object.entries(labels)){if(k==="recoveryJournal"&&!(k in result.add))continue;const a=result.add[k]??0,s=result.skip[k]??0,c=result.conflict[k]??0;summary.append(element("p",label+(applied?": добавлено ":": добавить ")+a+", уже есть "+s+", "+(applied?"конфликтов пропущено ":"пропустить из-за конфликта ")+c));}}
 download.onclick=async()=>{if(busy)return;lock(true);status.textContent="Подготовка копии…";try{online();const r=await request("personal-backup?photos="+(photo.checked?"1":"0"));if(!active())return;const b=parseBackup(JSON.stringify(r.backup));const url=URL.createObjectURL(new Blob([JSON.stringify(b)],{type:"application/json"}));const a=element("a");a.href=url;a.download="MySportDairy-"+new Date().toISOString().slice(0,10)+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);prefs.last=new Date().toISOString();savePrefs();updateLast();status.textContent="Файл подготовлен к скачиванию. Проверь папку загрузок или «Файлы»."; }catch(e){if(active())status.textContent=e.message;}finally{lock(false);}};
 file.onchange=async()=>{backup=null;summary.replaceChildren();if(!file.files?.[0]){restore.disabled=true;return;}lock(true);try{online();const f=file.files[0];if(f.size>MAX)throw Error("Файл больше 12 МБ.");const b=parseBackup(await f.text());if(!active())return;const r=await request("personal-backup",{backup:b,apply:false});if(!active())return;backup=b;show(r);status.textContent="Предварительный просмотр: существующие записи не изменятся. Конфликты будут пропущены."; }catch(e){if(active())status.textContent=e.message;}finally{lock(false);}};
 restore.onclick=async()=>{if(busy||!backup||!confirm("Добавить отсутствующие записи в текущий аккаунт? Существующие записи не будут заменены."))return;lock(true);try{online();const r=await request("personal-backup",{backup,apply:true});if(!active())return;show(r,true);const count=Object.values(r.add).reduce((a,b)=>a+b,0);status.textContent="Восстановление завершено. Добавлено: "+count+". Конфликты не изменены.";backup=null;file.value="";try{await refresh?.();}catch{if(active())status.textContent+=" Обнови страницу для просмотра записей.";}}catch(e){if(active())status.textContent=e.message;}finally{lock(false);}};
 section.append(title,info,element("small","Файл не зашифрован и может содержать личные данные. Храни его в надёжном месте."),photoLabel,download,last,reminder,element("h3","Восстановление"),file,summary,restore,status);host.append(section);
}
