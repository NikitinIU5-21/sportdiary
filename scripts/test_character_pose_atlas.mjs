import assert from 'node:assert/strict';
import {validatePoseTrack,lookupPoseTrack,poseFrame,poseFinished} from '../www/mysportdairy.ru/character/pose-atlas.js';
const raw={approved:true,src:'/character/poses/h2-o1-wave.webp',width:240,height:480,cols:4,rows:2,frames:8,fps:8};
const track=validatePoseTrack(2,1,'wave',raw);assert(track);assert.deepEqual(poseFrame(track,625),{n:5,x:240,y:480});assert.equal(poseFrame(track,1000).n,0);
for(const bad of [{...raw,approved:false},{...raw,src:'https://example.test/pose.webp'},{...raw,src:'/character/poses/h2-o0-wave.webp'},{...raw,frames:9},{...raw,cols:30},{...raw,fps:0}])assert.equal(validatePoseTrack(2,1,'wave',bad),null);
assert.equal(lookupPoseTrack(2,1,'wave',{}),null,'No track without explicit registration');
assert.equal(lookupPoseTrack(2,0,'wave',{'2:1':{wave:raw}}),null);
console.log('CHARACTER_POSE_ATLAS_VALIDATION_OK');

import {readFileSync} from 'node:fs';
const pilot=readFileSync(new URL('./character-wave-pilot.webp',import.meta.url));assert.equal(pilot.toString('ascii',0,4),'RIFF');assert.equal(pilot.toString('ascii',8,12),'WEBP');assert.equal(pilot.readUInt32LE(4)+8,pilot.length);assert.equal(pilot[20]&16,16,'Pilot must have alpha');assert(pilot.length<200000);

for(const name of ['wave','flex']){
 const p=readFileSync(new URL('./character-athlete-'+name+'-v2.webp',import.meta.url));
 assert.equal(p.toString('ascii',0,4),'RIFF');assert.equal(p.toString('ascii',8,12),'WEBP');assert.equal(p.readUInt32LE(4)+8,p.length);assert.equal(p[20]&16,16);assert.equal(p.readUIntLE(24,3)+1,768);assert.equal(p.readUIntLE(27,3)+1,800);assert(p.length<150000);
}

for(const name of ['water','clap','trophy']){
 const p=readFileSync(new URL('./character-athlete-'+name+'-v2.webp',import.meta.url));
 assert.equal(p.toString('ascii',0,4),'RIFF');assert.equal(p.toString('ascii',8,12),'WEBP');assert.equal(p.readUInt32LE(4)+8,p.length);assert.equal(p[20]&16,16);assert.equal(p.readUIntLE(24,3)+1,512);assert.equal(p.readUIntLE(27,3)+1,800);assert(p.length<100000);
}

for(const name of ['squat','pushup','warmup','jump','stretch']){
 const p=readFileSync(new URL('./character-athlete-'+name+'-v2.webp',import.meta.url));
 assert.equal(p.toString('ascii',0,4),'RIFF');assert.equal(p.toString('ascii',8,12),'WEBP');assert.equal(p.readUInt32LE(4)+8,p.length);assert.equal(p[20]&16,16);assert.equal(p.readUIntLE(24,3)+1,['pushup','warmup'].includes(name)?800:512);assert.equal(p.readUIntLE(27,3)+1,800);assert(p.length<100000);
}

for(const name of ['thumb','victory','surprise','ponder']){
 const p=readFileSync(new URL('./character-athlete-'+name+'-v2.webp',import.meta.url));
 assert.equal(p.toString('ascii',0,4),'RIFF');assert.equal(p.toString('ascii',8,12),'WEBP');assert.equal(p.readUInt32LE(4)+8,p.length);assert.equal(p[20]&16,16);assert.equal(p.readUIntLE(24,3)+1,640);assert.equal(p.readUIntLE(27,3)+1,800);assert(p.length<100000);
}

const coreMeta={approved:true,src:'/character/poses/h2-o0-wave.webp',width:320,height:400,cols:2,rows:2,frames:4,fps:4,playback:'once',sequence:[0,1,2,2,2,3]};
const gesture=validatePoseTrack(2,0,'wave',coreMeta);assert(gesture);
assert.deepEqual([0,250,500,750,1000,1250,5000].map(t=>poseFrame(gesture,t).n),[0,1,2,2,2,3,3]);
assert.equal(poseFinished(gesture,1000),false);assert.equal(poseFinished(gesture,1250),true);
assert.equal(validatePoseTrack(2,0,'wave',{...coreMeta,sequence:[0,1,2,4]}),null);
assert.equal(validatePoseTrack(2,0,'wave',{...coreMeta,sequence:[0,1,2]}),null);
assert.equal(validatePoseTrack(2,0,'wave',{...coreMeta,playback:'bad'}),null);
assert.equal(validatePoseTrack(2,0,'wave',{...coreMeta,facing:'bad'}),null);
assert.equal(validatePoseTrack(2,0,'wave',{...coreMeta,facing:'right'}).facing,'right');
for(const name of ['walk','wave','thumb','victory']){
 const p=readFileSync(new URL('./character-fixed-'+name+'.webp',import.meta.url));
 assert.equal(p.toString('ascii',0,4),'RIFF');assert.equal(p.toString('ascii',8,12),'WEBP');assert.equal(p.readUInt32LE(4)+8,p.length);assert.equal(p[20]&16,16);assert.equal(p.readUIntLE(24,3)+1,640);assert.equal(p.readUIntLE(27,3)+1,800);assert(p.length<100000);
}
console.log('CHARACTER_V5_CORE_CANDIDATE_FORMAT_AND_ONCE_PLAYBACK_OK');

for(const name of ['walk','wave','thumb','victory']){
 const p=readFileSync(new URL('./character-classic-'+name+'.webp',import.meta.url));
 assert.equal(p.toString('ascii',0,4),'RIFF');assert.equal(p.toString('ascii',8,12),'WEBP');assert.equal(p.readUInt32LE(4)+8,p.length);assert.equal(p[20]&16,16);assert.equal(p.readUIntLE(24,3)+1,640);assert.equal(p.readUIntLE(27,3)+1,800);assert(p.length<100000);
}
console.log('CHARACTER_V5_CLASSIC_CORE_CANDIDATE_FORMAT_OK');

