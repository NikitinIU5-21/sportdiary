// Personal privacy controls. Server status contains no external subject IDs.
export function mountPrivacy(host,{request,valid,refresh}){
 if(!host)return;
 const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
 const active=()=>host.isConnected&&valid();
 const status=el('p','','muted');status.setAttribute('role','status');
 const btn=(text,action)=>{
  const b=el('button',text,'button');b.type='button';
  b.onclick=async()=>{
   if(!active()||!navigator.onLine)return;
   for(const c of host.querySelectorAll('button'))c.disabled=true;
   try{await action();}catch(e){if(active())status.textContent=e.message;}
   finally{for(const c of host.querySelectorAll('button'))c.disabled=false;}
  };return b;
 };
 async function draw(){
  if(!active())return;
  host.replaceChildren(el('p','Загрузка настроек…','muted'));
  if(!navigator.onLine){host.replaceChildren(el('p','Для изменения разрешений требуется интернет.','muted'));return;}
  let data;
  try{data=await request('privacy');}catch(e){if(active())host.replaceChildren(el('p','Не удалось получить разрешения. '+e.message,'muted'));return;}
  if(!active())return;
  const panel=el('section','','panel stack');
  panel.append(el('h2','Доступ к замерам и фото'),el('p','Тренеров: '+data.coachCount+'. Доступ к замерам разрешён: '+data.bodyShareCount+'.'),el('p','Передача фотографий тренерам: '+(data.photoShare?'разрешена':'выключена')+'.'));
  panel.append(el('small','Отзыв закрывает просмотр замеров и фотографий всеми назначенными тренерами. Доступ к тренировкам сохраняется; уже полученные копии не удаляются.','muted'));
  if(data.bodyShareCount>0||data.photoShare===true)panel.append(btn('Отозвать доступ к замерам и фото',async()=>{
   if(!confirm('Закрыть доступ всех тренеров к замерам и фотографиям?'))return;
   await request('privacy',{action:'revoke-body-sharing'});
   if(active())await refresh();
  }));
  const links=el('section','','panel stack');links.append(el('h2','Внешние способы входа'));
  const providers=Array.isArray(data.providers)?data.providers.filter(p=>['vk','yandex'].includes(p)):[];
  if(!providers.length)links.append(el('p','Внешние аккаунты не привязаны.','muted'));
  for(const provider of providers){
   const label=provider==='vk'?'VK ID':'Яндекс ID';links.append(el('h3',label));
   if(data.canUnlink!==true)continue;
   const field=el('label','Текущий пароль дневника'),input=el('input');input.type='password';input.autocomplete='current-password';input.maxLength=128;field.append(input);links.append(field);
   links.append(btn('Отключить '+label,async()=>{
    if(!input.value)throw Error('Введи текущий пароль.');
    if(!confirm('Отключить '+label+'? Другие сеансы завершатся. Логин и пароль останутся действующими.'))return;
    const password=input.value;input.value='';
    await request('privacy',{action:'unlink',provider,password});
    if(active())await refresh();
   }));
  }
  links.append(el('small','Отключение не удаляет аккаунт у внешнего провайдера и не отзывает ранее предоставленные ему данные.','muted'));
  host.replaceChildren(panel,links,status);
 }
 void draw();
}
