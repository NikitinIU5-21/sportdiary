// Three-joint animation experiment; opt-in integration candidate.
import {shoulderRegions,shoulderSourcePoint} from './shoulder-pilot.js?v=1';
import {armPreviewPose} from './arm-pilot.js?v=1';
import {elbowRegions} from './elbow-pilot.js?v=1';
import {wristRegions,wristPreviewPose,wristPreviewDuration} from './wrist-pilot.js?v=2';
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function fullArmRegion(hero){
 const e=elbowRegions[hero],w=wristRegions[hero],s=shoulderRegions[hero];
 return e&&w&&s?{left:Math.min(e.left,w.left,s.left),right:Math.max(e.right,w.right,s.right),top:Math.min(e.top,w.top,s.top),bottom:Math.max(e.bottom,w.bottom,s.bottom)}:null;
}
export function fullArmCandidate(data,width,height,hero,shoulder,elbow,wrist){
 const e=elbowRegions[hero],w=wristRegions[hero],r=fullArmRegion(hero);
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(shoulder)||Math.abs(shoulder)>5||!Number.isFinite(elbow)||!Number.isFinite(wrist)||Math.abs(elbow)>6||Math.abs(wrist)>8)return null;
 const out=new Uint8ClampedArray(data);if(shoulder===0&&elbow===0&&wrist===0)return out;
 const tilt=Math.tan(wrist*Math.PI/180);
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++){
  // Compose inverse shoulder, elbow and wrist transforms before sampling.
  const parent=shoulderSourcePoint(hero,x,y,shoulder);
  let sx=parent.x,sy=parent.y;
  if(elbow!==0&&sx>=e.left&&sx<e.right&&sy>=e.top&&sy<e.bottom){
   const weight=smooth((sx-e.left)/16)*smooth((e.right-1-sx)/20)*smooth((e.bottom-1-sy)/20)*smooth((sy-e.top)/5);
   const t=-elbow*Math.PI/180*weight,cs=Math.cos(t),sn=Math.sin(t),dx=sx-e.pivotX,dy=sy-e.pivotY;
   sx=clamp(e.pivotX+dx*cs-dy*sn,e.left,e.right-1);sy=clamp(e.pivotY+dx*sn+dy*cs,e.top,e.bottom-1);
  }
  if(wrist!==0&&sx>=w.left&&sx<=w.right-1&&sy>=w.top&&sy<=w.bottom-1){
   const side=smooth(Math.min(sx-w.left,w.right-1-sx)/12);
   const vertical=smooth((w.bottom-1-sy)/14)*smooth((sy-w.top)/8);
   sx=clamp(sx-tilt*Math.max(0,w.pivot-sy)*side*vertical,w.left,w.right-1);
  }
  if(Math.abs(sx-x)+Math.abs(sy-y)<.001)continue;
  const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(width-1,x0+1),y1=Math.min(height-1,y0+1),fx=sx-x0,fy=sy-y0;
  const i0=(y0*width+x0)*4,i1=(y0*width+x1)*4,i2=(y1*width+x0)*4,i3=(y1*width+x1)*4;
  const c0=data[i0+3]*((1-fx)*(1-fy)),c1=data[i1+3]*(fx*(1-fy)),c2=data[i2+3]*((1-fx)*fy),c3=data[i3+3]*(fx*fy);
  const a=c0+c1+c2+c3,red=data[i0]*c0+data[i1]*c1+data[i2]*c2+data[i3]*c3,green=data[i0+1]*c0+data[i1+1]*c1+data[i2+1]*c2+data[i3+1]*c3,blue=data[i0+2]*c0+data[i1+2]*c1+data[i2+2]*c2+data[i3+2]*c3;
  const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
 }
 return out;
}

// Shoulder leads elbow; wrist lags elbow. Preserve the existing arm
// timeline and add only a low-amplitude parent motion.
export function fullArmPreviewPose(ms){
 const p=armPreviewPose(ms);if(p.frame!==2)return {...p,shoulder:0};
 const t=clamp(Number.isFinite(ms)?ms:0,0,wristPreviewDuration),u=t-200;
 const envelope=Math.min(smooth(u/200),smooth((1450-u)/200));
 return {...p,shoulder:Math.round(3*envelope*Math.sin(2*Math.PI*u/550+Math.PI/5))||0};
}