for(const name of ['walk','wave','thumb','victory']){
 const p=readFileSync(new URL('./character-comic-'+name+'.webp',import.meta.url));
 assert.equal(p.toString('ascii',0,4),'RIFF');assert.equal(p.toString('ascii',8,12),'WEBP');assert.equal(p.readUInt32LE(4)+8,p.length);assert.equal(p[20]&16,16);assert.equal(p.readUIntLE(24,3)+1,640);assert.equal(p.readUIntLE(27,3)+1,800);assert(p.length<100000);
}
console.log('CHARACTER_V5_COMIC_CORE_CANDIDATE_FORMAT_OK');

for(const hero of [3,4,5])assert.equal(validatePoseTrack(hero,0,'wave',{...raw,src:'/character/poses/h'+hero+'-o0-wave.webp'}),null);

import {poseAtlases} from '../www/mysportdairy.ru/character/pose-atlas-manifest.js';
for(const hero of [0,1,2]){
 const wave=lookupPoseTrack(hero,0,'wave');assert.equal(wave.frames,8);assert.equal(wave.fps,10);
 assert.deepEqual([0,100,200,300,400,500,600,700,800,900,1000,1100,1200,1300,1400,1500,1600,1700,1800].map(t=>poseFrame(wave,t).n),[0,1,4,5,2,6,7,6,2,5,4,5,2,6,7,6,2,1,3]);
 assert.equal(poseFinished(wave,1700),false);assert.equal(poseFinished(wave,1800),true);
 assert.equal(poseFrame(wave,10000).n,3);
 const p=readFileSync(new URL('../www/mysportdairy.ru'+poseAtlases[hero+':0'].wave.src,import.meta.url));
 assert.equal(p.toString('ascii',0,4),'RIFF');assert.equal(p.toString('ascii',8,12),'WEBP');assert.equal(p.readUInt32LE(4)+8,p.length);assert.equal(p[20]&16,16);assert.equal(p.readUIntLE(24,3)+1,1280);assert.equal(p.readUIntLE(27,3)+1,800);assert(p.length<180000);
}
console.log('CHARACTER_V513_TWO_WRIST_WAVES_THREE_HEROES_OK');

import {walkStrideMs,walkSequence} from '../www/mysportdairy.ru/character/pose-atlas-manifest.js';
assert.equal(walkStrideMs,800);assert.deepEqual(walkSequence,[0,4,1,2,0,4,3,2]);
for(const hero of [0,1,2]){
 const walk=lookupPoseTrack(hero,0,'walk');
 assert.deepEqual(Array.from({length:9},(_,i)=>poseFrame(walk,200*i).n),[0,4,1,2,0,4,3,2,0]);
 assert.equal(walk.offsetsX.length,5);assert(!poseFinished(walk,100000));
 for(const offsetsX of [[0],[0,0,0,0,100],[0,0,0,0,.5]])assert.equal(validatePoseTrack(hero,0,'walk',{...poseAtlases[hero+':0'].walk,offsetsX}),null);
}
console.log('CHARACTER_V515_WALK_CONTACT_PASS_ORDER_AND_REGISTRATION_OK');

import {posePlaybackSample} from '../www/mysportdairy.ru/character/pose-atlas.js';
for(const hero of [0,1,2]){
 const walk=lookupPoseTrack(hero,0,'walk');
 for(const end of [800,1600]){
  const before=posePlaybackSample(walk,end-20,end),after=posePlaybackSample(walk,end+300,end);
  assert(!before.finished);assert(after.finished);assert.equal(poseFrame(walk,after.ms).n,0);
  assert.equal(poseFrame(walk,before.ms).n,2);assert.equal(after.ms,end);
  assert.deepEqual(posePlaybackSample(walk,end,end),after);
 }
 assert.equal(poseFrame(walk,posePlaybackSample(walk,1600).ms).n,0,'Preview still loops');
 const wave=lookupPoseTrack(hero,0,'wave');assert(posePlaybackSample(wave,1800).finished);
}
console.log('CHARACTER_V5120_BOUNDED_WALK_LANDS_ON_CONTACT_OK');

import {travelSourceTime} from '../www/mysportdairy.ru/character/pose-atlas.js';
for(const hero of [0,1,2]){
 const walk=lookupPoseTrack(hero,0,'walk');
 for(const rate of [.8,1,1.3])for(const offset of [0,800]){
  for(let i=0;i<4;i++){
   const t=travelSourceTime(offset,rate,(i*200+1)/rate);
   assert.equal(poseFrame(walk,posePlaybackSample(walk,t,offset+800).ms).n,walk.sequence[offset/200+i]);
  }
  assert.equal(poseFrame(walk,posePlaybackSample(walk,travelSourceTime(offset,rate,9999),offset+800).ms).n,0);
  assert.equal(travelSourceTime(offset,rate,NaN),offset);
  assert.equal(travelSourceTime(offset,rate,-15),offset);
 }
}
console.log('CHARACTER_V5113_SHARED_TRAVEL_CLOCK_OK');

import {neutralRegistration,registeredPoseLayout,registeredWalkScale} from '../www/mysportdairy.ru/character/pose-atlas-manifest.js';
for(const [hero,target] of neutralRegistration.entries()){
 const l=registeredPoseLayout(hero,target.walkTop,target.walkBottom);
 assert.equal(l.width,target.width);assert.equal(l.height,target.height);
 assert(Math.abs(l.y+target.walkTop*l.scale-target.top)<1e-8);
 assert(Math.abs(l.y+target.walkBottom*l.scale-target.bottom)<1e-8);
 assert(Math.abs(l.x+160*l.scale-target.width/2)<1e-8);
 for(const [w,h] of [[109,140],[195,250],[80,210]]){
  assert(Math.abs(registeredWalkScale(hero,w,h)-Math.min(w/l.width,h/l.height)*l.scale)<1e-8);
 }
 assert.equal(registeredPoseLayout(hero,300,350),null);
}
console.log('CHARACTER_V5114_NEUTRAL_AND_ATLAS_REGISTRATION_OK');

