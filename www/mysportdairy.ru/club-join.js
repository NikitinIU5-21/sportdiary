import {request} from "./account.js?v=20261204-video7";
const KEY="lift.club.join.pending.v1";
let memoryPending=null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function readPendingClub(){
 let raw=null;try{raw=localStorage.getItem(KEY);}catch{}if(!raw)try{raw=sessionStorage.getItem(KEY);}catch{}
 try{const value=JSON.parse(raw||"null")||memoryPending;if(!value||typeof value.gymName!=="string"||!value.gymName||typeof value.expiresAt!=="string")return null;return value;}catch{return memoryPending;}
}
function savePendingClub(gym,expiresAt){
 memoryPending={gymId:gym.id,gymName:gym.name,expiresAt};const raw=JSON.stringify(memoryPending);
 try{localStorage.setItem(KEY,raw);return;}catch{}try{sessionStorage.setItem(KEY,raw);}catch{}
}
export function clearPendingClub(){memoryPending=null;try{localStorage.removeItem(KEY);}catch{}try{sessionStorage.removeItem(KEY);}catch{}}
export async function activatePendingClub(){
 const pending=readPendingClub();if(!pending)return null;
 try{const result=await request("gym/access/activate",{});clearPendingClub();return {status:"activated",gym:result.gym,alreadyMember:!!result.alreadyMember,pending};}
 catch(error){if(error.status===409||error.status===404){clearPendingClub();return {status:"expired",error,pending};}throw error;}
}
export function mountClubJoin(host,{account,onLogin=()=>{},onActivate=()=>{}}={}){
 if(!host)return;
 let pending=readPendingClub(),busy=false,message="",legacy=false;
 function draw(){
  if(!host.isConnected)return;
  host.innerHTML='<section class="panel stack"><h2>Подключение к клубу</h2>'+
   (pending?'<p class="muted">Код подтверждён для клуба <strong>'+esc(pending.gymName)+'</strong>. Код будет погашен только после успешного входа и активации членства.</p>'+
    (account&&!account.temporary?'<button type="button" class="button primary" data-join-activate '+(busy?'disabled':'')+'>Завершить подключение</button>':'<button type="button" class="button primary" data-join-login>Войти или создать аккаунт</button>')+
    '<button type="button" class="button quiet" data-join-reset '+(busy?'disabled':'')+'>Ввести другой код</button>':
    '<p class="muted">Введите одноразовый код из 6 символов: заглавные русские буквы и цифры.</p><form data-join-code class="stack"><label>Код приглашения<input name="code" autocomplete="off" inputmode="text" autocapitalize="characters" autocorrect="off" spellcheck="false" '+(legacy?'maxlength="32" placeholder="BM-XXXX-XXXX-XXXX-XXXX"':'pattern="(?=.*[0-9])(?=.*[А-Я])[АВГДЕЖИЙКЛМНПРСТУФХЦШЩЭЮЯ0-9]{6}" maxlength="6" placeholder="К7М2Р9"')+' required></label><button type="submit" class="button primary" '+(busy?'disabled':'')+'>Проверить код</button></form><button type="button" class="button quiet" data-join-legacy>'+(legacy?'Ввести новый короткий код':'У меня старый длинный код')+'</button>')+
   '<p class="error" role="alert" data-join-error>'+esc(message)+'</p><p class="muted">Код приглашения можно активировать в течение 30 дней с момента выпуска. После активации доступ к оборудованию действует без ограничения срока, пока администратор клуба его не отключит.</p><p class="muted">Если код не работает или срок его действия истёк, обратитесь к администратору клуба за новым.</p></section>';
 }
 host.addEventListener("input",e=>{if(e.target.matches('[data-join-code] input[name="code"]'))e.target.value=e.target.value.toLocaleUpperCase("ru-RU");});
 host.addEventListener("submit",async e=>{
  if(!e.target.matches("[data-join-code]"))return;e.preventDefault();if(busy)return;
  const code=String(new FormData(e.target).get("code")||"").trim();if(!code)return;
  busy=true;message="";draw();
  try{
   const prepared=await request("gym/access/prepare",{code});
   savePendingClub(prepared.gym,prepared.expiresAt);pending=readPendingClub();draw();
   if(account&&!account.temporary){const outcome=await onActivate();pending=readPendingClub();if(outcome?.status==="expired")message=outcome.error?.message||"Сессия входа истекла. Введите код снова.";draw();}else await onLogin();
  }catch(error){message=error.message||"Не удалось проверить код.";draw();}
  finally{busy=false;const submit=host.querySelector("[data-join-code] button");if(submit)submit.disabled=false;const activate=host.querySelector("[data-join-activate]");if(activate)activate.disabled=false;}
 });
 host.addEventListener("click",async e=>{
  if(e.target.closest("[data-join-legacy]")){if(!busy){legacy=!legacy;message="";draw();}return;}
  if(e.target.closest("[data-join-login]")){onLogin();return;}
  if(e.target.closest("[data-join-reset]")){if(busy)return;clearPendingClub();pending=null;message="";draw();return;}
  if(e.target.closest("[data-join-activate]")){if(busy)return;busy=true;message="";draw();try{const outcome=await onActivate();pending=readPendingClub();if(outcome?.status==="expired")message=outcome.error?.message||"Сессия входа истекла. Введите код снова.";draw();}catch(error){message=error.message||"Не удалось завершить подключение.";pending=readPendingClub();draw();}finally{busy=false;const activate=host.querySelector("[data-join-activate]");if(activate)activate.disabled=false;}}
 });
 draw();
}
