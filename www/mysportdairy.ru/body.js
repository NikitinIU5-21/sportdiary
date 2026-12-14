import {mountPhotoCamera} from "./body-photo-camera.js?v=6";
import {mountGuide} from "./body-guide.js?v=6";
import {loadMotivatorSettings} from "./motivator.js?v=5.1.48-breath-tour1";
import {photoForm,photoPayload,photoPair,mountPhotoProgress} from "./body-photos.js?v=20261213-guide6";
import {silhouette,hints,clinicalZones} from "./anatomy.js?v=20261213-guide1";
import {request} from "./account.js?v=20261204-video7";
export const fields={weight:"Вес, кг",neck:"Шея, см",shoulderWidth:"Ширина плеч, см",shoulders:"Обхват плечевого пояса, см",chest:"Грудь, см",waist:"Талия, см",abdomen:"Живот на уровне пупка, см",hips:"Бёдра (ягодицы), см",bicepsL:"Левый бицепс, см",bicepsR:"Правый бицепс, см",forearmL:"Левое предплечье, см",forearmR:"Правое предплечье, см",thighL:"Левое бедро, см",thighR:"Правое бедро, см",calfL:"Левая голень, см",calfR:"Правая голень, см",fat:"Жир, %",muscle:"Мышечная масса, кг"};
const defaults={sex:"",age:null,height:null,activity:null,goal:"maintain",reminder:0,fields:Object.keys(fields)};
const selectedKeys=profile=>Object.keys(fields).filter(k=>Array.isArray(profile.fields)?profile.fields.includes(k):true);
// Omitted inputs are intentionally hidden. Preserve existing saved values only for an edit;
// never copy hidden values into a new control record or treat an empty draft field as selected.
function measurementValues(fd,saved){const values={};for(const k of Object.keys(fields)){if(fd.has(k)){if(fd.get(k)!=="")values[k]=Number(fd.get(k));}else if(saved?.[k]!=null)values[k]=saved[k];}return values;}
function draftValues(fd,previous,saved){const values={};for(const k of Object.keys(fields)){if(fd.has(k))values[k]=String(fd.get(k));else{const v=previous?.[k]!==""&&previous?.[k]!=null?previous[k]:saved?.[k];if(v!=null&&v!=="")values[k]=String(v);}}return values;}
const e=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Moscow"}).format(new Date());
const n=v=>v==null?"—":Number(v).toLocaleString("ru",{maximumFractionDigits:1});
export function calculate(p,v){
 const w=v.weight,h=p.height,a=p.age,m=p.sex==="male";
 const valid=Number.isFinite(w)&&w>0&&Number.isFinite(h)&&h>0;
 const bmi=valid?w/(h/100)**2:null;
 const adult=valid&&a>=18&&a<=120&&["male","female"].includes(p.sex);
 const mif=adult?10*w+6.25*h-5*a+(m?5:-161):null;
 const hb=adult?(m?88.362+13.397*w+4.799*h-5.677*a:447.593+9.247*w+3.098*h-4.330*a):null;
 const floor=m?1500:1200;
 const energy=x=>x!==null&&p.activity&&x*p.activity>=floor?Math.round(x*p.activity):null;
 return {bmi,mif,hb,maintenanceMif:energy(mif),maintenanceHB:energy(hb),waistHip:v.waist&&v.hips?v.waist/v.hips:null,waistHeight:v.waist&&h?v.waist/h:null};
}
function chart(rows,key){
 const data=rows.filter(r=>r.values[key]!=null).slice().reverse();if(!data.length)return '<p class="muted">Нет замеров для графика.</p>';
 const vals=data.map(r=>r.values[key]),lo=Math.min(...vals),hi=Math.max(...vals),range=hi-lo||1;
 const times=data.map(r=>Date.parse(r.day)),start=times[0],end=times.at(-1);
 const pts=data.map((r,i)=>[35+(end===start?145:(times[i]-start)/(end-start)*290),145-(r.values[key]-lo)/range*105]);
 return `<svg viewBox="0 0 360 185" class="body-chart" role="img" aria-label="График ${e(fields[key])}"><path d="M35 25V145H330" stroke="#62626c" fill="none"/><polyline points="${pts.map(p=>p.join(",")).join(" ")}" fill="none" stroke="#ec4055" stroke-width="3"/>${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4" fill="#ec4055"><title>${e(data[i].day)}: ${n(vals[i])}</title></circle>`).join("")}<text x="3" y="40" fill="currentColor" font-size="10">${n(hi)}</text><text x="3" y="145" fill="currentColor" font-size="10">${n(lo)}</text><text x="35" y="170" fill="currentColor" font-size="10">${e(data[0].day)}</text><text x="330" y="170" text-anchor="end" fill="currentColor" font-size="10">${e(data.at(-1).day)}</text></svg>`;
}
const options=(items,value)=>items.map(([k,label])=>`<option value="${e(k)}" ${String(k)===String(value)?"selected":""}>${e(label)}</option>`).join("");
const input=(label,name,value="",attrs="")=>`<label>${label}<input name="${name}" value="${e(value)}" ${attrs}></label>`;
const select=(label,name,items,value)=>`<label>${label}<select name="${name}">${options(items,value)}</select></label>`;
const btn=(label,act,extra="")=>`<button type="button" class="button" data-body="${act}" ${extra}>${label}</button>`;
const bounds=k=>k==="weight"?[15,450]:k==="fat"?[1,90]:k==="muscle"?[1,250]:[5,300];
const save='<button class="button primary" type="submit">Сохранить</button>';
function reminder(p,rows){return p.reminder>0&&(!rows.length||Date.parse(date())-Date.parse(rows[0].day)>=p.reminder*86400000);}
export function mountBody(host,overview=false,readonly=false,avatarContext={}){
 if(!host)return;
 let p={...defaults},rows=[],tab="overview",editing=null,metric="weight",period=0,view="front",from="",to="",highlight="",offlineBody=false,policy={mode:"none"},photos={};
 const active=()=>host.isConnected;
 const snapshot=avatarContext.owner&&!readonly?`lift-body-session:${avatarContext.owner}`:null;
 let drafts={},chosen=null,chain=Promise.resolve(),draftTimer;
 const draftKey=snapshot&&snapshot+":drafts";
 function localRead(){try{return JSON.parse(localStorage.getItem(draftKey))||{};}catch{return {};}}
 function localWrite(){if(!draftKey)return;const copy={};for(const [day,d] of Object.entries(drafts))copy[day]={day,revision:d.revision,data:d.data,pending:d.pending,deleted:d.deleted};localStorage.setItem(draftKey,JSON.stringify(copy));}
 function capture(f){if(!draftKey||!f)return null;const fd=new FormData(f),day=fd.get("day");if(!day)return null;const old=drafts[day]||{day,revision:0};const d={...old,data:{values:draftValues(fd,old.data?.values,editing?.day===day?editing.values:null),comment:String(fd.get("comment")??""),baseRevision:editing?.revision??old.data?.baseRevision??0},pending:true,deleted:false};drafts[day]=d;chosen=day;localWrite();return d;}
 function preview(f,d){if(!f?.isConnected)return;for(const pose of ["front","side","back"]){const input=f.elements["photo-"+pose];if(!input)continue;let img=f.querySelector("[data-photo-preview="+pose+"]");const data=d?.photos?.[pose];const removal=f.querySelector("[data-photo-remove="+pose+"]");if(removal){const saved=(photos[f.elements.day.value]??[]).includes(pose);removal.hidden=!data&&(!saved||data===null);}if(!data){img?.remove();continue;}if(!img){img=document.createElement("img");img.dataset.photoPreview=pose;img.alt=({front:"Фото анфас",side:"Фото в профиль",back:"Фото со спины"})[pose];img.className="body-photo-draft-preview";input.after(img);}img.src="data:image/"+(data.startsWith("/9j/")?"jpeg":"webp")+";base64,"+data;}}
 function status(t){const el=host.querySelector("[data-draft-status]");if(el)el.textContent=t;}
 function flush(d,f,manual=false){if(!d)return chain;chain=chain.catch(()=>{}).then(async()=>{if(!navigator.onLine){status("Черновик на устройстве · без сети");return;}const current=drafts[d.day];if(!current||current!==d)return;try{const selected=f?Object.fromEntries(["front","side","back"].map(k=>[k,f.elements["photo-"+k]?.files?.[0]])):{};let payload={},photoError="";try{payload=f?await photoPayload(f,policy):{};}catch(err){photoError=err.message;}const send=()=>request("body/draft",{day:d.day,revision:d.revision,data:d.data,remove:!!d.deleted,...payload});let r;try{r=await send();}catch(err){if(err.status!==409||!manual||d.deleted)throw err;const remote=(await request("body/draft")).drafts.find(x=>x.day===d.day);if(!confirm("Черновик на сервере отличается. Сохранить текущие замеры и новые фото?"))return;d.revision=remote?.revision??0;d.photos=remote?.photos??null;d.photoEpoch=remote?.photoEpoch;r=await send();}if(drafts[d.day]!==d){const latest=drafts[d.day];if(latest){latest.revision=r.revision;if(payload.photos){latest.photos={...latest.photos,...payload.photos};latest.photoEpoch=payload.photoEpoch;preview(f,latest);}localWrite();}return;}if(d.deleted)delete drafts[d.day];else{d.revision=r.revision;d.pending=false;if(payload.photos){d.photos={...d.photos,...payload.photos};d.photoEpoch=payload.photoEpoch;for(const k of ["front","side","back"]){const el=f?.elements["photo-"+k];if(el&&el.files?.[0]===selected[k])el.value="";const remove=f?.elements["remove-"+k];if(remove&&Object.hasOwn(payload.photos,k))remove.checked=false;}preview(f,d);}}localWrite();status(photoError?photoError+" · замеры синхронизированы, фото не загружено":"Черновик синхронизирован");}catch(err){status(err.status===409?"Черновик на сервере отличается. Нажми «Сохранить» или «Сохранить черновик», чтобы разрешить конфликт.":err.message+" · замеры сохранены локально; проверь фото");}});return chain;}
 async function fetchDrafts(){if(!draftKey)return;await chain;drafts=localRead();if(!navigator.onLine)return;const r=await request("body/draft");for(const d of r.drafts){if(!drafts[d.day]?.pending)drafts[d.day]=d;else if(drafts[d.day].revision===d.revision){drafts[d.day].photos=d.photos;drafts[d.day].photoEpoch=d.photoEpoch;}}for(const day of Object.keys(drafts))if(!drafts[day].pending&&!r.drafts.some(d=>d.day===day))delete drafts[day];localWrite();for(const d of Object.values(drafts))if(d.pending)await flush(d);}
 async function load(){
  let data;
  offlineBody=false;
  try {
   data=await request("body");
   if(snapshot&&active())try{sessionStorage.setItem(snapshot,JSON.stringify({at:Date.now(),data:{profile:data.profile,measurements:data.measurements}}));}catch{}
  } catch(error) {
   if(!snapshot||navigator.onLine||error.status)throw error;
   let saved;
   try{saved=JSON.parse(sessionStorage.getItem(snapshot));}catch{}
   if(!saved||Date.now()-saved.at>=12*3600000)throw error;
   data=saved.data;
   offlineBody=true;
  }
  if(!active())return;
  p={...defaults,...data.profile};p.fields=selectedKeys(p);rows=data.measurements;policy=offlineBody?{mode:"none"}:data.photoPolicy??{mode:"none"};photos=offlineBody?{}:data.photos??{};if(!readonly&&!overview&&!avatarContext.profileOnly)await fetchDrafts();draw();
 }
 function draw(){
  if(!active())return;
  const latest=rows.find(r=>Object.keys(r.values).length),v=latest?.values??{},due=reminder(p,rows);
  if(overview){host.innerHTML=`<h2>Моё тело</h2><p>${latest?"Последние замеры: "+e(latest.day):"Замеры и динамика физической формы"}</p>${due?'<p class="body-reminder">Пора обновить замеры.</p>':""}<a class="button" href="#body">Открыть раздел</a>`;return;}
  const tabs=[["overview","Обзор"],["measure","Замеры"],["progress","Прогресс"],["avatar","Мой аватар"]];
  const sectionKey=tab==="history"?"measure":tab==="profile"?"overview":tab;
  let html=avatarContext.profileOnly?"":`<div class="body-tabs" data-tour-id="body-tabs">${tabs.map(([k,label])=>btn(label,"tab",`data-value="${k}" data-tour-id="body-${k}" aria-pressed="${sectionKey===k}"`)).join("")}</div>`;
  if(offlineBody&&avatarContext.profileOnly)html+='<p class="panel">Для изменения настроек замеров требуется интернет.</p>';else if(offlineBody)html+='<p class="panel">Без сети: доступны сохранённые замеры. Фотографии не кешируются.</p>';
  if(due&&!avatarContext.profileOnly)html+='<p class="panel body-reminder">Напоминание: пора обновить замеры.</p>';
  if(tab==="overview"&&!avatarContext.profileOnly)html+=`<section class="panel stack"><h2>Последние замеры</h2><p>${latest?e(latest.day):"Пока нет замеров."}</p><div class="body-metrics">${Object.entries(v).map(([k,x])=>`<div><small>${e(fields[k])}</small><strong>${n(x)}</strong></div>`).join("")}</div>${readonly?"":btn("Добавить замеры","new")}<p>Динамика — во вкладке «Прогресс», модель — в «Мой аватар».</p></section>`;
  if(tab==="overview"&&!readonly&&!offlineBody)html+=`<form class="panel stack" data-body-form="profile"><h2>Личный профиль и настройки</h2><p class="muted">Пол, возраст, рост и активность нужны только для отдельных расчётов. Все эти поля можно оставить пустыми. Дневник тренировок работает и без них.</p>${select("Пол для формул","sex",[["","Не указан"],["male","Мужской"],["female","Женский"]],p.sex)}${input("Возраст для формул (18+, необязательно)","age",p.age,'type="number" min="18" max="120"')}${input("Рост для формул, см (необязательно)","height",p.height,'type="number" min="80" max="250" step=".1"')}${select("Активность","activity",[["","Не указана"],[1.2,"Низкая"],[1.375,"Лёгкая"],[1.55,"Средняя"],[1.725,"Высокая"],[1.9,"Очень высокая"]],p.activity??"")}${btn("Очистить необязательные параметры","clearProfile")}<small data-profile-privacy-note role="status">При сохранении пустых полей их значения удаляются из текущего профиля. История замеров остаётся.</small>${select("Цель наблюдения","goal",[["maintain","Поддержание"],["gain","Набор мышечной массы"],["lose","Снижение веса"]],p.goal)}${input("Напоминать каждые N дней (0 — отключить)","reminder",p.reminder,'type="number" min="0" max="365" required')}<h3>Показываемые замеры</h3><div class="body-grid">${Object.entries(fields).map(([k,l])=>`<label class="body-check"><input type="checkbox" name="fields" value="${k}" ${p.fields.includes(k)?"checked":""}>${l}</label>`).join("")}</div>${save}</form>`;
  if(tab==="measure"&&!readonly){const d=drafts[chosen];const r=d?{day:d.day,values:d.data.values}:editing;const keys=selectedKeys(p);html+=`<form class="panel stack" data-body-form="measure"><h2>${r?"Редактирование":"Новые замеры"}</h2>${input("Дата","day",r?.day??date(),`type="date" max="${date()}" min="1900-01-01" required ${editing?"readonly":""}`)}${keys.length?'<div class="guide-modes"><button class="button" type="button" data-guide-mode="guided">Пошагово</button><button class="button" type="button" data-guide-mode="quick">Быстро</button></div><details><summary>Подготовка к замерам</summary><p>Подготовь мягкую сантиметровую ленту. Измеряй в одинаковых условиях, до тренировки, не поверх толстой одежды. Необязательные показатели можно пропустить.</p></details>':'<p class="muted" data-no-measurements>Все параметры замеров отключены. Включи нужные показатели в настройках профиля или добавь фото, если оно доступно.</p>'+(offlineBody?'':btn("Настроить замеры","tab",'data-value="overview"'))}<div data-guide-panel></div><div class="body-grid guide-fields">${Object.entries(fields).filter(([k])=>keys.includes(k)).map(([k,l])=>`<div data-measure-key="${k}">${input(l,k,r?.values[k]??"",`type="number" inputmode="decimal" step=".1" min="${bounds(k)[0]}" max="${bounds(k)[1]}"`)}<small data-previous></small><details class="measure-help"><summary>Как измерить?</summary><small>${e(hints[k])}</small></details></div>`).join("")}</div>${keys.length?'<small>Заполняй только нужные показатели. Неизвестные оставляй пустыми.</small>':""}${photoForm(policy,r?.day??date(),photos)}<label>Комментарий<textarea name="comment" maxlength="2000">${e(d?.data.comment??editing?.comment??"")}</textarea></label><p data-draft-status role="status">${d?.pending?"Черновик на устройстве":d?"Черновик сохранён":""}</p>${d?.photos?'<p>Фотографии черновика сохранены на сервере.</p>':""}<div class="actions">${btn("Сохранить черновик","draftSave")}${offlineBody?"":save}</div></form>`;}
  if(tab==="measure"&&!readonly)html+=`<section class="panel stack"><h2>Черновики</h2>${Object.values(drafts).filter(d=>!d.deleted).map(d=>`<article><strong>${e(d.day)}</strong> ${btn("Продолжить","draftOpen",`data-value="${e(d.day)}"`)} ${btn("Удалить черновик","draftDelete",`data-value="${e(d.day)}"`)}</article>`).join("")||"Нет черновиков."}</section>`;
  if(tab==="measure")html+=`<section class="panel stack"><h2>Контрольные записи</h2>${rows.length?rows.map(r=>`<article class="body-history"><strong>${e(r.day)}</strong>${r.comment?`<p>${e(r.comment)}</p>`:""}${photos[r.day]?.length?photoPair(r.day,photos[r.day]):""}<div class="body-metrics">${Object.entries(r.values).map(([k,x])=>`<div><small>${e(fields[k])}</small><strong>${n(x)}</strong></div>`).join("")}</div><div class="actions">${readonly||offlineBody?"":btn("Изменить","edit",`data-value="${r.day}"`)+btn("Удалить","delete",`data-value="${r.day}"`)}</div></article>`).join(""):"<p>Нет записей.</p>"}</section>`;
  if(tab==="progress"){const filtered=rows.filter(r=>!period||Date.parse(date())-Date.parse(r.day)<=period*86400000);const dates=rows.map(r=>[r.day,r.day]);const a=rows.find(r=>r.day===from)??rows.at(-1),b=rows.find(r=>r.day===to)??rows[0];html+=`<section class="panel stack"><h2>Динамика</h2>${select("Показатель","metric",Object.entries(fields),metric)}${select("Период","period",[[30,"Месяц"],[90,"3 месяца"],[180,"Полгода"],[365,"Год"],[0,"Всё время"]],period)}${chart(filtered,metric)}</section><section class="panel stack"><h2>Сравнение дат</h2><div class="body-grid">${select("До","from",dates,a?.day)}${select("После","to",dates,b?.day)}</div>${select("Вид","view",[["front","Спереди"],["side","Сбоку"],["back","Сзади"]],view)}${a&&b?`<div class="body-compare"><div><h3>${e(a.day)}</h3>${silhouette(a.values,p.sex,view)}</div><div><h3>${e(b.day)}</h3>${silhouette(b.values,p.sex,view)}</div></div><div class="body-metrics">${Object.keys(fields).filter(k=>a.values[k]!=null&&b.values[k]!=null).map(k=>`<div><small>${fields[k]}</small><strong>${n(b.values[k]-a.values[k])} (${n((b.values[k]-a.values[k])/a.values[k]*100)}%)</strong></div>`).join("")}</div>`:"<p>Добавь замеры для сравнения.</p>"}</section>`;}
  if(tab==="overview"&&!avatarContext.profileOnly){const c=calculate(p,v);html+=`<section class="panel stack"><h2>Расчётные показатели</h2><p>Оценки для взрослых, не диагноз и не индивидуальное назначение питания. У спортсменов ИМТ не различает мышцы и жир.</p><div class="clinical-grid">${clinicalZones(p,v,c).map(z=>`<article class="clinical-card"><small>${z.label}</small><strong>${n(z.value)}</strong><div class="clinical-scale">${z.labels.map((l,i)=>`<span class="zone-${i}" title="${e(l)}" ${i===z.index?'data-current="true"':""}></span>`).join("")}</div><p class="zone-text-${z.index}">${z.labels[z.index]}</p><small>Границы: ${z.bounds.join(" · ")}</small></article>`).join("")}</div><div class="body-metrics">${[["ИМТ",c.bmi],["Талия / бёдра",c.waistHip],["Талия / рост",c.waistHeight],["Талия, см",v.waist],["Жир, %",v.fat],["Мышечная масса, кг",v.muscle],["Обмен Миффлина — Сан Жеора, ккал",c.mif],["Обмен Харриса — Бенедикта, ккал",c.hb],["Поддержание (Миффлин), ккал/сут",c.maintenanceMif],["Поддержание (Харрис), ккал/сут",c.maintenanceHB]].map(([l,x])=>`<div><small>${l}</small><strong>${n(x)}</strong></div>`).join("")}</div><small>Шкалы: CDC (ИМТ), NICE (талия/рост при ИМТ ниже 35). Остальные показатели без универсальных нормативов отображаются нейтрально. Базовый обмен не является нормой питания. Для расчёта заполни профиль и вес; формулы дают приблизительную оценку.</small></section>`;}
  if(tab==="progress"&&policy.mode!=="none")html+='<section class="panel stack"><h2>Фотопрогресс</h2><div data-photo-progress></div></section>';
  if(tab==="overview"&&!readonly&&!offlineBody&&policy.mode!=="none")html+='<section class="panel"><label><input type="checkbox" data-photo-consent '+(policy.shareCoach?"checked":"")+'> Разрешить назначенным тренерам с доступом к замерам просмотр фотографий</label></section>';
  if(tab==="avatar")html+=(readonly||offlineBody?"":'<div data-wardrobe-host></div>')+'<div data-avatar-host></div>';
  host.innerHTML=html+'<p class="error" role="alert" data-body-error></p>';
  if(tab==="measure"&&!readonly)mountGuide(host.querySelector('[data-body-form="measure"]'),rows,p.sex,editing?"quick":"guided",loadMotivatorSettings(avatarContext.owner).hero);
  if(tab==="measure"&&!readonly)mountPhotoCamera(host.querySelector('[data-body-form="measure"]'));
  if(tab==="measure"&&chosen)preview(host.querySelector('[data-body-form="measure"]'),drafts[chosen]);
  mountPhotoProgress(host.querySelector("[data-photo-progress]"),photos);
  if(tab==="avatar"){
   const avatarHost=host.querySelector("[data-avatar-host]");
   const wardrobeHost=host.querySelector("[data-wardrobe-host]");
   // Mount only one WebGL renderer at a time; the legacy mode retains
   // muscle load and date comparison. Trainer and offline views stay read-only.
   let legacyGeneration=0;
   function showLegacy(show){
    const token=++legacyGeneration;
    avatarHost.replaceChildren();
    avatarHost.hidden=!show;
    if(!show)return;
    const slot=document.createElement("div");avatarHost.append(slot);
    import("./avatar/panel.js?v=20261205-body2").then(({mountAvatar})=>{
     if(!slot.isConnected||token!==legacyGeneration)return;
     const saveAvatar=async avatar=>{
      const result=await request("body/avatar",{avatar});
      p.avatar=result.avatar;
      if(snapshot&&active())try{sessionStorage.setItem(snapshot,JSON.stringify({at:Date.now(),data:{profile:p,measurements:rows}}));}catch{}
     };
     mountAvatar(slot,{profile:p,rows:rows.filter(r=>Object.keys(r.values).length),fields,readonly,offline:offlineBody,save:saveAvatar,today:date(),
      workouts:avatarContext.workouts??[],getGroup:avatarContext.getGroup??(()=>null),catalog:avatarContext.catalog??[],openExercise:avatarContext.openExercise});
    }).catch(()=>{if(slot.isConnected)slot.textContent="Не удалось загрузить резервный 3D-режим."});
   }
   if(wardrobeHost){
    avatarHost.hidden=true;
    wardrobeHost.textContent="Загрузка аватара 2.0…";
    import("./avatar/wardrobe-bridge.js?v=4").then(({mountWardrobe})=>{
     if(!wardrobeHost.isConnected)return;
     // Last known value for each measurement, including partial dated entries.
     const latest={};
     for(const row of rows)for(const k of Object.keys(fields))if(latest[k]===undefined&&Number.isFinite(row.values[k])&&row.values[k]>0)latest[k]=row.values[k];
     mountWardrobe(wardrobeHost,{profile:p,latest,fields,avatarHost,showLegacy,autoOpen:true,autoFit:true,
      save:async payload=>{const result=await request("body/wardrobe",payload);p.wardrobe=result.wardrobe;
       if(snapshot&&active())try{sessionStorage.setItem(snapshot,JSON.stringify({at:Date.now(),data:{profile:p,measurements:rows}}));}catch{}
       return result.wardrobe;
      }});
    }).catch(()=>{if(wardrobeHost.isConnected){wardrobeHost.textContent="Не удалось загрузить аватар 2.0. Доступен резервный режим.";showLegacy(true);}});
   }else showLegacy(true);
  }
 }
 function error(err){if(active()){const out=host.querySelector("[data-body-error]");if(out)out.textContent=err.message;else host.textContent=readonly&&err.status===403?"Замеры закрыты. Подопечному нужно открыть Настройки → Мои тренеры и разрешить просмотр замеров для вашего аккаунта.":err.message;}}
 function highlightZone(key){if(!hints[key])return;highlight=key;const val=rows[0]?.values?.[key],old=rows[1]?.values?.[key];host.querySelectorAll("[data-anatomy]").forEach(g=>{g.classList.toggle("anatomy-active",g.dataset.anatomy===key);g.setAttribute("aria-label",fields[g.dataset.anatomy]||g.dataset.anatomy);});const out=host.querySelector("[data-anatomy-hint]");if(out)out.textContent=fields[key]+": "+hints[key]+(val!=null?" Последний замер: "+n(val)+(old!=null?" · изменение: "+n(val-old):""):"");}
 host.addEventListener("focusin",ev=>{if(ev.target.matches("input")&&hints[ev.target.name])highlightZone(ev.target.name);});
 host.addEventListener("keydown",ev=>{const g=ev.target.closest("[data-anatomy]");if(g&&["Enter"," "].includes(ev.key)){ev.preventDefault();highlightZone(g.dataset.anatomy);}});
 host.addEventListener("click",async ev=>{const g=ev.target.closest("[data-anatomy]");if(g){highlightZone(g.dataset.anatomy);return;}const b=ev.target.closest("[data-body]");if(!b)return;const act=b.dataset.body;if(readonly&&act!=="tab"||offlineBody&&["edit","delete"].includes(act))return;try{if(act==="clearProfile"){if(offlineBody)return;const f=b.closest('[data-body-form="profile"]');if(!f)return;for(const key of ["sex","age","height","activity"])f.elements[key].value="";f.querySelector("[data-profile-privacy-note]").textContent="Поля очищены. Нажми «Сохранить», чтобы удалить эти значения из профиля.";return;}if(act==="draftSave"){await flush(capture(host.querySelector('[data-body-form="measure"]')),host.querySelector('[data-body-form="measure"]'),true);return;}if(act==="draftOpen"){chosen=b.dataset.value;editing=rows.find(r=>r.day===chosen&&r.revision===drafts[chosen].data.baseRevision)||null;tab="measure";draw();return;}if(act==="draftDelete"){if(!confirm("Удалить черновик?"))return;const d=drafts[b.dataset.value];d.deleted=true;d.pending=true;localWrite();await flush(d);chosen=null;draw();return;}if(act==="tab"){tab=b.dataset.value;if(tab==="measure"){editing=null;chosen=null;}}if(act==="new"){chosen=null;editing=null;tab="measure";}if(act==="edit"){chosen=null;editing=rows.find(r=>r.day===b.dataset.value);tab="measure";}if(act==="delete"){const r=rows.find(r=>r.day===b.dataset.value);if(!r||!confirm("Удалить контрольную запись вместе с её фотографиями?"))return;await request("body/measurement",{day:r.day,revision:r.revision,remove:true});await load();return;}draw();}catch(err){error(err);}});
 host.addEventListener("input",ev=>{const f=ev.target.closest('[data-body-form="measure"]');if(!f||readonly||ev.target.type==="file")return;try{const d=capture(f);clearTimeout(draftTimer);draftTimer=setTimeout(()=>flush(d),700);}catch(err){status(err.message);}});
 host.addEventListener("change",async ev=>{if(ev.target.matches('[name^="photo-"],[name^="remove-"]')){const f=ev.target.closest("form");if(!f)return;clearTimeout(draftTimer);try{status("Обработка фотографии…");await flush(capture(f),f);}catch(err){status(err.message);}return;}if(ev.target.matches("[data-photo-consent]")){try{await request("body/photo-consent",{shareCoach:ev.target.checked});policy.shareCoach=ev.target.checked;}catch(err){ev.target.checked=!ev.target.checked;error(err);}return;}const v=ev.target.value;switch(ev.target.name){case "metric":metric=v;break;case "period":period=Number(v);break;case "from":from=v;break;case "to":to=v;break;case "view":view=v;break;default:return;}draw();});
 host.addEventListener("submit",async ev=>{const f=ev.target;if(!f.dataset.bodyForm)return;if(readonly||offlineBody){ev.preventDefault();return;}ev.preventDefault();const button=f.querySelector('[type=submit]');button.disabled=true;f.inert=true;try{const d=new FormData(f),number=k=>d.get(k)===""||d.get(k)==null?null:Number(d.get(k));
 if(f.dataset.bodyForm==="profile"){await request("body/profile",{sex:d.get("sex"),age:number("age"),height:number("height"),activity:number("activity"),goal:d.get("goal"),reminder:number("reminder"),fields:d.getAll("fields")});}
 else{const day=d.get("day"),values=measurementValues(d,editing?.day===day?editing.values:null);clearTimeout(draftTimer);await chain;const draft=drafts[day];const remote=(await request("body/draft")).drafts.find(x=>x.day===day);
 if((remote?.revision??0)!==(draft?.revision??0)&&!confirm("Черновик на сервере отличается. Сохранить текущие замеры, сохранив фотографии серверного черновика, если не выбраны новые?"))return;let current={};try{current=await photoPayload(f,policy);}catch(err){if(!confirm(err.message+" Сохранить замеры без новой фотографии?"))return;}const stored=remote?.photos&&remote.photoEpoch===policy.epoch&&policy.mode==="full"?{photos:remote.photos,photoEpoch:policy.epoch}:{};await request("body/measurement",{day:d.get("day"),revision:draft?.data.baseRevision??editing?.revision??0,values,comment:String(d.get("comment")??""),draftRevision:remote?.revision??0,...stored,...current,...(stored.photos&&current.photos?{photos:{...stored.photos,...current.photos}}:{})});delete drafts[d.get("day")];localWrite();chosen=null;tab="measure";editing=null;}
 await load();
 }catch(err){error(err);}finally{button.disabled=false;f.inert=false;}});
 const network=()=>{if(!active()){window.removeEventListener("offline",network);window.removeEventListener("online",network);return;}if(!navigator.onLine){clearTimeout(draftTimer);offlineBody=true;policy={mode:"none"};photos={};draw();}else load().catch(error);};window.addEventListener("offline",network);window.addEventListener("online",network);
 load().catch(error);
}
