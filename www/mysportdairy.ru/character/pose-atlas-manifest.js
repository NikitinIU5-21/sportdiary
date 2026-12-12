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
export const poseAtlases=Object.freeze(Object.fromEntries([0,1,2].map(hero=>[hero+':0',Object.freeze(Object.fromEntries(corePoseNames.map(name=>[name,Object.freeze({
 approved:true,quality:'pilot',src:'/character/poses/h'+hero+'-o0-'+name+'.webp',
 width:320,height:400,cols:name==='wave'?4:2,rows:2,frames:name==='wave'?8:4,fps:name==='wave'?10:name==='walk'?walkFps:4,
 playback:name==='walk'?'loop':'once',facing:name==='walk'?'right':'front',
 sequence:Object.freeze(name==='wave'?[0,1,4,5,2,6,7,6,2,5,4,5,2,6,7,6,2,1,3]:name==='walk'?walkSequence:[0,1,2,2,2,3]),
 offsetsX:name==='walk'?walkOffsets[hero]:undefined
})])))])));
