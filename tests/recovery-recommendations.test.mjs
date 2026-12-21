import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryRecommendations} from '../www/mysportdairy.ru/recovery-recommendations.mjs';
test('missing history and journal produce explicit prompts',()=>{
 assert.deepEqual(recoveryRecommendations().map(x=>x.id),['history','journal']);
});
test('recent areas and multiple wellbeing factors are reported together',()=>{
 const r=recoveryRecommendations({historyAvailable:true,areas:{'Грудь':{daysSinceLoad:0},'Спина':{daysSinceLoad:1},'Плечи':{daysSinceLoad:3}},journal:{fatigue:4,sleepQuality:2}});
 assert.deepEqual(r.map(x=>x.id),['recent','wellbeing','sleep']);
 assert.match(r[0].text,/Грудь, Спина/);assert.doesNotMatch(r[0].text,/Плечи/);
});
test('no recent recorded load is not proof of readiness',()=>{
 const r=recoveryRecommendations({historyAvailable:true,areas:{chest:{daysSinceLoad:null}},journal:{energy:5,sleepQuality:5}});
 assert.deepEqual(r.map(x=>x.id),['no-recent']);assert.match(r[0].text,/не подтверждает/);
});
test('null values do not trigger low energy or sleep alerts',()=>{
 assert.deepEqual(recoveryRecommendations({historyAvailable:true,journal:{energy:null,sleepQuality:null}}).map(x=>x.id),['no-recent','journal']);
});