// Approval is a single sustained gesture; victory is two fist pumps.
for(const hero of [0,1,2]){
 const thumb=lookupPoseTrack(hero,0,'thumb'),victory=lookupPoseTrack(hero,0,'victory');
 assert.equal(thumb.fps,8);assert.equal(victory.fps,10);
 assert.deepEqual([0,250,500,1000,1499,1500,1749,1750,9000].map(t=>poseFrame(thumb,t).n),[0,1,2,2,2,1,1,3,3]);
 assert.deepEqual([0,200,400,700,900,1300,1400,1599,1600,9000].map(t=>poseFrame(victory,t).n),[0,1,2,1,2,2,1,1,3,3]);
 assert(!poseFinished(thumb,1749));assert(poseFinished(thumb,1750));
 assert(!poseFinished(victory,1599));assert(poseFinished(victory,1600));
 for(const t of [thumb,victory])assert.equal(t.sequence.at(-2),1,'Return through bent elbows');
}
console.log('CHARACTER_V5116_DISTINCT_APPROVAL_AND_DOUBLE_FIST_PUMP_OK');

import {cleanIsolatedMatte} from '../www/mysportdairy.ru/character/pose-atlas.js';
{
 const w=20,h=20,data=new Uint8ClampedArray(w*h*4);
 const pixel=(x,y)=>data.subarray((y*w+x)*4,(y*w+x+1)*4);
 pixel(10,10).set([233,50,40,255]);pixel(14,14).set([255,40,0,30]);
 pixel(1,1).set([255,0,0,48]);pixel(2,2).set([255,0,0,49]);
 pixel(19,19).set([0,255,255,12]);pixel(0,19).set([0,255,255,65]);
 assert.equal(cleanIsolatedMatte(data,w,h),2);
 assert.deepEqual([...pixel(1,1)],[0,0,0,0]);assert.deepEqual([...pixel(19,19)],[0,0,0,0]);
 assert.deepEqual([...pixel(14,14)],[255,40,0,30]);assert.deepEqual([...pixel(10,10)],[233,50,40,255]);
 assert.equal(pixel(2,2)[3],49);assert.equal(pixel(0,19)[3],65);assert.equal(cleanIsolatedMatte(data,w,h),0);
}
console.log('CHARACTER_V5117_ISOLATED_MATTE_PRESERVES_VISIBLE_ART_OK');

import {cleanDetachedPatch} from '../www/mysportdairy.ru/character/pose-atlas.js';
{
 const w=30,h=30,pixels=new Uint8ClampedArray(w*h*4),box={left:5,top:5,right:15,bottom:15};
 const p=(x,y)=>pixels.subarray((y*w+x)*4,(y*w+x+1)*4);
 p(9,9).set([240,230,220,255]);p(10,9).set([20,20,20,45]);p(18,9).set([90,80,70,255]);
 assert.equal(cleanDetachedPatch(pixels,w,h,box),2);
 assert.deepEqual([...p(9,9)],[0,0,0,0]);assert.deepEqual([...p(18,9)],[90,80,70,255]);
 p(9,9).set([220,200,180,255]);p(15,9).set([220,200,180,120]);
 assert.equal(cleanDetachedPatch(pixels,w,h,box),0);assert.equal(p(9,9)[3],255);
 assert.equal(cleanDetachedPatch(pixels,w,h,{left:-1,top:0,right:10,bottom:10}),0);
}
console.log('CHARACTER_V5122_DETACHED_PATCH_GUARD_OK');

import {wristCandidate,wristAngles,wristRegions} from '../www/mysportdairy.ru/character/wrist-pilot.js';
for(const hero of [0,1,2]){
 const w=320,h=400,data=new Uint8ClampedArray(w*h*4),r=wristRegions[hero];
 const px=(x,y)=>(y*w+x)*4;
 for(let y=25;y<r.pivot;y++)for(let x=80;x<99;x++)data.set([200,120,80,255],px(x,y));
 data.set([30,40,50,255],px(150,50));
 const variants=wristAngles.map(a=>wristCandidate(data,w,h,hero,a));
 assert.deepEqual(variants[3],data);assert.notDeepEqual(variants[0],variants[6]);
 for(const v of variants)assert.deepEqual(v.subarray(px(150,50),px(150,50)+4),data.subarray(px(150,50),px(150,50)+4));
 assert.equal(wristCandidate(data,w,h,hero,13),null);
}
console.log('CHARACTER_WRIST_PILOT_LOCAL_INTERMEDIATES_OK');

import {wristPreviewPose,wristPreviewDuration,wristPreviewFps} from '../www/mysportdairy.ru/character/wrist-pilot.js';
assert.equal(wristPreviewDuration,1800);assert.equal(wristPreviewFps,20);
assert.deepEqual([0,100,200,1700,1800,9000].map(t=>wristPreviewPose(t).frame),[0,1,2,1,3,3]);
assert.equal(wristPreviewPose(200).angle,0);assert.equal(wristPreviewPose(1700).angle,0);
const samples=Array.from({length:37},(_,i)=>wristPreviewPose(i*50));
assert(samples.some(p=>p.angle>=10));assert(samples.some(p=>p.angle<=-10));
assert(samples.every(p=>Math.abs(p.angle)<=12));assert(new Set(samples.filter(p=>p.frame===2).map(p=>p.angle)).size>=10);
console.log('CHARACTER_V5124_WRIST_MOTION_TIMELINE_OK');

import {liveWristFrames} from '../www/mysportdairy.ru/character/wrist-pilot.js';
{const p=liveWristFrames();assert.equal(p.sequence.length,37);assert.equal(p.fps,20);assert.equal(p.keys.length,12);assert.deepEqual(p.keys.filter(k=>k[0]==='w').map(k=>Number(k.slice(1))).sort((a,b)=>a-b),[-8,-6,-4,-2,0,2,4,6,8]);assert.equal(p.keys[p.sequence[0]],'f0');assert.equal(p.keys[p.sequence[36]],'f3');assert(p.keys.every(k=>k[0]==='f'||Math.abs(Number(k.slice(1)))<=8));assert.equal(new Set(p.sequence).size,p.keys.length);}
console.log('CHARACTER_V5125_LIVE_WRIST_BOUNDED_ATLAS_OK');

