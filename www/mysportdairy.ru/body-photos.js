import {request,getAthlete} from "./account.js?v=20261204-video7";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const labels={front:"Анфас",side:"В профиль",back:"Со спины"};
export function photoURL(day,pose){return "./api/body/photo?"+new URLSearchParams({day,pose,...(getAthlete()?{athlete:getAthlete()}:{})});}
export function photoPair(day,poses=[]){return '<div class="photo-pair">'+Object.keys(labels).map(p=>'<figure>'+(poses.includes(p)?'<img loading="lazy" src="'+esc(photoURL(day,p))+'" alt="'+labels[p]+'">':'<div class="photo-placeholder">Нет фото</div>')+'<figcaption>'+labels[p]+'</figcaption></figure>').join("")+'</div>';}
export function photoForm(policy,day,photos){if(policy.mode!=="full")return "";return '<fieldset class="photo-fields"><legend tabindex="-1">Фото прогресса (необязательно)</legend><p>После выбора снимок отправляется на сервер в черновик. Для хранения только на устройстве смени режим в «Обзоре» до выбора файла. Одинаковый свет, расстояние и поза. Спортивная одежда. Фото хранятся до твоего ручного удаления — автоматического удаления по сроку нет. Удаление замера также удаляет фото этого дня. Можно пропустить любой ракурс и сохранить замеры без фото. Доступ тренера — только с твоего согласия.</p>'+Object.keys(labels).map(p=>'<div class="photo-pose"><strong>'+labels[p]+'</strong><button type="button" class="button" data-photo-camera="'+p+'">Сфотографировать</button><label>Из галереи<input aria-label="Загрузить фото · '+labels[p]+'" type="file" name="photo-'+p+'" accept="image/*"></label><label data-photo-remove="'+p+'" '+((photos[day]??[]).includes(p)?'':'hidden')+'><input type="checkbox" name="remove-'+p+'"> Удалить фото этого ракурса</label></div>').join("")+'</fieldset>';}
async function compress(file){
 if(file.size>15000000||(!file.type.startsWith("image/")&&file.type!==""))throw new Error("Выбери изображение до 15 МБ.");
 let img,url;try{
  try{img=await createImageBitmap(file);}catch{url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});img=new Image();img.src=url;await img.decode();}
  const w=img.width,h=img.height;if(!w||!h||w*h>80000000)throw new Error("Слишком большое разрешение фотографии.");
  const c=document.createElement("canvas"),scale=Math.min(1,1200/Math.max(w,h));c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));const ctx=c.getContext("2d",{alpha:false});if(!ctx)throw new Error("Не удалось открыть изображение.");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
  // JPEG encoding works on Safari; the server decodes and re-encodes it into sanitized WebP.
  for(const q of [.85,.72,.58,.42]){const b=await new Promise(r=>c.toBlob(r,"image/jpeg",q));if(b?.type==="image/jpeg"&&b.size<=3145728)return await new Promise((r,j)=>{const f=new FileReader();f.onload=()=>r(f.result.split(",")[1]);f.onerror=j;f.readAsDataURL(b);});}
  throw new Error("Не удалось преобразовать фото в JPEG.");
 }catch(err){throw new Error(err?.message||"Не удалось открыть фото. Попробуй JPEG.");}finally{img?.close?.();}
}
export async function photoPayload(form,policy){if(policy.mode!=="full")return {};const photos={};for(const p of Object.keys(labels)){const f=form.elements["photo-"+p]?.files?.[0];if(f)photos[p]=await compress(f);else if(form.elements["remove-"+p]?.checked)photos[p]=null;}return Object.keys(photos).length?{photos,photoEpoch:policy.epoch}:{};}
export function mountPhotoProgress(host,photos){if(!host)return;const dates=Object.keys(photos).sort();if(!dates.length){host.textContent="Нет фотографий для сравнения.";return;}let i=0,timer=null;host.innerHTML='<div class="actions"><button type="button" data-slide="-1">←</button><button type="button" data-play>Воспроизвести</button><button type="button" data-slide="1">→</button><input type="range" aria-label="Дата фото" min="0" max="'+(dates.length-1)+'" value="0"></div><div data-frame></div><div class="body-grid"><label>До<select data-before>'+dates.map(d=>'<option>'+d+'</option>').join("")+'</select></label><label>После<select data-after>'+dates.map(d=>'<option>'+d+'</option>').join("")+'</select></label></div><div data-comparison class="body-compare"></div><fieldset class="photo-fields"><legend>Наложение фотографий</legend><label>Ракурс<select data-overlay-pose>'+Object.entries(labels).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join("")+'</select></label><label>Прозрачность<input data-opacity type="range" min="0" max="100" value="50"></label><div data-overlay></div></fieldset>';
 const range=host.querySelector("input");const frame=host.querySelector("[data-frame]");const stop=()=>{clearInterval(timer);timer=null;host.querySelector("[data-play]").textContent="Воспроизвести";};const draw=()=>{range.value=i;frame.innerHTML='<h3>'+dates[i]+' · '+(i+1)+' / '+dates.length+'</h3>'+photoPair(dates[i],photos[dates[i]]);};const compare=()=>{host.querySelector("[data-comparison]").innerHTML=["before","after"].map(k=>{const d=host.querySelector("[data-"+k+"]").value;return '<div><h3>'+d+'</h3>'+photoPair(d,photos[d])+'</div>';}).join("");};
 const overlay=host.querySelector("[data-overlay]"),opacity=host.querySelector("[data-opacity]");const compareOverlay=()=>{const before=host.querySelector("[data-before]").value,after=host.querySelector("[data-after]").value,pose=host.querySelector("[data-overlay-pose]").value;if(!photos[before]?.includes(pose)||!photos[after]?.includes(pose)){overlay.textContent="Для наложения нужны фотографии одного ракурса на обе даты.";return;}overlay.innerHTML='<div class="photo-overlay"><img alt="До" src="'+esc(photoURL(before,pose))+'"><img alt="После" data-overlay-top src="'+esc(photoURL(after,pose))+'"></div>';setOpacity();};const setOpacity=()=>{const top=overlay.querySelector("[data-overlay-top]");if(top)top.style.opacity=String(Number(opacity.value)/100);};opacity.addEventListener("input",setOpacity);host.querySelector("[data-after]").value=dates.at(-1);host.addEventListener("change",()=>{compare();compareOverlay();});range.addEventListener("input",()=>{stop();i=Number(range.value);draw();});host.addEventListener("click",e=>{if(e.target.hasAttribute("data-slide")){stop();i=(i+Number(e.target.dataset.slide)+dates.length)%dates.length;draw();}if(e.target.hasAttribute("data-play")){if(timer)stop();else{e.target.textContent="Пауза";timer=setInterval(()=>{if(!host.isConnected){stop();return;}i=(i+1)%dates.length;draw();},2000);}}});draw();compare();compareOverlay();
}
export async function mountPhotoAdmin(host){if(!host)return;try{const data=await request("body/photo-admin");if(!host.isConnected)return;host.innerHTML='<section class="panel stack"><h2>Фотодневник</h2><p>Фото не удаляются автоматически по сроку: спортсмен хранит их до ручного удаления. Общий лимит хранилища продолжает действовать.</p><form data-global class="stack"><label><input name="enabled" type="checkbox" '+(Number(data.settings.enabled)?"checked":"")+'> Фотодневник включён</label><label>Общий лимит хранилища, МиБ<input type="number" name="mb" min="1" max="1048576" step="1" value="'+Number(data.settings.total_max_bytes)/1048576+'" required></label><p>Использовано '+(Number(data.usage.usedBytes)/1048576).toFixed(2)+' МиБ из '+(Number(data.settings.total_max_bytes)/1048576).toFixed(0)+' МиБ · черновики '+(Number(data.usage.draftBytes)/1048576).toFixed(2)+' МиБ</p><progress style="width:100%" aria-label="Заполнение хранилища" max="'+Number(data.settings.total_max_bytes)+'" value="'+Math.min(Number(data.usage.usedBytes),Number(data.settings.total_max_bytes))+'"></progress><p>Свободно '+(Math.max(0,Number(data.settings.total_max_bytes)-Number(data.usage.usedBytes))/1048576).toFixed(2)+' МиБ</p><button class="button primary">Сохранить лимиты</button></form></section><section class="panel stack"><h2>Права пользователей</h2>'+data.users.map(u=>'<article class="body-history" data-owner="'+esc(u.login)+'"><strong>'+esc(u.display_login??u.login)+'</strong><p>'+Number(u.photos)+' фото · '+(Number(u.bytes)/1000000).toFixed(2)+' МБ</p><select aria-label="Режим фотодневника">'+[["none","Нет доступа"],["view","Просмотр"],["full","Добавление и просмотр"]].map(([v,l])=>'<option value="'+v+'" '+(v===u.mode?"selected":"")+'>'+l+'</option>').join("")+'</select><div class="actions"><button type="button" data-access>Сохранить право</button><button type="button" data-purge>Удалить все фотографии</button></div></article>').join("")+'</section><p role="alert" data-error></p>';
 host.querySelector("form").onsubmit=async e=>{e.preventDefault();const f=e.target.elements;await run({action:"settings",enabled:f.enabled.checked,totalMaxBytes:Math.round(Number(f.mb.value)*1048576)});};host.onclick=async e=>{const r=e.target.closest("[data-owner]");if(!r)return;const owner=r.dataset.owner;if(e.target.hasAttribute("data-access"))await run({action:"access",owner,mode:r.querySelector("select").value});if(e.target.hasAttribute("data-purge")){const reason=prompt("Причина полного удаления фотографий (замеры сохранятся):");if(!reason||!confirm("Безвозвратно удалить все фото пользователя "+owner+"?"))return;await run({action:"purge",owner,reason,confirm:owner});}};async function run(payload){try{await request("body/photo-admin",payload);await mountPhotoAdmin(host);}catch(e){host.querySelector("[data-error]").textContent=e.message;}}
 }catch(e){host.textContent=e.message;}}

