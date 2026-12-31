import {setupChecklistHTML} from './gym-setup.js?v=1';
import {qrAnalyticsContext,acceptQrAnalytics,clearQrAnalytics,qrAnalyticsEvent} from "./gym-qr-analytics.js?v=1";
export const clubJoinReturnQrKey="lift.club.join.return.qr.v1";
export const parseQrHash=value=>typeof value==="string"?(/^#gym-qr\/([0-9a-f]{32})$/.exec(value)?.[1]??null):null;
export const qrUrl=token=>typeof token==="string"&&/^[0-9a-f]{32}$/.test(token)?"https://mysportdiary.ru/#gym-qr/"+token:null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function clubPromoHTML(p){
 if(!p||typeof p.title!=="string"||typeof p.body!=="string"||typeof p.cta!=="string")return "";
 let link="";try{const u=new URL(p.link);if(u.protocol==="https:"&&!u.username&&!u.password)link=u.href;}catch{}
 return '<aside class="record stack" aria-label="Персональные тренировки"><small class="muted">Услуги клуба</small><h2>'+esc(p.title)+'</h2><p>'+esc(p.body)+'</p>'+(link?'<a class="button" rel="noopener noreferrer" referrerpolicy="no-referrer" href="'+esc(link)+'">'+esc(p.cta)+'</a>':'<p><strong>'+esc(p.cta)+'</strong></p>')+(p.contact?'<p class="muted">'+esc(p.contact)+'</p>':'')+'</aside>';
}
export function bindPromoMetrics(host,context,send){
 const card=host.querySelector('aside[aria-label="Персональные тренировки"]');if(!card)return;
 const label=document.createElement("label");label.className="gym-check";
 const check=document.createElement("input");check.type="checkbox";
 label.append(check,document.createTextNode("Разрешить обезличенную статистику рекламы (необязательно)"));card.append(label);
 let counted=false,visible=false;
 const emit=event=>{if(check.checked)Promise.resolve(send({...context,event,consent:true})).catch(()=>{});};
 const impression=()=>{if(check.checked&&visible&&!counted){counted=true;emit("impression");}};
 check.addEventListener("change",impression);
 if(typeof IntersectionObserver==="function"){
  const observer=new IntersectionObserver(entries=>{if(!card.isConnected){observer.disconnect();return;}visible=entries.some(e=>e.isIntersecting&&e.intersectionRatio>=0.5);impression();},{threshold:0.5});
  observer.observe(card);
 }else{visible=true;}
 card.addEventListener("click",e=>{if(e.target.closest("a"))emit("click");});
}
export async function fetchQrCard(token){
 if(!qrUrl(token))throw Error("Некорректный QR.");
 const response=await fetch("./api/gym/qr/public?token="+encodeURIComponent(token),{cache:"no-store",credentials:"same-origin",referrerPolicy:"no-referrer"});
 const data=await response.json();if(!response.ok)throw Error(data.error||"QR-паспорт недоступен.");return data;
}
export async function mountQrCard(host,{token,signedIn=false,onLogin=()=>{},onExercise=()=>{},onAdd=()=>{},draftChoices=[],previous=()=>[],available=()=>true}){
 if(!host||!qrUrl(token))return;
 host.innerHTML='<section class="panel stack"><p role="status">Загрузка QR-паспорта…</p></section>';
 try{
  const data=await fetchQrCard(token);if(!host.isConnected)return;
  if(data.analyticsEnabled!==true)clearQrAnalytics();
  const target=signedIn&&data.exercises.length?'<label>В какую тренировку<select data-qr-target>'+(draftChoices.length?'<option value="">Выбрать тренировку</option>':'')+draftChoices.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.label)+'</option>').join("")+'<option value="new">Новая тренировка</option></select></label><p class="muted">Предыдущие результаты — подсказка. Новый подход начнётся с пустых значений.</p>':'';
  const exerciseHtml=e=>{
   const prior=signedIn?previous(e.id):[];
   return '<article class="record stack"><h3>'+esc(e.name)+'</h3><p>'+esc(e.description)+'</p>'+setupChecklistHTML(e)+
    (signedIn?'<p class="muted">'+(prior.length?'Предыдущие подходы: '+prior.map(esc).join(" · "):"Предыдущих результатов пока нет.")+'</p>'+
     (available(e.id)?'<button type="button" class="button primary" data-qr-add="'+esc(e.id)+'" '+(draftChoices.length?"disabled":"")+'>Добавить в тренировку</button><button type="button" class="button" data-qr-exercise="'+esc(e.id)+'">Открыть упражнение</button>':'<p class="muted">Упражнение отсутствует в текущем каталоге. Обнови дневник.</p>'):"")+'</article>';
  };
  const category=data.category==="dumbbell"||data.category==="standard_loadable_plate";
  const inventory=category?'<h2>В наличии</h2><p>'+esc(data.quantity)+' шт.</p><div class="stack">'+(Array.isArray(data.weights)?data.weights:[]).map(w=>'<div class="record">'+esc(Number(w.weightKg).toLocaleString("ru-RU"))+' кг · '+esc(w.quantity)+' шт.</div>').join("")+'</div>':'';
  host.innerHTML='<section class="panel stack"><small>'+esc(data.gym)+(category?'':' · '+esc(data.code))+'</small><h1>'+esc(data.name)+'</h1>'+inventory+(category?'':'<p class="muted">'+esc(data.brand+" "+data.model)+'</p><p>'+esc(data.zone)+' · '+esc(data.resistance)+'</p><p>'+esc(data.groups.join(" · "))+'</p>')+
   '<div class="exercise-gallery">'+Array.from({length:Math.min(5,data.photoCount||0)},(_,i)=>'<img loading="lazy" referrerpolicy="no-referrer" src="./api/gym/qr/photo?token='+token+'&amp;position='+i+'" alt="'+esc(data.name+" · фото "+(i+1))+'">').join("")+'</div>'+
   (data.setup?'<h2>Инструкция клуба по настройке</h2><p>'+esc(data.setup)+'</p>':'')+clubPromoHTML(data.promotion)+'<h2>Упражнения</h2>'+target+
   (data.exercises.length?data.exercises.map(exerciseHtml).join(""):'<p class="muted">Подтверждённых упражнений пока нет.</p>')+
   (!signedIn?'<h2>Следи за своим прогрессом</h2><p>Записывай подходы и рабочие веса бесплатно.</p><button class="button primary" type="button" data-qr-auth="register">Начать вести дневник бесплатно</button><button type="button" class="button" data-qr-auth="login">У меня уже есть аккаунт</button><h2>Подключение к клубу</h2><p class="muted">Есть код приглашения от администратора? Подключи клуб, чтобы он появился в разделе «Мой зал».</p><button type="button" class="button" data-qr-join>Подключить клуб</button>'+(data.analyticsEnabled===true?'<label class="gym-check"><input type="checkbox" data-qr-analytics-consent '+(qrAnalyticsContext(token)?'checked':'')+'><span>Разрешить статистику открытий, переходов к регистрации и новых аккаунтов. Необязательно.</span></label><small>Без согласия карточка и регистрация работают так же. В отчёте только суммы по тренажёрам и дням, без логинов и идентификаторов аккаунтов. QR-контекст в этой вкладке действует до 30 минут. Технический ограничитель запросов использует кратковременный хеш IP-адреса отдельно от отчёта. Отказ прекращает дальнейший учёт, уже добавленные суммы не пересчитываются.</small>':''):'<a class="button" href="#gym">К оборудованию зала</a>')+'<p data-qr-error class="error" role="alert"></p></section>';
  bindPromoMetrics(host,{placement:"qr",token},body=>fetch("./api/gym/promo/qr-event",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),keepalive:true}));
  let adding=false;
  if(!signedIn&&data.analyticsEnabled===true&&qrAnalyticsContext(token))void qrAnalyticsEvent(token,"open");
  host.addEventListener("change",e=>{if(e.target.matches("[data-qr-analytics-consent]")){if(e.target.checked){acceptQrAnalytics(token);void qrAnalyticsEvent(token,"open");}else clearQrAnalytics();return;}if(e.target.matches("[data-qr-target]")&&!adding)host.querySelectorAll("[data-qr-add]").forEach(b=>b.disabled=!e.target.value);});
  host.addEventListener("click",async e=>{
   const join=e.target.closest("[data-qr-join]");
   if(join&&!signedIn){
    try{if(parseQrHash("#gym-qr/"+token)===token)sessionStorage.setItem(clubJoinReturnQrKey,JSON.stringify({token,createdAt:Date.now()}));}catch{}
    if(location.hash!=="#club-join")location.hash="#club-join";
    return;
   }
   const auth=e.target.closest("[data-qr-auth]"),exercise=e.target.closest("[data-qr-exercise]"),add=e.target.closest("[data-qr-add]");
   if(auth){if(data.analyticsEnabled===true&&auth.dataset.qrAuth==="register")void qrAnalyticsEvent(token,"signup-click");onLogin(auth.dataset.qrAuth);}
   if(exercise&&data.exercises.some(x=>x.id===exercise.dataset.qrExercise))onExercise(exercise.dataset.qrExercise);
   if(!add||adding||!signedIn||!data.exercises.some(x=>x.id===add.dataset.qrAdd)||!available(add.dataset.qrAdd))return;
   const choice=host.querySelector("[data-qr-target]")?.value;
   if(choice!=="new"&&!draftChoices.some(d=>d.id===choice))return;
   adding=true;host.querySelectorAll("[data-qr-add]").forEach(b=>b.disabled=true);
   try{await onAdd(add.dataset.qrAdd,choice);}catch(error){if(host.isConnected)host.querySelector("[data-qr-error]").textContent=error.message||"Не удалось добавить упражнение.";}finally{adding=false;if(host.isConnected)host.querySelectorAll("[data-qr-add]").forEach(b=>b.disabled=!host.querySelector("[data-qr-target]")?.value);}
  });
 }catch(e){if(host.isConnected){const unavailable=e?.message==="Этот тренажёр временно недоступен.";host.innerHTML='<section class="panel stack"><h1>'+(unavailable?'Тренажёр временно недоступен':'QR-паспорт недоступен')+'</h1><p>'+(unavailable?'Администратор клуба временно снял подтверждение наличия оборудования. QR-код сохранён; карточка снова откроется после подтверждения.':'Ссылка неактивна, материалы закрыты или нет соединения.')+'</p><a class="button" href="#overview">В дневник</a></section>';}}
}
