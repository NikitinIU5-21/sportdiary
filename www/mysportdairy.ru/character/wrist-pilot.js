// Experimental intermediate wrist poses. Candidate for the development renderer only.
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

// Pilot choreography: preserve the original 1.8 s duration and entry/exit
// poses. On the raised-hand interval, sample the local wrist angle at 20 Hz.
// Use an eased envelope so entry and exit meet the unmodified raised pose.
export const wristPreviewDuration=1800;
export const wristPreviewFps=20;
export function wristPreviewPose(ms){
 const t=Math.max(0,Math.min(wristPreviewDuration,Number.isFinite(ms)?ms:0));
 if(t<100)return {frame:0,angle:0};
 if(t<200)return {frame:1,angle:0};
 if(t>=1700)return {frame:t>=1800?3:1,angle:0};
 const u=t-200,envelope=Math.min(smooth(u/200),smooth((1500-u)/200));
 return {frame:2,angle:Math.max(-12,Math.min(12,Math.round(12*envelope*Math.sin(2*Math.PI*u/500))))};
}

// The live pilot is deliberately less extreme than the visual stress test.
// Nine angles at most; reuse identical positions rather than allocating 37 cells.
export function liveWristFrames(){
 const keys=[],sequence=[];
 for(let t=0;t<=wristPreviewDuration;t+=1000/wristPreviewFps){
  const p=wristPreviewPose(t),u=t-200;
  // Scale the motion before sampling rather than clipping the larger pilot.
  // A 550 ms cycle at 50 ms intervals visits all nine two-degree positions.
  const envelope=Math.min(smooth(u/200),smooth((1500-u)/200));
  const angle=p.frame===2?Math.round(8*envelope*Math.sin(2*Math.PI*u/550)/2)*2:0;
  const key=p.frame===2?'w'+angle:'f'+p.frame;
  let index=keys.indexOf(key);if(index===-1){index=keys.length;keys.push(key);}sequence.push(index);
 }
 return {keys,sequence,fps:wristPreviewFps};
}
export function buildLiveWristAtlas(sheet,track,hero){
 if(!wristRegions[hero]||track.width!==320||track.height!==400||track.cols!==4||track.rows!==2||track.frames!==8||sheet.width!==1280||sheet.height!==800)return null;
 const plan=liveWristFrames(),cols=4,rows=Math.ceil(plan.keys.length/cols);
 const atlas=document.createElement('canvas');atlas.width=cols*320;atlas.height=rows*400;
 const ctx=atlas.getContext('2d',{alpha:true});if(!ctx)return null;
 const sample=document.createElement('canvas');sample.width=320;sample.height=400;
 const sc=sample.getContext('2d',{willReadFrequently:true});if(!sc)return null;
 sc.drawImage(sheet,640,0,320,400,0,0,320,400);
 const original=sc.getImageData(0,0,320,400);
 for(let i=0;i<plan.keys.length;i++){
  const key=plan.keys[i],x=i%cols*320,y=Math.floor(i/cols)*400;
  if(key[0]==='f'){ctx.drawImage(sheet,Number(key.slice(1))*320,0,320,400,x,y,320,400);continue;}
  const pixels=wristCandidate(original.data,320,400,hero,Number(key.slice(1)));
  if(!pixels)return null;ctx.putImageData(new ImageData(pixels,320,400),x,y);
 }
 return {sheet:atlas,track:{...track,cols,rows,frames:plan.keys.length,fps:plan.fps,sequence:plan.sequence,offsetsX:Array(plan.keys.length).fill(0)}};
}
