// Analytics boundary: no identifier, payload, network or storage until a reviewed transport is configured.
export const pages=Object.freeze(['overview','plan','templates','generator','achievements','history','progress','catalog','gym','body','anatomy','settings','character','help','more']);
export const goals=Object.freeze(['login_complete','workout_start','workout_complete','template_create']);
export const enabled=false;
export function createAnalytics({active=false,consent=()=>false,send=null}={}){
 let last=null;
 const allowed=()=>{try{return active===true&&typeof send==='function'&&consent()===true;}catch{return false;}};
 const emit=(type,name)=>{
  if(!allowed())return false;
  try{const result=send(Object.freeze({type,name}));if(result&&typeof result.catch==='function')result.catch(()=>{});return true;}catch{return false;}
 };
 return Object.freeze({
  page(name){if(!allowed()||!pages.includes(name)){last=null;return false;}if(last===name)return false;if(!emit('pageview',name))return false;last=name;return true;},
  goal(name){return goals.includes(name)&&emit('goal',name);},
  reset(){last=null;}
 });
}
export const analytics=createAnalytics({active:enabled});
