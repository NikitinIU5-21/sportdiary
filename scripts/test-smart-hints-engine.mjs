import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../www/mysportdairy.ru/smart-hints-engine.js',import.meta.url),'utf8');
const {selectHint,markHintShown,markHintOutcome,markFeatureUsed,normalizeHintState,localDay}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const base={mode:'smart',learningEnabled:true,own:true,ready:true,day:'2026-12-13',page:'catalog',availableTargets:['catalog-results'],triggers:{'catalog-empty':true}};
test('only explicit actual trigger and visible target',()=>{
 assert.equal(selectHint({},base)?.id,'catalog-empty');
 for(const change of [{triggers:{}},{availableTargets:[]},{ready:false},{own:false},{learningEnabled:false},{mode:'off'},{busy:true},{typing:true},{timerRunning:true},{tourActive:true},{dialogOpen:true},{visibleHint:true}])assert.equal(selectHint({}, {...base,...change}),null);
});
test('shown and dismissed do not repeat, including future days',()=>{
 const s=markHintShown({},'catalog-empty',base.day);
 assert.equal(s.count,1);assert.equal(selectHint(s,base),null);
 assert.equal(selectHint(markHintOutcome(s,'catalog-empty','dismissed'),{...base,day:'2026-12-14'}),null);
 assert.equal(markHintShown(s,'catalog-empty',base.day).count,1);
});
test('already-used functions are not taught again',()=>{
 assert.equal(selectHint(markFeatureUsed({},'custom-exercise'),base),null);
});
test('global daily cap, reset next day, clock rollback cannot bypass',()=>{
 let s=markHintShown({},'plan-map',base.day);s=markHintShown(s,'template-reuse',base.day);
 assert.equal(selectHint(s,base),null);
 assert.equal(selectHint(s,{...base,day:'2026-12-12'}),null);
 assert.equal(selectHint(s,{...base,day:'2026-12-14'})?.id,'catalog-empty');
 assert.equal(markHintShown(s,'catalog-empty',base.day).count,2);
});
test('full mode adds explanation, smart does not',()=>{
 const c={...base,page:'workout',availableTargets:['rest-controls'],triggers:{'timer-adjust':true}};
 assert.equal(selectHint({},c),null);assert.equal(selectHint({}, {...c,mode:'full'})?.id,'timer-adjust');
});
test('malformed state is bounded; timezone calendar day',()=>{
 const s=normalizeHintState({count:999,seen:{unknown:'shown','plan-map':'dismissed'},used:{unknown:true,'muscle-map':true}});
 assert.equal(s.count,2);assert.deepEqual(Object.keys(s.seen),['plan-map']);assert.deepEqual(Object.keys(s.used),['muscle-map']);
 assert.equal(localDay(Date.parse('2026-12-12T22:00:00Z')),'2026-12-13');
});

test('repeated workouts require three matching exercise sequences without matching template',async()=>{
 const {hasRepeatedWorkout}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const w={items:[{id:'bench'},{id:'row'}]};
 assert.equal(hasRepeatedWorkout([w,w],[]),false);
 assert.equal(hasRepeatedWorkout([w,w,w],[]),true);
 assert.equal(hasRepeatedWorkout([w,w,w],[w]),false);
 assert.equal(hasRepeatedWorkout([w,w,{items:[{id:'row'},{id:'bench'}]}],[]),false);
});
