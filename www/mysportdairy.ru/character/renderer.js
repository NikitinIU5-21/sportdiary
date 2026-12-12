import {heroes,outfits,normalizeSettings} from './preferences.js?v=1';
const loaders=[()=>import('./assets-0.js?v=1'),()=>import('./assets-1.js?v=1'),()=>import('./assets-2.js?v=1'),()=>import('./assets-3.js?v=1'),()=>import('./assets-4.js?v=1'),()=>import('./assets-5.js?v=1')];
const cache=new Map();
export function loadCharacter(index){
 if(!Number.isInteger(index)||!loaders[index])return Promise.reject(new Error("Неизвестный персонаж"));
 if(!cache.has(index))cache.set(index,loaders[index]().catch(error=>{cache.delete(index);throw error;}));
 return cache.get(index);
}
let counter=0;
const points=p=>p.map(x=>x.join(",")).join(" ");
export function spriteMarkup(asset,settings,id){
 const s=normalizeSettings(settings),r=asset.rig,src=asset.sprites[s.outfit],pad=65,top=13;
 const clip=r.limbs.map((p,i)=>'<clipPath id="'+id+'-l'+i+'"><polygon points="'+points(p)+'"/></clipPath>').join("");
 const cut=r.limbs.map(p=>'<polygon points="'+points(p)+'" fill="black"/>').join("");
 const limbs=r.limbs.map((p,i)=>{
  const [x,y]=r.pivots[i],cls=["arm left","arm right","leg left","leg right"][i];
  return '<g transform="translate('+(x+pad)+' '+(y+top)+')"><g class="char-limb '+cls+'"><g transform="translate('+(-x)+' '+(-y)+')"><use href="#'+id+'-bitmap" clip-path="url(#'+id+'-l'+i+')"/></g></g></g>';
 }).join("");
 const bottle='<g class="char-bottle" transform="translate('+(r.w+15)+' '+Math.round(r.h*.32)+') rotate(-15)"><rect x="-8" y="-12" width="17" height="39" rx="6" fill="#437b9a" stroke="#a9d8e6"/><path d="M-6 -4H7M-6 10H7" stroke="#b6e0ed"/><rect x="-5" y="-17" width="11" height="6" rx="2" fill="#d5e0e6"/></g>';
 return '<svg class="character-figure" viewBox="0 0 '+(r.w+130)+' '+(r.h+26)+'" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+heroes[s.hero]+', '+outfits[s.outfit]+'"><defs><image id="'+id+'-bitmap" href="'+src+'" width="'+r.w+'" height="'+r.h+'"/>'+clip+'<mask id="'+id+'-core" maskUnits="userSpaceOnUse" x="0" y="0" width="'+r.w+'" height="'+r.h+'"><rect width="'+r.w+'" height="'+r.h+'" fill="white"/>'+cut+'</mask></defs><g class="char-rig" data-motion="idle"><g class="char-neutral" transform="translate('+pad+' '+top+')"><use href="#'+id+'-bitmap"/></g><g class="char-animated">'+limbs+'<g transform="translate('+pad+' '+top+')"><use href="#'+id+'-bitmap" mask="url(#'+id+'-core)"/></g>'+bottle+'</g></g></svg>';
}
export function mountSprite(host,value){
 const settings=normalizeSettings(value),id="character-"+(++counter);
 let alive=true,action="idle",rig;
 const play=next=>{action=next;if(rig)rig.dataset.motion=next;};
 const ready=loadCharacter(settings.hero).then(asset=>{
  if(!alive||!host.isConnected)return false;
  host.innerHTML=spriteMarkup(asset,settings,id);rig=host.querySelector(".char-rig");play(action);return true;
 }).catch(()=>{if(alive&&host.isConnected)host.textContent="";return false;});
 return {ready,play,destroy(){alive=false;host.replaceChildren();rig=null;}};
}