// The device gallery never submits a form or sends photos to the API.
export function deviceMode(owner){
 if(!owner)return false;
 try{return localStorage.getItem('photo-mode:v1:'+owner)==='device';}
 catch{return true;}
}
async function deviceOp(owner,op){
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('msd-device-gallery-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('photos');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('photos',op.write?'readwrite':'readonly');
   const table=tx.objectStore('photos');
   const req=op.run(table,String(owner));
   tx.oncomplete=()=>resolve(req.result);
   tx.onabort=()=>reject(tx.error);
  });
 }finally{db.close();}
}
export function deviceGallery(host,owner,mode,today,redraw,valid){
 if(!host||!owner||getAthlete())return;
 const live=()=>host.isConnected&&valid()&&!getAthlete();
 const local=deviceMode(owner);
 const canAdd=mode==='full'&&local;
 host.innerHTML='<h2>Фотодневник</h2>'+
 (mode==='full'?'<label>Новые снимки<select data-storage><option value="server">На сервере</option><option value="device">Только на этом устройстве</option></select></label><small>Выбор действует в этом браузере. Старые фото и черновики остаются там, где сохранены.</small>':'')+
 (local?'<p>Фото на устройстве не синхронизируются и недоступны тренеру. Очистка данных сайта, удаление приложения или потеря телефона могут удалить снимки. Сохрани важные фото отдельно. Удаление замера не удаляет локальное фото.</p>':mode==='full'?'<p>Добавляй фото в разделе «Замеры». Выбранный снимок может попасть на сервер вместе с черновиком ещё до сохранения замера.</p>':'')+
 (canAdd?'<div class="stack"><label>Дата фото<input type="date" data-day></label><label>Ракурс<select data-pose><option value="front">Анфас</option><option value="side">В профиль</option><option value="back">Со спины</option></select></label><label>Выбрать снимок<input type="file" accept="image/*" data-file></label><button type="button" class="button primary" data-save>Сохранить на устройстве</button></div>':'')+
 '<p role="status"></p><div class="stack" data-list></div>';
 const find=s=>host.querySelector(s),status=find('[role=status]'),list=find('[data-list]'),select=find('[data-storage]');
 const problem=()=>{status.textContent='Не удалось открыть хранилище устройства. Проверь свободное место и доступ к данным сайта.';};
 if(select){
  select.value=local?'device':'server';
  select.onchange=()=>{
   if(!live())return;
   try{localStorage.setItem('photo-mode:v1:'+owner,select.value);}
   catch{select.value=local?'device':'server';problem();return;}
   redraw();
  };
 }
 async function refresh(){
  const keys=await deviceOp(owner,{run:(s,id)=>s.getAllKeys(IDBKeyRange.bound([id],[id,[]]))});
  if(!live())return;
  host.hidden=!keys.length&&mode!=='full';
  list.replaceChildren();
  if(!keys.length)return;
  const h=document.createElement('h3');h.textContent='На устройстве · '+keys.length;list.append(h);
  for(const key of keys.reverse()){
   const [,day,pose]=key;
   const box=document.createElement('details'),title=document.createElement('summary');
   title.textContent=day+' · '+labels[pose];box.append(title);list.append(box);
   box.ontoggle=async()=>{
    box.replaceChildren(title);
    if(!box.open||!live())return;
    try{
     const data=await deviceOp(owner,{run:s=>s.get(key)});
     if(!live()||!box.open||!data)return;
     const img=document.createElement('img'),save=document.createElement('a'),del=document.createElement('button');
     img.alt=title.textContent;img.width=280;img.style.maxWidth='100%';
     save.href='data:image/jpeg;base64,'+data;save.download=day+'-'+pose+'.jpg';save.textContent='Скачать';save.className='button';
     if(mode!=='none') {img.src=save.href;box.append(img);}
     del.type='button';del.textContent='Удалить с устройства';del.className='button';
     del.onclick=async()=>{
      if(!live()||!confirm('Удалить фото с этого устройства?'))return;
      try{await deviceOp(owner,{write:true,run:s=>s.delete(key)});await refresh();status.textContent='Фото удалено с устройства.';}catch{problem();}
     };
     box.append(save,del);
    }catch{problem();}
   };
  }
 }
 if(canAdd){
  const day=find('[data-day]'),pose=find('[data-pose]'),file=find('[data-file]'),btn=find('[data-save]');
  day.value=today;day.max=today;
  btn.onclick=async()=>{
   if(!live())return;
   if(!day.value||!day.checkValidity()||!file.files.length){status.textContent='Выбери дату и снимок.';return;}
   const key=[String(owner),day.value,pose.value];
   btn.disabled=file.disabled=select.disabled=true;
   try{
    const data=await compress(file.files[0]);
    if(!live()||!deviceMode(owner))return;
    await deviceOp(owner,{write:true,run:s=>s.add(data,key)});
    file.value='';status.textContent='Фото сохранено только на этом устройстве.';await refresh();
   }catch(err){
    status.textContent=err.name==='ConstraintError'?'На эту дату уже есть фото в таком ракурсе. Удали его или выбери другой ракурс.':'Фото не сохранено. Проверь формат, размер файла и свободное место.';
   }finally{btn.disabled=file.disabled=select.disabled=false;}
  };
 }
 refresh().catch(problem);
}
