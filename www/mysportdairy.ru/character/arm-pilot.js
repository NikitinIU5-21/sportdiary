// Coordinated elbow + wrist candidate. Not imported by the live renderer.
// Apply inverse transforms to the same original texture and sample once;
// the wrist transform is evaluated in the forearm's local coordinates.
import {elbowRegions} from './elbow-pilot.js';
import {wristRegions,wristPreviewPose,wristPreviewDuration} from './wrist-pilot.js';
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function armRegion(hero){
 const e=elbowRegions[hero],w=wristRegions[hero];
 return e&&w?{left:Math.min(e.left,w.left),right:Math.max(e.right,w.right),top:Math.min(e.top,w.top),bottom:Math.max(e.bottom,w.bottom)}:null;
}
export function armCandidate(data,width,height,hero,elbow,wrist){
 const e=elbowRegions[hero],w=wristRegions[hero],r=armRegion(hero);
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(elbow)||!Number.isFinite(wrist)||Math.abs(elbow)>6||Math.abs(wrist)>8)return null;
 const out=new Uint8ClampedArray(data);if(elbow===0&&wrist===0)return out;
 const tilt=Math.tan(wrist*Math.PI/180);
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++){
  let sx=x,sy=y;
  if(elbow!==0&&x>=e.left&&x<e.right&&y>=e.top&&y<e.bottom){
   const weight=smooth((x-e.left)/16)*smooth((e.right-1-x)/20)*smooth((e.bottom-1-y)/20)*smooth((y-e.top)/5);
   const t=-elbow*Math.PI/180*weight,cs=Math.cos(t),sn=Math.sin(t),dx=x-e.pivotX,dy=y-e.pivotY;
   sx=clamp(e.pivotX+dx*cs-dy*sn,e.left,e.right-1);sy=clamp(e.pivotY+dx*sn+dy*cs,e.top,e.bottom-1);
  }
  if(wrist!==0&&sx>=w.left&&sx<=w.right-1&&sy>=w.top&&sy<=w.bottom-1){
   const side=smooth(Math.min(sx-w.left,w.right-1-sx)/12);
   const vertical=smooth((w.bottom-1-sy)/14)*smooth((sy-w.top)/8);
   sx=clamp(sx-tilt*Math.max(0,w.pivot-sy)*side*vertical,w.left,w.right-1);
  }
  if(Math.abs(sx-x)+Math.abs(sy-y)<.001)continue;
  const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(width-1,x0+1),y1=Math.min(height-1,y0+1),fx=sx-x0,fy=sy-y0;
  let a=0,red=0,green=0,blue=0;
  for(const [xx,yy,weight] of [[x0,y0,(1-fx)*(1-fy)],[x1,y0,fx*(1-fy)],[x0,y1,(1-fx)*fy],[x1,y1,fx*fy]]){
   const i=(yy*width+xx)*4,c=data[i+3]*weight;
   a+=c;red+=data[i]*c;green+=data[i+1]*c;blue+=data[i+2]*c;
  }
  const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
 }
 return out;
}
// A small leading forearm movement, with a delayed wrist response.
// Zero envelope at the raised-hand entry/exit. Sample at 20 Hz for QA.
export function armPreviewPose(ms){
 const t=clamp(Number.isFinite(ms)?ms:0,0,wristPreviewDuration);
 const p=wristPreviewPose(t);if(p.frame!==2)return {frame:p.frame,elbow:0,wrist:0};
 const u=t-200,envelope=Math.min(smooth(u/200),smooth((1450-u)/200));
 const phase=2*Math.PI*u/550;
 return {frame:2,elbow:Math.round(4*envelope*Math.sin(phase))||0,wrist:Math.round(6*envelope*Math.sin(phase-Math.PI/5))||0};
}
