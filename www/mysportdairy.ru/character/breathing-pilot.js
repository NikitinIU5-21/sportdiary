// Breathing candidate from the original neutral nod cell, not a new character.
// Inhale: shoulders rise and rib cage expands; head, hips, hands and feet fixed.
// Isolated QA only until the three characters pass visual review.
export const breathingRegions=Object.freeze([
 {left:48,right:272,top:111,bottom:209,cx:157,chest:151,rise:3.2,expand:.065},
 {left:48,right:272,top:94,bottom:199,cx:159,chest:133,rise:3.0,expand:.060},
 {left:48,right:272,top:83,bottom:190,cx:163,chest:121,rise:2.8,expand:.055}
].map(Object.freeze));
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function breathingWeight(r,x,y){
 if(!r||x<=r.left||x>=r.right||y<=r.top||y>=r.bottom)return 0;
 return smooth(Math.min(x-r.left,r.right-x)/24)*smooth((y-r.top)/(r.chest-r.top))*smooth((r.bottom-y)/(r.bottom-r.chest));
}
export function breathingCandidate(data,width,height,hero,level){
 const r=breathingRegions[hero];
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(level)||level<0||level>1)return null;
 const out=new Uint8ClampedArray(data);if(level===0)return out;
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++){
  const w=breathingWeight(r,x,y)*level;if(!w)continue;
  const sx=x-(x-r.cx)*r.expand*w,sy=y+r.rise*w;
  const x0=Math.floor(sx),y0=Math.floor(sy),fx=sx-x0,fy=sy-y0;
  let a=0,red=0,green=0,blue=0;
  for(const [xx,yy,k] of [[x0,y0,(1-fx)*(1-fy)],[x0+1,y0,fx*(1-fy)],[x0,y0+1,(1-fx)*fy],[x0+1,y0+1,fx*fy]]){
   const i=(yy*width+xx)*4,c=data[i+3]*k;
   a+=c;red+=data[i]*c;green+=data[i+1]*c;blue+=data[i+2]*c;
  }
  const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
 }
 return out;
}
// A deliberate inhale, brief pause, longer exhale. 2.4 s terminal time,
// 10 FPS, nine reusable strength levels, rather than a looping gesture.
export const breathingFps=10;
export const breathingSequence=Object.freeze([0,0,1,2,4,5,6,7,8,8,8,8,8,7,6,5,4,3,2,1,1,0,0,0,0]);
export function breathingLevel(ms){
 const i=Math.min(breathingSequence.length-1,Math.floor(Math.max(0,Number.isFinite(ms)?ms:0)*breathingFps/1000));
 return breathingSequence[i]/8;
}

export function buildBreathingAtlas(sheet,track,hero){
 if(!breathingRegions[hero]||track.width!==320||track.height!==400||track.cols!==3||track.rows!==1||track.frames!==3||sheet.width!==960||sheet.height!==400)return null;
 const atlas=document.createElement('canvas');atlas.width=960;atlas.height=1200;
 const ctx=atlas.getContext('2d',{alpha:true});if(!ctx)return null;
 const sample=document.createElement('canvas');sample.width=320;sample.height=400;
 const sc=sample.getContext('2d',{willReadFrequently:true});if(!sc)return null;
 sc.drawImage(sheet,0,0,320,400,0,0,320,400);
 const neutral=sc.getImageData(0,0,320,400).data;
 for(let n=0;n<9;n++){
  const pixels=breathingCandidate(neutral,320,400,hero,n/8);
  if(!pixels)return null;ctx.putImageData(new ImageData(pixels,320,400),n%3*320,Math.floor(n/3)*400);
 }
 return {sheet:atlas,track:{...track,cols:3,rows:3,frames:9,fps:breathingFps,sequence:[...breathingSequence],offsetsX:Array(9).fill(0)}};
}
