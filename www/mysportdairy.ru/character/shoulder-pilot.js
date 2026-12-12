// Isolated shoulder articulation experiment; not used by the live renderer.
// Approximate shoulder centres visually calibrated on wave[2], 320x400.
// Rotate the raised arm as a whole; the upper arm, elbow and hand follow the
// same pivot. Taper only at attachment and crop boundaries.
export const shoulderRegions=Object.freeze([
 {left:32,right:138,top:2,bottom:164,pivotX:125,pivotY:108},
 {left:28,right:138,top:1,bottom:158,pivotX:123,pivotY:102},
 {left:32,right:138,top:2,bottom:150,pivotX:124,pivotY:91}
].map(Object.freeze));
export const shoulderAngles=Object.freeze([-5,-3,-1,0,1,3,5]);
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function shoulderSourcePoint(hero,x,y,angle){
 const r=shoulderRegions[hero];
 if(!r||!Number.isFinite(angle)||Math.abs(angle)>5)return null;
 if(x<r.left||x>=r.right||y<r.top||y>=r.bottom||angle===0)return {x,y};
 const weight=smooth((x-r.left)/20)*smooth((r.right-1-x)/18)*smooth((y-r.top)/10)*smooth((r.bottom-1-y)/24);
 const theta=-angle*Math.PI/180*weight,c=Math.cos(theta),s=Math.sin(theta),dx=x-r.pivotX,dy=y-r.pivotY;
 return {x:clamp(r.pivotX+dx*c-dy*s,r.left,r.right-1),y:clamp(r.pivotY+dx*s+dy*c,r.top,r.bottom-1)};
}
export function shoulderCandidate(data,width,height,hero,angle){
 const r=shoulderRegions[hero];
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(angle)||Math.abs(angle)>5)return null;
 const out=new Uint8ClampedArray(data);if(angle===0)return out;
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++){
  const p=shoulderSourcePoint(hero,x,y,angle);
  if(Math.abs(p.x-x)+Math.abs(p.y-y)<.001)continue;
  const x0=Math.floor(p.x),y0=Math.floor(p.y),x1=Math.min(r.right-1,x0+1),y1=Math.min(r.bottom-1,y0+1),fx=p.x-x0,fy=p.y-y0;
  let a=0,red=0,green=0,blue=0;
  for(const [xx,yy,weight] of [[x0,y0,(1-fx)*(1-fy)],[x1,y0,fx*(1-fy)],[x0,y1,(1-fx)*fy],[x1,y1,fx*fy]]){
   const i=(yy*width+xx)*4,c=data[i+3]*weight;
   a+=c;red+=data[i]*c;green+=data[i+1]*c;blue+=data[i+2]*c;
  }
  const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
 }
 return out;
}
