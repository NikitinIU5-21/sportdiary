// 5.1 development pilot. approved means eligible for playback in this branch,
// not final artistic acceptance. Full-frame poses replace weak warped gestures.
// Do not merge this pilot until the three characters pass visual review.
// The original row is contact A, contact B, passing, alternate contact B.
// Each half-cycle uses a passing pose between contact poses; the second
// half varies the B contact. The passing art itself is still shared.
export const walkFps=5;
export const walkSequence=Object.freeze([0,2,1,2,0,2,3,2]);
export const walkStrideMs=walkSequence.length/2*1000/walkFps;
// Measured horizontal registration of each original head silhouette.
// Whole-frame translations only; no stretching or limb deformation.
const walkOffsets=Object.freeze([[-5,9,-8,6],[-3,10,-8,3],[-1,14,0,1]].map(a=>Object.freeze(a)));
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
 const walk=name==='walk',wave=name==='wave';
 return Object.freeze({...base,cols:wave?4:2,rows:2,frames:wave?8:4,fps:wave?10:walk?walkFps:4,
  playback:walk?'loop':'once',facing:walk?'right':'front',
  sequence:Object.freeze(wave?[0,1,4,5,2,6,7,6,2,5,4,5,2,6,7,6,2,1,3]:walk?walkSequence:[0,1,2,2,2,3]),
  offsetsX:walk?walkOffsets[hero]:undefined});
}
const names=[...corePoseNames,...Object.keys(gestures)];
export const poseAtlases=Object.freeze(Object.fromEntries([0,1,2].map(hero=>[
 hero+':0',Object.freeze(Object.fromEntries(names.map(name=>[name,track(hero,name)])))
])));
