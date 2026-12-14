import assert from 'node:assert/strict';import {qrDraftChoices,qrAppend,qrPrevious} from '../www/mysportdairy.ru/gym-qr-workout.js';
const existing={id:'old',tracking:'strength',sets:[{kg:80,reps:12,completed:true}]};const draft={id:'draft1',kind:'workout',name:'Тест',items:[structuredClone(existing)]};
const exercise={id:'new',personal:false};assert(qrAppend(draft,exercise,'strength',['kg','reps']));assert.deepEqual(draft.items[0],existing);assert.deepEqual(draft.items[1],{id:'new',tracking:'strength',sets:[{kg:null,reps:null}]});
assert.equal(qrAppend(draft,exercise,'strength',['kg','reps']),false);assert.equal(draft.items.length,2);
assert.throws(()=>qrAppend(draft,{id:'bad',archived:true},'strength',['kg','reps']));assert.throws(()=>qrAppend({...draft,editing:true},exercise,'strength',['kg','reps']));
assert.deepEqual(qrDraftChoices([draft,{...draft,id:'template',kind:'template'},{...draft,id:'shared',shared:true},{...draft,id:'edit',editing:true}]),[draft]);
assert.deepEqual(qrPrevious([{kg:null,reps:null},{kg:80,reps:12},{seconds:30}],s=>s.kg===80?'80 × 12':'30 сек'),['80 × 12','30 сек']);console.log('GYM_QR_WORKOUT_DRAFT_DUPLICATE_AND_BLANK_SETS_OK');
