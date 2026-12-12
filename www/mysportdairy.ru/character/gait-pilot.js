// First isolated gait experiment. Not enabled by the live player.
// Retain the five original drawings and exact calibrated contact times.
// Insert a low-amplitude weight-transfer pose between each 200 ms key.
// The lower shoe region is unchanged; do not synthesize hidden limbs.
import {walkSequence,walkFps} from './pose-atlas-manifest.js?v=9';
export const gaitPilotFps=walkFps*2;
export const gaitPilotCycleMs=walkSequence.length*1000/walkFps;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export const gaitBodyRegions=Object.freeze([
 {pelvis:218,anchor:325},
 {pelvis:213,anchor:325},
 {pelvis:212,anchor:325}
].map(Object.freeze));
export function gaitPilotPose(ms){
 const t=Math.max(0,Math.min(gaitPilotCycleMs,Number.isFinite(ms)?ms:0));
 const step=Math.floor(t/100),key=Math.floor(step/2)%walkSequence.length;
 const frame=walkSequence[key],middle=step%2===1;
 // Compression after double support; slight rise during single support.
 // Keep both original contact and passing images on their original timestamps.
 const passing=frame===2||frame===4;
 return {frame,dx:middle?(passing?-3:3):0,dy:middle?(passing?-4:4):0};
}
export function gaitBodyCandidate(data,width,height,hero,dx,dy){
 const r=gaitBodyRegions[hero];
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)>3||Math.abs(dy)>4)return null;
 const out=new Uint8ClampedArray(data);if(dx===0&&dy===0)return out;
 // Rigid upper-body shift, gradually tapering through thigh and shin.
 // All pixels y>=anchor, including the complete sole band, stay identical.
 for(let y=0;y<r.anchor;y++){
  const weight=smooth((r.anchor-1-y)/(r.anchor-1-r.pelvis));
  if(!weight)continue;
  for(let x=0;x<width;x++){
   const sx=x-dx*weight,sy=y-dy*weight;
   const x0=Math.floor(sx),y0=Math.floor(sy),fx=sx-x0,fy=sy-y0;
   let a=0,red=0,green=0,blue=0;
   // Scalar bilinear neighbours: avoid allocating five arrays per pixel.
   // Preserve the original sample order and arithmetic for exact RGBA output.
   for(let k=0;k<4;k++){
    const xx=x0+(k&1),yy=y0+(k>>1),w=(k&1?fx:1-fx)*(k&2?fy:1-fy);
    if(xx<0||xx>=width||yy<0||yy>=height)continue;
    const i=(yy*width+xx)*4,c=data[i+3]*w;
    a+=c;red+=data[i]*c;green+=data[i+1]*c;blue+=data[i+2]*c;
   }
   const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
  }
 }
 return out;
}
