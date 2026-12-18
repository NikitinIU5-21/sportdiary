import {request} from "./account.js?v=20261204-video7";
import {labelSvg,downloadLabel,printLabels,sizes,labelPages} from "./gym-qr-labels.js?v=2";
import {qrUrl} from "./gym-qr.js?v=3";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export async function mountQrCenter(host,gymId){
 if(!host)return;
 let data,selected=new Set(),size="50x70",customWidth=50,customHeight=70,style="brand",filter="",status="all",busy=false,period="30",report=null,issueMode="all";
 const endpoint="gym/qr/admin",isValid=()=>host.isConnected;
 const error=message=>{const el=host.querySelector("[data-qr-center-error]");if(el)el.textContent=message;};
 const sizeValue=()=>size==="custom"?{w:customWidth,h:customHeight}:size;
 const sizeLabel=()=>{const v=sizeValue();return v.w+" × "+v.h+" мм";};
 const selectedItems=()=>data.items.filter(i=>selected.has(i.instanceId)&&i.eligible);
 const visible=()=>data.items.filter(i=>(status==="all"||status==="issued"&&i.eligible&&i.token||status==="missing"&&i.eligible&&!i.token||status==="blocked"&&!i.eligible)&&[i.name,i.code,i.zone].join(" ").toLocaleLowerCase("ru").includes(filter.toLocaleLowerCase("ru").trim()));
 const issueItems=()=>issueMode==="all"?data.items.filter(i=>i.eligible&&!i.token):selectedItems().filter(i=>!i.token);
 function render(){
  if(!isValid())return;
  const items=visible(),chosen=selectedItems(),printable=chosen.filter(i=>i.token),ready=data.items.filter(i=>i.eligible&&i.token).length,missing=data.items.filter(i=>i.eligible&&!i.token).length,issuable=issueItems();
  const sample=printable[0]??data.items.find(i=>i.eligible&&i.token);
  let capacity=1;
  try{capacity=labelPages([],sizeValue()).perPage;}catch{}
  const sizeOptions=Object.keys(sizes).map(v=>'<option value="'+v+'" '+(v===size?'selected':'')+'>'+v.replace("x"," × ")+' мм'+(v==="50x70"?" — стандартный":"")+'</option>').join("")+'<option value="custom" '+(size==="custom"?"selected":"")+'>Свой размер</option>';
  host.innerHTML='<section class="panel stack"><h2>QR-паспорта</h2><p class="muted">'+esc(data.gymName)+'</p><p><strong>'+data.items.length+'</strong> физических экземпляров · <strong>'+ready+'</strong> QR выпущено · <strong>'+missing+'</strong> без QR · '+data.items.filter(i=>!i.eligible).length+' недоступно</p>'+
   '<section class="record stack"><h3>Аналитика QR</h3><label>Период<select data-qr-filter="period">'+["7","30","90"].map(v=>'<option value="'+v+'" '+(v===period?"selected":"")+'>'+v+' дней</option>').join("")+'</select></label>'+(report?'<p>Открытия: <strong>'+report.totals.opens+'</strong> · Переходы к регистрации: <strong>'+report.totals.clicks+'</strong> · Регистрации: <strong>'+report.totals.registrations+'</strong> · Первые тренировки: пока не учитываются</p><p class="muted">Только события с согласием. Открытия не равны уникальным людям или физическим сканированиям.</p>'+report.items.slice(0,10).map(i=>'<small>'+esc(i.name)+' · '+esc(i.code)+' — '+i.opens+' открытий</small>').join(""):'<p class="muted">Аналитика недоступна.</p>')+'</section>'+
   '<h3>Массовый выпуск</h3><div class="actions"><button type="button" class="button '+(issueMode==="all"?"primary":"")+'" data-qr-mode="all">Для всех тренажёров</button><button type="button" class="button '+(issueMode==="selected"?"primary":"")+'" data-qr-mode="selected">Для выбранных</button></div>'+
   '<p class="muted">'+(issueMode==="all"?"Будут выпущены QR для всех доступных экземпляров, у которых ещё нет паспорта.":"Будут выпущены QR только для выбранных экземпляров без паспорта.")+' Уже выпущенные QR не заменяются.</p>'+
   '<label>Поиск<input data-qr-filter="search" type="search" value="'+esc(filter)+'" placeholder="Название, номер, зона"></label><label>Статус<select data-qr-filter="status">'+[["all","Все"],["issued","Готовые"],["missing","Без QR"],["blocked","Нет разрешения / архив"]].map(([v,t])=>'<option value="'+v+'" '+(v===status?"selected":"")+'>'+t+'</option>').join("")+'</select></label>'+
   '<div class="actions"><button type="button" class="button" data-qr-center="select-all">Выбрать все доступные</button><button type="button" class="button" data-qr-center="select-visible">Выбрать найденные</button><button type="button" class="button quiet" data-qr-center="clear">Снять выбор</button></div><div class="stack" data-qr-rows></div>'+
   '<p role="status" data-qr-center-status>Выбрано: '+chosen.length+' · готовых к печати: '+printable.length+' · к выпуску: '+issuable.length+'</p>'+
   '<button class="button primary" type="button" data-qr-center="issue" '+(!issuable.length?'disabled':'')+'>'+ (issueMode==="all"?"Выпустить QR для всех новых":"Выпустить QR для выбранных")+' ('+issuable.length+')</button>'+
   '<h3>Макет наклейки</h3><div class="filters"><label>Размер<select data-qr-filter="size">'+sizeOptions+'</select></label><label>Стиль<select data-qr-filter="style"><option value="brand" '+(style==="brand"?"selected":"")+'>Фирменный</option><option value="mono" '+(style==="mono"?"selected":"")+'>Чёрно-белый</option></select></label></div>'+
   (size==="custom"?'<div class="filters"><label>Ширина, мм<input type="number" min="25" max="150" step="1" value="'+customWidth+'" data-qr-filter="custom-width"></label><label>Высота, мм<input type="number" min="35" max="200" step="1" value="'+customHeight+'" data-qr-filter="custom-height"></label></div>':"")+
   (sample?'<div class="qr-label-preview">'+labelSvg({...sample,gymName:data.gymName},sizeValue(),style,data.gymName)+'</div>':'<p class="muted">Предпросмотр появится после выпуска первого QR.</p>')+
   '<p class="muted">Размер каждой наклейки: '+sizeLabel()+'. Одна наклейка печатается на странице точно этого размера. Несколько наклеек размещаются на листе А4 (примерно '+capacity+' шт. на листе). В настройках принтера выбери масштаб 100% и отключи колонтитулы.</p>'+
   '<div class="actions"><button type="button" class="button primary" data-qr-center="print" '+(!printable.length?'disabled':'')+'>Печать / PDF</button><button type="button" class="button" data-qr-center="svg" '+(printable.length!==1?'disabled':'')+'>SVG</button><button type="button" class="button" data-qr-center="png" '+(printable.length!==1?'disabled':'')+'>PNG</button></div><small>Для скачивания PNG или SVG выбери один готовый QR. На наклейке будут MySportDiary, название клуба, QR-код и название тренажёра.</small><p class="error" role="alert" data-qr-center-error></p></section>';
  host.querySelector("[data-qr-rows]").innerHTML=items.map(i=>'<article class="record stack"><label class="gym-check"><input type="checkbox" data-qr-select="'+esc(i.instanceId)+'" '+(selected.has(i.instanceId)&&i.eligible?"checked":"")+' '+(!i.eligible?"disabled":"")+'><span><strong>'+esc(i.name)+'</strong><br><small>'+esc(i.code)+' · '+esc(i.zone)+'</small></span></label><small>'+(i.eligible?(i.token?"QR выпущен":"Готов к выпуску"):"Недоступен: проверь разрешения и архив")+'</small>'+(i.eligible&&i.token?'<a href="'+esc(qrUrl(i.token))+'" target="_blank" rel="noopener noreferrer">Открыть карточку</a>':"")+'</article>').join("")||'<p class="muted">Нет экземпляров.</p>';
 }
 async function loadReport(){try{report=await request("gym/qr/analytics/admin?gym="+encodeURIComponent(gymId)+"&days="+period);}catch{report=null;}}
 async function load(){data=await request(endpoint+"?gym="+encodeURIComponent(gymId));await loadReport();selected=new Set([...selected].filter(id=>data.items.some(i=>i.instanceId===id&&i.eligible)));render();}
 host.innerHTML='<p role="status">Загрузка QR-паспортов…</p><p class="error" role="alert" data-qr-center-error></p>';
 host.addEventListener("input",e=>{
  if(!data||busy)return;
  const key=e.target.dataset.qrFilter;
  if(key==="search"){filter=e.target.value;const cursor=e.target.selectionStart;render();const field=host.querySelector('[data-qr-filter="search"]');field?.focus();field?.setSelectionRange(cursor,cursor);}
  else if(key==="custom-width"){customWidth=Number(e.target.value)||50;}
  else if(key==="custom-height"){customHeight=Number(e.target.value)||70;}
 });
 host.addEventListener("change",async e=>{
  if(!data||busy)return;
  const id=e.target.dataset.qrSelect,key=e.target.dataset.qrFilter;
  if(id){if(e.target.checked)selected.add(id);else selected.delete(id);}
  else if(key==="period"){period=e.target.value;await loadReport();}
  else if(key==="status")status=e.target.value;
  else if(key==="size")size=e.target.value;
  else if(key==="style")style=e.target.value;
  else if(key==="custom-width")customWidth=Math.max(25,Math.min(150,Math.round(Number(e.target.value)||50)));
  else if(key==="custom-height")customHeight=Math.max(35,Math.min(200,Math.round(Number(e.target.value)||70)));
  else return;
  render();
 });
 host.addEventListener("click",async e=>{
  const mode=e.target.closest("[data-qr-mode]")?.dataset.qrMode;
  if(mode&&data&&!busy){issueMode=mode;render();return;}
  const action=e.target.closest("[data-qr-center]")?.dataset.qrCenter;
  if(!action||!data||busy)return;
  if(action==="select-all"){data.items.filter(i=>i.eligible).forEach(i=>selected.add(i.instanceId));render();return;}
  if(action==="select-visible"){visible().filter(i=>i.eligible).forEach(i=>selected.add(i.instanceId));render();return;}
  if(action==="clear"){selected.clear();render();return;}
  if(action==="issue"){
   const ids=issueItems().map(i=>i.instanceId);
   if(!ids.length||!confirm("Выпустить недостающие QR-коды: "+ids.length+" шт.? Уже выпущенные паспорта сохранятся."))return;
   busy=true;host.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
   try{
    for(let i=0;i<ids.length;i+=100){
     await request(endpoint,{action:"issue-batch",gymId,instanceIds:ids.slice(i,i+100)});
     const statusEl=host.querySelector("[data-qr-center-status]");
     if(statusEl)statusEl.textContent="Выпущено: "+Math.min(i+100,ids.length)+" из "+ids.length+"…";
    }
    await load();
    const statusEl=host.querySelector("[data-qr-center-status]");
    if(statusEl)statusEl.textContent="Готово. Обработано экземпляров: "+ids.length+".";
   }catch(err){try{await load();}catch{}error(err.message||"Не удалось выпустить QR.");}
   finally{busy=false;}
   return;
  }
  busy=true;
  try{
   const before=selectedItems().filter(i=>i.token);
   if(!before.length)return;
   await load();
   const items=selectedItems().filter(i=>i.token&&before.some(old=>old.instanceId===i.instanceId&&old.token===i.token));
   if(items.length!==before.length){error("Паспорта изменились. Проверь выбор перед печатью.");return;}
   const labels=items.map(i=>({...i,gymName:data.gymName}));
   if(action==="print")printLabels(labels,sizeValue(),style,data.gymName);
   else if(items.length===1&&["svg","png"].includes(action))downloadLabel(labels[0],sizeValue(),style,action,data.gymName);
  }catch(err){error(err.message||"Не удалось подготовить наклейки.");}
  finally{busy=false;}
 });
 try{await load();}catch(err){host.querySelector('[role="status"]')?.remove();error(err.message||"QR-паспорта недоступны.");}
}
