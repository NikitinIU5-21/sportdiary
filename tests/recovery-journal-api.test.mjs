import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecoveryJournalApi} from '../www/mysportdairy.ru/recovery-journal-api.mjs';
test('read save and delete use own journal endpoint and validated payload',async()=>{
 const calls=[];const api=createRecoveryJournalApi(async(...args)=>{calls.push(args);return {journal:null};});
 await api.read('2026-12-21');await api.save('2026-12-21',{sleepMinutes:450,owner:'other'},0);await api.remove('2026-12-21',1);
 assert.deepEqual(calls[0],['recovery/journal?day=2026-12-21']);
 assert.equal(calls[1][1].data.sleepMinutes,450);assert.equal('owner' in calls[1][1].data,false);assert.equal(calls[1][1].revision,0);
 assert.deepEqual(calls[2],['recovery/journal',{action:'delete',day:'2026-12-21',revision:1}]);
});
test('invalid input never reaches transport and conflict is preserved',async()=>{
 let calls=0;const conflict=Object.assign(new Error('Conflict'),{status:409});
 const api=createRecoveryJournalApi(async()=>{calls++;throw conflict;});
 await assert.rejects(api.read('2026-02-30'),RangeError);await assert.rejects(api.remove('2026-12-21',0),RangeError);await assert.rejects(api.save('2026-12-21',{energy:6}),RangeError);assert.equal(calls,0);
 await assert.rejects(api.save('2026-12-21',{energy:4},1),e=>e===conflict);assert.equal(calls,1);
});
