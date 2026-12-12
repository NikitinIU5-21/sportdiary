import {motions} from './motions.js?v=1';
import {poseAtlases} from './pose-atlas-manifest.js?v=1';
// Full-frame transparent sheets: no per-limb transforms, filters or recoloring.
export function validatePoseTrack(hero,outfit,name,raw){
 if(!Number.isInteger(hero)||hero<0||hero>5||!Number.isInteger(outfit)||outfit<0||outfit>6||!Object.hasOwn(motions,name)||!raw||raw.approved!==true)return null;
 if(raw.src!=='/character/poses/h'+hero+'-o'+outfit+'-'+name+'.webp')return null;
 const {width,height,cols,rows,frames,fps}=raw;
 if(![width,height,cols,rows,frames,fps].every(Number.isInteger)||width<64||width>640||height<64||height>900||cols<1||rows<1||width*cols>4096||height*rows>4096||frames<3||frames>48||frames>cols*rows||fps<2||fps>24)return null;
 return {src:raw.src,width,height,cols,rows,frames,fps};
}
export function lookupPoseTrack(hero,outfit,name,registry=poseAtlases){return validatePoseTrack(hero,outfit,name,registry[hero+':'+outfit]?.[name]);}
export function poseFrame(track,ms){const n=Math.max(0,Math.floor(ms*track.fps/1000))%track.frames;return {n,x:(n%track.cols)*track.width,y:Math.floor(n/track.cols)*track.height};}
const loadSheet=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("Pose image unavailable"));img.src=src;});
export function createPoseAtlasPlayer(canvas,{registry=poseAtlases,load=loadSheet,show=()=>{},hide=()=>{}}={}){
 let frame=0,token=0,alive=true,active=null,last=-1,started=0;
 const ctx=canvas.getContext("2d",{alpha:true});const cache=new Map();
 function stop(){token++;cancelAnimationFrame(frame);frame=0;active=null;last=-1;canvas.hidden=true;hide();}
 function draw(ms){if(!active||!ctx)return null;const p=poseFrame(active.track,ms);if(last!==p.n){last=p.n;const {width,height}=active.track;ctx.clearRect(0,0,width,height);ctx.drawImage(active.sheet,p.x,p.y,width,height,0,0,width,height);}return p.n;}
 function loop(t){frame=0;if(!alive||!active||document.hidden)return;draw(t-started);frame=requestAnimationFrame(loop);}
 async function play(hero,outfit,name){
  stop();const current=token,track=lookupPoseTrack(hero,outfit,name,registry);if(!track||!ctx||!alive)return false;
  try{
   if(!cache.has(track.src)){const task=Promise.resolve().then(()=>load(track.src));cache.set(track.src,task);task.catch(()=>{if(cache.get(track.src)===task)cache.delete(track.src);});if(cache.size>3)cache.delete(cache.keys().next().value);}
   const sheet=await cache.get(track.src);if(!alive||current!==token)return false;
   if(sheet.width!==track.width*track.cols||sheet.height!==track.height*track.rows)return false;
   canvas.width=track.width;canvas.height=track.height;active={track,sheet};started=performance.now();last=-1;draw(0);canvas.hidden=false;show();if(!document.hidden)frame=requestAnimationFrame(loop);return true;
  }catch{return false;}
 }
 function visibility(){cancelAnimationFrame(frame);frame=0;if(active&&!document.hidden)frame=requestAnimationFrame(loop);}
 document.addEventListener("visibilitychange",visibility);
 return {play,stop,seek(ms){cancelAnimationFrame(frame);frame=0;return draw(ms);},destroy(){alive=false;stop();cache.clear();document.removeEventListener("visibilitychange",visibility);}};
}
