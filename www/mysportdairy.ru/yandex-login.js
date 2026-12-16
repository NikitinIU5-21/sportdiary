export const signupLegalNotice=()=>'<small class="signup-legal-note">Создавая аккаунт, ты принимаешь <a href="/legal/terms.html" target="_blank" rel="noopener noreferrer">пользовательское соглашение</a> и знакомишься с <a href="/legal/privacy.html" target="_blank" rel="noopener noreferrer">политикой конфиденциальности</a>.</small>';
export const signupConsentField=(documents={})=>documents.consentMode==='optional-photo'
 ? '<label class="signup-legal-consent"><input type="checkbox" name="consent"><span>Разрешаю <a href="/legal/photo-consent.html" target="_blank" rel="noopener noreferrer">хранение моих фото прогресса на сервере</a> (необязательно).</span></label>'
 : '<label class="signup-legal-consent"><input type="checkbox" name="consent" required><span>Даю <a href="/legal/consent.html" target="_blank" rel="noopener noreferrer">согласие на обработку персональных данных</a>.</span></label>';
// Same-origin adapter: no third-party JS, OAuth tokens or identities in browser storage.
async function call(provider,path,body,pilot=false){
 if(pilot)path='test-'+path;
 const prefix='/api/auth/'+provider+'/';
 const response=await fetch(prefix+path,{credentials:'same-origin',cache:'no-store',
  ...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Не удалось выполнить действие.');
 return data;
}
export function trustedYandexUrl(value){
 try{const u=new URL(value);return u.origin==='https://oauth.yandex.ru'&&u.pathname==='/authorize'&&!u.username&&!u.password?u.href:null;}
 catch{return null;}
}
export function trustedVkUrl(value){
 try{const u=new URL(value);return u.origin==='https://id.vk.ru'&&u.pathname==='/authorize'&&!u.username&&!u.password?u.href:null;}
 catch{return null;}
}
export async function mountExternalLogin(host,{mode,refresh,provider='yandex',pilot=false,signupFields=()=>({})}){
 const action=(path,body)=>call(provider,path,body,pilot);
 if(!['yandex','vk'].includes(provider))return;
 const labelName=provider==='vk'?'VK ID':'Яндекс ID';
 const safeUrl=provider==='vk'?trustedVkUrl:trustedYandexUrl;
 if(!host||!navigator.onLine||!['login','link'].includes(mode))return;
 let state;
 try{state=await action('status');}catch{return;}
 if(!host.isConnected||state.enabled!==true)return;
 const title=document.createElement('h2');title.textContent=labelName;
 const message=document.createElement('p');message.className='muted';message.setAttribute('role','status');
 const btn=(label,action)=>{
  const b=document.createElement('button');b.type='button';b.className='button';b.textContent=label;
  b.addEventListener('click',async()=>{
   if(!host.isConnected)return;
   for(const c of host.querySelectorAll('button'))c.disabled=true;
   try{await action();}catch(e){if(host.isConnected)message.textContent=e.message;}
   finally{for(const c of host.querySelectorAll('button'))c.disabled=false;}
  });return b;
 };
 host.replaceChildren(title,message);host.hidden=false;
 if(state.failed)message.textContent='Не удалось подтвердить '+labelName+'. Попробуй ещё раз.';
 if(state.pending?.mode===mode){
  if(mode==='login'){
   if(state.pending.linked===true){
    message.textContent=labelName+' подтверждён. Продолжить вход в привязанный дневник?';
    host.append(btn('Продолжить вход',async()=>{await action('finish',{confirm:true});if(host.isConnected)await refresh();}));
   }else if(state.pending.registration){
    const reg=state.pending.registration;
    message.textContent=labelName+' подтверждён. Если у тебя уже есть дневник, войди обычным способом и привяжи аккаунт в настройках. Иначе создай новый.';
    const field=(title,type,autocomplete,value='',max=128)=>{
     const label=document.createElement('label');label.textContent=title;
     const el=document.createElement('input');el.type=type;el.autocomplete=autocomplete;el.maxLength=max;el.value=value;el.required=true;
     label.append(el);host.append(label);return el;
    };
    const name=field('Как вас называть? (необязательно)','text','off','',40);name.required=false;name.placeholder='Например, Атлет77';
    const note=document.createElement('small');note.textContent='Можно придумать никнейм или оставить поле пустым. Настоящее имя не требуется.';host.append(note);
    const login=field('Придумай логин','text','username','',48);login.minLength=3;
    const pass=field('Пароль для независимого входа','password','new-password');pass.minLength=8;
    const confirm=field('Повтори пароль','password','new-password');confirm.minLength=8;
    host.insertAdjacentHTML('beforeend',signupConsentField(reg));
    const consent=host.querySelector('input[name="consent"]');
    host.append(btn('Создать бесплатный аккаунт',async()=>{
     for(const f of [name,login,pass,confirm])if(!f.reportValidity())return;
     if(pass.value!==confirm.value)throw Error('Пароли не совпадают.');
     if(!consent.reportValidity())return;
     const payload={firstName:name.value,login:login.value,password:pass.value,confirm:confirm.value,version:reg.version,revision:reg.revision,terms:true,privacy:true,consent:consent.checked,...signupFields()};
     pass.value='';confirm.value='';
     try{await action('finish',payload);if(host.isConnected)await refresh();}
     catch(e){if(host.isConnected){message.textContent=e.message;host.append(btn('Начать заново',async()=>{if(host.isConnected)await refresh();}));} }
    }));
    host.insertAdjacentHTML('beforeend',signupLegalNotice());
   }else message.textContent=labelName+' пока не привязан. Войди по логину и паролю, затем привяжи его в настройках аккаунта.';
  }else{
   message.textContent='Подтверди привязку паролем своего дневника.';
   const label=document.createElement('label');label.textContent='Текущий пароль';
   const password=document.createElement('input');password.type='password';password.autocomplete='current-password';password.maxLength=128;
   label.append(password);host.append(label);
   host.append(btn('Привязать '+labelName,async()=>{
    if(!password.value)throw Error('Введи текущий пароль.');
    const value=password.value;password.value='';
    await action('finish',{password:value});if(host.isConnected)await refresh();
   }));
  }
  host.append(btn('Отменить',async()=>{await action('cancel',{});if(host.isConnected)await refresh();}));return;
 }
 if(mode==='link'&&state.linked){message.textContent=labelName+' уже привязан.';return;}
 const notice=state.notice;
 if(!notice||notice.path!=='/legal/oauth.html'||!(/^[a-f0-9]{64}$/).test(notice.revision??'')){
  host.hidden=true;return;
 }
 const disclosure=document.createElement('label');disclosure.className='settings-switch';
 const noticeLink=document.createElement('a');noticeLink.href=notice.path;noticeLink.target='_blank';noticeLink.rel='noopener noreferrer';noticeLink.textContent='Ознакомился с уведомлением о передаче данных в '+labelName;
 const accept=document.createElement('input');accept.type='checkbox';accept.required=true;
 disclosure.append(noticeLink,accept);host.append(disclosure);
 host.append(btn(mode==='login'?(pilot?'Продолжить с ':'Войти с ')+labelName:'Привязать '+labelName,async()=>{
  if(!accept.checked)throw Error('Сначала ознакомься с уведомлением.');
  const result=await action('start',{mode,noticeAccepted:true,noticeRevision:notice.revision});
  const url=safeUrl(result.authorizationUrl);
  if(!url)throw Error('Некорректный адрес авторизации.');
  if(host.isConnected)location.assign(url);
 }));
}

export const mountYandexLogin=(host,options)=>mountExternalLogin(host,{...options,provider:'yandex'});
