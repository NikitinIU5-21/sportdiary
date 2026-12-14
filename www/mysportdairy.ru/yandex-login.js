// Same-origin adapter: no third-party JS, OAuth tokens or identities in browser storage.
const prefix='/api/auth/yandex/';
async function call(path,body){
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
export async function mountYandexLogin(host,{mode,refresh}){
 if(!host||!navigator.onLine||!['login','link'].includes(mode))return;
 let state;
 try{state=await call('status');}catch{return;}
 if(!host.isConnected||state.enabled!==true)return;
 const title=document.createElement('h2');title.textContent=mode==='link'?'Способы входа':'Быстрый вход';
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
 if(state.failed)message.textContent='Не удалось подтвердить Яндекс ID. Попробуй ещё раз.';
 if(state.pending?.mode===mode){
  if(mode==='login'){
   if(state.pending.linked===true){
    message.textContent='Яндекс ID подтверждён. Продолжить вход в привязанный дневник?';
    host.append(btn('Продолжить вход',async()=>{await call('finish',{confirm:true});if(host.isConnected)await refresh();}));
   }else message.textContent='Яндекс ID пока не привязан. Войди по логину и паролю, затем привяжи его в настройках аккаунта.';
  }else{
   message.textContent='Подтверди привязку паролем своего дневника.';
   const label=document.createElement('label');label.textContent='Текущий пароль';
   const password=document.createElement('input');password.type='password';password.autocomplete='current-password';password.maxLength=128;
   label.append(password);host.append(label);
   host.append(btn('Привязать Яндекс ID',async()=>{
    if(!password.value)throw Error('Введи текущий пароль.');
    const value=password.value;password.value='';
    await call('finish',{password:value});if(host.isConnected)await refresh();
   }));
  }
  host.append(btn('Отменить',async()=>{await call('cancel',{});if(host.isConnected)await refresh();}));return;
 }
 if(mode==='link'&&state.linked){message.textContent='Яндекс ID уже привязан.';return;}
 host.append(btn(mode==='login'?'Войти с Яндекс ID':'Привязать Яндекс ID',async()=>{
  const result=await call('start',{mode});
  const url=trustedYandexUrl(result.authorizationUrl);
  if(!url)throw Error('Некорректный адрес авторизации.');
  if(host.isConnected)location.assign(url);
 }));
}
