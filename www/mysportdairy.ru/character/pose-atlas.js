import {motions} from './motions.js?v=1';
import {heroes} from './preferences.js?v=3';
import {poseAtlases} from './pose-atlas-manifest.js?v=5';
// Full-frame transparent sheets: no per-limb transforms, filters or recoloring.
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
export function lookupPoseTrack(hero,outfit,name,registry=poseAtlases){return validatePoseTrack(hero,outfit,name,registry[hero+':'+outfit]?.[name]);}
export function poseFrame(track,ms){
 const sequence=track.sequence??Array.from({length:track.frames},(_,i)=>i);
 const index=Math.max(0,Math.floor((Number.isFinite(ms)?ms:0)*track.fps/1000));
 const step=track.playback==='once'?Math.min(index,sequence.length-1):index%sequence.length;
 const n=sequence[step];return {n,x:(n%track.cols)*track.width,y:Math.floor(n/track.cols)*track.height};
}
export function poseFinished(track,ms){return track.playback==='once'&&ms>=((track.sequence?.length??track.frames)-1)*1000/track.fps;}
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
export function createPoseAtlasPlayer(canvas,{registry=poseAtlases,load=loadSheet,show=()=>{},hide=()=>{}}={}){
 let frame=0,token=0,alive=true,active=null,last=-1,started=0,direction='right',pausedAt=null,waiting=false;
 const ctx=canvas.getContext("2d",{alpha:true});const cache=new Map();
 function stop(){token++;cancelAnimationFrame(frame);frame=0;active=null;last=-1;pausedAt=null;waiting=false;canvas.hidden=true;canvas.dataset.mirror='false';delete canvas.dataset.rate;hide();}
 function setDirection(next){direction=next==='left'?'left':'right';canvas.dataset.mirror=String(!!active&&active.track.facing!=='front'&&active.track.facing!==direction);}
 function draw(ms){if(!active||!ctx)return null;const p=poseFrame(active.track,ms);if(last!==p.n){last=p.n;const {width,height}=active.track;ctx.clearRect(0,0,width,height);ctx.drawImage(active.sheet,p.x,p.y,width,height,active.track.offsetsX[p.n],0,width,height);}return p.n;}
 function loop(t){frame=0;if(!alive||!active||document.hidden)return;const ms=(t-started)*active.rate;draw(ms);if(!poseFinished(active.track,ms))frame=requestAnimationFrame(loop);}
 function sheetFor(track){
  let task=cache.get(track.src);
  if(task){cache.delete(track.src);cache.set(track.src,task);return task;}
  task=Promise.resolve().then(()=>load(track.src));cache.set(track.src,task);
  task.catch(()=>{if(cache.get(track.src)===task)cache.delete(track.src);});
  if(cache.size>3)cache.delete(cache.keys().next().value);
  return task;
 }
 const matchesSheet=(sheet,track)=>sheet.width===track.width*track.cols&&sheet.height===track.height*track.rows;
 async function prepare(hero,outfit,name){
  const track=lookupPoseTrack(hero,outfit,name,registry);if(!track||!ctx||!alive)return false;
  try{return matchesSheet(await sheetFor(track),track)&&alive;}catch{return false;}
 }
 async function play(hero,outfit,name,{keepVisible=false,rate=1,startMs=0}={}){
  const track=lookupPoseTrack(hero,outfit,name,registry);
  if(!track||!ctx||!alive){stop();return false;}
  // Keep the last complete pose visible only within the same identity.
  if(keepVisible&&active&&active.hero===hero&&active.outfit===outfit&&!canvas.hidden){
   token++;cancelAnimationFrame(frame);frame=0;pausedAt=null;waiting=true;
  }else stop();
  const current=token;
  try{
   const sheet=await sheetFor(track);if(!alive||current!==token)return false;
   if(!matchesSheet(sheet,track)){stop();return false;}
   canvas.width=track.width;canvas.height=track.height;active={track,sheet,hero,outfit,rate:Number.isFinite(rate)?Math.max(.7,Math.min(1.3,rate)):1};canvas.dataset.rate=String(active.rate);waiting=false;const now=performance.now(),offset=track.playback==='loop'&&Number.isFinite(startMs)?Math.max(0,Math.min(startMs,track.sequence.length*1000/track.fps-1)):0;started=now-offset/active.rate;pausedAt=document.hidden?now:null;last=-1;setDirection(direction);draw(offset);canvas.hidden=false;show();if(!document.hidden)frame=requestAnimationFrame(loop);return true;
  }catch{if(alive&&current===token)stop();return false;}
 }
 function visibility(){cancelAnimationFrame(frame);frame=0;if(!active||waiting)return;const now=performance.now();if(document.hidden){if(pausedAt===null)pausedAt=now;return;}if(pausedAt!==null){started+=now-pausedAt;pausedAt=null;}if(!poseFinished(active.track,(now-started)*active.rate))frame=requestAnimationFrame(loop);}
 document.addEventListener("visibilitychange",visibility);
 return {play,prepare,stop,setDirection,seek(ms){cancelAnimationFrame(frame);frame=0;return draw(ms);},destroy(){alive=false;stop();cache.clear();document.removeEventListener("visibilitychange",visibility);}};
}
