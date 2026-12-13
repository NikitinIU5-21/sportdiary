// Camera access is user-initiated. No stream or temporary picture is uploaded
// until the captured JPEG is handed to the existing protected photo draft form.
const labels={front:"Анфас",side:"В профиль",back:"Со спины"};
const poseHelp={front:"Встань лицом к камере, руки немного отведены.",side:"Повернись боком, стой прямо, руки расслаблены.",back:"Повернись спиной, руки немного отведены."};
export function mountPhotoCamera(form){
 if(!form||!form.querySelector(".photo-fields"))return;
 let dialog=null;
 form.addEventListener("click",ev=>{
  const button=ev.target.closest("[data-photo-camera]");if(!button||dialog)return;
  const pose=button.dataset.photoCamera,input=form.elements["photo-"+pose];if(!input||!Object.hasOwn(labels,pose))return;
  if(!navigator.mediaDevices?.getUserMedia||typeof HTMLDialogElement==="undefined"||typeof DataTransfer==="undefined"){
   input.setAttribute("capture","environment");input.click();return;
  }
  dialog=document.createElement("dialog");dialog.className="body-photo-camera";
  dialog.innerHTML='<div class="stack"><div class="actions"><strong>'+labels[pose]+'</strong><button type="button" class="button" data-close>Закрыть</button></div><p>'+poseHelp[pose]+' Помести голову и стопы в контур.</p><div class="camera-preview"><video autoplay muted playsinline></video><svg viewBox="0 0 120 160" aria-hidden="true"><g fill="none" stroke="#f8d45c" stroke-width="2" stroke-dasharray="4 4"><ellipse cx="60" cy="25" rx="'+(pose==="side"?11:15)+'" ry="17"/><path d="'+(pose==="side"?"M55 42 Q46 53 49 75 L52 97 L50 151 M65 42 Q75 55 71 75 L65 97 L65 151 M52 59 L43 96 M67 59 L76 96":"M45 43 Q22 48 19 80 L16 103 M75 43 Q98 48 101 80 L104 103 M45 43 L40 82 L45 98 L43 150 M75 43 L80 82 L75 98 L77 150 M45 98 L60 96 L75 98 M43 150 H32 M77 150 H88")+'"/><path d="M8 151 H112"/></g></svg><output data-countdown></output></div><p role="status" data-camera-status></p><div class="actions"><button type="button" class="button" data-switch>Сменить камеру</button><button type="button" class="button primary" data-shot disabled>Снимок</button><button type="button" class="button" data-timer disabled>Таймер 10 с</button><button type="button" class="button" data-native>Камера телефона</button></div></div>';
  form.append(dialog);const d=dialog,v=d.querySelector("video"),status=d.querySelector("[data-camera-status]"),shot=d.querySelector("[data-shot]"),timerButton=d.querySelector("[data-timer]"),counter=d.querySelector("[data-countdown]");let stream=null,seq=0,facing="environment",timer=null,disposed=false,capturing=false;
  function cancelTimer(){clearInterval(timer);timer=null;counter.textContent="";timerButton.textContent="Таймер 10 с";}
  function stopStream(){stream?.getTracks().forEach(t=>t.stop());stream=null;v.srcObject=null;}
  const observer=new MutationObserver(()=>{if(!d.isConnected||!form.isConnected)dispose();});
  const visibility=()=>{if(document.hidden)close();};
  function dispose(){if(disposed)return;disposed=true;seq++;cancelTimer();stopStream();observer.disconnect();document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",close);d.remove();dialog=null;}
  function close(){if(d.open)d.close();dispose();}
  async function start(){cancelTimer();const token=++seq;stopStream();shot.disabled=timerButton.disabled=true;status.textContent="Запрашиваем доступ к камере…";try{
   const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:1920}},audio:false});
   if(disposed||token!==seq){next.getTracks().forEach(t=>t.stop());return;}
   stream=next;v.srcObject=next;await v.play();if(disposed||token!==seq)return;
   shot.disabled=timerButton.disabled=false;status.textContent="Камера готова.";
  }catch{if(!disposed&&token===seq){stopStream();status.textContent="Не удалось открыть камеру. Используй «Камера телефона» или загрузку из галереи.";}}}
  async function capture(){if(capturing||disposed||!stream||!v.videoWidth||!v.videoHeight)return;capturing=true;cancelTimer();shot.disabled=timerButton.disabled=true;try{
   const scale=Math.min(1,1200/Math.max(v.videoWidth,v.videoHeight)),canvas=document.createElement("canvas");canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);canvas.getContext("2d").drawImage(v,0,0,canvas.width,canvas.height);
   const blob=await new Promise(r=>canvas.toBlob(r,"image/jpeg",.85));if(disposed)return;if(!blob)throw Error("capture");
   const dt=new DataTransfer();dt.items.add(new File([blob],pose+".jpg",{type:"image/jpeg"}));input.files=dt.files;close();input.dispatchEvent(new Event("change",{bubbles:true}));
  }catch{if(!disposed){status.textContent="Снимок не получился. Повтори или загрузи из галереи.";shot.disabled=timerButton.disabled=false;capturing=false;}}}
  d.addEventListener("close",dispose);d.addEventListener("cancel",e=>{e.preventDefault();close();});
  observer.observe(document.documentElement,{childList:true,subtree:true});document.addEventListener("visibilitychange",visibility);window.addEventListener("pagehide",close);
  d.querySelector("[data-close]").onclick=close;d.querySelector("[data-switch]").onclick=()=>{if(capturing)return;facing=facing==="environment"?"user":"environment";start();};
  d.querySelector("[data-native]").onclick=()=>{close();input.setAttribute("capture","environment");input.click();};
  shot.onclick=capture;timerButton.onclick=()=>{if(timer){cancelTimer();return;}let left=10;counter.textContent=left;timerButton.textContent="Отменить";timer=setInterval(()=>{left--;counter.textContent=left||"";if(left<=0){cancelTimer();capture();}},1000);};
  try{d.showModal();start();}catch{dispose();input.setAttribute("capture","environment");input.click();}
 });
 for(const input of form.querySelectorAll('input[type="file"]'))input.addEventListener("pointerdown",()=>input.removeAttribute("capture"));
}
