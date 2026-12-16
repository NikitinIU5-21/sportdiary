// Personal privacy controls. Server status contains no external subject IDs.
export function mountPrivacy(host,{request,valid,refresh,pending=()=>false,onDeletion=()=>{}}){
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
  const photo=el('section','','panel stack');photo.append(el('h2','Разрешение на серверное хранение фото'));
  const consent=data.photoConsent;
  if(!consent)photo.append(el('p','Управление разрешением пока недоступно.','muted'));
  else{
   const statusLabels={granted:'Предоставлено',pending:'Не предоставлено',withdrawn:'Отозвано',legacy:'Отдельное согласие не зафиксировано'};
   photo.append(el('p','Статус: '+(statusLabels[consent.status]??'Не определён')),el('small','Разрешение относится только к серверному хранению фотографий. Локальные снимки и обычный дневник остаются доступны.','muted'));
   if(consent.documents?.path==='/legal/photo-consent.html'){
    const a=el('a','Текст согласия · '+consent.documents.version);a.href='/legal/photo-consent.html';a.target='_blank';a.rel='noopener noreferrer';photo.append(a);
   }
   if(consent.canGrant&&consent.documents){
    const l=el('label',''),c=el('input');c.type='checkbox';l.append(c,document.createTextNode(' Разрешаю обработку и хранение фотографий на сервере согласно указанному документу.'));
    photo.append(l,btn('Предоставить согласие',async()=>{
     if(!c.checked)throw Error('Для предоставления согласия отметь подтверждение.');
     await request('privacy',{action:'grant-photo-consent',confirmed:true,version:consent.documents.version,revision:consent.documents.revision});
     if(active())await refresh();
    }));
   }
   if(consent.canWithdraw){
    const withdraw=btn('Отозвать согласие на хранение фото',async()=>{
     if(!confirm('Отозвать согласие? Все фотографии и фото в черновиках будут удалены из рабочего хранилища сервера. Замеры и локальные фото сохранятся. Доступ тренера будет закрыт. Сначала скачай нужные снимки. Старые резервные копии обрабатываются отдельно.'))return;
     await request('privacy',{action:'withdraw-photo-consent',confirmed:true});
     if(active())await refresh();
    });withdraw.classList.add('danger');photo.append(withdraw);
   }
   if(Array.isArray(consent.history)&&consent.history.length){
    const details=el('details');details.append(el('summary','История разрешений (последние 50)'));
    const labels={pending:'Не предоставлено',grant:'Предоставлено',withdraw:'Отозвано','move-local':'Перенос на устройство','resume-server':'Возврат к серверу'};
    for(const event of consent.history)details.append(el('p',(labels[event.event]??'Изменение')+' · '+event.created_at+(event.document_version?' · '+event.document_version:'')));
    photo.append(details);
   }
  }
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
  const deletion=el('section','','panel stack');deletion.append(el('h2','Удаление аккаунта'));
  if(data.canRequestDeletion!==true)deletion.append(el('p','Запрос на удаление пока недоступен.','muted'));
  else{
   deletion.append(el('p','Заявка сразу блокирует доступ к аккаунту на всех устройствах. Окончательная очистка выполняется отдельно. Сначала скачай резервную копию; уже скачанные файлы и копии на других устройствах не удаляются автоматически.','muted'));
   const password=el('input');password.type='password';password.autocomplete='current-password';password.maxLength=128;
   const passwordLabel=el('label','Текущий пароль');passwordLabel.append(password);
   const phrase=el('input');phrase.type='text';phrase.autocomplete='off';phrase.maxLength=7;
   const phraseLabel=el('label','Введи УДАЛИТЬ для подтверждения');phraseLabel.append(phrase);
   const submit=btn('Подать заявку на удаление',async()=>{
    if(pending())throw Error('Сначала синхронизируй ожидающие записи и скачай копию.');
    if(!password.value||phrase.value!=='УДАЛИТЬ')throw Error('Введи пароль и слово УДАЛИТЬ.');
    if(!confirm('Подать заявку на удаление? Вход в этот дневник будет закрыт.'))return;
    const value=password.value;password.value='';
    const result=await request('privacy',{action:'request-deletion',confirm:'УДАЛИТЬ',password:value});
    if(result.deletionRequested!==true)throw Error('Не удалось подтвердить принятие заявки.');
    await onDeletion();
   });submit.classList.add('danger');
   deletion.append(passwordLabel,phraseLabel,submit);
  }
  const exportPanel=el('section','','panel stack');exportPanel.append(el('h2','Выгрузка моих данных'),el('p','JSON-файл содержит данные аккаунта, тренировки, настройки, замеры, разрешения и согласия. Пароли и секреты входа исключены. Фото доступны отдельно в резервной копии.','muted'));
  const exportPassword=el('input');exportPassword.type='password';exportPassword.autocomplete='current-password';exportPassword.maxLength=128;
  const exportLabel=el('label','Пароль для выгрузки');exportLabel.append(exportPassword);
  exportPanel.append(exportLabel,btn('Скачать данные аккаунта',async()=>{
   if(pending())throw Error('Сначала синхронизируй ожидающие записи.');
   if(!exportPassword.value)throw Error('Введи текущий пароль.');
   const password=exportPassword.value;exportPassword.value='';
   const result=await request('privacy',{action:'export',password});
   if(!active())return;
   if(result.export?.format!=='mysportdiary-data-export'||result.export.version!==1)throw Error('Не удалось получить выгрузку.');
   const url=URL.createObjectURL(new Blob([JSON.stringify(result.export,null,2)],{type:'application/json'}));
   const a=el('a');a.href=url;a.download='MySportDiary-data-'+new Date().toISOString().slice(0,10)+'.json';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   status.textContent='Файл подготовлен к скачиванию. Он не зашифрован — храни его в надёжном месте.';
  }),el('small','Локальные данные, файлы и технические журналы не включены. Это не исчерпывающий ответ на запрос персональных данных.','muted'));
  host.replaceChildren(panel,photo,links,exportPanel,deletion,status);
 }
 void draw();
}
