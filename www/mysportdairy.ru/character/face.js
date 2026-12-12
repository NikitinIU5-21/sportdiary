// Neutral-face pilot. Coordinates refer to the unchanged padded 5.1 sprite.
// Patches are not applied to differently posed or generated atlas faces.
export const blinkArt=Object.freeze([
 {width:449,height:657,x:207,y:130,w:59,h:25},
 {width:450,height:656,x:215,y:113,w:50,h:22},
 {width:419,height:660,x:191,y:100,w:43,h:19}
].map((m,hero)=>Object.freeze({...m,src:'/character/faces/h'+hero+'-blink.webp'})));
// Smile patches use the original neutral mouth pixels, with a tapered local
// displacement only. No replacement face or patch on a generated atlas.
export const smileArt=Object.freeze([
 {width:449,height:657,x:213,y:150,w:51,h:31},
 {width:450,height:656,x:210,y:132,w:51,h:27},
 {width:419,height:660,x:194,y:114,w:43,h:25}
].map((m,hero)=>Object.freeze({...m,src:'/character/faces/h'+hero+'-smile.webp'})));
export const smilePhases=Object.freeze([Object.freeze(['half',120]),Object.freeze(['smile',700]),Object.freeze(['half',120])]);
export const smileDuration=940;
export function advanceSmile(index,since,now){
 if(index>=smilePhases.length)return {index,since,phase:'open'};
 const next=now-since>=smilePhases[index][1]?index+1:index;
 return {index:next,since:next===index?since:now,phase:smilePhases[next]?.[0]??'open'};
}
export function smilePhaseAt(ms){
 const t=Math.max(0,Number.isFinite(ms)?ms:0);
 return t<120?'half':t<820?'smile':t<smileDuration?'half':'open';
}
export const blinkPhases=Object.freeze([Object.freeze(['half',65]),Object.freeze(['closed',75]),Object.freeze(['half',65])]);
export function blinkPhaseAt(ms){
 let t=Math.max(0,Number.isFinite(ms)?ms:0);
 for(const [phase,duration] of blinkPhases){if(t<duration)return phase;t-=duration;}
 return 'open';
}
// Advance at most one phase per painted callback. A slow frame must not
// skip the closed eyelid image; extend the blink rather than dropping it.
export function advanceBlink(index,since,now){
 if(index>=blinkPhases.length)return {index,since,phase:'open'};
 const next=now-since>=blinkPhases[index][1]?index+1:index;
 return {index:next,since:next===index?since:now,phase:blinkPhases[next]?.[0]??'open'};
}
export function mountFace(rig,hero,width,height,{random=Math.random}={}){
 const m=blinkArt[hero];if(!m||m.width!==width||m.height!==height)return null;
 const ns='http://www.w3.org/2000/svg',layer=document.createElementNS(ns,'svg'),image=document.createElementNS(ns,'image');
 for(const k of ['x','y','width','height'])layer.setAttribute(k,String(k==='width'?m.w:k==='height'?m.h:m[k]));
 layer.setAttribute('overflow','hidden');layer.setAttribute('aria-hidden','true');layer.setAttribute('pointer-events','none');
 layer.setAttribute('class','char-face');layer.dataset.faceHero=String(hero);layer.dataset.faceReady='false';
 image.setAttribute('width',String(m.w*2));image.setAttribute('height',String(m.h));image.setAttribute('preserveAspectRatio','none');
 layer.append(image);rig.append(layer);
 let alive=true,active=false,loaded=false,timer=null,frame=0,start=0,blinkIndex=0;
 let smileLoaded=false,smileFrame=0,smileStart=0,smileIndex=0;
 const sm=smileArt[hero],smLayer=document.createElementNS(ns,'svg'),smImage=document.createElementNS(ns,'image');
 for(const k of ['x','y','width','height'])smLayer.setAttribute(k,String(k==='width'?sm.w:k==='height'?sm.h:sm[k]));
 smLayer.setAttribute('overflow','hidden');smLayer.setAttribute('aria-hidden','true');smLayer.setAttribute('pointer-events','none');smLayer.setAttribute('class','char-expression');smLayer.dataset.faceHero=String(hero);smLayer.dataset.expressionReady='false';
 smImage.setAttribute('width',String(sm.w*2));smImage.setAttribute('height',String(sm.h));smImage.setAttribute('preserveAspectRatio','none');smLayer.append(smImage);rig.append(smLayer);
 const media=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 const allowed=()=>alive&&active&&loaded&&!document.hidden&&!media?.matches&&rig.isConnected;
 function show(phase){
  layer.dataset.facePhase=phase;
  layer.setAttribute('visibility',phase==='open'?'hidden':'visible');
  layer.setAttribute('viewBox',(phase==='closed'?m.w:0)+' 0 '+m.w+' '+m.h);
 }
 function clear(){clearTimeout(timer);timer=null;cancelAnimationFrame(frame);frame=0;show('open');}
 function schedule(first=false){clear();if(allowed())timer=setTimeout(run,(first?1000:2800)+random()*(first?500:2200));}
 function tick(t){frame=0;if(!allowed()){clear();return;}const next=advanceBlink(blinkIndex,start,t);blinkIndex=next.index;start=next.since;show(next.phase);if(next.phase==='open')schedule();else frame=requestAnimationFrame(tick);}
 function run(){if(!allowed())return false;clear();blinkIndex=0;start=performance.now();show('half');frame=requestAnimationFrame(tick);return true;}
 const smileAllowed=()=>alive&&active&&smileLoaded&&!document.hidden&&!media?.matches&&rig.isConnected;
 function showSmile(phase){
  if(smLayer.dataset.expressionPhase!==phase)smLayer.dataset.expressionPhase=phase;
  smLayer.setAttribute('visibility',phase==='open'?'hidden':'visible');
  smLayer.setAttribute('viewBox',(phase==='smile'?sm.w:0)+' 0 '+sm.w+' '+sm.h);
 }
 function clearSmile(){cancelAnimationFrame(smileFrame);smileFrame=0;showSmile('open');}
 function smileTick(t){smileFrame=0;if(!smileAllowed()){clearSmile();return;}const next=advanceSmile(smileIndex,smileStart,t);smileIndex=next.index;smileStart=next.since;showSmile(next.phase);if(next.phase!=='open')smileFrame=requestAnimationFrame(smileTick);}
 function smile(){if(!smileAllowed())return false;clearSmile();smileIndex=0;smileStart=performance.now();showSmile('half');smileFrame=requestAnimationFrame(smileTick);return true;}
 function changed(){if(allowed())schedule(true);else clear();if(!smileAllowed())clearSmile();}
 const smileLoader=new Image();
 smileLoader.onload=()=>{if(!alive)return;smileLoaded=smileLoader.naturalWidth===sm.w*2&&smileLoader.naturalHeight===sm.h;smLayer.dataset.expressionReady=String(smileLoaded);if(smileLoaded)smImage.setAttribute('href',sm.src);};
 smileLoader.onerror=()=>{smileLoaded=false;smLayer.dataset.expressionReady='false';clearSmile();};
 showSmile('open');smileLoader.src=sm.src;
 const loader=new Image();loader.onload=()=>{if(!alive)return;loaded=loader.naturalWidth===m.w*2&&loader.naturalHeight===m.h;layer.dataset.faceReady=String(loaded);if(loaded){image.setAttribute('href',m.src);changed();}};
 loader.onerror=()=>{loaded=false;layer.dataset.faceReady='false';clear();};
 show('open');loader.src=m.src;document.addEventListener('visibilitychange',changed);media?.addEventListener?.('change',changed);
 return {setActive(next){const value=!!next;if(active===value)return;active=value;changed();},blink:run,smile,destroy(){alive=false;active=false;clear();clearSmile();smileLoader.onload=smileLoader.onerror=null;loader.onload=loader.onerror=null;document.removeEventListener('visibilitychange',changed);media?.removeEventListener?.('change',changed);layer.remove();smLayer.remove();}};
}
