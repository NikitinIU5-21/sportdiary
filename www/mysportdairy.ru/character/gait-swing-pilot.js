// Isolated swing-leg experiment on the two passing drawings, in registered
// source coordinates (320x400, including the original offsetsX).
// Only the visible rear shin/shoe is eligible. No synthesis of occluded anatomy.
import {gaitPilotPose,gaitBodyCandidate} from './gait-pilot.js';
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Approximate measured pivots and conservative exclusion envelopes. The
// right edge narrows toward the sole to protect the planted front shoe.
export const swingRegions=Object.freeze([
 {2:{px:190,py:266,left:72,top:263,bottom:374,rightTop:183,rightBottom:132},4:{px:151,py:281,left:70,top:278,bottom:373,rightTop:155,rightBottom:131}},
 {2:{px:188,py:258,left:66,top:255,bottom:373,rightTop:177,rightBottom:127},4:{px:148,py:281,left:78,top:278,bottom:373,rightTop:162,rightBottom:139}},
 {2:{px:203,py:265,left:83,top:262,bottom:374,rightTop:190,rightBottom:146},4:{px:150,py:282,left:78,top:279,bottom:373,rightTop:165,rightBottom:142}}
].map(h=>Object.freeze(Object.fromEntries(Object.entries(h).map(([k,v])=>[k,Object.freeze(v)])))));
export function swingRightEdge(r,y){
 return r.rightTop+(r.rightBottom-r.rightTop)*clamp((y-r.top)/(r.bottom-r.top),0,1);
}
export function swingWeight(r,x,y){
 if(!r||y<r.top||y>=r.bottom||x<r.left)return 0;
 const right=swingRightEdge(r,y);
 if(x>=right)return 0;
 return smooth((x-r.left)/12)*smooth((right-x)/15)*smooth((y-r.top)/22)*smooth((r.bottom-1-y)/14);
}
export function gaitSwingPose(ms){
 const p=gaitPilotPose(ms);
 // The passing foot advances from behind the body toward the next contact.
 // No extra movement on contact frames, or on an original key timestamp.
 return {...p,swing:p.dx!==0&&(p.frame===2||p.frame===4)?-3:0};
}
export function gaitSwingCandidate(data,width,height,hero,pose){
 if(!pose||!Number.isFinite(pose.swing)||Math.abs(pose.swing)>3)return null;
 const body=gaitBodyCandidate(data,width,height,hero,pose.dx,pose.dy);
 if(!body)return null;
 if(pose.swing===0)return body;
 const r=swingRegions[hero]?.[pose.frame];if(!r)return null;
 const out=body.slice();
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<Math.ceil(swingRightEdge(r,y));x++){
  const weight=swingWeight(r,x,y);if(!weight)continue;
  const theta=-pose.swing*Math.PI/180*weight,c=Math.cos(theta),s=Math.sin(theta),dx=x-r.px,dy=y-r.py;
  // Limit source coordinates to the swing envelope: never pull a pixel
  // from the protected supporting foot into the swinging shin.
  const sy=clamp(r.py+dx*s+dy*c,r.top,r.bottom-1);
  const sx=clamp(r.px+dx*c-dy*s,r.left,Math.floor(Math.min(swingRightEdge(r,sy),swingRightEdge(r,Math.ceil(sy))))-1);
  const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(x0+1,Math.floor(swingRightEdge(r,Math.ceil(sy)))-1),y1=Math.min(r.bottom-1,y0+1),fx=sx-x0,fy=sy-y0;
  let a=0,red=0,green=0,blue=0;
  // Match the exact reference accumulation order without transient arrays.
  for(let k=0;k<4;k++){
   const xx=k&1?x1:x0,yy=k&2?y1:y0,w=(k&1?fx:1-fx)*(k&2?fy:1-fy);
   const i=(yy*width+xx)*4,c=body[i+3]*w;
   a+=c;red+=body[i]*c;green+=body[i+1]*c;blue+=body[i+2]*c;
  }
  const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
 }
 return out;
}
