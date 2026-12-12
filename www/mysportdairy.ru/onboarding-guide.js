/* Tutorial character bridge: reuses existing renderer; never starts workout motivation. */
export const stepMotions=Object.freeze({
 create:'wave','add-exercise':'point','choose-exercise':'point','record-set':'nod','add-set':'thumb',rest:'watch',finish:'clap',summary:'victory'
});
export function motionForStep(id){return Object.hasOwn(stepMotions,id)?stepMotions[id]:'idle';}
async function loadExisting(){
 const [renderer,motivator,motionModule]=await Promise.all([
  import('./character/renderer.js?v=42'),
  import('./motivator.js?v=5.1.48-breath-tour1'),
  import('./character/motions.js?v=1')
 ]);
 return {mountSprite:renderer.mountSprite,loadSettings:motivator.loadMotivatorSettings,motions:motionModule.motions};
}
export function createTutorialGuide(host,{owner,load=loadExisting,clock=globalThis,allowCharacter=true}={}){
 let alive=true,renderer=null,timer=null,revision=0,desired='idle',api=null;
 host.hidden=true;
 const clear=()=>{if(timer!==null)clock.clearTimeout(timer);timer=null;};
 const fallback=()=>{clear();renderer?.destroy();renderer=null;host.hidden=true;host.replaceChildren();};
 function playNow(){
  if(!alive||!renderer||!api)return;
  clear();const generation=++revision;
  const action=Object.hasOwn(api.motions||{},desired)?desired:'idle';
  Promise.resolve().then(()=>{if(alive&&generation===revision)return renderer?.play(action);}).catch(()=>{if(alive&&generation===revision)fallback();});
  const duration=api.motions?.[action]?.period;
  if(action!=='idle'&&Number.isFinite(duration)&&duration>0){
   timer=clock.setTimeout(()=>{
    timer=null;if(!alive||generation!==revision||!renderer)return;
    Promise.resolve().then(()=>{if(alive&&generation===revision)return renderer?.play('idle');}).catch(()=>{if(alive&&generation===revision)fallback();});
   },duration);
  }
 }
 const ready=Promise.resolve().then(async()=>{
  if(!alive||!owner||!allowCharacter)return false;
  try{
   api=await load();
   if(!alive)return false;
   const settings=api.loadSettings(owner);
   if(!settings||settings.enabled===false)return false;
   // Renderer handles the existing hero, outfit, reduced-motion and original assets.
   renderer=api.mountSprite(host,settings);
   const ok=await renderer.ready;
   if(!alive)return false;
   if(!ok){fallback();return false;}
   host.hidden=false;playNow();return true;
  }catch{if(alive)fallback();return false;}
 });
 return Object.freeze({ready,
  showStep(id){if(!alive)return;desired=motionForStep(id);playNow();},
  destroy(){if(!alive)return;alive=false;revision++;fallback();}
 });
}
