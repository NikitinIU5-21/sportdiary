// Neutral-face pilot. Coordinates refer to the unchanged padded 5.1 sprite.
// Patches are not applied to differently posed or generated atlas faces.
export const blinkArt=Object.freeze([
 {width:449,height:657,x:207,y:130,w:59,h:25},
 {width:450,height:656,x:215,y:113,w:50,h:22},
 {width:419,height:660,x:191,y:100,w:43,h:19}
].map((m,hero)=>Object.freeze({...m,src:'/character/faces/h'+hero+'-blink.webp'})));
export const blinkPhases=Object.freeze([Object.freeze(['half',65]),Object.freeze(['closed',75]),Object.freeze(['half',65])]);
export function blinkPhaseAt(ms){
 let t=Math.max(0,Number.isFinite(ms)?ms:0);
 for(const [phase,duration] of blinkPhases){if(t<duration)return phase;t-=duration;}
 return 'open';
}
export function mountFace(rig,hero,width,height,{random=Math.random}={}){
 const m=blinkArt[hero];if(!m||m.width!==width||m.height!==height)return null;
 const ns='http://www.w3.org/2000/svg',layer=document.createElementNS(ns,'svg'),image=document.createElementNS(ns,'image');
 for(const k of ['x','y','width','height'])layer.setAttribute(k,String(k==='width'?m.w:k==='height'?m.h:m[k]));
 layer.setAttribute('overflow','hidden');layer.setAttribute('aria-hidden','true');layer.setAttribute('pointer-events','none');
 layer.setAttribute('class','char-face');layer.dataset.faceHero=String(hero);layer.dataset.faceReady='false';
 image.setAttribute('width',String(m.w*2));image.setAttribute('height',String(m.h));image.setAttribute('preserveAspectRatio','none');
 layer.append(image);rig.append(layer);
 let alive=true,active=false,loaded=false,timer=null,frame=0,start=0;
 const media=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 const allowed=()=>alive&&active&&loaded&&!document.hidden&&!media?.matches&&rig.isConnected;
 function show(phase){
  layer.dataset.facePhase=phase;
  layer.setAttribute('visibility',phase==='open'?'hidden':'visible');
  layer.setAttribute('viewBox',(phase==='closed'?m.w:0)+' 0 '+m.w+' '+m.h);
 }
 function clear(){clearTimeout(timer);timer=null;cancelAnimationFrame(frame);frame=0;show('open');}
 function schedule(first=false){clear();if(allowed())timer=setTimeout(run,(first?1000:2800)+random()*(first?500:2200));}
 function tick(t){frame=0;if(!allowed()){clear();return;}const phase=blinkPhaseAt(t-start);show(phase);if(phase==='open')schedule();else frame=requestAnimationFrame(tick);}
 function run(){if(!allowed())return false;clear();start=performance.now();show('half');frame=requestAnimationFrame(tick);return true;}
 function changed(){if(allowed())schedule(true);else clear();}
 const loader=new Image();loader.onload=()=>{if(!alive)return;loaded=loader.naturalWidth===m.w*2&&loader.naturalHeight===m.h;layer.dataset.faceReady=String(loaded);if(loaded){image.setAttribute('href',m.src);changed();}};
 loader.onerror=()=>{layer.dataset.faceReady='false';clear();};
 show('open');loader.src=m.src;document.addEventListener('visibilitychange',changed);media?.addEventListener?.('change',changed);
 return {setActive(next){active=!!next;changed();},blink:run,destroy(){alive=false;active=false;clear();loader.onload=loader.onerror=null;document.removeEventListener('visibilitychange',changed);media?.removeEventListener?.('change',changed);layer.remove();}};
}
