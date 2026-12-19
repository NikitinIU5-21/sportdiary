import {request} from "./account.js?v=20261204-video7";
import {labelSvg,downloadLabel,printLabels,sizes,customLabelSize} from "./gym-qr-labels.js?v=5-label-sizes";
import {qrUrl} from "./gym-qr.js?v=3";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export async function mountQrCenter(host,gymId,{onEquipment=()=>{}}={}){
 if(!host)return;let data,selected=new Set(),size="50x70",customWidth=50,customHeight=70,style="brand",filter="",status="all",busy=false,period="30",report=null;
 const endpoint="gym/qr/admin";const isValid=()=>host.isConnected;
 const error=message=>{const el=host.querySelector("[data-qr-center-error]");if(el)el.textContent=message;};
 const selectedItems=()=>data.items.filter(i=>selected.has(i.instanceId)&&(i.eligible||i.token));
 const activeSize=()=>size==="custom"?customLabelSize(customWidth,customHeight):sizes[size];
 const visible=()=>data.items.filter(i=>(status==="all"||status==="issued"&&i.eligible&&i.token||status==="missing"&&i.eligible&&!i.token||status==="blocked"&&!i.eligible)&&[i.name,i.code,i.zone].join(" ").toLocaleLowerCase("ru").includes(filter.toLocaleLowerCase("ru").trim()));
 function render(){
  if(!isValid())return;
  const items=visible(),chosen=selectedItems(),printable=chosen.filter(i=>i.token),ready=data.items.filter(i=>i.eligible&&i.token).length,missing=data.items.filter(i=>i.eligible&&!i.token).length;
  const sample=printable[0]??data.items.find(i=>i.eligible&&i.token),cfg=activeSize(),labelSample=sample?{...sample,gymName:data.gymName}:null;
  host.innerHTML='<section class="panel stack"><h2>QR-паспорта</h2><p class="muted">'+esc(data.gymName)+'</p><p><strong>'+data.items.length+'</strong> экземпляров · <strong>'+ready+'</strong> готово · <strong>'+missing+'</strong> можно выпустить · '+data.items.filter(i=>!i.eligible).length+' недоступно · '+data.items.filter(i=>i.token&&!i.confirmed).length+' QR временно заблокировано подтверждением</p>'+
   '<section class="record stack"><h3>Аналитика QR</h3><label>Период<select data-qr-filter="period">'+["7","30","90"].map(v=>'<option value="'+v+'" '+(v===period?"selected":"")+'>'+v+' дней</option>').join("")+'</select></label>'+(report?'<p>Открытия: <strong>'+report.totals.opens+'</strong> · Переходы к регистрации: <strong>'+report.totals.clicks+'</strong> · Регистрации: <strong>'+report.totals.registrations+'</strong> · Первые тренировки: пока не учитываются</p><p class="muted">Только события с согласием. Регистрации учитываются при доступной регистрации. Учёт первой тренировки требует отдельного согласия и проверки политики. Открытия не равны уникальным людям или физическим сканированиям.</p>'+report.items.slice(0,10).map(i=>'<small>'+esc(i.name)+' · '+esc(i.code)+' — '+i.opens+' открытий</small>').join(""):'<p class="muted">Аналитика недоступна.</p>')+'</section>'+
   '<label>Поиск<input data-qr-filter="search" type="search" value="'+esc(filter)+'" placeholder="Название, номер, зона"></label><label>Статус<select data-qr-filter="status">'+[["all","Все"],["issued","Готовые"],["missing","Без QR"],["blocked","Нет разрешения / архив"]].map(([v,t])=>'<option value="'+v+'" '+(status===v?'selected':'')+'>'+t+'</option>').join("")+'</select></label>'+
   '<div class="actions"><button type="button" class="button" data-qr-center="select-visible">Выбрать доступные</button><button type="button" class="button" data-qr-center="clear">Снять выбор</button></div><div class="stack" data-qr-rows></div>'+
   '<p role="status">Выбрано: '+chosen.length+' · готовых к печати: '+printable.length+'</p><button class="button primary" type="button" data-qr-center="issue" '+(!chosen.some(i=>i.eligible&&!i.token)||chosen.length>100?'disabled':'')+'>Выпустить QR для выбранных</button>'+
   (chosen.length>100?'<small class="error">За один выпуск — до 100 экземпляров.</small>':'')+
   '<h3>Наклейки</h3><div class="filters"><label>Размер<select data-qr-filter="size">'+[...Object.keys(sizes),"custom"].map(v=>'<option value="'+v+'" '+(v===size?'selected':'')+'>'+(v==="custom"?"Произвольный размер":v.replace("x"," × ")+" мм")+'</option>').join("")+'</select></label>'+(size==="custom"?'<div class="filters"><label>Ширина, мм<input type="number" min="30" max="150" step="1" data-qr-filter="custom-width" value="'+customWidth+'"></label><label>Высота, мм<input type="number" min="45" max="200" step="1" data-qr-filter="custom-height" value="'+customHeight+'"></label></div>':'')+'<label>Стиль<select data-qr-filter="style"><option value="brand" '+(style==="brand"?'selected':'')+'>Фирменный</option><option value="mono" '+(style==="mono"?'selected':'')+'>Чёрно-белый</option></select></label></div>'+
   (sample?'<div class="qr-label-preview">'+labelSvg(labelSample,cfg,style)+'</div>':'<p class="muted">Предпросмотр появится после выпуска действующего QR.</p>')+
   '<p class="muted">'+(printable.length===1?'Одна наклейка печатается в выбранном физическом размере.':'A4 · '+cfg.columns*cfg.rows+' наклеек на листе.')+' В диалоге печати выбери масштаб 100% и отключи колонтитулы. Для PDF выбери «Сохранить как PDF».</p><div class="actions"><button type="button" class="button primary" data-qr-center="print" '+(!printable.length?'disabled':'')+'>Печать / PDF</button><button type="button" class="button" data-qr-center="svg" '+(printable.length!==1?'disabled':'')+'>SVG</button><button type="button" class="button" data-qr-center="png" '+(printable.length!==1?'disabled':'')+'>PNG</button></div><small>Для отдельного PNG или SVG выбери один готовый QR.</small><p class="error" role="alert" data-qr-center-error></p></section>';
  host.querySelector("[data-qr-rows]").innerHTML=items.map(i=>'<article class="record stack"><div class="gym-qr-row"><img class="gym-qr-equipment-photo" loading="lazy" decoding="async" src="./api/gym/photo?id='+encodeURIComponent(i.equipmentId)+'&position=0" alt="'+esc(i.name)+'" onerror="this.hidden=true"><label class="gym-check"><input type="checkbox" data-qr-select="'+esc(i.instanceId)+'" '+(selected.has(i.instanceId)&&(i.eligible||i.token)?'checked':'')+' '+(!i.eligible&&!i.token?'disabled':'')+'><span><strong>'+esc(i.name)+'</strong><br><small>'+esc(i.code)+' · '+esc(i.zone)+'</small></span></label></div><small>'+(i.confirmed?(i.token?'Подтверждён · QR выпущен':i.eligible?'Подтверждён · готов к выпуску':'Подтверждён · проверь разрешения'):(i.token?'Подтверждение снято · QR сохранён, публичная карточка временно недоступна':'Ожидает подтверждения · выпуск QR недоступен'))+'</small>'+(i.token?'<details data-qr-menu><summary class="button">Действия с QR</summary><div class="stack"><button type="button" class="button" data-qr-row="equipment" data-id="'+esc(i.instanceId)+'">Открыть карточку тренажёра</button><a href="'+esc(qrUrl(i.token))+'" target="_blank" rel="noopener noreferrer" data-qr-preview>Предпросмотр публичной карточки</a><button type="button" class="button" data-qr-row="download" data-id="'+esc(i.instanceId)+'">Скачать QR (PNG)</button><button type="button" class="button" data-qr-row="copy" data-id="'+esc(i.instanceId)+'">Копировать ссылку</button></div></details>':i.eligible?'<small>QR ещё не выпущен</small>':'')+'</article>').join("")||'<p class="muted">Нет экземпляров.</p>';
 }
 async function loadReport(){try{report=await request("gym/qr/analytics/admin?gym="+encodeURIComponent(gymId)+"&days="+period);}catch{report=null;}}
 async function load(){data=await request(endpoint+"?gym="+encodeURIComponent(gymId));await loadReport();selected=new Set([...selected].filter(id=>data.items.some(i=>i.instanceId===id&&(i.eligible||i.token))));render();}
 host.innerHTML='<p role="status">Загрузка QR-паспортов…</p><p class="error" role="alert" data-qr-center-error></p>';
 host.addEventListener("input",e=>{if(!data||busy)return;const key=e.target.dataset.qrFilter;if(key==="search"){filter=e.target.value;const cursor=e.target.selectionStart;render();const field=host.querySelector('[data-qr-filter="search"]');field?.focus();field?.setSelectionRange(cursor,cursor);return;}if(key==="custom-width"||key==="custom-height"){const raw=Number(e.target.value);if(!Number.isInteger(raw))return;const w=key==="custom-width"?raw:customWidth,h=key==="custom-height"?raw:customHeight;try{customLabelSize(w,h);customWidth=w;customHeight=h;size="custom";const sample=data.items.find(i=>i.eligible&&i.token);const preview=host.querySelector(".qr-label-preview");if(sample&&preview)preview.innerHTML=labelSvg({...sample,gymName:data.gymName},customLabelSize(w,h),style);const alert=host.querySelector("[data-qr-center-error]");if(alert)alert.textContent="";}catch(err){error(err.message);}}});
 host.addEventListener("change",async e=>{if(!data||busy)return;const id=e.target.dataset.qrSelect,key=e.target.dataset.qrFilter;if(id){if(e.target.checked)selected.add(id);else selected.delete(id);}else if(key==="period"){period=e.target.value;await loadReport();}else if(key==="status")status=e.target.value;else if(key==="size")size=e.target.value;else if(key==="custom-width"||key==="custom-height")return;else if(key==="style")style=e.target.value;else return;render();});
 const outside=e=>{if(!host.isConnected){document.removeEventListener("click",outside);return;}if(!e.target.closest("[data-qr-menu]")||!host.contains(e.target))host.querySelectorAll("[data-qr-menu][open]").forEach(m=>m.open=false);};
 document.addEventListener("click",outside);
 host.addEventListener("click",async e=>{
  const menu=e.target.closest("[data-qr-menu]");host.querySelectorAll("[data-qr-menu][open]").forEach(m=>{if(m!==menu)m.open=false;});
  if(e.target.closest("[data-qr-preview]")){if(menu)menu.open=false;return;}
  const row=e.target.closest("[data-qr-row]");
  if(row&&data&&!busy){if(menu)menu.open=false;const item=data.items.find(i=>i.instanceId===row.dataset.id&&i.token);if(!item)return;
   if(row.dataset.qrRow==="equipment"){onEquipment(item.equipmentId);return;}
   if(row.dataset.qrRow==="copy"){try{await navigator.clipboard.writeText(qrUrl(item.token));}catch{error("Не удалось скопировать ссылку.");}return;}
   busy=true;try{await load();const fresh=data.items.find(i=>i.instanceId===item.instanceId&&i.token===item.token);if(!fresh){error("Паспорт изменился.");return;}downloadLabel({...fresh,gymName:data.gymName},activeSize(),style,"png");}catch(err){error(err.message);}finally{busy=false;}return;
  }
  const action=e.target.closest("[data-qr-center]")?.dataset.qrCenter;if(!action||!data||busy)return;
  if(action==="select-visible"){visible().filter(i=>i.eligible||i.token).forEach(i=>selected.add(i.instanceId));render();return;}
  if(action==="clear"){selected.clear();render();return;}
  if(action==="issue"){
   const ids=selectedItems().filter(i=>i.eligible&&!i.token).map(i=>i.instanceId);if(!ids.length||ids.length>100||!confirm("Выпустить недостающие QR для выбранных экземпляров? Уже выданные ссылки сохранятся."))return;
   busy=true;host.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
   try{await request(endpoint,{action:"issue-batch",gymId,instanceIds:ids});await load();}catch(e){try{await load();}catch{}error(e.message||"Не удалось выпустить QR.");}finally{busy=false;}return;
  }
  // Refresh authorization and active tokens before every export, not just on opening the list.
  busy=true;
  try{const before=selectedItems().filter(i=>i.token);if(!before.length)return;await load();const items=selectedItems().filter(i=>i.token&&before.some(old=>old.instanceId===i.instanceId&&old.token===i.token));
   if(items.length!==before.length){error("Паспорта изменились. Проверь выбор перед печатью.");return;}
   const exportItems=items.map(i=>({...i,gymName:data.gymName})),cfg=activeSize();
   if(action==="print")printLabels(exportItems,cfg,style);
   else if(exportItems.length===1&&["svg","png"].includes(action))downloadLabel(exportItems[0],cfg,style,action);
  }catch(e){error(e.message||"Не удалось подготовить наклейки.");}finally{busy=false;}
 });
 try{await load();}catch(e){host.querySelector('[role="status"]')?.remove();error(e.message||"QR-паспорта недоступны.");}
}