{const p=liveWristFrames(),angles=p.sequence.map(i=>p.keys[i]).filter(k=>k[0]==='w').map(k=>Number(k.slice(1)));assert.equal(angles[0],0);assert.equal(angles.at(-1),0);assert(angles.every((a,i)=>i===0||Math.abs(a-angles[i-1])<=4),'Wrist angle step exceeds four degrees');}
console.log('CHARACTER_V5126_ALL_NINE_ANGLES_AND_SMOOTH_STEPS_OK');

import {elbowCandidate,elbowRegions,elbowAngles} from '../www/mysportdairy.ru/character/elbow-pilot.js';
for(const hero of [0,1,2]){
 const w=320,h=400,data=new Uint8ClampedArray(w*h*4),r=elbowRegions[hero];
 const at=(x,y)=>(y*w+x)*4;
 for(let y=r.top+20;y<r.pivotY;y++)for(let x=r.pivotX-10;x<r.pivotX+10;x++)data.set([185,125,75,255],at(x,y));
 data.set([10,20,30,255],at(165,50));
 const frames=elbowAngles.map(a=>elbowCandidate(data,w,h,hero,a));
 assert.deepEqual(frames[3],data);assert.notDeepEqual(frames[0],frames[6]);
 for(const frame of frames){
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   if(x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)continue;
   const i=at(x,y);assert.equal(frame[i],data[i]);assert.equal(frame[i+3],data[i+3]);
  }
 }
 assert.equal(elbowCandidate(data,w,h,hero,7),null);
}
console.log('CHARACTER_V5127_ELBOW_PILOT_PIVOT_AND_REGION_OK');

import {armCandidate,armRegion,armPreviewPose} from '../www/mysportdairy.ru/character/arm-pilot.js';
for(const hero of [0,1,2]){
 const w=320,h=400,data=new Uint8ClampedArray(w*h*4),r=armRegion(hero);
 for(let y=25;y<100;y++)for(let x=75;x<95;x++)data.set([185,125,75,255],(y*w+x)*4);
 const neutral=armCandidate(data,w,h,hero,0,0),combined=armCandidate(data,w,h,hero,4,6);
 assert.deepEqual(neutral,data);assert.notDeepEqual(combined,neutral);
 assert.notDeepEqual(combined,armCandidate(data,w,h,hero,4,0));
 assert.notDeepEqual(combined,armCandidate(data,w,h,hero,0,6));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)continue;
  const i=(y*w+x)*4;for(let k=0;k<4;k++)assert.equal(combined[i+k],data[i+k]);
 }
 assert.equal(armCandidate(data,w,h,hero,7,0),null);
 assert.equal(armCandidate(data,w,h,hero,0,9),null);
}
{const a=Array.from({length:37},(_,i)=>armPreviewPose(i*50));
 assert.deepEqual(a[0],{frame:0,elbow:0,wrist:0});assert.deepEqual(a.at(-1),{frame:3,elbow:0,wrist:0});
 assert.deepEqual(a[4],{frame:2,elbow:0,wrist:0});assert.deepEqual(a[33],{frame:2,elbow:0,wrist:0});
 assert(a.some(p=>p.elbow>=3)&&a.some(p=>p.elbow<=-3));assert(a.some(p=>p.wrist>=5)&&a.some(p=>p.wrist<=-5));
 assert(a.some(p=>p.frame===2&&p.elbow*p.wrist<0),'Wrist must lag forearm');
 assert(a.every((p,i)=>!i||Math.abs(p.elbow-a[i-1].elbow)<=3&&Math.abs(p.wrist-a[i-1].wrist)<=4));
}
console.log('CHARACTER_V5128_COORDINATED_ARM_SINGLE_SAMPLE_OK');

{const a=Array.from({length:37},(_,i)=>armPreviewPose(i*50));assert(a.every(p=>!Object.is(p.elbow,-0)&&!Object.is(p.wrist,-0)));assert.equal(new Set(a.map(p=>JSON.stringify(p))).size,19);}
console.log('CHARACTER_V5129_CANONICAL_ARM_TIMELINE_OK');

import {liveArmFrames} from '../www/mysportdairy.ru/character/arm-pilot.js';
{const p=liveArmFrames();assert.equal(p.keys.length,19);assert.equal(p.sequence.length,37);assert.equal(p.fps,20);assert.equal(p.keys[p.sequence[0]],'f0');assert.equal(p.keys[p.sequence[36]],'f3');assert.equal(new Set(p.sequence).size,19);assert(Math.ceil(p.keys.length/4)*4*320*400*4<=10240000);}
console.log('CHARACTER_V5130_ARM_ATLAS_BUDGET_OK');

import {compareVisibleFrame,equivalentVisibleFrame} from '../www/mysportdairy.ru/character/frame-compare.js';
{const ref=new Uint8ClampedArray([180,120,70,128,100,150,200,255,255,0,0,0]);
 const rounding=new Uint8ClampedArray([181,119,71,128,101,149,201,255,0,255,0,0]);
 assert(equivalentVisibleFrame(compareVisibleFrame(rounding,ref)));
 const changed=rounding.slice();changed[4]=120;assert(!equivalentVisibleFrame(compareVisibleFrame(changed,ref)));
 const shifted=rounding.slice();shifted[3]=0;assert(!equivalentVisibleFrame(compareVisibleFrame(shifted,ref)));
 assert.throws(()=>compareVisibleFrame(ref,ref.subarray(0,4)));
}
console.log('CHARACTER_V5131_VISIBLE_FRAME_COMPARISON_OK');

