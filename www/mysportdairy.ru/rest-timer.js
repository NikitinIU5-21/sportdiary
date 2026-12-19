export const defaults={enabled:true,mode:"timer",seconds:90,auto:false,sound:true,vibration:false,compact:true};
export function clock(mode,seconds,now=Date.now()){
 return {mode,duration:seconds*1000,elapsed:0,started:null,done:false};
}
export function elapsed(c,now=Date.now()){return c.elapsed+(c.started===null?0:Math.max(0,now-c.started));}
export function remaining(c,now=Date.now()){return c.mode==="timer"?Math.max(0,c.duration-elapsed(c,now)):elapsed(c,now);}
export function adjustTimer(c,delta,now=Date.now()){if(c.mode!=="timer")return;c.duration=Math.max(elapsed(c,now),c.duration+delta*1000);c.done=false;}
import {formatTime,restMarkup} from "./rest-ui.js?v=3-collapse";
export {formatTime};
let config={...defaults}, state, key, host, compact, audio;
const collapseStorageKey="lift.rest.collapse.v1";
function readCompact(id,fallback){
 try{const saved=JSON.parse(sessionStorage.getItem(collapseStorageKey));if(saved?.id===id&&typeof saved.compact==="boolean")return saved.compact;}catch{}
 return fallback;
}
function saveCompact(){try{sessionStorage.setItem(collapseStorageKey,JSON.stringify({id:key,compact}));}catch{}}
function drawCompact(){
 host.classList.toggle("rest-collapsed",compact);
 const label=host.querySelector(".rest-head strong");
 if(label)label.textContent=compact?(state.mode==="timer"?"Таймер":"Секундомер"):"Отдых между подходами";
 const toggle=host.querySelector("[data-rest='compact']");
 if(toggle){toggle.textContent=compact?"Развернуть":"Свернуть";toggle.setAttribute("aria-expanded",String(!compact));toggle.setAttribute("aria-label",(compact?"Развернуть":"Свернуть")+" таймер отдыха");}
}
function motivation(event){if(typeof document!=="undefined")document.dispatchEvent(new CustomEvent("lift:rest",{detail:event}));}
function unlock(){if(!config.sound)return;try{const C=window.AudioContext||window.webkitAudioContext;if(C){audio??=new C();audio.resume().catch(()=>{});}}catch{}}
function signal(){if(config.sound&&audio?.state==="running"){try{const o=audio.createOscillator(),g=audio.createGain();o.connect(g);g.connect(audio.destination);g.gain.value=.12;o.frequency.value=880;o.start();o.stop(audio.currentTime+.4);}catch{}}if(config.vibration&&navigator.vibrate)navigator.vibrate([180,100,180]);}
function tick(){if(!state||!host?.isConnected)return;const now=Date.now();if(state.mode==="timer"&&state.started!==null&&remaining(state,now)===0){state.elapsed=state.duration;state.started=null;state.done=true;signal();motivation("ready");}
 host.classList.toggle("rest-finished",state.done);
 const d=host.querySelector("[data-rest-clock]");if(d)d.textContent=formatTime(remaining(state,now),state.mode);
 const status=host.querySelector("[data-rest-status]");if(status)status.textContent=state.done?"Отдых завершён":state.started===null?"Пауза / готов":"Идёт отсчёт";
 const start=host.querySelector("[data-rest='start']");if(start)start.textContent=state.started===null?"Старт":"Пауза";
}
function draw(){if(!host)return;host.innerHTML=restMarkup(state,compact,{live:true});drawCompact();tick();}
export function mountRest(container,settings,id){config={...defaults,...settings};if(!container||!config.enabled||!id){state=undefined;key=undefined;host=undefined;return;}if(key!==id){key=id;state=clock(config.mode,config.seconds);compact=readCompact(id,config.compact);}host=container;draw();}
export function autoRest(seconds){if(!state||!config.auto)return;unlock();state=clock(state.mode,seconds??state.duration/1000);state.started=Date.now();draw();motivation("rest");}
if(typeof document!=="undefined"){
document.addEventListener("click",e=>{const b=e.target.closest("[data-rest]");if(!b||!host?.contains(b)||!state)return;const a=b.dataset.rest;unlock();
 if(a==="compact"){compact=!compact;saveCompact();drawCompact();return;}
 if(a==="timer"||a==="stopwatch"){state=clock(a,state.duration/1000);}
 else if(a==="preset"||a==="custom"){const n=a==="preset"?Number(b.dataset.seconds):Number(host.querySelector("[data-rest-duration]").value);if(!Number.isInteger(n)||n<1||n>3600){host.querySelector("[data-rest-duration]")?.reportValidity();return;}state=clock("timer",n);}
 else if(a==="start"){if(state.started!==null){state.elapsed=elapsed(state);state.started=null;}else{if(state.done){state.elapsed=0;state.done=false;}state.started=Date.now();draw();motivation("rest");return;}}
 else if(a==="reset"){state=clock(state.mode,state.duration/1000);}
 else if(a==="adjust"){adjustTimer(state,Number(b.dataset.seconds));}
 draw();
});
setInterval(tick,200);
document.addEventListener("visibilitychange",tick);
}
