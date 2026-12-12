export const defaults={enabled:true,mode:"timer",seconds:90,auto:false,sound:true,vibration:false,compact:true};
export function clock(mode,seconds,now=Date.now()){
 return {mode,duration:seconds*1000,elapsed:0,started:null,done:false};
}
export function elapsed(c,now=Date.now()){return c.elapsed+(c.started===null?0:Math.max(0,now-c.started));}
export function remaining(c,now=Date.now()){return c.mode==="timer"?Math.max(0,c.duration-elapsed(c,now)):elapsed(c,now);}
export function adjustTimer(c,delta,now=Date.now()){if(c.mode!=="timer")return;c.duration=Math.max(elapsed(c,now),c.duration+delta*1000);c.done=false;}
export function formatTime(ms,mode){const s=mode==="timer"?Math.ceil(ms/1000):Math.floor(ms/1000);return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}
let config={...defaults}, state, key, host, compact, audio;
function motivation(event){if(typeof document!=="undefined")document.dispatchEvent(new CustomEvent("lift:rest",{detail:event}));}
function unlock(){if(!config.sound)return;try{const C=window.AudioContext||window.webkitAudioContext;if(C){audio??=new C();audio.resume().catch(()=>{});}}catch{}}
function signal(){if(config.sound&&audio?.state==="running"){try{const o=audio.createOscillator(),g=audio.createGain();o.connect(g);g.connect(audio.destination);g.gain.value=.12;o.frequency.value=880;o.start();o.stop(audio.currentTime+.4);}catch{}}if(config.vibration&&navigator.vibrate)navigator.vibrate([180,100,180]);}
function tick(){if(!state||!host?.isConnected)return;const now=Date.now();if(state.mode==="timer"&&state.started!==null&&remaining(state,now)===0){state.elapsed=state.duration;state.started=null;state.done=true;signal();motivation("ready");}
 const d=host.querySelector("[data-rest-clock]");if(d)d.textContent=formatTime(remaining(state,now),state.mode);
 const status=host.querySelector("[data-rest-status]");if(status)status.textContent=state.done?"Отдых завершён":state.started===null?"Пауза / готов":"Идёт отсчёт";
 const start=host.querySelector("[data-rest='start']");if(start)start.textContent=state.started===null?"Старт":"Пауза";
}
function draw(){if(!host)return;host.classList.toggle("rest-compact",compact);host.innerHTML=`<div class="rest-head"><strong>Отдых между подходами</strong><button type="button" data-rest="compact" aria-label="Развернуть или свернуть">${compact?"Развернуть":"Свернуть"}</button></div>
 <div class="rest-modes"><button type="button" data-rest="timer" aria-pressed="${state.mode==="timer"}">Таймер</button><button type="button" data-rest="stopwatch" aria-pressed="${state.mode==="stopwatch"}">Секундомер</button></div>
 <div class="rest-clock" data-rest-clock></div><small data-rest-status role="status"></small>
 <div class="rest-presets">${state.mode==="timer"?[30,60,90,120,180].map(s=>`<button type="button" data-rest="preset" data-seconds="${s}">${s} с</button>`).join("")+'<label>Секунды <input data-rest-duration type="number" min="1" max="3600" inputmode="numeric"></label><button type="button" data-rest="custom">Установить</button>':""}</div>
 <div class="rest-actions"><button class="rest-start" type="button" data-rest="start">Старт</button><button type="button" data-rest="reset">Сброс</button>${state.mode==="timer"?[-30,-15,-5,5,15,30].map(s=>`<button type="button" data-rest="adjust" data-seconds="${s}">${s>0?"+":""}${s} с</button>`).join(""):""}</div>`;tick();}
export function mountRest(container,settings,id){config={...defaults,...settings};if(!container||!config.enabled||!id){state=undefined;key=undefined;host=undefined;return;}if(key!==id){key=id;state=clock(config.mode,config.seconds);compact=config.compact;}host=container;draw();}
export function autoRest(seconds){if(!state||!config.auto)return;unlock();state=clock(state.mode,seconds??state.duration/1000);state.started=Date.now();draw();motivation("rest");}
if(typeof document!=="undefined"){
document.addEventListener("click",e=>{const b=e.target.closest("[data-rest]");if(!b||!host?.contains(b)||!state)return;const a=b.dataset.rest;unlock();
 if(a==="compact"){compact=!compact;draw();return;}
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
