import {request} from "./account.js?v=20261203-coach";
const labels={enabled:"Включить push-уведомления",upcoming:"Предстоящие тренировки",assigned:"Назначения тренера",changes:"Изменения плана",missed:"Пропущенные тренировки",achievements:"Достижения и уровни",measurements:"Напоминания о замерах",comments:"Комментарии тренера",quiet:"Не беспокоить"};
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
export function mountPush(host){if(!host)return;
 request("push/settings").then(({settings,publicKey})=>{
 if(!host.isConnected)return;
 host.innerHTML='<h2>Уведомления</h2><form class="stack" data-push-form>'+Object.entries(labels).map(([k,l])=>'<label class="body-check"><input type="checkbox" name="'+k+'" '+(settings[k]?"checked":"")+'>'+l+'</label>').join("")+'<label>Время напоминания о тренировке<input name="reminderTime" type="time" value="'+settings.reminderTime+'" required></label><label>Не беспокоить с<input name="quietStart" type="time" value="'+settings.quietStart+'" required></label><label>До<input name="quietEnd" type="time" value="'+settings.quietEnd+'" required></label><small>Часовой пояс: Москва. На iPhone установи дневник на главный экран. Системное разрешение запрашивается только при включении.</small><button class="button primary" type="submit">Сохранить уведомления</button><p role="status"></p></form>';
 const f=host.querySelector("form"),status=f.querySelector("[role=status]");
 const toggle=()=>{for(const i of f.querySelectorAll("input"))if(i.name!=="enabled")i.disabled=!f.elements.enabled.checked;};
 // Disabling leaves hidden preferences unchanged.
 toggle();f.elements.enabled.addEventListener("change",toggle);
 f.addEventListener("submit",async e=>{e.preventDefault();const b=f.querySelector("button");b.disabled=true;try{
 const s={};for(const k of Object.keys(settings))s[k]=typeof settings[k]==="boolean"?f.elements[k].checked:f.elements[k].value;
 let sub=null;
 if(s.enabled){if(!publicKey||!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window))throw new Error("Push не поддерживаются или ещё не настроены.");if(await Notification.requestPermission()!=="granted")throw new Error("Разрешение на уведомления не получено.");const reg=await navigator.serviceWorker.ready;sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(publicKey)});}
 await request("push/settings",{settings:s,subscription:sub?.toJSON()});
 if(!s.enabled&&"serviceWorker" in navigator){const r=await navigator.serviceWorker.getRegistration();await (await r?.pushManager.getSubscription())?.unsubscribe();}
 status.textContent="Настройки сохранены.";
 }catch(err){status.textContent=err.message;}finally{b.disabled=false;}});
 }).catch(e=>{if(host.isConnected)host.textContent=e.message;});
}
