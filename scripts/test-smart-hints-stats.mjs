import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../www/mysportdairy.ru/smart-hints-stats.js',import.meta.url),'utf8');
const {deriveInsights}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const workout=(date,kg,id='a')=>({date,items:[{id,sets:[{kg,reps:10}]}]});
const base={today:'2026-12-13',getExercise:id=>({name:'Жим',group:id==='a'?'Грудь':'Спина'})};
test('no data no insight',()=>assert.deepEqual(deriveInsights(base),{}));
test('two distinct dates per window and actual maximum, future excluded',()=>{
 const rows=[workout('2026-10-25',50),workout('2026-11-01',60),workout('2026-11-20',65),workout('2026-12-01',66),workout('2026-12-14',100)];
 assert.match(deriveInsights({...base,workouts:rows})['insight-weight'],/66 кг.*60 кг.*10%/);
 assert.equal(deriveInsights({...base,workouts:rows.slice(1)})['insight-weight'],undefined);
});
test('completed previous week only',()=>{
 const entries=[{date:'2026-12-01',status:'done'},{date:'2026-12-05',status:'done'}];
 assert.match(deriveInsights({...base,entries})['insight-plan'],/2 из 2/);
 assert.equal(deriveInsights({...base,entries:[...entries,{date:'2026-12-06',status:'missed'}]})['insight-plan'],undefined);
});
test('set distribution needs unique leader and at least two sessions',()=>{
 const workouts=[workout('2026-12-10',60),workout('2026-12-11',60),workout('2026-12-12',60,'b')];
 assert.match(deriveInsights({...base,workouts})['insight-load'],/Грудь.*2/);
 assert.equal(deriveInsights({...base,workouts:workouts.slice(1)})['insight-load'],undefined);
});
test('near level only',()=>{
 assert.match(deriveInsights({...base,achievement:{next:{name:'Старт',target:5},values:{count:3}}})['insight-level'],/2/);
 assert.equal(deriveInsights({...base,achievement:{next:{name:'Старт',target:5},values:{count:1}}})['insight-level'],undefined);
});
