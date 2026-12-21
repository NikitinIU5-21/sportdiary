import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecoveryState,selectRecoveryPeriod,RECOVERY_AREAS} from '../www/mysportdairy.ru/recovery-state.mjs';

test('missing observations are not zero or readiness scores',()=>{
 const s=createRecoveryState();
 assert.equal(s.status,'unavailable');
 for(const k of ['readiness','sleep','wellbeing','selectedArea']) assert.equal(s[k],null);
 assert.equal(s.areas.length,10);
 assert.equal(new Set(RECOVERY_AREAS).size,10);
 assert.ok(s.areas.every(a=>a.load===null));
 assert.deepEqual(s.history,[]);
 assert.deepEqual(s.recommendations,[]);
});
test('period changes without mutating original state',()=>{
 const s=createRecoveryState();
 assert.equal(selectRecoveryPeriod(s,30).period,30);
 assert.equal(s.period,7);
 assert.equal(selectRecoveryPeriod(s,7).period,7);
 for(const p of [0,14,null,'7']) assert.throws(()=>selectRecoveryPeriod(s,p),RangeError);
});
test('initial states do not share mutable observations',()=>{
 const a=createRecoveryState(), b=createRecoveryState();
 a.areas[0].load=1; a.history.push({});
 assert.equal(b.areas[0].load,null);
 assert.deepEqual(b.history,[]);
});
