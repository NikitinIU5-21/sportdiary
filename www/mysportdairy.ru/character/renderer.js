import {heroes,fixedAppearance} from './preferences.js?v=2';
import {motions} from './motions.js?v=1';
import {mountMesh} from './mesh-renderer.js?v=2';
import {createPoseAtlasPlayer,lookupPoseTrack} from './pose-atlas.js?v=3';
const loaders=[()=>import('./assets-0.js?v=1'),()=>import('./assets-1.js?v=1'),()=>import('./assets-2.js?v=1'),()=>import('./assets-3.js?v=1'),()=>import('./assets-4.js?v=1'),()=>import('./assets-5.js?v=1')];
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
export function mountSprite(host,value){
 const settings=fixedAppearance(value),id="character-"+(++counter);
 let alive=true,action="idle",direction='right',rig,mesh,atlas,media=typeof matchMedia==="function"?matchMedia("(prefers-reduced-motion: reduce)"):null;
 const play=next=>{
  action=motions[next]?next:"idle";if(!rig)return;
  rig.dataset.motion=action;atlas?.stop();
  if(media?.matches){mesh?.play("idle");return;}
  mesh?.play(action);
  if(lookupPoseTrack(settings.hero,settings.outfit,action))atlas?.play(settings.hero,settings.outfit,action);
 };
 const ready=loadCharacter(settings.hero).then(asset=>{
  if(!alive||!host.isConnected)return false;
  host.innerHTML='<div class="char-composite"><canvas class="char-mesh" hidden aria-hidden="true"></canvas><canvas class="char-atlas" hidden aria-hidden="true"></canvas>'+spriteMarkup(asset,settings,id)+'</div>';
  rig=host.querySelector(".char-rig");const canvas=host.querySelector(".char-mesh");canvas.dataset.renderer=media?.matches?"reduced":"loading";
  if(!media?.matches)mesh=mountMesh(canvas,asset,asset.sprites[settings.outfit],rig,rig.querySelector(".char-prop"),{pad,top});
  atlas=createPoseAtlasPlayer(host.querySelector(".char-atlas"),{show(){mesh?.play("idle");rig?.classList.add("char-atlas-active");canvas.classList.add("char-atlas-covered");},hide(){rig?.classList.remove("char-atlas-active");canvas.classList.remove("char-atlas-covered");}});
  atlas.setDirection(direction);play(action);return true;
 }).catch(()=>{if(alive&&host.isConnected)host.textContent="";return false;});
 const reduced=()=>{if(media.matches){atlas?.stop();mesh?.destroy();mesh=null;host.querySelector(".char-mesh")?.setAttribute("hidden","");rig?.classList.remove("char-mesh-active");rig?.querySelector(".char-prop")?.replaceChildren();}};
 media?.addEventListener?.("change",reduced);
 return {ready,play,setDirection(next){direction=next==='left'?'left':'right';atlas?.setDirection(direction);},seek(name,ms){if(!rig||!mesh)return null;rig.dataset.motion=motions[name]?name:"idle";return mesh.seek(name,ms);},destroy(){alive=false;media?.removeEventListener?.("change",reduced);atlas?.destroy();atlas=null;mesh?.destroy();mesh=null;host.replaceChildren();rig=null;}};
}
