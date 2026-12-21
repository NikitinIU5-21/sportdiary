import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregateRecoveryLoad} from '../www/mysportdairy.ru/recovery-load.mjs';
const catalog={bench:{kind:'strength',primary:['chest','chest'],secondary:['chest','arms']},run:{kind:'cardio',primary:['legs']},stretch:{kind:'mobility',primary:['legs']}};
const options={today:'2026-12-21',areaOptions:[['chest','Грудь'],['arms','Руки'],['legs','Ноги']],getExercise:id=>catalog[id],activityKind:e=>e.kind,exerciseAnatomicalAreas:(e,r)=>e[r]??[]};
const workout=(date,...ids)=>({date,items:ids.map(id=>({id,sets:[{reps:8},{reps:10}]}))});
test('strongest role once per area and separate activities',()=>{
 const workouts=[workout('2026-12-21','bench','run','stretch','missing')];
 const before=JSON.stringify(workouts);
 const r=aggregateRecoveryLoad({...options,workouts});
 assert.deepEqual(r.areas,{chest:{strength:2,cardio:0,mobility:0},arms:{strength:1,cardio:0,mobility:0},legs:{strength:0,cardio:2,mobility:2}});
 assert.equal(r.unmapped,1);assert.equal(r.sessions,1);assert.equal(JSON.stringify(workouts),before);
});
test('inclusive calendar window, future and invalid dates excluded',()=>{
 const workouts=['2026-12-14','2026-12-15','2026-12-21','2026-12-22','bad'].map(d=>workout(d,'bench'));
 assert.equal(aggregateRecoveryLoad({...options,workouts}).sessions,2);
 assert.equal(aggregateRecoveryLoad({...options,workouts,period:30}).sessions,3);
});
test('empty history and unsupported period',()=>{
 const r=aggregateRecoveryLoad({...options,workouts:[]});
 assert.equal(r.sessions,0);assert.equal(r.areas.chest.strength,0);
 assert.throws(()=>aggregateRecoveryLoad({...options,period:14}),RangeError);
});

test('drop sets do not add independent weighted sets',()=>{const w=workout('2026-12-21','bench');w.items[0].sets.push({reps:5,drop:true});assert.equal(aggregateRecoveryLoad({...options,workouts:[w]}).areas.chest.strength,2);});

test('impossible calendar dates are rejected rather than normalized',()=>{assert.throws(()=>aggregateRecoveryLoad({...options,today:'2026-02-30',workouts:[]}),RangeError);assert.equal(aggregateRecoveryLoad({...options,today:'2026-03-02',workouts:[workout('2026-02-30','bench')]}).sessions,0);});
