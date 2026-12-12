// Experimental intermediate wrist poses. Not imported by the live renderer.
// Use the original raised-hand frame, not a second face/body or a crossfade.
export const wristRegions=Object.freeze([
 {left:52,right:130,top:4,bottom:120,pivot:100},
 {left:48,right:132,top:2,bottom:105,pivot:83},
 {left:49,right:131,top:4,bottom:112,pivot:90}
].map(Object.freeze));
export const wristAngles=Object.freeze([-12,-8,-4,0,4,8,12]);
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
// Inverse horizontal shear, tapered at the wrist and sides. Premultiplied
// bilinear sampling prevents transparent RGB from bleeding into the fingers.
export function wristCandidate(data,width,height,hero,angle){
 const r=wristRegions[hero];
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(angle)||Math.abs(angle)>12)return null;
 const out=new Uint8ClampedArray(data);
 if(angle===0)return out;
 const tilt=Math.tan(angle*Math.PI/180);
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++){
  const side=smooth(Math.min(x-r.left,r.right-1-x)/12);
  const vertical=smooth((r.bottom-1-y)/14)*smooth((y-r.top)/8);
  const delta=tilt*Math.max(0,r.pivot-y)*side*vertical;
  if(Math.abs(delta)<.001)continue;
  const u=Math.max(r.left,Math.min(r.right-1,x-delta)),a=Math.floor(u),b=Math.min(r.right-1,a+1),f=u-a;
  const ia=(y*width+a)*4,ib=(y*width+b)*4,i=(y*width+x)*4;
  const wa=data[ia+3]*(1-f),wb=data[ib+3]*f,total=wa+wb;
  out[i+3]=total;
  for(let k=0;k<3;k++)out[i+k]=total>0?(data[ia+k]*wa+data[ib+k]*wb)/total:0;
 }
 return out;
}
