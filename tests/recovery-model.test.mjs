import test from 'node:test';
import assert from 'node:assert/strict';
import {describeRecovery,describeRecoveryAreas} from '../www/mysportdairy.ru/recovery-model.mjs';
test('missing history never implies readiness',()=>{
 const r=describeRecovery();assert.equal(r.status,'unavailable');assert.equal(r.recentLoad,null);assert.equal(r.readiness,null);
});
test('observed load distinguishes seven-day total from last training',()=>{
 const r=describeRecovery({historyAvailable:true,dailyLoads:[{daysAgo:2,strength:4},{daysAgo:6,strength:3},{daysAgo:7,strength:10},{daysAgo:0,strength:0}],journal:{sleepMinutes:420,energy:3}});
 assert.equal(r.daysSinceLoad,2);assert.equal(r.recentLoad,7);assert.equal(r.readiness,null);assert.equal(r.journal.sleepMinutes,420);
});
test('empty available history is not proof of recovery',()=>{
 const r=describeRecovery({historyAvailable:true});assert.equal(r.status,'no-observed-load');assert.equal(r.daysSinceLoad,null);assert.equal(r.recentLoad,0);assert.equal(r.readiness,null);
});

test('area observations remain independent and use stable identifiers',()=>{
 const r=describeRecoveryAreas({areaOptions:[['chest','Грудь'],['back','Спина']],historyAvailable:true,dailyLoads:[{daysAgo:1,areas:{chest:{strength:6}}},{daysAgo:3,areas:{back:{strength:4}}}]});
 assert.equal(r.chest.daysSinceLoad,1);assert.equal(r.back.daysSinceLoad,3);assert.equal(r.chest.recentLoad,6);assert.equal(r.back.recentLoad,4);
});