import {shoulderCandidate,shoulderSourcePoint,shoulderRegions,shoulderAngles} from '../www/mysportdairy.ru/character/shoulder-pilot.js';
for(const hero of [0,1,2]){
 const r=shoulderRegions[hero],data=new Uint8ClampedArray(320*400*4);
 for(let y=25;y<125;y++)for(let x=75;x<100;x++)data.set([185,125,75,255],(y*320+x)*4);
 const poses=shoulderAngles.map(a=>shoulderCandidate(data,320,400,hero,a));
 assert.deepEqual(poses[3],data);assert.notDeepEqual(poses[0],poses[6]);
 for(const angle of shoulderAngles){
  assert.deepEqual(shoulderSourcePoint(hero,r.pivotX,r.pivotY,angle),{x:r.pivotX,y:r.pivotY});
  assert.deepEqual(shoulderSourcePoint(hero,r.right-1,70,angle),{x:r.right-1,y:70});
  assert.deepEqual(shoulderSourcePoint(hero,160,50,angle),{x:160,y:50});
 }
 for(const pose of poses)for(let y=0;y<400;y++)for(let x=0;x<320;x++){
  if(x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)continue;
  const i=(y*320+x)*4;for(let k=0;k<4;k++)assert.equal(pose[i+k],data[i+k]);
 }
 assert.equal(shoulderCandidate(data,320,400,hero,6),null);
 const p=shoulderSourcePoint(hero,85,40,5),q=shoulderSourcePoint(hero,85,40,-5);
 assert(Math.hypot(p.x-q.x,p.y-q.y)>5);
}
console.log('CHARACTER_V5132_SHOULDER_PIVOT_AND_REGION_OK');

import {fullArmCandidate,fullArmRegion,fullArmPreviewPose} from '../www/mysportdairy.ru/character/full-arm-pilot.js';
for(const hero of [0,1,2]){
 const w=320,h=400,data=new Uint8ClampedArray(w*h*4),r=fullArmRegion(hero);
 for(let y=25;y<125;y++)for(let x=75;x<100;x++)data.set([185,125,75,255],(y*w+x)*4);
 const combined=fullArmCandidate(data,w,h,hero,3,4,6);
 assert.deepEqual(fullArmCandidate(data,w,h,hero,0,0,0),data);
 assert.deepEqual(fullArmCandidate(data,w,h,hero,0,4,6),armCandidate(data,w,h,hero,4,6));
 assert.notDeepEqual(combined,armCandidate(data,w,h,hero,4,6));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)continue;
  const i=(y*w+x)*4;for(let k=0;k<4;k++)assert.equal(combined[i+k],data[i+k]);
 }
 assert.equal(fullArmCandidate(data,w,h,hero,6,0,0),null);
}
{const a=Array.from({length:37},(_,i)=>fullArmPreviewPose(i*50));
 assert.equal(new Set(a.map(p=>JSON.stringify(p))).size,19);
 assert.equal(a[4].shoulder,0);assert.equal(a[33].shoulder,0);
 assert(a.some(p=>p.shoulder===3)&&a.some(p=>p.shoulder===-3));
 assert(a.every((p,i)=>!i||Math.abs(p.shoulder-a[i-1].shoulder)<=2));
 for(let i=0;i<a.length;i++){const {shoulder,...p}=a[i];assert.deepEqual(p,armPreviewPose(i*50));}
}
console.log('CHARACTER_V5133_FULL_ARM_HIERARCHY_OK');

import {liveFullArmFrames,buildLiveFullArmAtlas} from '../www/mysportdairy.ru/character/full-arm-pilot.js';
{const track={width:320,height:400,cols:4,rows:2,frames:8};assert.equal(buildLiveFullArmAtlas(null,track,0),null);assert.equal(buildLiveFullArmAtlas({width:1280,height:800},null,0),null);assert.equal(buildLiveFullArmAtlas(null,null,2),null);}
{const p=liveFullArmFrames();assert.equal(p.keys.length,19);assert.equal(p.sequence.length,37);assert.equal(p.fps,20);assert.equal(p.keys[p.sequence[0]],'f0');assert.equal(p.keys[p.sequence[36]],'f3');assert.equal(new Set(p.sequence).size,19);assert(Math.ceil(p.keys.length/4)*4*320*400*4<=10240000);for(let i=0;i<37;i++)assert.deepEqual(p.poses[p.sequence[i]],fullArmPreviewPose(i*50));}
console.log('CHARACTER_V5134_FULL_ARM_ATLAS_BUDGET_OK');

import {gaitPilotPose,gaitPilotFps,gaitPilotCycleMs,gaitBodyCandidate,gaitBodyRegions} from '../www/mysportdairy.ru/character/gait-pilot.js';
{const poses=Array.from({length:17},(_,i)=>gaitPilotPose(i*100));
 assert.equal(gaitPilotFps,10);assert.equal(gaitPilotCycleMs,1600);
 assert.deepEqual(poses.filter((_,i)=>i%2===0).map(p=>p.frame),[...walkSequence,walkSequence[0]]);
 assert(poses.filter((_,i)=>i%2===0).every(p=>p.dx===0&&p.dy===0));
 assert(poses.filter((_,i)=>i%2===1).every(p=>Math.abs(p.dx)===3&&Math.abs(p.dy)===4));
 assert.equal(new Set(poses.map(p=>JSON.stringify(p))).size,10);
 assert.deepEqual(poses[0],poses[8]);assert.deepEqual(poses[0],poses[16]);
}
for(const hero of [0,1,2]){
 const w=320,h=400,data=new Uint8ClampedArray(w*h*4),r=gaitBodyRegions[hero];
 for(let y=30;y<385;y++)for(let x=120;x<180;x++)data.set([185,125,75,255],(y*w+x)*4);
 const moved=gaitBodyCandidate(data,w,h,hero,2,3);
 assert.deepEqual(gaitBodyCandidate(data,w,h,hero,0,0),data);
 assert.notDeepEqual(moved,data);
 assert.deepEqual(moved.subarray(r.anchor*w*4),data.subarray(r.anchor*w*4));
 const i=(33*w+122)*4,j=(30*w+120)*4;assert.deepEqual(moved.subarray(i,i+4),data.subarray(j,j+4));
 assert.equal(gaitBodyCandidate(data,w,h,hero,4,0),null);
}
console.log('CHARACTER_V5136_GAIT_MIDPHASE_AND_SOLE_LOCK_OK');

