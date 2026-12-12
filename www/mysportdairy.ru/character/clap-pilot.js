// Second clap candidate: calibrated horizontal mapping of the open-palms
// frame. Move the entire visible palm/forearm region, not merely its RGB.
// A monotone row mapping avoids folds and keeps the original head/legs.
// Calibrated to 75% of the preceding candidate; maintain the 3% QA limit.
export const clapRegions=Object.freeze([
 {left:65,right:255,top:96,bottom:205,palmL:138,palmR:211,shiftL:13.5,shiftR:12},
 {left:65,right:255,top:96,bottom:205,palmL:136,palmR:213,shiftL:13.5,shiftR:12},
 {left:65,right:255,top:96,bottom:205,palmL:140,palmR:198,shiftL:11.25,shiftR:9}
].map(Object.freeze));
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function clapWeight(r,x,y){
 if(x<=r.left||x>=r.right||y<=r.top||y>=r.bottom)return 0;
 return smooth((y-r.top)/24)*smooth((r.bottom-y)/50);
}
export function clapSourceX(r,x,y,level){
 const weight=clapWeight(r,x,y)*level;
 if(!weight)return x;
 const src=[r.left,r.palmL,r.palmR,r.right];
 const dst=[r.left,r.palmL+r.shiftL*weight,r.palmR-r.shiftR*weight,r.right];
 for(let k=0;k<3;k++)if(x<=dst[k+1])return src[k]+(x-dst[k])*(src[k+1]-src[k])/(dst[k+1]-dst[k]);
 return x;
}
export function clapCandidate(data,width,height,hero,level){
 const r=clapRegions[hero];
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(level)||level<0||level>1)return null;
 const out=new Uint8ClampedArray(data);if(level===0)return out;
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++){
  const sx=clapSourceX(r,x,y,level);
  if(Math.abs(sx-x)<.001)continue;
  const x0=Math.floor(sx),x1=x0+1,f=sx-x0,i=(y*width+x)*4,a=(y*width+x0)*4,b=(y*width+x1)*4;
  const wa=data[a+3]*(1-f),wb=data[b+3]*f,total=wa+wb;
  out[i+3]=total;for(let k=0;k<3;k++)out[i+k]=total?(data[a+k]*wa+data[b+k]*wb)/total:0;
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

export const clapPilotKeys=Object.freeze(['neutral','open','approach1','approach2','contact']);
// Generate five reusable complete cells, not 22 separate textures.
export function buildClapAtlas(sheet,track,hero){
 if(!clapRegions[hero]||track.width!==320||track.height!==400||track.cols!==3||track.rows!==1||track.frames!==3||sheet.width!==960||sheet.height!==400)return null;
 const atlas=document.createElement('canvas');atlas.width=960;atlas.height=800;
 const ctx=atlas.getContext('2d',{alpha:true});if(!ctx)return null;
 const sample=document.createElement('canvas');sample.width=320;sample.height=400;
 const sc=sample.getContext('2d',{willReadFrequently:true});if(!sc)return null;
 sc.drawImage(sheet,320,0,320,400,0,0,320,400);
 const open=sc.getImageData(0,0,320,400).data;
 for(let i=0;i<clapPilotKeys.length;i++){
  const key=clapPilotKeys[i],x=i%3*320,y=Math.floor(i/3)*400;
  if(key==='approach1'||key==='approach2'){
   const pixels=clapCandidate(open,320,400,hero,key==='approach1'?.5:1);
   if(!pixels)return null;ctx.putImageData(new ImageData(pixels,320,400),x,y);
  }else ctx.drawImage(sheet,(key==='neutral'?0:key==='open'?1:2)*320,0,320,400,x,y,320,400);
 }
 return {sheet:atlas,track:{...track,cols:3,rows:2,frames:5,fps:clapPilotFps,sequence:clapPilotSequence.map(k=>clapPilotKeys.indexOf(k)),offsetsX:Array(5).fill(0)}};
}
