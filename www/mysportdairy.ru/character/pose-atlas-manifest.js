// 5.1 development pilot. approved means eligible for playback in this branch,
// not final artistic acceptance. Full-frame poses replace weak warped gestures.
// Do not merge this pilot until the three characters pass visual review.
// 0/1/3 are contact poses. In 4 the near leg supports the body,
// in 2 it swings past the far leg. Keep both steps at the same cadence.
export const walkFps=5;
export const walkSequence=Object.freeze([0,4,1,2,0,4,3,2]);
export const walkStrideMs=walkSequence.length/2*1000/walkFps;
// Measured horizontal registration of each original head silhouette.
// Whole-frame translations only; no stretching or limb deformation.
const walkOffsets=Object.freeze([[-5,9,-8,6,11],[-3,10,-8,3,23],[-1,14,0,1,23]].map(a=>Object.freeze(a)));
// Ground-contact calibration in registered 320×400 source pixels.
 // Each pair is the midpoint of the rear/front shoe silhouette in the bottom
 // 13 alpha>64 rows. A single value is the planted shoe in a passing pose.
 // Measured on the actual 5.1.8 browser frames (after offsetsX), unchanged in
 // 5.1.11. This is a sampled support-foot approximation, not motion capture.
export const walkGroundContacts=Object.freeze([
 [[88,218.5],[117,206.5],[165.5],[83,237.5],[179.5]],
 [[70,234],[93,242.5],[171],[74.5,245.5],[184.5]],
 [[86,226.5],[87.5,244],[176],[78.5,234.5],[186.5]]
].map(hero=>Object.freeze(hero.map(frame=>Object.freeze(frame)))));
export function walkPhaseDistances(hero,phase='arrival'){
 const points=walkGroundContacts[hero]??walkGroundContacts[2];
 const [a,b,p,c,q]=points,other=phase==='departure'?c:b;
 // Contact A → passing Q → contact B → passing P → next A.
 // On each contact the support changes from the rear to the front shoe.
 return [a[1]-q[0],q[0]-other[0],other[1]-p[0],p[0]-a[0]];
}
// Actual neutral alpha>64 bounds in the padded source sprite, from browser QA.
export const neutralRegistration=Object.freeze([
 {width:449,height:657,top:71,bottom:584,walkTop:18,walkBottom:387},
 {width:450,height:656,top:74,bottom:585,walkTop:17,walkBottom:387},
 {width:419,height:660,top:70,bottom:589,walkTop:17,walkBottom:387}
].map(Object.freeze));
export function registeredPoseLayout(hero,sourceTop,sourceBottom,sourceWidth=320,sourceHeight=400){
 const target=neutralRegistration[hero];
 if(!target||![sourceTop,sourceBottom,sourceWidth,sourceHeight].every(Number.isFinite)||sourceWidth<=0||sourceHeight<=0||sourceTop<0||sourceBottom>sourceHeight||sourceBottom-sourceTop<sourceHeight*.6)return null;
 const scale=(target.bottom-target.top)/(sourceBottom-sourceTop);
 return {width:target.width,height:target.height,scale,x:(target.width-sourceWidth*scale)/2,y:target.bottom-sourceBottom*scale};
}
export function registeredWalkScale(hero,width,height){
 const target=neutralRegistration[hero]??neutralRegistration[2];
 return Math.max(0,Math.min(width/target.width,height/target.height))*(target.bottom-target.top)/(target.walkBottom-target.walkTop);
}
export const corePoseNames=Object.freeze(['walk','wave','thumb','victory']);
// Full-body pilot frames. The first and final pose use the original fixed sprite.
const gestures={
 clap:[6,[0,1,2,1,2,1,2,1,0]],
 nod:[8,[0,0,1,2,2,1,0,0,1,2,2,1,0]],
 watch:[5,[0,1,2,2,2,2,2,1,0]],
 water:[5,[0,1,1,2,2,2,2,2,1,1,0]]
};
function track(hero,name){
 const base={approved:true,quality:'pilot',src:'/character/poses/h'+hero+'-o0-'+name+'.webp',
  width:320,height:400,playback:'once',facing:'front'};
 if(Object.hasOwn(gestures,name)){
  const [fps,sequence]=gestures[name];
  return Object.freeze({...base,cols:3,rows:1,frames:3,fps,sequence:Object.freeze(sequence)});
 }
 // These existing poses are anatomically ordered neutral → elbows bent →
 // expressive apex → elbows bent → neutral. Never jump directly down.
 // Thumb: deliberate approval; victory: two distinct upward fist pumps.
 const expressive=name==='thumb'||name==='victory';
 if(expressive){
  const sequence=name==='thumb'?[0,0,1,1,2,2,2,2,2,2,2,2,1,1,3]:[0,0,1,1,2,2,2,1,1,2,2,2,2,2,1,1,3];
  return Object.freeze({...base,cols:2,rows:2,frames:4,fps:name==='thumb'?8:10,sequence:Object.freeze(sequence)});
 }
 const walk=name==='walk',wave=name==='wave';
 return Object.freeze({...base,cols:wave?4:walk?3:2,rows:2,frames:wave?8:walk?5:4,fps:wave?10:walk?walkFps:4,
  playback:walk?'loop':'once',facing:walk?'right':'front',
  sequence:Object.freeze(wave?[0,1,4,5,2,6,7,6,2,5,4,5,2,6,7,6,2,1,3]:walk?walkSequence:[0,1,2,2,2,3]),
  offsetsX:walk?walkOffsets[hero]:undefined});
}
const names=[...corePoseNames,...Object.keys(gestures)];
export const poseAtlases=Object.freeze(Object.fromEntries([0,1,2].map(hero=>[
 hero+':0',Object.freeze(Object.fromEntries(names.map(name=>[name,track(hero,name)])))
])));
