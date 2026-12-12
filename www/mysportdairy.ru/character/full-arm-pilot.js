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

// Wave bridge: reproduce the landmark-based offline midpoint in the browser.
// The wrist is a single element. Only the bounded arm region is resampled.
const marks=[
 [[97,47,19,30],[95,75,12,25],[94,98,3,20],[91,126,0,13],[89,139,3,8],[118,113,3,7]],
 [[90,22,25,48],[91,53,18,40],[89,80,5,32],[87,109,0,24],[88,125,1,20],[119,106,2,10]],
 [[98,30,20,38],[98,52,15,32],[94,71,4,30],[89,100,0,22],[88,117,1,14],[120,97,2,8]]
];
function triangulate(points){
 const p=[...points,[-1000,-1000],[2000,-1000],[0,2000]],n=points.length;
 const circle=(a,b,c)=>{const [x,y]=p[a],[u,v]=p[b],[s,t]=p[c],d=2*(x*(v-t)+u*(t-y)+s*(y-v));if(Math.abs(d)<1e-9)return null;const A=x*x+y*y,B=u*u+v*v,C=s*s+t*t,cx=(A*(v-t)+B*(t-y)+C*(y-v))/d,cy=(A*(s-u)+B*(x-s)+C*(u-x))/d;return {a,b,c,cx,cy,r:(cx-x)**2+(cy-y)**2};};
 let tris=[circle(n,n+1,n+2)];
 for(let i=0;i<n;i++){const [x,y]=p[i],bad=tris.filter(t=>(x-t.cx)**2+(y-t.cy)**2<=t.r+1e-7),edges=new Map();for(const t of bad)for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){const k=Math.min(a,b)+':'+Math.max(a,b);if(edges.has(k))edges.delete(k);else edges.set(k,[a,b]);}const remove=new Set(bad);tris=tris.filter(t=>!remove.has(t));for(const [a,b] of edges.values()){const t=circle(a,b,i);if(t)tris.push(t);}}
 return tris.filter(t=>t.a<n&&t.b<n&&t.c<n).map(t=>[t.a,t.b,t.c]);
}
export function landmarkBridge(data,width,height,hero){
 if(!marks[hero]||width!==320||height!==400||data.length!==width*height*4)return null;
 const pts=new Map(),add=(x,y,dx=0,dy=0)=>pts.set(x+':'+y,[x,y,dx,dy]);
 for(let x=36;x<=145;x+=12){add(x,0);add(x,180);}
 for(let y=0;y<=180;y+=12){add(36,y);add(145,y);}
 add(36,180);add(145,0);add(145,180);
 for(const [x,y,dx,dy] of marks[hero])for(const shift of [-19,0,19])if(x+shift>36&&x+shift<145)add(x+shift,y,dx*.5,dy*.5);
 for(const y of [55,95,120,150])add(139,y);
 const src=[...pts.values()],dst=src.map(([x,y,dx,dy])=>[x+dx,y+dy]),tris=triangulate(dst);
 const out=new Uint8ClampedArray(data),covered=new Uint8Array(110*181);
 for(const [i,j,k] of tris){const [ax,ay]=dst[i],[bx,by]=dst[j],[cx,cy]=dst[k],d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(d)<1e-9)continue;
 for(let y=Math.max(0,Math.ceil(Math.min(ay,by,cy)-1e-7));y<=Math.min(180,Math.floor(Math.max(ay,by,cy)+1e-7));y++)for(let x=Math.max(36,Math.ceil(Math.min(ax,bx,cx)-1e-7));x<=Math.min(145,Math.floor(Math.max(ax,bx,cx)+1e-7));x++){
 const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/d,v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/d,w=1-u-v;if(Math.min(u,v,w)<-1e-7)continue;
 covered[y*110+x-36]=1;
 const sx=Math.max(0,Math.min(319,src[i][0]*u+src[j][0]*v+src[k][0]*w)),sy=Math.max(0,Math.min(399,src[i][1]*u+src[j][1]*v+src[k][1]*w));
 const x0=Math.floor(sx),y0=Math.floor(sy),fx=sx-x0,fy=sy-y0,ix=(y*320+x)*4;
 let a=0,r=0,g=0,b=0;for(const [xx,yy,q] of [[x0,y0,(1-fx)*(1-fy)],[Math.min(319,x0+1),y0,fx*(1-fy)],[x0,Math.min(399,y0+1),(1-fx)*fy],[Math.min(319,x0+1),Math.min(399,y0+1),fx*fy]]){const o=(yy*320+xx)*4,c=data[o+3]*q;a+=c;r+=data[o]*c;g+=data[o+1]*c;b+=data[o+2]*c;}
 out[ix+3]=a;out[ix]=a?r/a:0;out[ix+1]=a?g/a:0;out[ix+2]=a?b/a:0;
 }}
 if(covered.some(v=>!v))return null;
 return out;
}

export function buildLandmarkWaveAtlas(sheet,track,hero){if(!sheet||!track||track.width!==320||track.height!==400||sheet.width!==1280||sheet.height!==800)return null;const c=document.createElement('canvas');c.width=320;c.height=400;const ctx=c.getContext('2d',{willReadFrequently:true});if(!ctx)return null;ctx.drawImage(sheet,640,0,320,400,0,0,320,400);const data=landmarkBridge(ctx.getImageData(0,0,320,400).data,320,400,hero);if(!data)return null;ctx.putImageData(new ImageData(data,320,400),0,0);return buildLiveFullArmAtlas(sheet,track,hero,c);}
