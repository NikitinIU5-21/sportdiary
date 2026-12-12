import assert from 'node:assert/strict';
import {normalizeSettings,defaults,heroes,outfits,idleIntervals} from '../www/mysportdairy.ru/character/preferences.js';
import {loadCharacter,spriteMarkup} from '../www/mysportdairy.ru/character/renderer.js';
import {createMotivation} from '../www/mysportdairy.ru/motivator-engine.js';
import {safeCharacterLane,foregroundLane} from '../www/mysportdairy.ru/motivator.js';
assert.equal(heroes.length,6);assert.equal(outfits.length,7);
assert.equal(normalizeSettings({name:"  "}).name,"Подходыч");
assert.equal(Array.from(normalizeSettings({name:"а".repeat(40)}).name).length,30);
assert.equal(normalizeSettings({hero:99,outfit:-1,size:999}).hero,2);
assert.equal(idleIntervals.events,0);
for(let hero=0;hero<6;hero++){
 const asset=await loadCharacter(hero);assert.equal(asset.sprites.length,7);
 for(let outfit=0;outfit<7;outfit++){
  const bytes=Buffer.from(asset.sprites[outfit].split(',')[1],'base64');
  assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length);assert.equal(bytes[20]&16,16,'WebP transparency');
  const markup=spriteMarkup(asset,{hero,outfit},'test');assert(markup.includes(asset.sprites[outfit]));assert(!markup.includes(' style='));
 }
}
const lane=safeCharacterLane(390,800,{w:100,h:160},[{left:0,right:390,top:650,bottom:800}]);
assert(lane&&lane.y+160<=650);
for(const [w,h] of [[320,400],[390,844],[1280,720]]){const f=foregroundLane(w,h,{w:132,h:200});assert(f.x>=0&&f.y>=0&&f.x+132<=w&&f.y+200<=h);assert(f.y+100<h*.75);}
assert.equal(safeCharacterLane(320,400,{w:100,h:160},[{left:0,right:320,top:0,bottom:400}]),null);
const e=createMotivation({random:()=>0,now:()=>0});assert.equal(e.next('idle',{...defaults,frequency:'events'}),null);assert.equal(e.next('record',{...defaults,speech:false}).phrase,'');
console.log('CHARACTER_V4_ALL_42_TRANSPARENT_SPRITES_AND_PREFERENCES_OK');
