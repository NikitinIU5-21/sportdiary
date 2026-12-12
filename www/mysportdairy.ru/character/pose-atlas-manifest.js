// 5.1 development pilot. approved means eligible for playback in this branch,
// not final artistic acceptance. Full-frame poses replace weak warped gestures.
// Do not merge this pilot until the three characters pass visual review.
export const corePoseNames=Object.freeze(['walk','wave','thumb','victory']);
export const poseAtlases=Object.freeze(Object.fromEntries([0,1,2].map(hero=>[hero+':0',Object.freeze(Object.fromEntries(corePoseNames.map(name=>[name,Object.freeze({
 approved:true,quality:'pilot',src:'/character/poses/h'+hero+'-o0-'+name+'.webp',
 width:320,height:400,cols:2,rows:2,frames:4,fps:name==='walk'?5:4,
 playback:name==='walk'?'loop':'once',facing:name==='walk'?'right':'front',
 sequence:Object.freeze(name==='walk'?[0,1,2,3]:[0,1,2,2,2,3])
})])))])));
