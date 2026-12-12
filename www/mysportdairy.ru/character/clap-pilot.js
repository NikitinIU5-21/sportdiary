// Isolated clap approach candidate, sampled from the original open palms (cell 1).
// Preserve the head, torso outside the two masks and every alpha byte.
// This is a local texture experiment, not a reconstruction of occluded fingers.
export const clapRegions=Object.freeze([
 [{l:113,r:158,t:108,b:181,dir:1},{l:189,r:233,t:103,b:175,dir:-1}],
 [{l:112,r:157,t:106,b:178,dir:1},{l:190,r:234,t:102,b:174,dir:-1}],
 [{l:113,r:155,t:104,b:171,dir:1},{l:180,r:223,t:103,b:172,dir:-1}]
].map(a=>Object.freeze(a.map(Object.freeze))));
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function clapWeight(r,x,y){
 if(x<=r.l||x>=r.r||y<=r.t||y>=r.b)return 0;
 return smooth(Math.min(x-r.l,r.r-x)/12)*smooth(Math.min(y-r.t,r.b-y)/12);
}
export function clapCandidate(data,width,height,hero,level){
 const regions=clapRegions[hero];
 if(!regions||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(level)||level<0||level>1)return null;
 const out=new Uint8ClampedArray(data);if(level===0)return out;
 for(const r of regions)for(let y=r.t;y<r.b;y++)for(let x=r.l;x<r.r;x++){
  const weight=clapWeight(r,x,y);if(!weight)continue;
  const sx=x-r.dir*5*level*weight,x0=Math.floor(sx),x1=x0+1,f=sx-x0;
  const i=(y*width+x)*4,a=(y*width+x0)*4,b=(y*width+x1)*4;
  if(data[i+3]<240||data[a+3]<240||data[b+3]<240)continue;
  for(let k=0;k<3;k++)out[i+k]=data[a+k]*(1-f)+data[b+k]*f;
 }
 return out;
}
// Separate approach, impact and release: the original closed-palms cell
// remains the contact image. Two intermediate approach levels are reused.
export const clapPilotFps=12;
export const clapPilotSequence=Object.freeze([
 'neutral','neutral','open','approach1','approach2','contact',
 'approach2','approach1','open','approach1','approach2','contact',
 'approach2','approach1','open','approach1','approach2','contact',
 'approach2','approach1','open','neutral'
]);
export function clapPilotPose(ms){
 const t=Math.max(0,Number.isFinite(ms)?ms:0);
 return clapPilotSequence[Math.min(clapPilotSequence.length-1,Math.floor(t*clapPilotFps/1000))];
}
