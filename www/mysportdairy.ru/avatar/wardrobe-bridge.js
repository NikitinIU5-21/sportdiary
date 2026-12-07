// Separate opt-in wardrobe; no third-party frame, no account identifier or measurements in URLs.
export function mountWardrobe(host,{profile,latest,fields,avatarHost,save}) {
  const section=document.createElement('section');section.className='panel stack';
  const heading=document.createElement('h2');heading.textContent='Мой аватар 2.0 — гардероб (бета)';
  const note=document.createElement('p');note.textContent='Новая примерочная: внешность, одежда и аксессуары. Геометрическая коррекция зазоров в нейтральной позе; анатомический атлас и старый аватар сохранены. Для открытия требуется интернет.';
  const open=document.createElement('button');open.type='button';open.className='button';open.textContent='Открыть примерочную';
  const status=document.createElement('p');status.setAttribute('role','status');
  section.append(heading,note,open,status);host.replaceChildren(section);
  let frame=null,busy=false,initialized=false,observer=null,timeout=null;
  function close(){
    clearTimeout(timeout);timeout=null;
    if(frame){frame.remove();frame=null;}
    window.removeEventListener('message',onMessage);
    observer?.disconnect();observer=null;initialized=false;
    if(avatarHost?.isConnected)avatarHost.hidden=false;
    open.textContent='Открыть примерочную';
  }
  function send(data){if(frame?.contentWindow&&host.isConnected)frame.contentWindow.postMessage({channel:'lift-wardrobe-v2',...data},location.origin)}
  async function onMessage(event){
    if(!frame||!host.isConnected||event.source!==frame.contentWindow||event.origin!==location.origin)return;
    const d=event.data;if(!d||d.channel!=='lift-wardrobe-v2')return;
    if(d.type==='ready'&&!initialized){
      initialized=true;clearTimeout(timeout);status.textContent='';
      const measurements={};for(const k of Object.keys(fields))if(Number.isFinite(latest[k])&&latest[k]>0)measurements[k]=latest[k];
      if(Number.isFinite(profile.height)&&profile.height>0)measurements.height=profile.height;
      const current=profile.wardrobe??{};
      send({type:'init',gender:profile.sex,measurements,revision:current.revision??0,active:current.active??null,sets:current.sets??[]});
    }else if(d.type==='save'&&initialized&&!busy){
      busy=true;const source=frame;
      try{
        const result=await save({revision:d.revision,active:d.active,sets:d.sets});
        if(frame===source)send({type:'saved',revision:result.revision});
      }catch(error){if(frame===source)send({type:'save-error',message:error?.status===409?'Аватар изменён на другом устройстве. Обновите раздел и повторите.':'Не удалось сохранить аватар. Проверьте соединение и повторите.'});}
      finally{busy=false;}
    }
  }
  open.addEventListener('click',()=>{
    if(frame){close();status.textContent='';return;}
    if(!navigator.onLine){status.textContent='Примерочная доступна при подключении к интернету.';return;}
    frame=document.createElement('iframe');frame.title='Примерочная аватара';frame.style.cssText='display:block;width:100%;height:min(1050px,85dvh);min-height:520px;border:0;border-radius:12px;background:#11151c;';
    frame.referrerPolicy='same-origin';
    // Trusted same-origin frame from reviewed application code; no credentials are passed in messages.
    frame.src='/avatar/wardrobe/viewer/index.html';
    window.addEventListener('message',onMessage);section.append(frame);if(avatarHost)avatarHost.hidden=true;
    open.textContent='Закрыть примерочную';status.textContent='Загрузка моделей…';
    timeout=setTimeout(()=>{if(!initialized){status.textContent='Примерочная не загрузилась. Закройте её и попробуйте снова.';}},30000);
    observer=new MutationObserver(()=>{if(!host.isConnected)close();});observer.observe(document.body,{childList:true,subtree:true});
  });
}