import {gaitSwingPose,gaitSwingCandidate,swingRegions,swingWeight} from '../www/mysportdairy.ru/character/gait-swing-pilot.js';
{const p=Array.from({length:17},(_,i)=>gaitSwingPose(i*100));
 assert.deepEqual(p.filter(x=>x.swing!==0).map(x=>x.frame),[4,2,4,2]);
 assert(p.every((x,i)=>i%2===1||x.swing===0));assert(p.every(x=>Math.abs(x.swing)<=6));
 for(let i=0;i<17;i++){const {swing,...base}=p[i];assert.deepEqual(base,gaitPilotPose(i*100));}
}
for(const hero of [0,1,2])for(const frame of [2,4]){
 const w=320,h=400,r=swingRegions[hero][frame],data=new Uint8ClampedArray(w*h*4);
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left+10;x<r.left+35;x++)data.set([185,125,75,255],(y*w+x)*4);
 for(let y=330;y<387;y++)for(let x=175;x<220;x++)data.set([200,200,200,255],(y*w+x)*4);
 const p={frame,dx:-2,dy:-3,swing:-3},body=gaitBodyCandidate(data,w,h,hero,p.dx,p.dy),actual=gaitSwingCandidate(data,w,h,hero,p);
 assert.notDeepEqual(actual,body);
 assert.deepEqual(gaitSwingCandidate(data,w,h,hero,{...p,swing:0}),body);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(swingWeight(r,x,y)>0)continue;
  const i=(y*w+x)*4;for(let k=0;k<4;k++)assert.equal(actual[i+k],body[i+k]);
 }
 assert.deepEqual(actual.subarray(375*w*4),data.subarray(375*w*4));
 assert.equal(gaitSwingCandidate(data,w,h,hero,{...p,swing:7}),null);
}
console.log('CHARACTER_V5137_SWING_FOOT_PROTECTED_REGION_OK');

import {expressionRegions,expressionMask,surpriseCandidate,surpriseLevel} from '../www/mysportdairy.ru/character/expression-pilot.js';
for(const hero of [0,1,2]){
 const r=expressionRegions[hero],w=r.width,h=r.height,data=new Uint8ClampedArray(w*h*4);
 for(let y=75;y<200;y++)for(let x=170;x<290;x++)data.set([(x*17+y*7)%256,(x*3+y*11)%256,90,253],(y*w+x)*4);
 const p=surpriseCandidate(data,w,h,hero,1);
 assert.deepEqual(surpriseCandidate(data,w,h,hero,0),data);
 assert.notDeepEqual(p,data);assert.equal(surpriseCandidate(data,w,h,hero,1.1),null);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;assert.equal(p[i+3],data[i+3]);
  if(!r.features.some(f=>expressionMask(f,x,y)>0))for(let c=0;c<3;c++)assert.equal(p[i+c],data[i+c]);
 }
}
assert.deepEqual([0,180,500,720,1100,2000].map(surpriseLevel),[0,1,1,1,0,0]);
assert(surpriseLevel(90)>0&&surpriseLevel(90)<1);
assert(surpriseLevel(900)>0&&surpriseLevel(900)<1);
console.log('CHARACTER_V52_EXPRESSION_MASK_AND_TIMELINE_OK');

{const r=expressionRegions[0],data=new Uint8ClampedArray(r.width*r.height*4);for(let y=100;y<180;y++)for(let x=200;x<265;x++)data.set([(x*17+y*7)%256,90,120,249],(y*r.width+x)*4);assert.deepEqual(surpriseCandidate(data,r.width,r.height,0,1),data);}
console.log('CHARACTER_V52_EXPRESSION_NEAR_OPAQUE_REFERENCE_OK');

assert(expressionRegions[2].features[0].raise<expressionRegions[0].features[0].raise);
assert(expressionRegions[2].features[1].stretch<expressionRegions[1].features[1].stretch);
assert(expressionRegions[2].features[2].stretch<expressionRegions[1].features[2].stretch);
console.log('CHARACTER_V52_EXPRESSION_STYLE_LIMITS_OK');

import {advanceSmile,smilePhases} from '../www/mysportdairy.ru/character/face.js';
{let state=advanceSmile(0,0,1800);assert.deepEqual(state,{index:1,since:1800,phase:'smile'});state=advanceSmile(state.index,state.since,2000);assert.equal(state.phase,'smile');state=advanceSmile(state.index,state.since,2600);assert.deepEqual(state,{index:2,since:2600,phase:'half'});state=advanceSmile(state.index,state.since,2720);assert.equal(state.phase,'open');assert.equal(smilePhases.reduce((sum,p)=>sum+p[1],0),940);}
console.log('CHARACTER_V52_SMILE_PHASES_SURVIVE_DELAYED_PAINT_OK');

import {clapRegions,clapWeight,clapSourceX,clapCandidate,clapPilotSequence,clapPilotPose} from '../www/mysportdairy.ru/character/clap-pilot.js';
for(const hero of [0,1,2]){
 const w=320,h=400,data=new Uint8ClampedArray(w*h*4);
 for(let y=90;y<190;y++)for(let x=100;x<240;x++)data.set([(x*17+y*7)%256,(x*3+y*11)%256,90,253],(y*w+x)*4);
 const half=clapCandidate(data,w,h,hero,.5),full=clapCandidate(data,w,h,hero,1);
 assert.deepEqual(clapCandidate(data,w,h,hero,0),data);
 assert.notDeepEqual(half,full);assert.notDeepEqual(half,data);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;if(!clapWeight(clapRegions[hero],x,y))for(let k=0;k<4;k++)assert.equal(full[i+k],data[i+k]);
 }
}
assert.equal(clapPilotPose(0),'neutral');assert.equal(clapPilotPose(5000),'neutral');
assert.equal(clapPilotSequence.filter(x=>x==='contact').length,3);assert.equal(new Set(clapPilotSequence).size,5);
for(let i=0;i<clapPilotSequence.length;i++)assert.equal(clapPilotPose((i+.5)*1000/12),clapPilotSequence[i]);
console.log('CHARACTER_V52_CLAP_APPROACH_AND_CONTACT_OK');

