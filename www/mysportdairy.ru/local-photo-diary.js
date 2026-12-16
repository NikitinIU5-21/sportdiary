// Local photos are isolated by account and browser origin. This module has no network operations.
const poses={front:'Анфас',side:'В профиль',back:'Со спины'};
const ownerValid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
const dateValid=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const valid=(day,pose)=>dateValid(day)&&Object.hasOwn(poses,pose);
export const LOCAL_PHOTO_WARNING='Фото хранятся только в этом браузере на этом устройстве. Они могут исчезнуть при удалении данных сайта (в том числе вместе с кешем), переустановке браузера или приложения, сбросе устройства, автоматической очистке хранилища браузером либо при смене браузера, устройства или домена. На сервере резервной копии этих фото нет. Сохраняй отдельные копии важных фотографий.';
const open=()=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('lift-local-photo-diary',1);
 r.onupgradeneeded=()=>{r.result.createObjectStore('photos',{keyPath:['owner','day','pose']}).createIndex('owner','owner');r.result.createObjectStore('preferences',{keyPath:'owner'});};
 r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result);};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('Закрой другие окна дневника и повтори.'));
});
async function run(store,mode,operation){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const t=db.transaction(store,mode);let value;
  t.oncomplete=()=>resolve(value);t.onabort=()=>reject(t.error||new Error('Не удалось сохранить данные на устройстве.'));
  try{const r=operation(t.objectStore(store));if(r)r.onsuccess=()=>{value=r.result;};}catch(e){t.abort();reject(e);}
 });}finally{db.close();}
}
export async function localPhotoMode(owner){
 if(!ownerValid(owner))throw new Error('Не удалось определить аккаунт.');
 const row=await run('preferences','readonly',s=>s.get(owner));
 return row?.mode==='local'?'local':'server';
}
export async function setLocalPhotoMode(owner,mode){
 if(!ownerValid(owner)||!['local','server'].includes(mode))throw new Error('Некорректный режим.');
 await run('preferences','readwrite',s=>s.put({owner,mode}));
}
export async function localPhotoList(owner){
 if(!ownerValid(owner))throw new Error('Не удалось определить аккаунт.');
 const rows=await run('photos','readonly',s=>s.index('owner').getAll(owner));
 return rows.sort((a,b)=>b.day.localeCompare(a.day)||a.pose.localeCompare(b.pose));
}
// Serialize photo writes across current-version tabs while a destructive server transition is running.
export async function withLocalPhotoLock(owner,fn,required=false){
 if(!ownerValid(owner))throw new Error('Не удалось определить аккаунт.');
 if(globalThis.navigator?.locks?.request)return navigator.locks.request('lift-local-photos:'+owner,{mode:'exclusive'},fn);
 if(required)throw new Error('Браузер не поддерживает безопасную блокировку между вкладками. Используй копирование без удаления.');
 return fn();
}
export async function localPhotoPut(owner,day,pose,blob){
 if(!ownerValid(owner)||!valid(day,pose)||!(blob instanceof Blob)||!['image/jpeg','image/webp'].includes(blob.type)||blob.size<1||blob.size>3145728)throw new Error('Некорректная фотография.');
 await withLocalPhotoLock(owner,()=>run('photos','readwrite',s=>s.put({owner,day,pose,blob})));
}
export async function localPhotoAdd(owner,day,pose,blob){
 if(!ownerValid(owner)||!valid(day,pose)||!(blob instanceof Blob)||!['image/jpeg','image/webp'].includes(blob.type)||blob.size<1||blob.size>3145728)throw new Error('Некорректная фотография.');
 await withLocalPhotoLock(owner,()=>run('photos','readwrite',s=>s.add({owner,day,pose,blob})));
}
export async function localPhotoDelete(owner,day,pose){
 if(!ownerValid(owner)||!valid(day,pose))throw new Error('Некорректная фотография.');
 await withLocalPhotoLock(owner,()=>run('photos','readwrite',s=>s.delete([owner,day,pose])));
}
const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;};
const button=(text,action)=>{const x=el('button',text);x.type='button';x.className='button';x.onclick=action;return x;};
const readData=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
function download(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
export function mountLocalPhotoDiary(host,{owner,mode,canAdd,canSwitch,compress,onMode,active=()=>true,today,serverPhotos={},copyFromServer,copyToServer,moveToLocal,accountLocal=false}){
 if(!host||!ownerValid(owner))return;
 let busy=false,version=0;
 const alive=()=>host.isConnected&&active();
 const msg=el('p');msg.setAttribute('role','status');
 const gallery=el('div');gallery.className='stack';
 const title=el('h2','Хранение фотографий');
 const status=el('p',accountLocal?'Режим аккаунта: только локальное хранение':mode==='local'?'Режим: на этом устройстве':mode==='server'?'Режим: на сервере':'Локальное хранилище недоступно');
 const warning=el('div');warning.className='panel stack local-photo-warning';warning.append(el('strong','Важно: локальные фотографии могут быть потеряны'),el('p',LOCAL_PHOTO_WARNING),el('small','Очистка только кеша обычно не удаляет IndexedDB. Удаление данных сайта может удалить фотографии. При смене устройства они не переносятся автоматически.'));
 const desc=el('small','Локальные фотографии не видны тренеру. Переключатель действует в этом браузере. Ранее сохранённые серверные фото не переносятся и не удаляются автоматически.');
 const switcher=button(mode==='local'?'Использовать сервер':'Хранить на этом устройстве',()=>task(async()=>{
  if(!confirm(mode==='local'?'Переключиться на сервер? Локальные фото останутся здесь; они не будут автоматически загружены. Если был выбран режим только на устройстве для всего аккаунта, серверное хранение снова станет доступно на других устройствах.':LOCAL_PHOTO_WARNING+' Ранее загруженные фото останутся на сервере. Продолжить?'))return;
  await onMode(mode==='local'?'server':'local');
 }));
 switcher.disabled=!canSwitch||mode==='unknown';
 host.replaceChildren(title,status,desc,warning,switcher,msg);
 async function task(fn){if(busy||!alive())return;busy=true;msg.textContent='';try{await fn();}catch(e){if(alive())msg.textContent=e?.message||'Не удалось выполнить действие.';}finally{busy=false;}}
 if(mode==='local'&&canAdd){
  const day=el('input');day.type='date';day.value=today;day.max=today;day.min='1900-01-01';
  const pose=el('select');for(const [key,name] of Object.entries(poses)){const option=el('option',name);option.value=key;pose.append(option);}
  const file=el('input');file.type='file';file.accept='image/*';
  const field=(label,input)=>{const l=el('label',label);l.append(input);return l;};
  host.append(field('Дата фотографии',day),field('Ракурс',pose),field('Фото с устройства',file),button('Сохранить на устройстве',()=>task(async()=>{
   if(!file.files?.[0]||!day.reportValidity()||!valid(day.value,pose.value)||day.value>today||day.value<'1900-01-01')throw new Error('Выбери дату, ракурс и фото.');
   const selected=file.files[0],d=day.value,p=pose.value;
   if(await localPhotoMode(owner)!=='local')throw new Error('Режим хранения изменился. Обнови страницу.');
   if((await localPhotoList(owner)).some(r=>r.day===d&&r.pose===p)&&!confirm('Заменить локальную фотографию за эту дату и ракурс?'))return;
   const data=await compress(selected);if(!alive()||await localPhotoMode(owner)!=='local')return;
   const blob=new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/jpeg'});
   await localPhotoPut(owner,d,p,blob);if(!alive())return;
   file.value='';msg.textContent='Фото сохранено только на этом устройстве.';await refresh();
  })));
 }else if(mode==='local')host.append(el('small','Новые фото пока недоступны. Сохранённые локальные фото можно скачать или удалить.'));
 if(copyFromServer&&Object.values(serverPhotos).some(p=>p.length)){
  const transfer=el('details');transfer.append(el('summary','Скопировать фотографии с сервера'),el('p','Снимки будут скопированы без удаления оригиналов. Совпадающие дата и ракурс не заменяются.'));
  transfer.append(button('Скопировать все сохранённые фото',()=>task(async()=>{
   if(!confirm('Скопировать серверные фото на это устройство? Оригиналы останутся на сервере.'))return;
   let copied=0,skipped=0,failed=0;
   for(const [day,items] of Object.entries(serverPhotos))for(const pose of items){
    if(!alive())return;
    try{const result=await copyFromServer(day,pose);if(result==='existing')skipped++;else copied++;}catch{failed++;}
    if(alive())msg.textContent='Скопировано: '+copied+' · уже есть: '+skipped+' · не скопировано: '+failed;
   }
   await refresh();
  })));
  host.append(transfer);
 }
 if(moveToLocal){
  const move=el('details');move.append(el('summary','Полностью перенести фото на устройство'),el('p','Сначала проверим все локальные копии. Затем, только после отдельного подтверждения, удалим снимки из рабочего хранилища сервера. Если остались черновики с фото или конфликт, удаление не начнётся. Доступ тренера будет отключён.'));
  move.append(button('Проверить копии и перенести',()=>task(async()=>{if(!confirm(LOCAL_PHOTO_WARNING+' Начать проверку копий?'))return;await moveToLocal(t=>{if(alive())msg.textContent=t;});if(alive())await refresh();})));
  host.append(move);
 }
 host.append(gallery);
 async function refresh(){
  const v=++version,rows=await localPhotoList(owner);if(!alive()||v!==version)return;
  gallery.replaceChildren(el('h3','Фото на этом устройстве ('+rows.length+')'));
  if(!rows.length){gallery.append(el('p','Локальных фотографий пока нет.'));return;}
  for(const row of rows){
   const item=el('article');item.className='body-history stack';
   const label=row.day+' · '+poses[row.pose];
   const image=el('img');image.alt=label;image.style.maxWidth='240px';image.hidden=true;
   const preview=button('Показать',()=>task(async()=>{if(!image.hidden){image.hidden=true;image.removeAttribute('src');preview.textContent='Показать';return;}const url=await readData(row.blob);if(alive()){image.src=url;image.hidden=false;preview.textContent='Скрыть';}}));
   const actions=el('div');actions.className='actions';actions.append(preview,button('Скачать',()=>{if(alive())download(row.blob,row.day+'-'+row.pose+(row.blob.type==='image/webp'?'.webp':'.jpg'));}),button('Удалить',()=>task(async()=>{if(!confirm('Удалить эту локальную фотографию? Восстановление с сервера невозможно.'))return;await localPhotoDelete(owner,row.day,row.pose);await refresh();})));
   if(copyToServer)actions.append(button('Скопировать на сервер',()=>task(async()=>{
    if(!confirm('Отправить эту фотографию на сервер? Локальный оригинал останется на устройстве.'))return;
    await copyToServer(row);
    if(alive())msg.textContent='Сервер подтвердил сохранение. Локальный оригинал сохранён.';
   })));
   item.append(el('strong',label),image,actions);gallery.append(item);
  }
 }
 refresh().catch(e=>{if(alive())msg.textContent=e?.message||'Не удалось открыть локальное хранилище.';});
}
