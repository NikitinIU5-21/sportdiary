import {mountMuscleExercises} from "../muscle-classification.js?v=20261204-muscles1";
import {anatomyGroups} from "./atlas/catalog.js";
import {qualities,qualityLevel} from "./atlas/view.js";
import { avatarSettings, colors, dimensions, labels, modes, options, proportions, regions, trainingLoad } from "./settings.js";

export function mountAvatar(host, { anatomyOnly=false, profile, rows, fields, readonly, offline, save, workouts, getGroup, today, catalog=[], openExercise }) {
  const values = rows[0]?.values ?? {};
  const initial = avatarSettings(profile.avatar,profile.sex);
  let settings = { ...initial };
  const visibleModes=anatomyOnly?{anatomy:"Анатомия"}:Object.fromEntries(Object.entries(modes).filter(([k])=>k!=="anatomy"));
  let mode = anatomyOnly?"anatomy":"avatar", selection = "", deep = false, period = 30, comparing = false, drawing = 0;
  let views = [], structures = [];
  let quality = qualityLevel(), anatomyFocus=false, closeUp=false;
  const detailed = () => mode === "anatomy" || mode === "load";
  const day = [rows.at(-1)?.day, rows[0]?.day];
  const statusText = () => offline ? "Без сети · настройки доступны для просмотра"
    : readonly ? "Просмотр аватара подопечного" : "";
  const select = (name, choices, value) => `<label class="field"><span>${labels[name] ?? name}</span>
    <select name="${name}">${Object.entries(choices).map(([k,v])=>`<option value="${k}" ${k===value?"selected":""}>${v}</option>`).join("")}</select></label>`;
  const button = (action, text) => `<button type="button" class="button secondary" data-avatar="${action}">${text}</button>`;
  host.innerHTML = `<section class="panel avatar-panel">
    <div><h2>${anatomyOnly?"Анатомический атлас":"Мой аватар"}</h2><p>${anatomyOnly?"Справочник мышц и упражнений":"Визуализация пропорций по замерам"}</p></div>
    <div class="avatar-actions" aria-label="Режим отображения">${Object.entries(visibleModes).map(([k,v])=>button(k,v)).join("")}</div>
    <div class="avatar-actions">${button("front","Спереди")}${button("side","Сбоку")}${button("back","Сзади")}
      ${button("closer","Приблизить")}${button("farther","Отдалить")}
      ${rows.length>1 ? button("compare","Было — стало") : ""}${button("fullscreen","Развернуть")}</div>
    <p class="avatar-status" role="status">${statusText()}</p>
    <div class="avatar-meta"></div>
    <div class="avatar-viewports"><div class="avatar-view"></div><div class="avatar-view" hidden></div></div>
    <div class="avatar-legend" aria-live="polite"></div>
    <p class="avatar-credits" hidden>Атлас Fit Mit With / Z-Anatomy / BodyParts3D · <a href="./avatar/atlas/ATTRIBUTION.txt" target="_blank" rel="noopener">CC BY-SA 4.0, источники</a></p>
    ${readonly || offline || anatomyOnly ? "" : `<form class="avatar-form">
      <div class="avatar-controls">${Object.entries(options).map(([k,choices])=>select(k,choices,settings[k])).join("")}
      ${colors.map(k=>`<label class="field"><span>${labels[k]}</span><input type="color" name="${k}" value="${settings[k]}"></label>`).join("")}</div>
      <div class="avatar-controls avatar-manual" ${settings.fit==="manual"?"":"hidden"}>${dimensions.map(k=>`<label class="field"><span>${labels[k]}</span><input type="range" min="-1" max="1" step=".025" name="${k}" value="${settings[k]}"></label>`).join("")}</div>
      <button class="button primary" type="submit">Сохранить аватар</button>
    </form>`}
  </section>`;
  const status = host.querySelector(".avatar-status");
  const legend = host.querySelector(".avatar-legend");
  const meta = host.querySelector(".avatar-meta");
  const slots = [...host.querySelectorAll(".avatar-view")];
  const locations = { chest:"chest", waist:"waist", hips:"hips", shoulders:"shoulders", arms:"bicepsL", legs:"thighL" };
  let disposed = false;

  function statistics(set) {
    return Object.entries(locations).filter(([,key])=>Number.isFinite(set[key]))
      .map(([,key])=>`<li>${fields[key]} · ${set[key].toLocaleString("ru")}</li>`).join("");
  }

  function details(load) {
    if(detailed()){
      const muscle=structures.find(entry=>entry.id===selection);
      legend.innerHTML=(muscle?'<div><strong>'+muscle.name+' · '+muscle.side+' сторона</strong><p><i>'+
        muscle.latin+'</i></p>'+(muscle.action?'<p>'+muscle.action+'</p>':'')+
        (mode==="load"&&muscle.loadGroup?'<p>'+regions[muscle.loadGroup]+' · '+load[muscle.loadGroup]+' подх. за период</p>':'')+
        '</div>':'<p>Выбери мышцу на модели или в списке.</p>')+
        (mode==="load"?'<div><p>Рабочие подходы за '+period+' дней. Цвет показывает нагрузку группы из каталога.</p><ul>'+
         Object.entries(load).map(([k,n])=>'<li>'+regions[k]+' · '+n+'</li>').join("")+'</ul></div>':"")+
        (settings.model==="female"?'<small>Женская модель — художественная адаптация исходного атласа. Пропорции не верифицированы.</small>':"");
      if(muscle)mountMuscleExercises(legend,muscle,catalog,openExercise);
    } else if (mode === "measures" || comparing) {
      const current = comparing ? day.map(date=>rows.find(r=>r.day===date)?.values ?? {}) : [values];
      legend.innerHTML = current.map((v,i)=>`<div>${comparing?`<strong>${day[i]}</strong>`:""}<ul>${statistics(v)||"<li>Нет замеров для отображаемых зон</li>"}</ul></div>`).join("");
    } else legend.replaceChildren();
  }

  async function draw() {
    const version = ++drawing;
    const load = trainingLoad(workouts,getGroup,today,period);
    details(load);
    host.querySelector(".avatar-credits").hidden=!detailed();
    for (const [k] of Object.entries(visibleModes)) host.querySelector(`[data-avatar="${k}"]`).setAttribute("aria-pressed",k===mode);
    const compare=host.querySelector('[data-avatar="compare"]');
    if(compare){compare.hidden=detailed();compare.setAttribute("aria-pressed",comparing);}
    const compareBody=comparing&&!detailed();
    slots[1].hidden = !compareBody;
    if (!compareBody && views[1]) { views[1].dispose(); views.pop(); }
    if (!views[0] || detailed()&&!structures.length)status.textContent = "Загружается 3D-модель…";
    try {
      const { viewer } = await import("./scene.js?v=20261204-atlas2");
      if (disposed || version !== drawing) return;
      const count = compareBody ? 2 : 1;
      for (let i=0; i<count; i++) {
        views[i] ??= viewer(slots[i], region => {
          if (detailed() && region) { selection = region; if(closeUp)views.forEach(view=>view.focus(region));drawMeta();void draw(); }
        });
      }
      const [catalog] = await Promise.all(views.map((view,i)=>{
        const set = compareBody ? rows.find(r=>r.day===day[i])?.values : values;
        return view.update(settings,proportions(settings,set,profile.height,compareBody),mode,load,selection,deep,quality,anatomyFocus);
      }));
      if(version!==drawing||disposed)return;
      if(catalog&&structures!==catalog){
        structures=catalog;
        drawMeta();
      }
      details(load);
      status.textContent=statusText();
    } catch (error) {
      if (!disposed && version === drawing) {
        console.warn("3D avatar",error);
        status.textContent = "3D-модель недоступна. Замеры и обычная схема открываются во вкладке «Обзор».";
      }
    }
  }

  function drawMeta() {
    const dates = Object.fromEntries(rows.map(row=>[row.day,row.day]));
    meta.innerHTML = (anatomyOnly?select("Модель",{male:"Мужчина",female:"Женщина"},settings.model)+'<label>Поиск мышцы<input name="muscleSearch" type="search" placeholder="Русское или латинское название"></label>':"")+select("Графика",qualities,quality);
    if(comparing&&!detailed())meta.insertAdjacentHTML("beforeend",select("Ранняя дата",dates,day[0])+select("Поздняя дата",dates,day[1]));
    if(detailed()){
      const sorted=structures.filter(m=>m.deep===deep).sort((a,b)=>a.name.localeCompare(b.name,"ru")||a.side.localeCompare(b.side,"ru"));
      let choices='<option value="">Выбери мышцу</option>';
      for(const [key,title] of Object.entries(anatomyGroups)){
        const list=sorted.filter(m=>m.region===key);
        if(!list.length)continue;
        choices+='<optgroup label="'+title+'">'+list.map(m=>'<option value="'+m.id+'" '+
          (m.id===selection?'selected':'')+'>'+m.name+' · '+m.side+'</option>').join("")+'</optgroup>';
      }
      meta.insertAdjacentHTML("beforeend",select("Слой",{surface:"Поверхностные мышцы",deep:"Глубокие мышцы"},deep?"deep":"surface")+
        '<label class="field"><span>Мышца</span><select name="Мышца">'+choices+'</select></label>');
      if(selection)meta.insertAdjacentHTML("beforeend",'<div class="avatar-actions">'+
        '<label class="avatar-focus"><input type="checkbox" name="Изолировать" '+(anatomyFocus?'checked':'')+'> Изолировать</label>'+
        button("focus",closeUp?"Всё тело":"Рассмотреть мышцу")+'</div>');
    }

    if (mode === "load") meta.insertAdjacentHTML("beforeend",select("Период", {7:"7 дней",30:"30 дней",90:"90 дней"},String(period)));
  }

  host.addEventListener("click", event => {
    const action = event.target.closest("[data-avatar]")?.dataset.avatar;
    if (!action) return;
    if (Object.hasOwn(visibleModes,action)) {
      if(closeUp)views.forEach(view=>view.reset());
      mode=action; selection=""; anatomyFocus=closeUp=false;
    }
    else if(action==="focus"){
      closeUp=!closeUp;
      views.forEach(view=>closeUp?view.focus(selection):view.reset());
    }
    else if(action==="fullscreen"){
      const panel=host.querySelector(".avatar-panel");
      if(document.fullscreenElement){void document.exitFullscreen();return;}
      if(panel.requestFullscreen)void panel.requestFullscreen().catch(()=>panel.classList.toggle("avatar-expanded"));
      else panel.classList.toggle("avatar-expanded");
      return;
    }
    else if (action === "compare") comparing = !comparing;
    else if (action === "closer" || action === "farther") {
      views.forEach(view=>view.zoom(action==="closer"?.86:1.16));
      return;
    } else {
      const angles = {front:0,side:90,back:180};
      if (Object.hasOwn(angles,action)) views.forEach(view=>view.angle(angles[action]));
      return;
    }
    drawMeta();
    void draw();
  });

  host.addEventListener("input",event=>{if(event.target.name!=="muscleSearch")return;const q=event.target.value.toLowerCase();for(const el of meta.querySelectorAll('[name="Мышца"] option')){const m=structures.find(x=>x.id===el.value);el.hidden=!!m&&!((m.name+" "+m.latin).toLowerCase().includes(q));}});
  host.addEventListener("change", event => {
    const {name,value} = event.target;
    if(name==="Модель"){settings={...settings,model:value};selection="";structures=[];}
    else if(name==="Графика"){quality=value;}
    else if(name==="Изолировать"){anatomyFocus=event.target.checked;}
    else if(name==="Слой"){if(closeUp)views.forEach(view=>view.reset());deep=value==="deep";selection="";anatomyFocus=closeUp=false;drawMeta();meta.querySelector('[name="Слой"]').focus();}
    else if(name==="Мышца"){
      selection=value;anatomyFocus=false;
      drawMeta();meta.querySelector('[name="Мышца"]').focus();
      if(!value&&closeUp){closeUp=false;views.forEach(view=>view.reset());}
      else views.forEach(view=>{view.aim(value);if(closeUp)view.focus(value);});
    }
    else if (name === "Ранняя дата") day[0] = value;
    else if (name === "Поздняя дата") day[1] = value;
    else if (name === "Период") period = Number(value);
    else if (Object.hasOwn(options,name) || colors.includes(name) || dimensions.includes(name)) {
      if(name==="model"&&closeUp){closeUp=false;views.forEach(view=>view.reset());}
      settings = avatarSettings({ ...settings, [name]:dimensions.includes(name)?Number(value):value },profile.sex);
      host.querySelector(".avatar-manual").hidden = settings.fit !== "manual";
    } else return;
    void draw();
  });

  host.querySelector("form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = event.currentTarget.querySelector("button[type=submit]");
    submit.disabled = true;
    try {
      await save({ ...settings });
      status.textContent = "Настройки сохранены.";
    } catch (error) {
      status.textContent = error.message || "Не удалось сохранить аватар.";
    } finally { submit.disabled = false; }
  });
  const observer = new MutationObserver(() => {
    if (!host.isConnected) {
      disposed = true;
      observer.disconnect();
      views.forEach(view=>view.dispose());
    }
  });
  observer.observe(document.querySelector("#app") ?? document.body,{childList:true,subtree:true});
  drawMeta();
  void draw();
}