for(const r of clapRegions){for(let y=r.top;y<=r.bottom;y++)for(const level of [.5,1]){let last=-1;for(let x=r.left;x<=r.right;x++){const sx=clapSourceX(r,x,y,level);assert(sx>=last&&sx>=r.left&&sx<=r.right);last=sx;}}const y=135;assert(Math.abs(clapSourceX(r,r.palmL+r.shiftL,y,1)-r.palmL)<2);assert(Math.abs(clapSourceX(r,r.palmR-r.shiftR,y,1)-r.palmR)<2);}
console.log('CHARACTER_V52_CLAP_MONOTONIC_FOREARM_MAPPING_OK');

import {clapPilotKeys} from '../www/mysportdairy.ru/character/clap-pilot.js';
assert.equal(clapPilotKeys.length,5);assert(clapPilotSequence.every(k=>clapPilotKeys.includes(k)));assert.equal(clapPilotSequence.at(-1),'neutral');
console.log('CHARACTER_V52_CLAP_ATLAS_TIMELINE_OK');

import {gaitAtlasPlan} from '../www/mysportdairy.ru/character/gait-atlas-pilot.js';
{const p=gaitAtlasPlan();assert.equal(p.fps,10);assert.equal(p.cycleMs,1600);assert.equal(p.sequence.length,16);assert.equal(p.poses.length,10);assert.equal(p.sequence[0],p.sequence[8]);for(let i=0;i<16;i++){assert.deepEqual(p.poses[p.sequence[i]],gaitSwingPose(i*100));if(i%2===0){assert.equal(p.poses[p.sequence[i]].dx,0);assert.equal(p.poses[p.sequence[i]].dy,0);assert.equal(p.poses[p.sequence[i]].swing,0);}}}
console.log('CHARACTER_V52_GAIT_ATLAS_TIMEBASE_OK');

import {restGestureRegions,restGestureWeight,restGestureCandidate,restGestureFps,restGestureSequences,restGesturePose} from '../www/mysportdairy.ru/character/rest-gesture-pilot.js';
for(const name of ['watch','water'])for(const hero of [0,1,2]){
 const w=320,h=400,r=restGestureRegions[name][hero],data=new Uint8ClampedArray(w*h*4);
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++)data.set([(x*17+y*7)%256,(x*3+y*11)%256,90,253],(y*w+x)*4);
 const p=restGestureCandidate(data,w,h,hero,name,1);
 assert.deepEqual(restGestureCandidate(data,w,h,hero,name,0),data);
 assert.notDeepEqual(p,data);assert.notDeepEqual(p,restGestureCandidate(data,w,h,hero,name,.5));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(restGestureWeight(r,x,y)>0)continue;
  const i=(y*w+x)*4;for(let k=0;k<4;k++)assert.equal(p[i+k],data[i+k]);
 }
 assert.equal(restGestureCandidate(data,w,h,hero,name,1.1),null);
}
for(const [name,seq] of Object.entries(restGestureSequences)){
 assert.equal(restGestureFps,10);assert.equal(new Set(seq).size,5);
 assert.equal((seq.length-1)*1000/restGestureFps,name==='watch'?1600:2000);
 assert.deepEqual(restGesturePose(name,0),{frame:0,level:0});
 assert.deepEqual(restGesturePose(name,5000),{frame:0,level:0});
 for(let i=0;i<seq.length;i++)assert.deepEqual(restGesturePose(name,i*100),seq[i]<3?{frame:seq[i],level:0}:{frame:2,level:seq[i]===3?.5:1});
}
console.log('CHARACTER_V52_REST_GESTURE_PROTECTED_REGIONS_OK');

// Reference implementation retained only in tests to enforce pixel identity.
import {gaitBodyCandidate as optimizedBody,gaitBodyRegions as originalBodyRegions} from '../www/mysportdairy.ru/character/gait-pilot.js';
{
 const gaitBodyRegions=originalBodyRegions;
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 function legacyBodyCandidate(data,width,height,hero,dx,dy){
 const r=gaitBodyRegions[hero];
 if(!r||width!==320||height!==400||data.length!==width*height*4||!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)>3||Math.abs(dy)>4)return null;
 const out=new Uint8ClampedArray(data);if(dx===0&&dy===0)return out;
 // Rigid upper-body shift, gradually tapering through thigh and shin.
 // All pixels y>=anchor, including the complete sole band, stay identical.
 for(let y=0;y<r.anchor;y++){
  const weight=smooth((r.anchor-1-y)/(r.anchor-1-r.pelvis));
  if(!weight)continue;
  for(let x=0;x<width;x++){
   const sx=x-dx*weight,sy=y-dy*weight;
   const x0=Math.floor(sx),y0=Math.floor(sy),fx=sx-x0,fy=sy-y0;
   let a=0,red=0,green=0,blue=0;
   for(const [xx,yy,w] of [[x0,y0,(1-fx)*(1-fy)],[x0+1,y0,fx*(1-fy)],[x0,y0+1,(1-fx)*fy],[x0+1,y0+1,fx*fy]]){
    if(xx<0||xx>=width||yy<0||yy>=height)continue;
    const i=(yy*width+xx)*4,c=data[i+3]*w;
    a+=c;red+=data[i]*c;green+=data[i+1]*c;blue+=data[i+2]*c;
   }
   const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
  }
 }
 return out;
}

 const w=320,h=400,data=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;
  data.set([(x*17+y*7)%256,(x*3+y*11)%256,(x*5+y*19)%256,(x*13+y*23)%256],i);
 }
 for(const hero of [0,1,2])for(const [dx,dy] of [[0,0],[2,3],[-2,-3],[1.5,-2.5],[-3,4]]){
  assert.deepEqual(optimizedBody(data,w,h,hero,dx,dy),legacyBodyCandidate(data,w,h,hero,dx,dy));
 }
}
console.log('CHARACTER_V52_GAIT_SCALAR_SAMPLER_RGBA_EXACT_OK');

