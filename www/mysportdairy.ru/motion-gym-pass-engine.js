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
 try{const s=storage??globalThis.localStorage,v=s.getItem(globalKey(owner));return v===null?motionEnabled(owner,s):v==='1';}catch{return false;}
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
