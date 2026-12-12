import assert from 'node:assert/strict';
import {normalizeSettings,defaults,heroes,outfits,idleIntervals,fixedAppearance,fixedOutfits} from '../www/mysportdairy.ru/character/preferences.js';
import {loadCharacter,spriteMarkup} from '../www/mysportdairy.ru/character/renderer.js';
import {createMotivation} from '../www/mysportdairy.ru/motivator-engine.js';
import {safeCharacterLane,foregroundLane} from '../www/mysportdairy.ru/motivator.js';
assert.equal(heroes.length,3);assert.equal(outfits.length,7);
assert.equal(normalizeSettings({name:"  "}).name,"Подходыч");
assert.equal(Array.from(normalizeSettings({name:"а".repeat(40)}).name).length,30);
assert.equal(normalizeSettings({hero:99,outfit:-1,size:999}).hero,2);
assert.equal(idleIntervals.events,0);
for(let hero=0;hero<heroes.length;hero++){
 const asset=await loadCharacter(hero);assert.equal(asset.sprites.length,7);
 for(let outfit=0;outfit<7;outfit++){
  const bytes=Buffer.from(asset.sprites[outfit].split(',')[1],'base64');
  assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length);assert.equal(bytes[20]&16,16,'WebP transparency');
  const markup=spriteMarkup(asset,{hero,outfit},'test');assert(markup.includes(asset.sprites[fixedOutfits[hero]]));assert.equal(fixedAppearance({hero,outfit}).outfit,fixedOutfits[hero]);assert.equal(normalizeSettings({hero,outfit}).outfit,outfit,'Keep legacy saved outfit');assert(!markup.includes(' style='));
 }
}
const lane=safeCharacterLane(390,800,{w:100,h:160},[{left:0,right:390,top:650,bottom:800}]);
assert(lane&&lane.y+160<=650);
for(const [w,h] of [[320,400],[390,844],[1280,720]]){const f=foregroundLane(w,h,{w:132,h:200});assert(f.x>=0&&f.y>=0&&f.x+132<=w&&f.y+200<=h);assert(f.y+100<h*.75);}
assert.equal(safeCharacterLane(320,400,{w:100,h:160},[{left:0,right:320,top:0,bottom:400}]),null);
const e=createMotivation({random:()=>0,now:()=>0});assert.equal(e.next('idle',{...defaults,frequency:'events'}),null);assert.equal(e.next('record',{...defaults,speech:false}).phrase,'');
console.log('CHARACTER_V5_ACTIVE_3_HEROES_AND_21_ARCHIVED_LOOKS_OK');

import {motions,samplePose} from '../www/mysportdairy.ru/character/motions.js';
import {createMesh,poseVertices,boundedPose,fitFrame} from '../www/mysportdairy.ru/character/mesh-renderer.js';
assert.equal(Object.keys(motions).length,43);
assert.equal(new Set(Object.values(motions).map(m=>JSON.stringify(m.frames))).size,43);
for(let i=0;i<heroes.length;i++){
 const asset=await loadCharacter(i),mesh=createMesh(asset.rig);
 assert.equal(mesh.indices.length,28*52*6);
 const neutral=poseVertices(mesh,samplePose('idle',0));
 for(let k=0;k<mesh.verts.length;k++){assert(Math.abs(neutral[k*2]-mesh.verts[k].x)<.001);assert(Math.abs(neutral[k*2+1]-mesh.verts[k].y)<.001);}
 for(const [name,m] of Object.entries(motions))for(let t=0;t<m.period;t+=m.period/4){const p=poseVertices(mesh,samplePose(name,t));assert(p.every(Number.isFinite),name);const limited=boundedPose(mesh,samplePose(name,t));assert(limited.stats.ok,name+' triangle guard');const fit=fitFrame(limited.positions,asset.rig.w+180,asset.rig.h+130,90,65);for(let j=0;j<limited.positions.length;j+=2){const q=fit([limited.positions[j],limited.positions[j+1]]);assert(q[0]>=8&&q[1]>=8&&q[0]<=asset.rig.w+172&&q[1]<=asset.rig.h+122,name+' frame bounds');}}
}
console.log('CHARACTER_V42_CONTINUOUS_MESH_43_MOTION_TRACKS_OK');

for(const hero of [3,4,5]){
 const s=normalizeSettings({hero,name:'Жимыч',outfit:6,size:120,frequency:'events',behavior:'calm',speech:false,enabled:false,hideOnInput:false});
 assert.deepEqual(s,{hero:2,name:'Жимыч',outfit:6,size:120,frequency:'events',behavior:'calm',speech:false,enabled:false,hideOnInput:false});
 await assert.rejects(loadCharacter(hero));
}
console.log('CHARACTER_V5_RETIRED_HERO_MIGRATION_OK');
