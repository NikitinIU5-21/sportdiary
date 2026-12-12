import {heroes,fixedAppearance} from './preferences.js?v=3';
import {motions} from './motions.js?v=1';
import {mountMesh} from './mesh-renderer.js?v=2';
import {createPoseAtlasPlayer,lookupPoseTrack} from './pose-atlas.js?v=32';
import {poseAtlases} from './pose-atlas-manifest.js?v=9';
import {mountFace} from './face.js?v=4';
const loaders=[()=>import('./assets-0.js?v=1'),()=>import('./assets-1.js?v=1'),()=>import('./assets-2.js?v=1')];
const cache=new Map();
export function loadCharacter(index){
 if(!Number.isInteger(index)||!loaders[index])return Promise.reject(new Error("Неизвестный персонаж"));
 if(!cache.has(index))cache.set(index,loaders[index]().catch(error=>{cache.delete(index);throw error;}));
 return cache.get(index);
}
let counter=0;
const pad=90,top=65;
export function spriteMarkup(asset,settings,id){
 const s=fixedAppearance(settings),r=asset.rig,src=asset.sprites[s.outfit];
 return '<svg class="character-figure" viewBox="0 0 '+(r.w+2*pad)+' '+(r.h+2*top)+'" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+heroes[s.hero]+'"><g class="char-rig" data-motion="idle"><image class="char-neutral" href="'+src+'" x="'+pad+'" y="'+top+'" width="'+r.w+'" height="'+r.h+'" preserveAspectRatio="none"/><g class="char-prop"/></g></svg>';
}
// Optional registry is a dependency for isolated tests. Normal callers use only
// the approved manifest; no URL parameter, storage flag or candidate directory.
export function mountSprite(host,value,{registry=poseAtlases}={}){
 const settings=fixedAppearance(value),id="character-"+(++counter);
 let alive=true,action="idle",direction='right',rig,mesh,atlas,face,asset,canvas,composite,request=0;
 const media=typeof matchMedia==="function"?matchMedia("(prefers-reduced-motion: reduce)"):null;
 const source=value=>{if(composite)composite.dataset.artSource=value;};
 const initMesh=()=>{
  if(!alive||!rig||!asset||media?.matches||mesh)return;
  // A deliberately lost WebGL context cannot be reused after reduced-motion
  // toggles; a fresh canvas is needed.
  if(canvas.dataset.renderer==="reduced"){const fresh=document.createElement("canvas");fresh.className="char-mesh";fresh.hidden=true;fresh.setAttribute("aria-hidden","true");canvas.replaceWith(fresh);canvas=fresh;}
  canvas.dataset.renderer="loading";
  mesh=mountMesh(canvas,asset,asset.sprites[settings.outfit],rig,rig.querySelector(".char-prop"),{pad,top});
 };
 const play=async(next,{rate=1,startMs=0,segmentMs=null,externalClock=false}={})=>{
  action=Object.hasOwn(motions,next)?next:"idle";
  const current=++request;if(!alive||!rig)return false;
  const name=action;rig.dataset.motion=name;face?.setActive(false);
  if(media?.matches){atlas?.stop();mesh?.play("idle");source("reduced");return false;}
  if(lookupPoseTrack(settings.hero,settings.outfit,name,registry)&&atlas){
   // During a candidate/approved sheet load, retain the whole neutral sprite
   // instead of flashing a weak mesh version of the same gesture.
   mesh?.play("idle");source("loading-atlas");
   const ok=await atlas.play(settings.hero,settings.outfit,name,{keepVisible:true,rate,startMs,segmentMs,externalClock});
   if(!alive||current!==request||media?.matches)return false;
   if(ok){source("atlas");return true;}
  }
  atlas?.stop();mesh?.play(name);source("fallback");face?.setActive(name==="idle");return false;
 };
 const ready=loadCharacter(settings.hero).then(data=>{
  if(!alive||!host.isConnected)return false;asset=data;
  host.innerHTML='<div class="char-composite"><canvas class="char-mesh" hidden aria-hidden="true"></canvas><canvas class="char-atlas" hidden aria-hidden="true"></canvas>'+spriteMarkup(asset,settings,id)+'</div>';
  composite=host.querySelector(".char-composite");rig=host.querySelector(".char-rig");canvas=host.querySelector(".char-mesh");canvas.dataset.renderer=media?.matches?"reduced":"loading";
  initMesh();
  face=mountFace(rig,settings.hero,asset.rig.w+2*pad,asset.rig.h+2*top);
  atlas=createPoseAtlasPlayer(host.querySelector(".char-atlas"),{registry,register:true,wavePilot:'landmark',clapPilot:true,gaitPilot:true,restPilot:true,breathPilot:true,show(){mesh?.play("idle");rig?.classList.add("char-atlas-active");canvas.classList.add("char-atlas-covered");},hide(){rig?.classList.remove("char-atlas-active");canvas.classList.remove("char-atlas-covered");}});
  atlas.setDirection(direction);void play(action);return true;
 }).catch(()=>{if(alive&&host.isConnected)host.textContent="";return false;});
 const reduced=()=>{
  if(!rig)return;
  if(media.matches){request++;face?.setActive(false);atlas?.stop();mesh?.destroy();mesh=null;canvas.hidden=true;canvas.dataset.renderer="reduced";rig.classList.remove("char-mesh-active");rig.querySelector(".char-prop")?.replaceChildren();source("reduced");}
  else{initMesh();void play(action);}
 };
 media?.addEventListener?.("change",reduced);
 return {ready,play,waitForTerminal:async()=>{const current=request;if(!alive||media?.matches||!atlas)return false;const ok=await atlas.waitForTerminal();return ok&&alive&&current===request&&!media?.matches;},syncTravel(ms){return alive&&action==='walk'&&!media?.matches?atlas?.syncTravel(ms)??null:null;},blink(){return alive&&action==='idle'&&!!face?.blink();},smile(){return alive&&action==='idle'&&!!face?.smile();},preload(name){return alive&&!media?.matches&&atlas?atlas.prepare(settings.hero,settings.outfit,name):Promise.resolve(false);},setDirection(next){direction=next==='left'?'left':'right';atlas?.setDirection(direction);},seek(name,ms){if(!rig||!mesh)return null;request++;face?.setActive(false);atlas?.stop();source("fallback");rig.dataset.motion=Object.hasOwn(motions,name)?name:"idle";return mesh.seek(name,ms);},destroy(){alive=false;request++;media?.removeEventListener?.("change",reduced);atlas?.destroy();atlas=null;face?.destroy();face=null;mesh?.destroy();mesh=null;host.replaceChildren();rig=null;composite=null;}};
}
