/* Account-authorized, in-flow suggestions. Fail closed offline or during an interaction. */
import {selectHint,localDay} from './smart-hints-engine.js?v=3-catalog5';
import {onboardingClient} from './onboarding-settings.js?v=7';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
let pending=false,scheduled=null;
const guides=new Map();
function removeTip(tip){guides.get(tip)?.destroy();guides.delete(tip);tip.remove();}
export function clearSmartHints(){
 if(scheduled!==null){clearTimeout(scheduled);scheduled=null;}
 document.querySelectorAll('.ld-smart-tip').forEach(removeTip);
 for(const [tip,guide] of guides){if(!tip.isConnected){guide.destroy();guides.delete(tip);}}
}
export function markSmartFeature(feature){
 const c=onboardingClient();
 if(!c?.connected()||!c.get()||c.get().hints?.used?.[feature])return;
 void c.send({kind:'hint_used',feature}).catch(()=>{});
}
function isVisible(n){return !!(n?.isConnected&&n.getClientRects().length&&n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0);}
export function queueSmartHint(container,options){
 if(scheduled!==null)clearTimeout(scheduled);
 scheduled=setTimeout(()=>{scheduled=null;void offerSmartHint(container,options);},350);
}
export async function offerSmartHint(container,{context,actions={}}){
 const c=onboardingClient();
 if(pending||!container?.isConnected||!c?.connected()||!navigator.onLine||!c.get())return false;
 const snapshot=()=>{
  const state=c.get();
  const extra=context();
  const targets=['catalog-results','template-list','plan-load','history-record','rest-controls','exercise-actions','overview-insight'].filter(id=>isVisible(container.querySelector('[data-tour-id~="'+id+'"]')));
  return {...extra,mode:state?.hints?.mode,learningEnabled:state?.settings.intro===true,ready:!!state&&c.connected()&&navigator.onLine,day:localDay(Date.now()),visibleHint:!!container.querySelector('.ld-smart-tip'),availableTargets:targets};
 };
 const info=snapshot(),hint=selectHint(c.get().hints,info);
 if(!hint)return false;
 const target=container.querySelector('[data-tour-id~="'+hint.target+'"]');
 // Reserve a slot atomically. An ambiguous reply never produces a tip.
 pending=true;
 try{
  const result=await c.send({kind:'hint_claim',id:hint.id});
  if(c!==onboardingClient()||!container.isConnected||!target.isConnected||!result?.hints?.seen?.[hint.id])return false;
  const now=snapshot();
  if(!now.ready||now.mode==='off'||!now.learningEnabled||!now.own||now.busy||now.typing||now.timerRunning||now.tourActive||now.dialogOpen||now.visibleHint||now.page!==hint.page||now.triggers?.[hint.id]!==true||!isVisible(target))return false;
  const tip=el('aside','ld-smart-tip');
  tip.dataset.hintId=hint.id;tip.setAttribute('aria-label','Совет');
  const copy=hint.kind==='insight'?now.messages?.[hint.id]:hint.text;
  if(typeof copy!=='string'||!copy.trim())return false;
  const message=el('span','ld-smart-tip-text',copy);
  const close=el('button','ld-smart-tip-close','×');close.type='button';close.setAttribute('aria-label','Закрыть подсказку');
  function outcome(value){removeTip(tip);if(c===onboardingClient()&&c.connected())void c.send({kind:'hint_outcome',id:hint.id,outcome:value}).catch(()=>{});}
  close.addEventListener('click',()=>outcome('dismissed'));
  tip.append(message);
  if(typeof actions[hint.id]==='function'){
   const action=el('button','button quiet ld-smart-tip-action','Добавить упражнение');action.type='button';
   action.addEventListener('click',()=>{if(c!==onboardingClient()||!container.isConnected)return;outcome('acted');actions[hint.id]();});
   tip.append(action);
  }
  tip.append(close);target.before(tip);
  if(hint.kind==='insight'&&c.settings().mascot&&now.mode==='full'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   void import('./onboarding-guide.js?v=2').then(({createTutorialGuide})=>{
    if(!tip.isConnected||c!==onboardingClient()||!c.settings().intro||!c.settings().mascot||c.get()?.hints?.mode!=='full'||context().tourActive||context().busy||context().dialogOpen)return;
    const host=el('span','ld-smart-guide');host.setAttribute('aria-hidden','true');tip.prepend(host);
    const guide=createTutorialGuide(host,{owner:c.owner,allowCharacter:true});guides.set(tip,guide);
    guide.showStep(hint.id==='insight-level'?'summary':hint.id==='insight-weight'?'add-set':'record-set');
    void guide.ready.then(ok=>{if(!ok||!tip.isConnected){guide.destroy();guides.delete(tip);host.remove();}});
   }).catch(()=>{});
  }
  return true;
 }catch{return false;}finally{pending=false;}
}