// Same 20-cell memory ceiling as the preceding two-joint candidate.
export function liveFullArmFrames(){
 const keys=[],poses=[],sequence=[];
 for(let t=0;t<=wristPreviewDuration;t+=50){
  const p=fullArmPreviewPose(t),key=p.frame===2?'a'+p.shoulder+':'+p.elbow+':'+p.wrist:'f'+p.frame;
  let index=keys.indexOf(key);if(index===-1){index=keys.length;keys.push(key);poses.push(p);}
  sequence.push(index);
 }
 return {keys,poses,sequence,fps:20};
}
// Experimental timing only: ease into and out of the original raised-hand
// sequence by holding the preparation pose and the unwarped endpoint.
// Keep the default atlas unchanged until browser and visual acceptance.
export function fullArmTransitionPreviewPose(ms){
 const t=clamp(Number.isFinite(ms)?ms:0,0,wristPreviewDuration);
 const ease=t<300?200*smooth(t/300):t>1500?1650+150*smooth((t-1500)/300):200+(t-300)*1450/1200;
 return fullArmPreviewPose(ease);
}
// Isolated bridge experiment: reserve the one remaining atlas cell for
// an intermediate arm image. Reuse it on entry and exit without changing
// total duration. The image must be supplied separately and visually approved.
export function waveBridgePlan(){
 const base=liveFullArmFrames();
 const raised=base.keys.indexOf('a0:0:0'),prep=base.keys.indexOf('f1');
 if(raised<0||prep<0||base.keys.length>=20)return null;
 const bridge=base.keys.length,sequence=base.sequence.slice();
 const enter=sequence.indexOf(raised),leave=sequence.lastIndexOf(raised);
 if(enter<1||leave+1>=sequence.length||sequence[enter-1]!==prep||sequence[leave+1]!==prep)return null;
 sequence[enter-1]=bridge;sequence[leave+1]=bridge;
 return {...base,keys:[...base.keys,'bridge'],poses:[...base.poses,{frame:'bridge'}],sequence};
}
export function buildLiveFullArmAtlas(sheet,track,hero,bridgeImage=null){
 if(!fullArmRegion(hero)||!sheet||!track||track.width!==320||track.height!==400||track.cols!==4||track.rows!==2||track.frames!==8||sheet.width!==1280||sheet.height!==800)return null;
 // An explicitly supplied full-frame image is required for the opt-in experiment.
 if(bridgeImage!==null&&(bridgeImage.width!==320||bridgeImage.height!==400))return null;
 const plan=bridgeImage===null?liveFullArmFrames():waveBridgePlan();
 if(!plan)return null;
 const cols=4,rows=Math.ceil(plan.keys.length/cols);
 if(rows>5)return null;
 const atlas=document.createElement('canvas');atlas.width=cols*320;atlas.height=rows*400;
 const ctx=atlas.getContext('2d',{alpha:true});if(!ctx)return null;
 const sample=document.createElement('canvas');sample.width=320;sample.height=400;
 const sc=sample.getContext('2d',{willReadFrequently:true});if(!sc)return null;
 sc.drawImage(sheet,640,0,320,400,0,0,320,400);
 const original=sc.getImageData(0,0,320,400);
 for(let i=0;i<plan.poses.length;i++){
  const p=plan.poses[i],x=i%cols*320,y=Math.floor(i/cols)*400;
  if(p.frame==='bridge'){ctx.drawImage(bridgeImage,0,0,320,400,x,y,320,400);continue;}
  if(p.frame!==2){ctx.drawImage(sheet,p.frame*320,0,320,400,x,y,320,400);continue;}
  const pixels=fullArmCandidate(original.data,320,400,hero,p.shoulder,p.elbow,p.wrist);
  if(!pixels)return null;ctx.putImageData(new ImageData(pixels,320,400),x,y);
 }
 return {sheet:atlas,track:{...track,cols,rows,frames:plan.keys.length,fps:plan.fps,sequence:plan.sequence,offsetsX:Array(plan.keys.length).fill(0)}};
}
