// Local forearm rotation pilot, not selected by the live renderer.
// Calibrated against the three original raised-hand wave[2] images at 320x400.
// Rotate around the elbow with soft boundaries, preserving all other pixels.
export const elbowRegions=Object.freeze([
 {left:38,right:138,top:4,bottom:150,pivotX:94,pivotY:126},
 {left:32,right:139,top:1,bottom:145,pivotX:86,pivotY:118},
 {left:38,right:138,top:2,bottom:135,pivotX:94,pivotY:105}
].map(Object.freeze));
export const elbowAngles=Object.freeze([-6,-4,-2,0,2,4,6]);
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function elbowCandidate(data,width,height,hero,angle){
 const r=elbowRegions[hero];
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(angle)||Math.abs(angle)>6)return null;
 const out=new Uint8ClampedArray(data);
 if(angle===0)return out;
 const {left,right,top,bottom,pivotX,pivotY}=r;
 for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
  const weight=smooth((x-left)/16)*smooth((right-1-x)/20)*smooth((bottom-1-y)/20)*smooth((y-top)/5);
  if(weight===0)continue;
  const t=-angle*Math.PI/180*weight,cs=Math.cos(t),sn=Math.sin(t),dx=x-pivotX,dy=y-pivotY;
  const sx=Math.max(left,Math.min(right-1,pivotX+dx*cs-dy*sn)),sy=Math.max(top,Math.min(bottom-1,pivotY+dx*sn+dy*cs));
  const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(right-1,x0+1),y1=Math.min(bottom-1,y0+1),fx=sx-x0,fy=sy-y0;
  let a=0,red=0,green=0,blue=0;
  for(const [xx,yy,w] of [[x0,y0,(1-fx)*(1-fy)],[x1,y0,fx*(1-fy)],[x0,y1,(1-fx)*fy],[x1,y1,fx*fy]]){
   const i=(yy*width+xx)*4,coverage=data[i+3]*w;
   a+=coverage;red+=data[i]*coverage;green+=data[i+1]*coverage;blue+=data[i+2]*coverage;
  }
  const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
 }
 return out;
}
