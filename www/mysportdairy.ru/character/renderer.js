import {heroes,outfits,normalizeSettings} from './preferences.js?v=1';
import {motions} from './motions.js?v=1';
import {mountMesh} from './mesh-renderer.js?v=1';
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
 const s=normalizeSettings(settings),r=asset.rig,src=asset.sprites[s.outfit];
 return '<svg class="character-figure" viewBox="0 0 '+(r.w+2*pad)+' '+(r.h+2*top)+'" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+heroes[s.hero]+', '+outfits[s.outfit]+'"><g class="char-rig" data-motion="idle"><image class="char-neutral" href="'+src+'" x="'+pad+'" y="'+top+'" width="'+r.w+'" height="'+r.h+'" preserveAspectRatio="none"/><g class="char-prop"/></g></svg>';
}
export function mountSprite(host,value){
 const settings=normalizeSettings(value),id="character-"+(++counter);
 let alive=true,action="idle",rig,mesh,media=typeof matchMedia==="function"?matchMedia("(prefers-reduced-motion: reduce)"):null;
 const play=next=>{action=motions[next]?next:"idle";if(rig){rig.dataset.motion=action;mesh?.play(action);}};
 const ready=loadCharacter(settings.hero).then(asset=>{
  if(!alive||!host.isConnected)return false;
  host.innerHTML='<div class="char-composite"><canvas class="char-mesh" hidden aria-hidden="true"></canvas>'+spriteMarkup(asset,settings,id)+'</div>';
  rig=host.querySelector(".char-rig");const canvas=host.querySelector("canvas");canvas.dataset.renderer=media?.matches?"reduced":"loading";
  if(!media?.matches)mesh=mountMesh(canvas,asset,asset.sprites[settings.outfit],rig,rig.querySelector(".char-prop"),{pad,top});
  play(action);return true;
 }).catch(()=>{if(alive&&host.isConnected)host.textContent="";return false;});
 const reduced=()=>{if(media.matches){mesh?.destroy();mesh=null;host.querySelector("canvas")?.setAttribute("hidden","");rig?.classList.remove("char-mesh-active");rig?.querySelector(".char-prop")?.replaceChildren();}};
 media?.addEventListener?.("change",reduced);
 return {ready,play,seek(name,ms){if(!rig||!mesh)return null;rig.dataset.motion=motions[name]?name:"idle";return mesh.seek(name,ms);},destroy(){alive=false;media?.removeEventListener?.("change",reduced);mesh?.destroy();mesh=null;host.replaceChildren();rig=null;}};
}
