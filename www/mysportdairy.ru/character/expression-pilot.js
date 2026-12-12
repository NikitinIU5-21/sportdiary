// Neutral-expression candidate: preserve the original face and its alpha.
// No replacement artwork or live-renderer integration until visual review.
// Individually limited stylization: realistic face receives less eye/mouth warp.
export const expressionRegions=Object.freeze([
 {width:449,height:657,features:[
  {l:204,r:264,t:114,b:134,cy:125,cx:234,raise:3.2,stretch:0,round:0},
  {l:205,r:265,t:131,b:154,cy:142,cx:235,raise:0,stretch:.24,round:0},
  {l:216,r:263,t:154,b:175,cy:164,cx:239,raise:0,stretch:.26,round:.16}]},
 {width:450,height:656,features:[
  {l:208,r:265,t:96,b:117,cy:109,cx:237,raise:3.2,stretch:0,round:0},
  {l:210,r:265,t:116,b:134,cy:124,cx:237,raise:0,stretch:.24,round:0},
  {l:212,r:263,t:135,b:157,cy:145,cx:237,raise:0,stretch:.26,round:.16}]},
 {width:419,height:660,features:[
  {l:187,r:239,t:90,b:106,cy:101,cx:213,raise:2.4,stretch:0,round:0},
  {l:188,r:239,t:104,b:119,cy:111,cx:213,raise:0,stretch:.18,round:0},
  {l:193,r:235,t:119,b:138,cy:128,cx:214,raise:0,stretch:.12,round:.08}]}
].map(r=>Object.freeze({...r,features:Object.freeze(r.features.map(Object.freeze))})));
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function expressionMask(f,x,y){
 if(x<=f.l||x>=f.r||y<=f.t||y>=f.b)return 0;
 return smooth(Math.min(x-f.l,f.r-x)/6)*smooth(Math.min(y-f.t,f.b-y)/5);
}
export function surpriseCandidate(data,width,height,hero,level){
 const r=expressionRegions[hero];
 if(!r||r.width!==width||r.height!==height||data.length!==width*height*4||!Number.isFinite(level)||level<0||level>1)return null;
 const out=new Uint8ClampedArray(data);if(level===0)return out;
 // Sample the original only once. The eye and brow masks do not replace
 // features; near-opaque neutral mesh pixels (alpha 250–255) are valid.
 // Preserve every original alpha value. The mouth adjustment is a subtle alert expression, not a drawn O.
 for(let y=Math.min(...r.features.map(f=>f.t));y<=Math.max(...r.features.map(f=>f.b));y++){
  for(let x=Math.min(...r.features.map(f=>f.l));x<=Math.max(...r.features.map(f=>f.r));x++){
   let dx=0,dy=0;
   for(const f of r.features){
    const w=expressionMask(f,x,y)*level;
    dx+=(x-f.cx)*f.round*w;
    dy+=(f.raise-(y-f.cy)*f.stretch)*w;
   }
   if(Math.abs(dx)+Math.abs(dy)<.001)continue;
   const i=(y*width+x)*4;if(data[i+3]<250)continue;
   const sx=x+dx,sy=y+dy,x0=Math.floor(sx),y0=Math.floor(sy),fx=sx-x0,fy=sy-y0;
   const ids=[(y0*width+x0)*4,(y0*width+x0+1)*4,((y0+1)*width+x0)*4,((y0+1)*width+x0+1)*4];
   if(ids.some(j=>data[j+3]<250))continue;
   const weights=[(1-fx)*(1-fy),fx*(1-fy),(1-fx)*fy,fx*fy];
   for(let c=0;c<3;c++)out[i+c]=ids.reduce((sum,j,k)=>sum+data[j+c]*weights[k],0);
  }
 }
 return out;
}
// Short eyebrow lift, held expression and easing back to neutral.
export const surpriseDuration=1100;
export function surpriseLevel(ms){
 const t=Math.max(0,Math.min(surpriseDuration,Number.isFinite(ms)?ms:0));
 return t<180?smooth(t/180):t<720?1:smooth((surpriseDuration-t)/(surpriseDuration-720));
}
