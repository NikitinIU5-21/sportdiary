import {buildBreathingAtlas} from './breathing-pilot.js';
import {buildRestGestureAtlas} from './rest-gesture-pilot.js';
import {buildGaitAtlas} from './gait-atlas-pilot.js';
import {buildClapAtlas} from './clap-pilot.js';
import {buildLiveFullArmAtlas,buildLandmarkWaveAtlas} from './full-arm-pilot.js?v=1';
import {buildLiveArmAtlas} from './arm-pilot.js?v=1';
import {buildLiveWristAtlas} from './wrist-pilot.js?v=2';
import {motions} from './motions.js?v=1';
import {heroes} from './preferences.js?v=3';
import {poseAtlases,registeredPoseLayout,neutralRegistration} from './pose-atlas-manifest.js?v=9';
// Full-frame transparent sheets: no per-limb transforms or recoloring.
export function validatePoseTrack(hero,outfit,name,raw){
 if(!Number.isInteger(hero)||hero<0||hero>=heroes.length||!Number.isInteger(outfit)||outfit<0||outfit>6||!Object.hasOwn(motions,name)||!raw||raw.approved!==true)return null;
 if(raw.src!=='/character/poses/h'+hero+'-o'+outfit+'-'+name+'.webp')return null;
 const {width,height,cols,rows,frames,fps}=raw;
 if(![width,height,cols,rows,frames,fps].every(Number.isInteger)||width<64||width>640||height<64||height>900||cols<1||rows<1||width*cols>4096||height*rows>4096||frames<3||frames>48||frames>cols*rows||fps<2||fps>24)return null;
 const playback=raw.playback??'loop';
 const facing=raw.facing??'front';if(!['front','right','left'].includes(facing))return null;
 if(!['loop','once'].includes(playback))return null;
 const sequence=raw.sequence??Array.from({length:frames},(_,i)=>i);
 if(!Array.isArray(sequence)||sequence.length<3||sequence.length>96||sequence.some(n=>!Number.isInteger(n)||n<0||n>=frames)||new Set(sequence).size!==frames)return null;
 const offsetsX=raw.offsetsX??Array(frames).fill(0);
 if(!Array.isArray(offsetsX)||offsetsX.length!==frames||offsetsX.some(v=>!Number.isInteger(v)||Math.abs(v)>Math.min(32,width/10)))return null;
 return {src:raw.src,width,height,cols,rows,frames,fps,playback,facing,sequence:sequence.slice(),offsetsX:offsetsX.slice()};
}
export function lookupPoseTrack(hero,outfit,name,registry=poseAtlases){const source=registry===poseAtlases&&name==='breathe'?'nod':name;return validatePoseTrack(hero,outfit,source,registry[hero+':'+outfit]?.[source]);}
export function poseFrame(track,ms){
 const sequence=track.sequence??Array.from({length:track.frames},(_,i)=>i);
 const index=Math.max(0,Math.floor((Number.isFinite(ms)?ms:0)*track.fps/1000));
 const step=track.playback==='once'?Math.min(index,sequence.length-1):index%sequence.length;
 const n=sequence[step];return {n,x:(n%track.cols)*track.width,y:Math.floor(n/track.cols)*track.height};
}
export function poseFinished(track,ms){return track.playback==='once'&&ms>=((track.sequence?.length??track.frames)-1)*1000/track.fps;}
// The last measured travel interval ends at the next contact pose, not at
// the preceding passing pose. Sample that exact boundary once and hold it;
// never advance further into a new cycle. Times are source milliseconds.
export function posePlaybackSample(track,ms,endAt=null){
 const time=Math.max(0,Number.isFinite(ms)?ms:0);
 if(Number.isFinite(endAt)&&endAt>0){
  return {ms:Math.min(time,endAt),finished:time>=endAt};
 }
 return {ms:time,finished:poseFinished(track,time)};
}
// Source time for a stride driven by the container's Web Animations clock.
export function travelSourceTime(offset,rate,elapsed){
 return offset+Math.max(0,Number.isFinite(elapsed)?elapsed:0)*rate;
}
// Only remove faint matte specks more than four source pixels away from
// stronger coverage. Preserve opaque art, shadows close to the contour,
// colours and geometry. Inspect each cell separately to avoid atlas bleed.
export function cleanIsolatedMatte(data,width,height){
 const remove=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4+3,a=data[i];if(a===0||a>48)continue;
  let near=false;
  for(let yy=Math.max(0,y-4);yy<=Math.min(height-1,y+4)&&!near;yy++)
   for(let xx=Math.max(0,x-4);xx<=Math.min(width-1,x+4);xx++)
    if(data[(yy*width+xx)*4+3]>64){near=true;break;}
  if(!near)remove.push(i);
 }
 for(const i of remove){data[i-3]=data[i-2]=data[i-1]=data[i]=0;}
 return remove.length;
}
// The classic hero's fourth raised-hand cell has a small detached patch
// above the hand. Only clear a measured box if its entire boundary is clear.
// Never erase a connected hand, head, or other body part; refuse large areas.
export function cleanDetachedPatch(data,width,height,{left,top,right,bottom}){
 if(![left,top,right,bottom].every(Number.isInteger)||left<1||top<1||right>=width-1||bottom>=height-1||right<=left||bottom<=top)return 0;
 let count=0,strong=0;
 for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
  const a=data[(y*width+x)*4+3];
  if((x===left||x===right||y===top||y===bottom)&&a>16)return 0;
  if(a){count++;if(a>64)strong++;}
 }
 if(!strong||strong>400||count>650)return 0;
 for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
  const i=(y*width+x)*4;data[i]=data[i+1]=data[i+2]=data[i+3]=0;
 }
 return count;
}
export const classicWavePatch=Object.freeze({left:115,top:5,right:134,bottom:43});
function cleanGestureSheet(sheet,track){
 const classicWave=track.src==='/character/poses/h0-o0-wave.webp'&&track.width===320&&track.height===400;
 if((!classicWave&&!/-(clap|watch|water)\.webp$/.test(track.src))||sheet.width!==track.width*track.cols||sheet.height!==track.height*track.rows)return sheet;
 const copy=document.createElement('canvas');copy.width=sheet.width;copy.height=sheet.height;
 const ctx=copy.getContext('2d',{willReadFrequently:true});if(!ctx)return sheet;
 ctx.drawImage(sheet,0,0);
 let changed=0;
 for(let n=0;n<track.frames;n++){
  const x=(n%track.cols)*track.width,y=Math.floor(n/track.cols)*track.height;
  const pixels=ctx.getImageData(x,y,track.width,track.height);
  const count=classicWave?(n===4?cleanDetachedPatch(pixels.data,track.width,track.height,classicWavePatch):0):cleanIsolatedMatte(pixels.data,track.width,track.height);
  if(count){ctx.putImageData(pixels,x,y);changed+=count;}
 }
 return changed?copy:sheet;
}
const loadSheet=src=>new Promise((resolve,reject)=>{
 const img=new Image();
 const finish=ok=>{
  clearTimeout(timer);img.onload=img.onerror=null;
  if(ok)resolve(img);
  else{img.removeAttribute('src');reject(Error('Pose image unavailable'));}
 };
 const timer=setTimeout(()=>finish(false),4500);
 img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=src;
});
export function createPoseAtlasPlayer(canvas,{registry=poseAtlases,load=loadSheet,show=()=>{},hide=()=>{},register=false,wavePilot=false,clapPilot=false,gaitPilot=false,restPilot=false,breathPilot=false}={}){
 let frame=0,token=0,alive=true,active=null,last=-1,started=0,direction='right',pausedAt=null,waiting=false,handoff=null;
 const ctx=canvas.getContext("2d",{alpha:true});const cache=new Map(),layouts=new WeakMap(),wristSheets=new WeakMap(),clapSheets=new WeakMap(),gaitSheets=new WeakMap(),restSheets=new WeakMap(),breathSheets=new WeakMap();
 function cancelHandoff(){const old=handoff;handoff=null;old?.cancel();canvas.style.removeProperty('opacity');delete canvas.dataset.handoff;}
 function stop(){cancelHandoff();token++;cancelAnimationFrame(frame);frame=0;active=null;last=-1;pausedAt=null;waiting=false;canvas.hidden=true;canvas.dataset.mirror='false';delete canvas.dataset.rate;delete canvas.dataset.frame;delete canvas.dataset.segmentEnd;delete canvas.dataset.clock;delete canvas.dataset.registered;delete canvas.dataset.wavePilot;delete canvas.dataset.waveVariant;delete canvas.dataset.clapVariant;delete canvas.dataset.gaitVariant;delete canvas.dataset.restVariant;delete canvas.dataset.breathVariant;hide();}
 function setDirection(next){direction=next==='left'?'left':'right';canvas.dataset.mirror=String(!!active&&active.track.facing!=='front'&&active.track.facing!==direction);}
 function draw(ms){if(!active||!ctx)return null;const p=poseFrame(active.track,ms);if(last!==p.n){last=p.n;canvas.dataset.frame=String(p.n);const {width,height}=active.track,l=active.layout;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(active.sheet,p.x,p.y,width,height,l.x+active.track.offsetsX[p.n]*l.scale,l.y,width*l.scale,height*l.scale);}return p.n;}
 function loop(t){frame=0;if(!alive||!active||active.external||document.hidden)return;const sample=posePlaybackSample(active.track,(t-started)*active.rate,active.endAt);draw(sample.ms);if(!sample.finished)frame=requestAnimationFrame(loop);}
 function sheetFor(track){
  let task=cache.get(track.src);
  if(task){cache.delete(track.src);cache.set(track.src,task);return task;}
  task=Promise.resolve().then(()=>load(track.src)).then(sheet=>cleanGestureSheet(sheet,track));cache.set(track.src,task);
  task.catch(()=>{if(cache.get(track.src)===task)cache.delete(track.src);});
  if(cache.size>3)cache.delete(cache.keys().next().value);
  return task;
 }
 // A turn is a one-canvas dip, not a crossfade between two silhouettes.
 // Bound the wait even if a browser stops its animation clock in a hidden tab.
 async function fadePose(from,to,duration,phase){
  if(document.hidden||typeof canvas.animate!=='function'){canvas.style.removeProperty('opacity');return;}
  let anim,timer;
  try{
   anim=canvas.animate([{opacity:from},{opacity:to}],{duration,easing:'ease-in-out',fill:'forwards'});
   handoff=anim;canvas.dataset.handoff=phase;
   await Promise.race([anim.finished,new Promise(resolve=>{timer=setTimeout(resolve,duration+80);})]);
  }catch{}finally{
   clearTimeout(timer);
   if(anim&&handoff===anim){
    // Commit the outgoing endpoint BEFORE cancelling its filled animation.
    // The following pose starts at the same opacity, with no full-opacity flash.
    if(phase==='out')canvas.style.opacity=String(to);
    else canvas.style.removeProperty('opacity');
    handoff=null;anim?.cancel();delete canvas.dataset.handoff;
   }else if(!anim&&phase==='in'){canvas.style.removeProperty('opacity');}
  }
 }
 // Calibrate the complete track once against its first pose. Never scale
 // individual frames independently: raised arms must not shrink the body.
 function layoutFor(sheet,track,hero,name){
  if(!register)return {width:track.width,height:track.height,x:0,y:0,scale:1};
  if(layouts.has(sheet))return layouts.get(sheet);
  const target=neutralRegistration[hero];if(!target)return null;
  let top,bottom;
  if(name==='walk'&&track.width===320&&track.height===400){
   top=target.walkTop;bottom=target.walkBottom;
  }else{
   const probe=document.createElement('canvas');probe.width=track.width;probe.height=track.height;
   const pc=probe.getContext('2d',{willReadFrequently:true});if(!pc)return null;
   const p=poseFrame(track,0);pc.drawImage(sheet,p.x,p.y,track.width,track.height,0,0,track.width,track.height);
   const pixels=pc.getImageData(0,0,track.width,track.height).data;
   top=track.height;bottom=0;
   for(let y=0;y<track.height;y++)for(let x=0;x<track.width;x++)if(pixels[(y*track.width+x)*4+3]>64){top=Math.min(top,y);bottom=Math.max(bottom,y+1);}
  }
  const layout=registeredPoseLayout(hero,top,bottom,track.width,track.height);
  if(layout)layouts.set(sheet,layout);return layout;
 }
 const matchesSheet=(sheet,track)=>sheet.width===track.width*track.cols&&sheet.height===track.height*track.rows;
 function candidateFor(sheet,track,hero,name){
  if(breathPilot&&registry===poseAtlases&&name==='breathe'){
   if(!breathSheets.has(sheet)){let candidate=null;try{candidate=buildBreathingAtlas(sheet,track,hero);}catch{}breathSheets.set(sheet,candidate);}
   const candidate=breathSheets.get(sheet);
   return candidate?{...candidate,pilot:false,variant:'original',breathVariant:'inhale-exhale'}:{sheet,track,pilot:false,variant:'original',breathVariant:'nod-fallback'};
  }
  if(restPilot&&registry===poseAtlases&&(name==='watch'||name==='water')){
   if(!restSheets.has(sheet)){let candidate=null;try{candidate=buildRestGestureAtlas(sheet,track,hero,name);}catch{}restSheets.set(sheet,candidate);}
   const candidate=restSheets.get(sheet);
   return candidate?{...candidate,pilot:false,variant:'original',restVariant:'apex-motion'}:{sheet,track,pilot:false,variant:'original',restVariant:'original'};
  }
  if(gaitPilot&&registry===poseAtlases&&name==='walk'){
   if(!gaitSheets.has(sheet)){let candidate=null;try{candidate=buildGaitAtlas(sheet,track,hero);}catch{}gaitSheets.set(sheet,candidate);}
   const candidate=gaitSheets.get(sheet);
   return candidate?{...candidate,pilot:false,variant:'original',gaitVariant:'swing'}:{sheet,track,pilot:false,variant:'original',gaitVariant:'original'};
  }

  if(clapPilot&&registry===poseAtlases&&name==='clap'){
   if(!clapSheets.has(sheet)){let candidate=null;try{candidate=buildClapAtlas(sheet,track,hero);}catch{}clapSheets.set(sheet,candidate);}
   const candidate=clapSheets.get(sheet);
   return candidate?{...candidate,pilot:false,variant:'original',clapVariant:'approach'}:{sheet,track,pilot:false,variant:'original',clapVariant:'original'};
  }
  if(!wavePilot||registry!==poseAtlases||name!=='wave')return {sheet,track,pilot:false,variant:'original'};
  if(!wristSheets.has(sheet)){
   let candidate=null;
   if(wavePilot==='landmark'){try{const bridge=buildLandmarkWaveAtlas(sheet,track,hero);if(bridge)candidate={...bridge,variant:'landmark'};}catch{}}
   if(!candidate&&(wavePilot==='full-arm'||wavePilot==='landmark')){try{const full=buildLiveFullArmAtlas(sheet,track,hero);if(full)candidate={...full,variant:'full-arm'};}catch{}}
   if(!candidate&&(wavePilot==='arm'||wavePilot==='full-arm'||wavePilot==='landmark')){try{const arm=buildLiveArmAtlas(sheet,track,hero);if(arm)candidate={...arm,variant:'arm'};}catch{}}
   if(!candidate){try{const wrist=buildLiveWristAtlas(sheet,track,hero);if(wrist)candidate={...wrist,variant:'wrist'};}catch{}}
   wristSheets.set(sheet,candidate);
  }
  const candidate=wristSheets.get(sheet);return candidate?{...candidate,pilot:true}:{sheet,track,pilot:false,variant:'original'};
 }
 async function prepare(hero,outfit,name){
  const track=lookupPoseTrack(hero,outfit,name,registry);if(!track||!ctx||!alive)return false;
  // Precompute registration while the previous action is still visible.
  // A malformed or empty sheet is not a successful preload.
  try{const sheet=await sheetFor(track);if(!alive||!matchesSheet(sheet,track))return false;const candidate=candidateFor(sheet,track,hero,name);return !!layoutFor(candidate.sheet,candidate.track,hero,name);}catch{return false;}
 }
 async function play(hero,outfit,name,{keepVisible=false,rate=1,startMs=0,segmentMs=null,externalClock=false}={}){
  cancelHandoff();
  let track=lookupPoseTrack(hero,outfit,name,registry);
  if(!track||!ctx||!alive){stop();return false;}
  // Keep the last complete pose visible only within the same identity.
  const retain=keepVisible&&active&&active.hero===hero&&active.outfit===outfit&&!canvas.hidden;
  const turn=!!retain&&active.track.facing!==track.facing;
  if(retain){
   token++;cancelAnimationFrame(frame);frame=0;pausedAt=null;waiting=true;
  }else stop();
  const current=token;
  try{
   let sheet=await sheetFor(track);if(!alive||current!==token)return false;
   if(!matchesSheet(sheet,track)){stop();return false;}
   const candidate=candidateFor(sheet,track,hero,name);sheet=candidate.sheet;track=candidate.track;
   const layout=layoutFor(sheet,track,hero,name);if(!layout){stop();return false;}
   if(turn){await fadePose(1,.4,70,'out');if(!alive||current!==token)return false;}
   const cycle=track.sequence.length*1000/track.fps;
   const offset=track.playback==='loop'&&Number.isFinite(startMs)?Math.max(0,Math.min(startMs,cycle-1)):0;
   const endAt=track.playback==='loop'&&Number.isFinite(segmentMs)&&segmentMs>0?offset+Math.min(segmentMs,cycle):null;
   canvas.width=layout.width;canvas.height=layout.height;active={track,sheet,hero,outfit,layout,endAt,offset,external:externalClock===true&&endAt!==null,rate:Number.isFinite(rate)?Math.max(.7,Math.min(1.3,rate)):1};
   canvas.dataset.registered=String(register);canvas.dataset.wavePilot=String(candidate.pilot);canvas.dataset.waveVariant=candidate.variant;canvas.dataset.clapVariant=candidate.clapVariant??'original';canvas.dataset.gaitVariant=candidate.gaitVariant??'original';canvas.dataset.restVariant=candidate.restVariant??'original';canvas.dataset.breathVariant=candidate.breathVariant??'original';canvas.dataset.clock=active.external?'travel':'internal';canvas.dataset.rate=String(active.rate);if(endAt!==null)canvas.dataset.segmentEnd=String(endAt);else delete canvas.dataset.segmentEnd;
   waiting=false;const now=performance.now();started=now-offset/active.rate;pausedAt=document.hidden?now:null;last=-1;setDirection(direction);draw(offset);canvas.hidden=false;show();
   if(turn)void fadePose(.4,1,100,'in');
   if(!document.hidden&&!active.external)frame=requestAnimationFrame(loop);return true;
  }catch{if(alive&&current===token)stop();return false;}
 }
 function visibility(){cancelAnimationFrame(frame);frame=0;if(document.hidden)cancelHandoff();if(!active||waiting||active.external)return;const now=performance.now();if(document.hidden){if(pausedAt===null)pausedAt=now;return;}if(pausedAt!==null){started+=now-pausedAt;pausedAt=null;}const sample=posePlaybackSample(active.track,(now-started)*active.rate,active.endAt);draw(sample.ms);if(!sample.finished)frame=requestAnimationFrame(loop);}
 document.addEventListener("visibilitychange",visibility);
 function syncTravel(elapsed){
  if(!alive||waiting||!active?.external||document.hidden||canvas.hidden)return null;
  return draw(posePlaybackSample(active.track,travelSourceTime(active.offset,active.rate,elapsed),active.endAt).ms);
 }
 // A wall-clock settle timer may fire before rAF after a long main-thread
 // stall. Paint the actual terminal frame and allow a rendering opportunity
 // before changing to the neutral sprite. Never settle a replaced action.
 function waitForTerminal(){
  const target=active,current=token;
  const valid=()=>alive&&active===target&&token===current&&!waiting&&!canvas.hidden&&!document.hidden;
  if(!target||target.external||target.track.playback!=='once'||pausedAt!==null||!valid())return Promise.resolve(false);
  const end=(target.track.sequence.length-1)*1000/target.track.fps;
  if((performance.now()-started)*target.rate<end)return Promise.resolve(false);
  cancelAnimationFrame(frame);frame=0;draw(end);
  return new Promise(resolve=>{
   let raf=0,timer=0,done=false;
   const finish=ok=>{if(done)return;done=true;cancelAnimationFrame(raf);clearTimeout(timer);resolve(ok);};
   timer=setTimeout(()=>finish(false),300);
   raf=requestAnimationFrame(()=>{
    if(!valid()){finish(false);return;}
    raf=requestAnimationFrame(()=>finish(valid()));
   });
  });
 }
 return {play,prepare,stop,setDirection,syncTravel,waitForTerminal,seek(ms){cancelHandoff();cancelAnimationFrame(frame);frame=0;return draw(active?posePlaybackSample(active.track,ms,active.endAt).ms:ms);},destroy(){alive=false;stop();cache.clear();document.removeEventListener("visibilitychange",visibility);}};
}
