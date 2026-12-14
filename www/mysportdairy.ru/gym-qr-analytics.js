const qrUrl=token=>typeof token==="string"&&/^[0-9a-f]{32}$/.test(token);
const key="lift.qr.analytics.v1";
let current=null;
export function qrAnalyticsContext(token){
 if(!qrUrl(token))return null;
 try{const saved=JSON.parse(sessionStorage.getItem(key)||"null");if(saved?.token===token&&saved?.consent===true&&Number.isFinite(saved.at)&&Date.now()>=saved.at&&Date.now()-saved.at<30*60000)return saved;}catch{}
 return current?.token===token&&current.consent===true&&Date.now()-current.at<30*60000?current:null;
}
export function clearQrAnalytics(){current=null;try{sessionStorage.removeItem(key);}catch{}}
export function acceptQrAnalytics(token){
 if(!qrUrl(token))return null;
 const context=qrAnalyticsContext(token)??{token,consent:true,at:Date.now(),open:false,click:false};
 current=context;try{sessionStorage.setItem(key,JSON.stringify(context));}catch{}return context;
}
export async function qrAnalyticsEvent(token,event){
 const ctx=qrAnalyticsContext(token),field=event==="open"?"open":event==="signup-click"?"click":null;
 if(!ctx||!field||ctx[field])return;
 // Mark before sending. A failed request is not retried, to avoid duplicate counts.
 ctx[field]=true;current=ctx;try{sessionStorage.setItem(key,JSON.stringify(ctx));}catch{}
 try{await fetch("./api/gym/qr/analytics/event",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",cache:"no-store",keepalive:true,referrerPolicy:"no-referrer",body:JSON.stringify({token,event,consent:true})});}catch{}
}
export function qrSignupFields(token){return qrAnalyticsContext(token)?{qrToken:token,qrAnalyticsConsent:true}:{};}
