const endpoint="./api/anatomy-extra/";
async function call(path,body){const r=await fetch(endpoint+path,{cache:"no-store",...(body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});if(!r.ok)throw Error("Режим недоступен.");return r.json();}
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
const section=host=>{const n=el("section");n.className="panel anatomy-extra";host.append(n);return n;};
const button=(text,fn)=>{const b=el("button",text);b.type="button";b.className="button secondary";b.onclick=fn;return b;};
export async function mountExtra({settings,atlas,management}){
 if(!settings&&!atlas&&!management)return;
 const host=settings||atlas||management;if(!navigator.onLine){if(management)management.append(el("p","Для управления разрешениями требуется интернет."));return;}
 let state;try{state=await call("settings");}catch{if(management&&host.isConnected)host.append(el("p","Не удалось загрузить настройки."));return;}if(!host.isConnected)return;
 if(!document.querySelector('link[data-anatomy-extra]')){const link=el("link");link.rel="stylesheet";link.href=new URL("./extra.css?v=20261205-extra2",import.meta.url);link.dataset.anatomyExtra="";document.head.append(link);}
 if(settings&&state.allowed){
  const panel=section(settings);panel.append(el("h2","Дополнительная экспозиция"));const status=el("p");status.setAttribute("role","status");
  if(state.allowed){const label=el("label");const input=el("input");input.type="checkbox";input.checked=state.enabled;label.append(input," Шуточный режим");panel.append(label);input.onchange=async()=>{input.disabled=true;try{const res=await call("settings",{enabled:input.checked});input.checked=res.enabled;status.textContent="Настройка сохранена.";}catch(e){input.checked=!input.checked;status.textContent=e.message;}finally{input.disabled=false;}};}
  panel.append(status);
 }
 if(management){
  const panel=section(management);panel.append(el("h2","Индивидуальные разрешения"),el("p","Выдайте право пользователю. Сам режим включается в его личных настройках."));
  const search=el("input");search.type="search";search.placeholder="Поиск по логину";search.setAttribute("aria-label","Поиск пользователей");
  const count=el("p"),list=el("div"),status=el("p");list.className="extra-users";status.setAttribute("role","status");count.setAttribute("aria-live","polite");panel.append(search,count,list,status);
  try{const data=await call("admin");if(!panel.isConnected)return;const rows=[];
   for(const u of data.users){const label=el("label"),check=el("input");check.type="checkbox";check.checked=!!Number(u.allowed);label.append(check," "+(u.name||u.id));list.append(label);rows.push({label,u});check.onchange=async()=>{check.disabled=true;try{await call("admin",{id:u.id,allowed:check.checked});status.textContent="Право сохранено.";}catch(e){check.checked=!check.checked;status.textContent=e.message;}finally{check.disabled=false;}};}
   const filter=()=>{const q=search.value.trim().normalize("NFKC").toLocaleLowerCase("ru");let visible=0;for(const {label,u} of rows){const match=[u.name,u.id].some(v=>String(v??"").normalize("NFKC").toLocaleLowerCase("ru").includes(q));label.hidden=!match;if(match)visible++;}count.textContent=visible?"Показано: "+visible+" из "+rows.length:"Пользователи не найдены.";};search.addEventListener("input",filter);filter();
  }catch(e){status.textContent=e.message;}
 }
 if(!atlas||!state.allowed||!state.enabled)return;
 const human=atlas.querySelector("#anatomy-page");if(!human)return;
 const chooser=section(atlas);human.before(chooser);chooser.classList.add("extra-picker");const label=el("label","Модель");const picker=el("select");picker.setAttribute("aria-label","Модель анатомии");for(const [id,name] of [["male","Мужская анатомия"],["dishwasher","Анатомия посудомойки"],["female","Женская анатомия"]]){const o=el("option",name);o.value=id;picker.append(o);}label.append(picker);chooser.append(label);human.classList.add("extra-human");
 const panel=section(atlas);panel.hidden=true;panel.append(el("h2","Анатомия посудомойки"),el("p","Отдельная техническая экспозиция. Устройство условной модели, не руководство по ремонту."));
 const launch=button("Открыть 3D-модель",async()=>{launch.disabled=true;try{const s=await call("settings");if(!s.allowed||!s.enabled){picker.value="male";human.hidden=false;human.classList.remove("extra-human");chooser.remove();panel.remove();return;}const {mountModel,details}=await import("./model.js?v=20261205-extra2");if(!panel.isConnected)return;const controller=new AbortController();const observer=new MutationObserver(()=>{if(!panel.isConnected){controller.abort();observer.disconnect();}});observer.observe(document.body,{childList:true,subtree:true});const view=el("div");view.className="extra-view";const actions=el("div");actions.className="extra-controls";const info=el("p");info.setAttribute("aria-live","polite");const select=el("select");select.setAttribute("aria-label","Деталь посудомойки");for(const [k,d] of Object.entries(details)){const o=el("option",d[0]);o.value=k;select.append(o);}panel.append(view,actions,select,info);let model;const choose=id=>{select.value=id;info.textContent=details[id].join(" — ");model.highlight(id);};try{model=mountModel(view,choose,controller.signal);}catch(e){controller.abort();observer.disconnect();view.remove();actions.remove();info.textContent="WebGL недоступен. Выберите деталь в списке.";select.onchange=()=>{info.textContent=details[select.value].join(" — ");};select.onchange();return;}select.onchange=()=>choose(select.value);choose("rack");let opened=true,shown=true;actions.append(button("Дверца",()=>model.door(opened=!opened)),button("Корпус",()=>model.shell(shown=!shown)),button("Спереди",()=>model.angle(0)),button("Сбоку",()=>model.angle(Math.PI/2)),button("Сзади",()=>model.angle(Math.PI)),button("+",()=>model.zoom(.85)),button("−",()=>model.zoom(1.18)));launch.remove();}catch(e){launch.disabled=false;launch.textContent=e.message+" Повторить";}});panel.append(launch);
 let wasMachine=false;
 const change=async()=>{const value=picker.value,machine=value==="dishwasher";if(machine){try{const latest=await call("settings");if(!latest.allowed||!latest.enabled){picker.value="male";chooser.remove();panel.remove();human.classList.remove("extra-human");human.hidden=false;return;}}catch{picker.value="male";return;}if(picker.value!==value||!chooser.isConnected)return;}
 human.hidden=machine;panel.hidden=!machine;if(machine){if(!wasMachine){wasMachine=true;launch.click();}return;}
 const original=human.querySelector('select[name="Модель"]');if(original&&original.value!==value){original.value=value;original.dispatchEvent(new Event("change",{bubbles:true}));}};
 picker.addEventListener("change",change);
 const sync=()=>{if(!human.isConnected){observer.disconnect();return;}if(picker.value!=="dishwasher"){const native=human.querySelector('select[name="Модель"]');if(native&&native.value!==picker.value){native.value=picker.value;native.dispatchEvent(new Event("change",{bubbles:true}));}}};
 const observer=new MutationObserver(sync);observer.observe(human,{childList:true,subtree:true});sync();
}
