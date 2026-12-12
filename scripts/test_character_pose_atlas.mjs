import assert from 'node:assert/strict';
import {validatePoseTrack,lookupPoseTrack,poseFrame} from '../www/mysportdairy.ru/character/pose-atlas.js';
const raw={approved:true,src:'/character/poses/h2-o1-wave.webp',width:240,height:480,cols:4,rows:2,frames:8,fps:8};
const track=validatePoseTrack(2,1,'wave',raw);assert(track);assert.deepEqual(poseFrame(track,625),{n:5,x:240,y:480});assert.equal(poseFrame(track,1000).n,0);
for(const bad of [{...raw,approved:false},{...raw,src:'https://example.test/pose.webp'},{...raw,src:'/character/poses/h2-o0-wave.webp'},{...raw,frames:9},{...raw,cols:30},{...raw,fps:0}])assert.equal(validatePoseTrack(2,1,'wave',bad),null);
assert.equal(lookupPoseTrack(2,1,'wave'),null,'No production atlas until art is approved');
assert.equal(lookupPoseTrack(2,0,'wave',{'2:1':{wave:raw}}),null);
console.log('CHARACTER_POSE_ATLAS_VALIDATION_OK');
