export const parseQrHash=value=>typeof value==="string"?(/^#gym-qr\/([0-9a-f]{32})$/.exec(value)?.[1]??null):null;
export const qrUrl=token=>/^[0-9a-f]{32}$/.test(token)?"https://mysportdiary.ru/#gym-qr/"+token:null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export async function mountQrCard(host,{token,signedIn=false,onLogin=()=>{},onExercise=()=>{}}){
 if(!host||!qrUrl(token))return;
 host.innerHTML='<section class="panel stack"><p role="status">Загрузка QR-паспорта…</p></section>';
 try{
  const response=await fetch("./api/gym/qr/public?token="+encodeURIComponent(token),{cache:"no-store",credentials:"same-origin",referrerPolicy:"no-referrer"});
  const data=await response.json();if(!response.ok)throw Error(data.error||"QR-паспорт недоступен.");
  if(!host.isConnected)return;
  host.innerHTML='<section class="panel stack"><small>'+esc(data.gym)+' · '+esc(data.code)+'</small><h1>'+esc(data.name)+'</h1><p class="muted">'+esc(data.brand+" "+data.model)+'</p><p>'+esc(data.zone)+' · '+esc(data.resistance)+'</p><p>'+esc(data.groups.join(" · "))+'</p>'+
   '<div class="exercise-gallery">'+Array.from({length:Math.min(5,data.photoCount||0)},(_,i)=>'<img loading="lazy" referrerpolicy="no-referrer" src="./api/gym/qr/photo?token='+token+'&amp;position='+i+'" alt="'+esc(data.name+" · фото "+(i+1))+'">').join("")+'</div>'+
   (data.setup?'<h2>Как настроить тренажёр</h2><p>'+esc(data.setup)+'</p>':'')+'<h2>Упражнения</h2>'+
   (data.exercises.length?data.exercises.map(e=>'<article class="record stack"><h3>'+esc(e.name)+'</h3><p>'+esc(e.description)+'</p>'+(signedIn?'<button type="button" class="button" data-qr-exercise="'+esc(e.id)+'">Открыть упражнение</button>':'')+'</article>').join(""):'<p class="muted">Подтверждённых упражнений пока нет.</p>')+
   (!signedIn?'<h2>Следи за своим прогрессом</h2><p>Записывай подходы и рабочие веса бесплатно.</p><button class="button primary" type="button" data-qr-auth="register">Начать вести дневник бесплатно</button><button type="button" class="button" data-qr-auth="login">У меня уже есть аккаунт</button>':'<a class="button" href="#gym">К оборудованию зала</a>')+'</section>';
  host.addEventListener("click",e=>{const auth=e.target.closest("[data-qr-auth]"),exercise=e.target.closest("[data-qr-exercise]");if(auth)onLogin(auth.dataset.qrAuth);if(exercise&&data.exercises.some(x=>x.id===exercise.dataset.qrExercise))onExercise(exercise.dataset.qrExercise);});
 }catch(e){if(host.isConnected){host.innerHTML='<section class="panel stack"><h1>QR-паспорт недоступен</h1><p>Ссылка неактивна, материалы закрыты или нет соединения.</p><a class="button" href="#overview">В дневник</a></section>';}}
}
