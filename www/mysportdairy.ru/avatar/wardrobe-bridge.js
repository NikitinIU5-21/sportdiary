// Same-origin wardrobe; automatic primary view, optional legacy fallback.
// No account ID or measurements in URLs; the inactive renderer is unmounted.
export function mountWardrobe(host,{profile,latest,fields,avatarHost,save,showLegacy,autoOpen=false,autoFit=false}) {
  const section=document.createElement('section');section.className='panel stack';
  const heading=document.createElement('h2');heading.textContent='Мой аватар 2.0 (бета)';
  const note=document.createElement('p');note.textContent=autoOpen?'Внешность, гардероб и замеры. Резервный режим сохраняет карту нагрузки и сравнение дат. Анатомический атлас остаётся отдельным разделом.':'Внешность, одежда и аксессуары. Приближённая подгонка по замерам, проверка посадки в нейтральной позе.';
  const open=document.createElement('button');open.type='button';open.className='button';open.textContent=autoOpen?'Аватар 2.0':'Открыть примерочную';
  const status=document.createElement('p');status.setAttribute('role','status');
  section.append(heading,note,open,status);host.replaceChildren(section);
  let frame=null,busy=false,initialized=false,observer=null,timeout=null,ready=false;
  function legacy(show){if(showLegacy)showLegacy(show);else if(avatarHost?.isConnected)avatarHost.hidden=!show;}
  function close(fallback=true){
    clearTimeout(timeout);timeout=null;
    if(frame){frame.remove();frame=null;}
    window.removeEventListener('message',onMessage);
    initialized=false;ready=false;
    if(fallback&&host.isConnected)legacy(true);
    open.textContent=autoOpen?'Вернуться к аватару 2.0':'Открыть примерочную';
  }
  function failed(message){close();status.textContent=message+' Доступен резервный режим.';}
  function send(data){if(frame?.contentWindow&&host.isConnected)frame.contentWindow.postMessage({channel:'lift-wardrobe-v2',...data},location.origin)}
  async function onMessage(event){
    if(!frame||!host.isConnected||event.source!==frame.contentWindow||event.origin!==location.origin)return;
    const d=event.data;if(!d||d.channel!=='lift-wardrobe-v2')return;
    if(d.type==='ready'&&!initialized){
      initialized=true;status.textContent='Загрузка 3D-модели…';
      const measurements={};for(const k of Object.keys(fields))if(Number.isFinite(latest[k])&&latest[k]>0)measurements[k]=latest[k];
      if(Number.isFinite(profile.height)&&profile.height>0)measurements.height=profile.height;
      const current=profile.wardrobe??{};
      send({type:'init',gender:profile.sex,measurements,revision:current.revision??0,active:current.active??null,sets:current.sets??[],autoFit});
    }else if(d.type==='model-ready'&&initialized){
      ready=true;clearTimeout(timeout);timeout=null;status.textContent='';
    }else if(d.type==='model-error'&&initialized){
      failed('Аватар 2.0 не загрузился.');
    }else if(d.type==='save'&&initialized&&!busy){
      busy=true;const source=frame;
      try{
        const result=await save({revision:d.revision,active:d.active,sets:d.sets});
        if(frame===source)send({type:'saved',revision:result.revision});
      }catch(error){if(frame===source)send({type:'save-error',message:error?.status===409?'Аватар изменён на другом устройстве. Обновите раздел и повторите.':'Не удалось сохранить аватар. Проверьте соединение и повторите.'});}
      finally{busy=false;}
    }
  }
  function start(){
    if(frame||!host.isConnected)return;
    if(!navigator.onLine){failed('Нет подключения к интернету.');return;}
    legacy(false);
    frame=document.createElement('iframe');frame.title='Примерочная аватара';frame.style.cssText='display:block;width:100%;height:min(1050px,85dvh);min-height:520px;border:0;border-radius:12px;background:#11151c;';
    frame.referrerPolicy='same-origin';
    frame.src='/avatar/wardrobe/viewer/index.html?v=3';
    window.addEventListener('message',onMessage);section.append(frame);
    open.textContent=autoOpen?'Резервный режим · нагрузка и сравнение':'Закрыть примерочную';status.textContent='Загрузка моделей…';
    timeout=setTimeout(()=>{if(!ready)failed('Истекло время загрузки аватара 2.0.');},120000);
  }
  open.addEventListener('click',()=>{if(frame){if(busy)return;close();status.textContent='';}else start();});
  observer=new MutationObserver(()=>{if(!host.isConnected){close(false);observer.disconnect();}});
  observer.observe(document.body,{childList:true,subtree:true});
  if(autoOpen)start();
}
