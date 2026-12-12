// Isolated V6 layered-rig proof of concept. Original art is not modified.
// All joints are in approved athlete source coordinates (239 x 530).
export const joint={ls:[59,129],le:[34,196],rs:[176,130],re:[195,198],lh:[79,316],lk:[65,376],la:[42,469],rh:[153,316],rk:[156,377],ra:[168,470],neck:[119,85],waist:[119,244]};
export const clips={
 torso:'83,88 153,88 172,109 178,145 168,184 174,233 185,270 188,331 122,334 117,303 112,335 47,335 51,277 65,237 72,189 71,151 68,115',
 head:'79,0 159,0 163,75 153,96 88,99 77,75',
 lu:'58,96 79,112 80,145 61,177 53,210 14,209 18,174 32,126',
 ll:'16,181 54,181 53,216 43,249 43,280 51,320 6,335 3,279 10,236',
 ru:'161,97 191,99 211,142 221,201 179,213 171,177 163,148',
 rl:'179,181 220,180 232,240 239,300 225,334 194,334 191,288 186,244',
 lt:'50,303 114,303 112,346 94,390 44,390 45,349',
 ls:'44,357 92,361 90,400 73,457 65,481 14,481 23,433',
 lf:'16,455 72,455 77,530 0,530 5,492',
 rt:'123,305 185,305 184,347 180,393 127,393 122,349',
 rs:'127,359 182,359 181,432 199,478 132,481 129,437',
 rf:'129,455 198,455 224,530 119,530 121,490'
};
const zero=()=>({ls:0,le:0,rs:0,re:0,lh:0,lk:0,la:0,rh:0,rk:0,ra:0,neck:0,waist:0,y:0});
const mix=(a,b,t)=>a+(b-a)*t, ease=t=>(1-Math.cos(Math.PI*t))/2;
export const durations={idle:2400,walk:1600,wave:1800};
const waveKeys=[[0,{}],[.18,{rs:-22,re:-42}],[.34,{rs:-48,re:-58,neck:-2}],[.47,{rs:-49,re:-35}],[.60,{rs:-48,re:-63}],[.73,{rs:-49,re:-35}],[.84,{rs:-22,re:-42}],[1,{}]];
export function poseAt(name,ms){
 const d=durations[name]||durations.idle,t=Math.max(0,Number.isFinite(ms)?ms:0),p=zero();
 if(name==='wave'){const u=Math.min(1,t/d);let i=0;while(i<waveKeys.length-2&&u>waveKeys[i+1][0])i++;const [a,x]=waveKeys[i],[b,y]=waveKeys[i+1],f=ease((u-a)/(b-a));for(const k of Object.keys(p))p[k]=mix(x[k]||0,y[k]||0,f);return p;}
 if(name==='walk'){const phase=(t%d)/d*Math.PI*2,s=Math.sin(phase),c=Math.cos(phase),liftL=Math.max(0,s),liftR=Math.max(0,-s);
  p.lh=10*c;p.rh=-10*c;p.lk=-18*liftL;p.rk=18*liftR;p.la=-p.lh-p.lk;p.ra=-p.rh-p.rk;p.ls=-8*c;p.rs=8*c;p.le=-5*liftR;p.re=5*liftL;p.waist=1.5*c;p.neck=-p.waist;p.y=-3*Math.abs(s);return p;}
 return p;
}
export function rotatePoint(point,pivot,deg){const a=deg*Math.PI/180,x=point[0]-pivot[0],y=point[1]-pivot[1];return [pivot[0]+x*Math.cos(a)-y*Math.sin(a),pivot[1]+x*Math.sin(a)+y*Math.cos(a)];}
export function boneEndpoints(p){return {leftHand:rotatePoint(rotatePoint([25,290],joint.le,p.le),joint.ls,p.ls),rightHand:rotatePoint(rotatePoint([212,290],joint.re,p.re),joint.rs,p.rs),leftFoot:rotatePoint(rotatePoint(joint.la,joint.lk,p.lk),joint.lh,p.lh),rightFoot:rotatePoint(rotatePoint(joint.ra,joint.rk,p.rk),joint.rh,p.rh)};}
export function svgRig(src,id='v6'){
 const img=(k)=>'<image href="'+src+'" width="239" height="530" clip-path="url(#'+id+'-'+k+')"/>';
 const group=(k,child)=>'<g data-joint="'+k+'">'+child+'</g>';
 const defs=Object.entries(clips).map(([k,v])=>'<clipPath id="'+id+'-'+k+'"><polygon points="'+v+'"/></clipPath>').join('');
 return '<svg viewBox="-110 -85 459 655" xmlns="http://www.w3.org/2000/svg"><defs>'+defs+'</defs><g data-root="">'+group('lh',img('lt')+group('lk',img('ls')+group('la',img('lf'))))+group('rh',img('rt')+group('rk',img('rs')+group('ra',img('rf'))))+group('waist',group('ls',img('lu')+group('le',img('ll')))+img('torso')+group('rs',img('ru')+group('re',img('rl')))+group('neck',img('head')) )+'</g></svg>';
}
export function paint(svg,p){for(const [k,[x,y]] of Object.entries(joint))svg.querySelector('[data-joint="'+k+'"]').setAttribute('transform','rotate('+p[k]+' '+x+' '+y+')');svg.querySelector('[data-root]').setAttribute('transform','translate(0 '+p.y+')');}
