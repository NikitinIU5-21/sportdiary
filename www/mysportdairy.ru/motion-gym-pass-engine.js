const key=owner=>'gym-pass-motion:v1:'+owner;
export function motionEnabled(owner,storage){
 if(!owner)return false;
 try{return (storage??globalThis.localStorage).getItem(key(owner))==='1';}catch{return false;}
}
export function setMotionEnabled(owner,on,storage){
 if(!owner)return false;
 try{const s=storage??globalThis.localStorage;if(on)s.setItem(key(owner),'1');else s.removeItem(key(owner));return true;}catch{return false;}
}
const globalKey=owner=>'motion-control:v1:'+owner;
export function motionMasterEnabled(owner,storage){
 if(!owner)return false;
 try{const s=storage??globalThis.localStorage,v=s.getItem(globalKey(owner));return v==null?motionEnabled(owner,s):v==='1';}catch{return false;}
}
export function setMotionMaster(owner,on,storage){
 if(!owner)return false;
 try{(storage??globalThis.localStorage).setItem(globalKey(owner),on?'1':'0');return true;}catch{return false;}
}
export const canUseMotionPass=c=>!!c?.owner&&c.page==='overview'&&c.allowed===true;
// Gravity projection onto the device's long axis. Upright +90°, inverted -90°.
// Horizontal and face-up/face-down poses are neutral, not shortcuts.
export function createFlipDetector({hold=500,maxGap=900}={}){
 let state='idle',candidate='',since=0,last=null;
 return {
  reset(){state='idle';candidate='';since=0;last=null;},
  sample(beta,now){
   if(!Number.isFinite(beta)||!Number.isFinite(now)){this.reset();return '';}
   if(last!==null&&(now<last||now-last>maxGap)){this.reset();}
   last=now;
   const y=Math.sin(beta*Math.PI/180),pose=y>=.82?'upright':y<=-.82?'inverted':'neutral';
   if(pose==='neutral'){candidate='';return '';}
   if(candidate!==pose){candidate=pose;since=now;return '';}
   if(now-since<hold)return '';
   if(state==='idle'&&pose==='upright'){state='armed';return '';}
   if(state==='armed'&&pose==='inverted'){state='pass';return 'open';}
   if(state==='pass'&&pose==='upright'){state='armed';return 'overview';}
   return '';
  }
 };
}

// DeviceOrientation uses intrinsic Z-X'-Y'' rotations. Use physical top edge
// and screen normal rather than raw Euler angles, which can jump at +/-90°.
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
export function orientationAxes(event){
 if(![event?.alpha,event?.beta,event?.gamma].every(Number.isFinite))return null;
 const [a,b,g]=[event.alpha,event.beta,event.gamma].map(x=>x*Math.PI/180);
 const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b),sg=Math.sin(g),cg=Math.cos(g);
 return {top:[-sa*cb,ca*cb,sb],normal:[ca*sg+sa*sb*cg,sa*sg-ca*sb*cg,cb*cg]};
}
const faceUp=a=>a.normal[2]>=.65&&a.top[2]>=.15;
const faceDown=a=>a.normal[2]<=-.65&&a.top[2]>=.15;
export function motionPose(event){
 const axes=orientationAxes(event),y=Math.sin(event.beta*Math.PI/180);
 if(axes&&faceUp(axes))return 'Экран вверх, телефон наклонён';
 if(axes&&faceDown(axes))return 'Экран развёрнут от тебя';
 return y>=.82?'Обычное положение':y<=-.82?'Телефон перевёрнут':'Промежуточное положение';
}
export function createLongAxisDetector({hold=300,maxGap=900}={}){
 let state='idle',candidate='',since=0,last=null,reference=null,anchor=null;
 function clear(){candidate='';since=0;anchor=null;}
 function reset(){state='idle';last=null;reference=null;clear();}
 return {reset,sample(event,now){
  const axes=orientationAxes(event);
  if(!axes||!Number.isFinite(now)){clear();return '';}
  if(last!==null&&(now<last||now-last>maxGap)){
   // A visible pass must remain closable after a pause in events.
   if(state==='pass'&&now>=last)clear();else reset();
  }
  last=now;
  let pose='';
  if((state==='idle'||state==='armed')&&faceUp(axes))pose='up';
  else if(state==='armed'&&faceDown(axes)&&dot(reference.top,axes.top)>=.8&&dot(reference.normal,axes.normal)<=-.7)pose='down';
  else if(state==='pass'&&faceUp(axes)&&dot(reference.top,axes.top)>=.8&&dot(reference.normal,axes.normal)>=.7)pose='up';
  if(!pose){clear();return '';}
  if(candidate!==pose||!anchor||dot(anchor.top,axes.top)<.985||dot(anchor.normal,axes.normal)<.985){
   candidate=pose;since=now;anchor=axes;
  }
  if(now-since<hold)return '';
  if(state==='idle'&&pose==='up'){state='armed';reference=axes;}
  else if(state==='armed'&&pose==='up')reference=axes;
  else if(state==='armed'&&pose==='down'){state='pass';return 'open';}
  else if(state==='pass'&&pose==='up'){state='armed';reference=axes;return 'overview';}
  return '';
 }};
}
export function createPassGestureDetector(){
 const vertical=createFlipDetector(),longAxis=createLongAxisDetector();
 let mode='';
 const reset=()=>{mode='';vertical.reset();longAxis.reset();};
 return {reset,sample(e,now){
  if(mode){
   const action=mode==='long-axis'?longAxis.sample(e,now):vertical.sample(e.beta,now);
   if(action==='overview')reset();
   return action==='overview'?action:'';
  }
  const a=longAxis.sample(e,now),b=vertical.sample(e.beta,now);
  if(a==='open'){mode='long-axis';vertical.reset();return a;}
  if(b==='open'){mode='vertical';longAxis.reset();return b;}
  return '';
 }};
}
