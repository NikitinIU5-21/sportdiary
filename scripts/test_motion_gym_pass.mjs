import assert from 'node:assert/strict';
import {createFlipDetector,createLongAxisDetector,createPassGestureDetector,orientationAxes,motionEnabled,setMotionEnabled,motionMasterEnabled,setMotionMaster,canUseMotionPass} from '../www/mysportdairy.ru/motion-gym-pass-engine.js';
import {readGymPass} from '../www/mysportdairy.ru/gym.js';
const d=createFlipDetector(),sample=(beta,t)=>d.sample(beta,t);
assert.equal(sample(-90,0),'');assert.equal(sample(-90,600),'');
assert.equal(sample(90,1000),'');assert.equal(sample(90,1600),'');
assert.equal(sample(0,1700),'');assert.equal(sample(-90,1800),'');assert.equal(sample(-90,2050),'');assert.equal(sample(-90,2400),'open');
assert.equal(sample(-90,2600),'');assert.equal(sample(0,2700),'');assert.equal(sample(90,2800),'');assert.equal(sample(90,3400),'overview');
assert.equal(sample(90,3600),'');assert.equal(sample(-90,3700),'');assert.equal(sample(-90,3800),'');assert.equal(sample(90,3900),'');
d.reset();assert.equal(sample(-90,4000),'');assert.equal(sample(-90,4600),'');
d.reset();sample(90,0);sample(90,600);sample(-90,700);assert.equal(sample(-90,2000),'');
assert(canUseMotionPass({owner:'a',page:'overview',allowed:true}));
for(const page of ['gym','plan','templates','history','progress','settings','gym-qr','body','catalog','more'])assert(!canUseMotionPass({owner:'a',page,allowed:true}));
assert(!canUseMotionPass({owner:'a',page:'overview',allowed:false}));assert(!canUseMotionPass(null));
const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
assert(!motionEnabled('a',storage));assert(setMotionEnabled('a',true,storage));assert(motionEnabled('a',storage));assert(!motionEnabled('b',storage));
m.set('gym-pass:v1:a','12345678');assert.equal(readGymPass('a',storage),'12345678');assert.equal(readGymPass('b',storage),'');
assert(setMotionEnabled('a',false,storage));assert(!motionEnabled('a',storage));
console.log('MOTION_PASS_OVERVIEW_ONLY_FLIP_DEBOUNCE_AND_LOCAL_SCOPE_OK');

assert(!motionMasterEnabled('a',storage));assert(setMotionEnabled('a',true,storage));assert(motionMasterEnabled('a',storage));assert(setMotionMaster('a',false,storage));assert(!motionMasterEnabled('a',storage));assert(motionEnabled('a',storage));assert(!motionMasterEnabled('b',storage));assert(setMotionMaster('a',true,storage));assert(motionMasterEnabled('a',storage));assert(!canUseMotionPass({owner:'a',page:'settings-motion',allowed:true}));
console.log('MOTION_SETTINGS_MASTER_MIGRATION_OK');

// Rounded, synthetic pose pairs: no raw customer trace or device identifiers.
const upright={alpha:0,beta:18,gamma:5},away={alpha:180,beta:155,gamma:15};
const faces=createPassGestureDetector();let ts=0;
function feed(det,pose,ms){const actions=[];for(let i=0;i<ms;i+=20){const a=det.sample(pose,ts);ts+=20;if(a)actions.push(a);}return actions;}
assert(orientationAxes(upright).normal[2]>.9);
assert(orientationAxes(away).normal[2]<-.8);
assert.deepEqual(feed(faces,upright,700),[]);
for(let i=0;i<3;i++){assert.deepEqual(feed(faces,away,700),['open']);assert.deepEqual(feed(faces,upright,700),['overview']);}
faces.reset();assert.deepEqual(feed(faces,away,700),[]);assert.deepEqual(feed(faces,away,700),[]);assert.deepEqual(feed(faces,upright,700),[]);assert.deepEqual(feed(faces,away,100),[]);assert.deepEqual(feed(faces,upright,700),[]);
const negatives=createLongAxisDetector();feed(negatives,upright,700);
assert.deepEqual(feed(negatives,{alpha:0,beta:155,gamma:15},700),[]); // wrong top edge direction
assert.deepEqual(feed(negatives,{alpha:180,beta:180,gamma:0},700),[]); // flat face-down on a table
assert.deepEqual(feed(negatives,{alpha:90,beta:18,gamma:5},700),[]); // landscape/heading change
negatives.reset();feed(negatives,upright,700);assert.deepEqual(feed(negatives,away,700),['open']);ts+=1500;
assert.deepEqual(feed(negatives,upright,700),['overview']); // return after sensor pause
const old=createPassGestureDetector();feed(old,{beta:90},700);assert.deepEqual(feed(old,{beta:-90},700),['open']);assert.deepEqual(feed(old,{beta:90},700),['overview']);
console.log('MOTION_LONG_AXIS_THREE_CYCLES_AND_NEGATIVE_POSES_OK');

