// Isolated rest-gesture experiment; no renderer activation.
// Coordinates are on original 320x400 apex drawings, calibrated per hero.
// Watch: lift the pointing finger away from the contact pose.
// Water: a small bottle/hand rotation around the mouth attachment.
// The original neutral, preparation and contact drawings remain untouched.
export const restGestureRegions=Object.freeze({
 watch:Object.freeze([
  {left:132,right:183,top:123,bottom:159,cx:165,cy:140,amplitude:4},
  {left:130,right:183,top:116,bottom:151,cx:165,cy:133,amplitude:4},
  {left:135,right:178,top:112,bottom:149,cx:158,cy:130,amplitude:3}
 ].map(Object.freeze)),
 water:Object.freeze([
  {left:174,right:245,top:48,bottom:117,px:174,py:76,amplitude:-5},
  {left:169,right:249,top:32,bottom:108,px:169,py:65,amplitude:-5},
  {left:101,right:159,top:20,bottom:87,px:159,py:52,amplitude:5}
 ].map(Object.freeze))
});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function restGestureWeight(r,x,y){
 if(!r||x<=r.left||x>=r.right||y<=r.top||y>=r.bottom)return 0;
 return smooth(Math.min(x-r.left,r.right-x)/10)*smooth(Math.min(y-r.top,r.bottom-y)/10);
}
export function restGestureCandidate(data,width,height,hero,name,level){
 const r=restGestureRegions[name]?.[hero];
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(level)||level<0||level>1)return null;
 const out=new Uint8ClampedArray(data);if(level===0)return out;
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++){
  const w=restGestureWeight(r,x,y)*level;if(!w)continue;
  let sx=x,sy=y;
  if(name==='watch'){
   // Move the existing fingertip/hand upward, with fixed mask edges.
   sy=y+r.amplitude*w;
  }else{
   const t=-r.amplitude*w*Math.PI/180,cs=Math.cos(t),sn=Math.sin(t),dx=x-r.px,dy=y-r.py;
   sx=r.px+dx*cs-dy*sn;sy=r.py+dx*sn+dy*cs;
  }
  sx=Math.max(r.left,Math.min(r.right-1,sx));sy=Math.max(r.top,Math.min(r.bottom-1,sy));
  const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(r.right-1,x0+1),y1=Math.min(r.bottom-1,y0+1),fx=sx-x0,fy=sy-y0;
  let a=0,red=0,green=0,blue=0;
  for(const [xx,yy,weight] of [[x0,y0,(1-fx)*(1-fy)],[x1,y0,fx*(1-fy)],[x0,y1,(1-fx)*fy],[x1,y1,fx*fy]]){
   const i=(yy*width+xx)*4,c=data[i+3]*weight;
   a+=c;red+=data[i]*c;green+=data[i+1]*c;blue+=data[i+2]*c;
  }
  const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
 }
 return out;
}
// 10 FPS on the original terminal timestamps; no change to rest timers.
// Keys 3/4 represent two intermediate versions of the original apex (2).
export const restGestureFps=10;
export const restGestureSequences=Object.freeze({
 watch:Object.freeze([0,0,1,1,2,3,4,3,2,2,3,4,3,2,1,1,0]),
 water:Object.freeze([0,0,1,1,1,1,2,3,4,4,3,2,3,4,3,2,1,1,1,1,0])
});
export function restGesturePose(name,ms){
 const seq=restGestureSequences[name];if(!seq)return null;
 const n=seq[Math.min(seq.length-1,Math.floor(Math.max(0,Number.isFinite(ms)?ms:0)*restGestureFps/1000))];
 return n<3?{frame:n,level:0}:{frame:2,level:n===3?.5:1};
}

// Reuse the cleaned source and the five reviewed cells. Keep original
// duration, identity, and registration; never mix different action sheets.
export function buildRestGestureAtlas(sheet,track,hero,name){
 const sequence=restGestureSequences[name];
 if(!sequence||!restGestureRegions[name]?.[hero]||track.width!==320||track.height!==400||track.cols!==3||track.rows!==1||track.frames!==3||sheet.width!==960||sheet.height!==400)return null;
 const atlas=document.createElement('canvas');atlas.width=960;atlas.height=800;
 const ctx=atlas.getContext('2d',{alpha:true});if(!ctx)return null;
 const sample=document.createElement('canvas');sample.width=320;sample.height=400;
 const sc=sample.getContext('2d',{willReadFrequently:true});if(!sc)return null;
 sc.drawImage(sheet,640,0,320,400,0,0,320,400);
 const apex=sc.getImageData(0,0,320,400).data;
 for(let n=0;n<5;n++){
  const x=n%3*320,y=Math.floor(n/3)*400;
  if(n<3)ctx.drawImage(sheet,n*320,0,320,400,x,y,320,400);
  else{
   const pixels=restGestureCandidate(apex,320,400,hero,name,n===3?.5:1);
   if(!pixels)return null;ctx.putImageData(new ImageData(pixels,320,400),x,y);
  }
 }
 return {sheet:atlas,track:{...track,cols:3,rows:2,frames:5,fps:restGestureFps,sequence:[...sequence],offsetsX:Array(5).fill(0)}};
}