import {breathingRegions,breathingWeight,breathingCandidate,breathingSequence,breathingFps,breathingLevel} from '../www/mysportdairy.ru/character/breathing-pilot.js';
for(const hero of [0,1,2]){
 const w=320,h=400,r=breathingRegions[hero],data=new Uint8ClampedArray(w*h*4);
 for(let y=15;y<390;y++)for(let x=70;x<250;x++)data.set([(x*17+y*7)%256,(x*3+y*11)%256,90,253],(y*w+x)*4);
 const p=breathingCandidate(data,w,h,hero,1);
 assert.deepEqual(breathingCandidate(data,w,h,hero,0),data);
 assert.notDeepEqual(p,data);assert.notDeepEqual(p,breathingCandidate(data,w,h,hero,.5));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(breathingWeight(r,x,y)>0)continue;
  const i=(y*w+x)*4;for(let k=0;k<4;k++)assert.equal(p[i+k],data[i+k]);
 }
 assert.equal(breathingCandidate(data,w,h,hero,1.1),null);
}
assert.equal(breathingFps,10);assert.equal(new Set(breathingSequence).size,9);
assert.equal((breathingSequence.length-1)*1000/breathingFps,2400);
assert.deepEqual([0,800,1200,2400,5000].map(breathingLevel),[0,1,1,0,0]);
console.log('CHARACTER_V52_BREATHING_CYCLE_AND_FIXED_REGIONS_OK');


// Compare the allocation-free sampler with the previous implementation.
{
 const {shoulderSourcePoint}=await import('../www/mysportdairy.ru/character/shoulder-pilot.js');
 const {elbowRegions}=await import('../www/mysportdairy.ru/character/elbow-pilot.js');
 const {wristRegions}=await import('../www/mysportdairy.ru/character/wrist-pilot.js');
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function legacyFullArmCandidate(data,width,height,hero,shoulder,elbow,wrist){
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
  let a=0,red=0,green=0,blue=0;
  for(const [xx,yy,weight] of [[x0,y0,(1-fx)*(1-fy)],[x1,y0,fx*(1-fy)],[x0,y1,(1-fx)*fy],[x1,y1,fx*fy]]){
   const i=(yy*width+xx)*4,c=data[i+3]*weight;
   a+=c;red+=data[i]*c;green+=data[i+1]*c;blue+=data[i+2]*c;
  }
  const i=(y*width+x)*4;out[i+3]=a;out[i]=a?red/a:0;out[i+1]=a?green/a:0;out[i+2]=a?blue/a:0;
 }
 return out;
}


 const data=Uint8ClampedArray.from({length:320*400*4},(_,i)=>(i*31+Math.floor(i/127)*17)%256);
 for(let hero=0;hero<3;hero++)for(const [s,e,w] of [[3,4,6],[-3,-4,-6],[1.5,-2.5,3.5],[0,0,0]])assert.deepEqual(fullArmCandidate(data,320,400,hero,s,e,w),legacyFullArmCandidate(data,320,400,hero,s,e,w));
}

// Experimental wave retiming retains original endpoints and visits preparation,
// raised hand and release in order without re-entering the raised phase.
{
 const {fullArmTransitionPreviewPose:pose}=await import('../www/mysportdairy.ru/character/full-arm-pilot.js');
 const samples=Array.from({length:1801},(_,t)=>pose(t));
 assert.deepEqual(samples[0],fullArmPreviewPose(0));
 assert.deepEqual(samples[1800],fullArmPreviewPose(1800));
 assert.deepEqual(pose(-100),samples[0]);assert.deepEqual(pose(Infinity),samples[0]);assert.deepEqual(pose(2000),samples[1800]);
 const phases=samples.map(p=>p.frame).filter((f,i,a)=>i===0||f!==a[i-1]);
 assert.deepEqual(phases,[0,1,2,1,3]);
 // The preparation-to-raised artwork changes at 300 ms; only joint offsets
 // are continuous there. Do not mistake timing continuity for image continuity.
 assert.equal(samples[299].frame,1);assert.equal(samples[300].frame,2);
 for(const t of [299,300,301,1499,1500,1501]){
  const {shoulder,elbow,wrist}=samples[t];
  assert.equal(Math.abs(shoulder)+Math.abs(elbow)+Math.abs(wrist),0);
 }
 for(const p of samples){assert(Math.abs(p.shoulder)<=3);assert(Math.abs(p.elbow)<=4);assert(Math.abs(p.wrist)<=6);if(p.frame!==2)assert.equal(Math.abs(p.shoulder)+Math.abs(p.elbow)+Math.abs(p.wrist),0);}
}

// A bridge cell must preserve duration, preparation and terminal poses.
{
 const {waveBridgePlan}=await import('../www/mysportdairy.ru/character/full-arm-pilot.js');
 const base=liveFullArmFrames(),p=waveBridgePlan();assert(p);
 assert.equal(p.keys.length,20);assert.equal(p.sequence.length,37);assert.equal(p.fps,20);
 assert.equal(new Set(p.sequence).size,20);
 assert.equal(p.keys[p.sequence[0]],'f0');assert.equal(p.keys[p.sequence.at(-1)],'f3');
 const changed=p.sequence.map((v,i)=>v!==base.sequence[i]?i:-1).filter(i=>i>=0);
 assert.deepEqual(changed,[3,34]);
 for(const i of changed)assert.equal(p.keys[p.sequence[i]],'bridge');
 assert(Math.ceil(p.keys.length/4)*4*320*400*4<=10240000);
}

// Stronger passing phase retains the original contact and sole pixels.
for(const hero of [0,1,2])for(const frame of [2,4]){
 const w=320,h=400,r=swingRegions[hero][frame],data=new Uint8ClampedArray(w*h*4);
 for(let y=r.top;y<r.bottom;y++)for(let x=r.left+10;x<r.left+35;x++)data.set([185,125,75,255],(y*w+x)*4);
 const p={frame,dx:-3,dy:-4,swing:-6},body=gaitBodyCandidate(data,w,h,hero,p.dx,p.dy),actual=gaitSwingCandidate(data,w,h,hero,p);
 assert(actual);assert.notDeepEqual(actual,body);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(swingWeight(r,x,y)>0)continue;const i=(y*w+x)*4;for(let k=0;k<4;k++)assert.equal(actual[i+k],body[i+k]);}
 assert.deepEqual(actual.subarray(375*w*4),data.subarray(375*w*4));
}
console.log('CHARACTER_V52_STRONGER_GAIT_PROTECTED_SUPPORT_OK');