// Rounded synthetic near-vertical poses: screen normals differ by ~180°,
// but neither normal has sufficient vertical component for the old detector.
const verticalHome={alpha:341,beta:117,gamma:31},verticalAway={alpha:144,beta:65,gamma:49};
const relative=createPassGestureDetector();
assert(Math.abs(orientationAxes(verticalHome).normal[2])<.65);
assert(Math.abs(orientationAxes(verticalAway).normal[2])<.65);
assert.deepEqual(feed(relative,verticalHome,600),[]);
for(let i=0;i<8;i++){
 assert.deepEqual(feed(relative,verticalAway,500),['open']);
 assert.deepEqual(feed(relative,verticalHome,340),['overview']);
}
relative.reset();feed(relative,verticalHome,600);
assert.deepEqual(feed(relative,verticalAway,100),[]);
assert.deepEqual(feed(relative,verticalHome,500),[]);
const table=createPassGestureDetector();feed(table,{alpha:0,beta:0,gamma:0},800);
assert.deepEqual(feed(table,{alpha:180,beta:180,gamma:0},800),[]);
const fs=await import('node:fs');const cache=fs.readFileSync(new URL('../www/mysportdairy.ru/sw.js',import.meta.url),'utf8');
for(const asset of ["/app.js?v=20261205-body2-extra2&rev=smart21-avatar-csp5-loadmap1-media1-gym1-motivator1-generator2-setstatus1-character5148breath-onboarding26-guide6-workout1-visible1-backup1-settings2-nav2-winter2-analytics3-trainingoverview1-authprivacy1-consent2-oauthpilot1-retention1-pass1-overviewbuilder4-gympass3-bottomnav1-autosave1-conflict1-catalogschedule5-pwacanonical1-acl1-gymqr05b-analyticsgate1-aggregateon1-hms1-library55-stretch-gymfit-hms1-catalog2-covers1-maps1-motionpass1-motionsettings1-motioncalibration1-longaxis1-relativepose1","/motion-gym-pass.js?v=5-relative","/motion-gym-pass-engine.js?v=4-relative","/motion-calibration.js?v=3-relative"])assert(cache.includes(JSON.stringify(asset)));
console.log('MOTION_RELATIVE_NEAR_VERTICAL_EIGHT_CYCLES_OK');

// Synthetic partial wrist turn, not a customer recording.
const partial=createLongAxisDetector();
const home={alpha:0,beta:90,gamma:0},turned={alpha:125,beta:90,gamma:0};
assert.deepEqual(feed(partial,home,400),[]);
assert.deepEqual(feed(partial,turned,100),[]);
assert.deepEqual(feed(partial,home,400),[]);
for(let i=0;i<5;i++){
 assert.deepEqual(feed(partial,turned,260),['open']);
 assert.deepEqual(feed(partial,turned,500),[]);
 assert.deepEqual(feed(partial,home,260),['overview']);
}
assert.deepEqual(feed(partial,{alpha:65,beta:90,gamma:0},600),[]);
console.log('MOTION_PARTIAL_WRIST_TURN_AND_DEBOUNCE_OK');
