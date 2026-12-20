import assert from 'node:assert/strict';
import {calculate,collect,periodRange,validRange,level,zones,muscles,zoneFor} from '../www/mysportdairy.ru/plan-map-engine.js?v=1';
import {front,back} from '../www/mysportdairy.ru/plan-map-art.js?v=1';
const exercises={bench:{id:'bench',name:'Жим штанги лёжа',group:'Грудь'},custom:{id:'custom',name:'Личное',group:'Ноги',personal:true},sub:{id:'sub',name:'Подгруппа',group:'Руки',personal:true,muscleDetail:[{key:'sub:Руки/Трицепс',role:'secondary'}]},squat:{id:'squat',name:'Приседания со штангой',group:'Ноги'}};
const get=id=>exercises[id];
const item={id:'bench',sets:[{kg:50,reps:10},{kg:40,reps:5,drop:true},{kg:60,reps:8}]};
const r=calculate([item],get);
assert.equal(r.total.sets,2);assert.equal(r.total.volume,1180);
assert.equal(r.groups.get('Грудь').score,2);assert.equal(r.surface.get('chest').score,2);assert.equal(r.surface.get('chestUpper').score,2);assert.equal(r.surface.get('triceps').score,1);
assert.equal(r.detail.get('triceps_long').score,1);assert.equal(r.surface.get('triceps').exercises.size,1);
assert.equal(r.surface.get('chest').reps,23);
const unknown=calculate([{id:'custom',sets:[{}]},{id:'sub',sets:[{seconds:30}]}],get);
assert.equal(unknown.detail.size,0);assert.equal(unknown.groups.get('Ноги').score,1);assert.equal(unknown.groups.get('Руки').score,.5);assert.equal(unknown.unmapped.length,2);
assert.equal(unknown.total.seconds,30);
const diary={plans:[{id:'p',date:'2026-12-07',recurrence:{frequency:'daily',interval:2,until:'2026-12-13'},items:[item]}],workouts:[{id:'w',date:'2026-12-08',planId:'p',planDate:'2026-12-07',items:[item]},{id:'unplanned',date:'2026-12-08',items:[{id:'squat',sets:[{}]}]}]};
assert.deepEqual(periodRange('2026-12-08','week',[]),['2026-12-07','2026-12-13']);
assert.equal(collect(diary,'2026-12-07','2026-12-13','plan').length,4);
assert.equal(collect(diary,'2026-12-08','2026-12-08','fact').length,2);
assert.equal(collect(diary,'2026-12-08','2026-12-08','plan').length,0);
assert.equal(collect(diary,'2026-12-07','2026-12-07','fact').length,0);
assert(!validRange('2026-02-31','2026-03-03'));assert(!validRange('2026-01-01','2027-01-02'));
assert.deepEqual([0,.25,.5,.75,1].map(x=>level(x,1)),[0,1,2,3,4]);
assert.equal(Object.keys(zones).length,35);
for(const [key,[,,ids]] of Object.entries(zones)){assert(key in front||key in back,key);for(const id of ids){assert(Object.hasOwn(muscles,id),id);assert.equal(zoneFor.get(id),key);}}
for(const k of [...Object.keys(front),...Object.keys(back)])assert(Object.hasOwn(zones,k),k);
console.log('PLAN_MAP_ENGINE_OK',Object.keys(zones).length,'zones',Object.keys(muscles).length,'muscles');

const walk={"id":"ext-06148991f0c4d263c4a3","name":"Ходьба на беговой дорожке","group":"Кардио","description":"Начните с низкой скорости дорожки. Идите ровно, смотрите вперёд, используйте страховочный ключ."};
const mixed=calculate([item,{id:walk.id,sets:[{seconds:600,meters:800},{seconds:60,meters:70,drop:true}]},{id:'personal-cardio',sets:[{seconds:120}]}],id=>id===walk.id?walk:id==='personal-cardio'?{id,name:'Личное кардио',group:'Кардио',personal:true}:get(id));
assert.equal(mixed.total.sets,r.total.sets);assert.equal(mixed.total.seconds,r.total.seconds);assert.equal(mixed.total.volume,r.total.volume);assert.deepEqual(mixed.groups,r.groups);assert.deepEqual(mixed.detail,r.detail);assert.deepEqual(mixed.surface,r.surface);
assert.equal(mixed.cardio.intervals,2);assert.equal(mixed.cardio.seconds,780);assert.equal(mixed.cardio.meters,870);assert.equal(mixed.cardio.classifiedIntervals,1);assert(mixed.cardio.groups.has('Ноги'));assert.equal(mixed.cardio.unmapped.length,1);
console.log('CARDIO_SEPARATION_OK');

const stretch={id:'stretch-quad-standing',name:'Растяжка квадрицепса стоя',group:'Растяжка и мобильность'};
const mob={id:'stretch-cat-cow',name:'Кошка-корова — мобильность позвоночника',group:'Растяжка и мобильность'};
const personal={id:'private-stretch',name:'Личная растяжка',group:'Растяжка и мобильность',personal:true,muscleDetail:[{key:'rectus_abdominis',role:'primary'}]};
const withMobility=calculate([item,{id:stretch.id,sets:[{seconds:30},{seconds:30}]},{id:mob.id,sets:[{reps:8}]},{id:personal.id,sets:[{seconds:20}]}],id=>[stretch,mob,personal].find(x=>x.id===id)??get(id));
assert.deepEqual(withMobility.total,r.total);assert.deepEqual(withMobility.groups,r.groups);assert.deepEqual(withMobility.detail,r.detail);assert.deepEqual(withMobility.surface,r.surface);
assert.equal(withMobility.mobility.sets,4);assert.equal(withMobility.mobility.seconds,80);assert.equal(withMobility.mobility.reps,8);assert.equal(withMobility.mobility.classifiedSets,4);assert.deepEqual(withMobility.mobility.byKind,{stretch:2,mobility:1,unknown:1});
assert(withMobility.mobility.stretchGroups.has('Ноги'));assert(withMobility.mobility.motionGroups.has('Корпус'));assert(!withMobility.mobility.stretchGroups.has('Корпус'));assert.equal(withMobility.mobility.unmapped.length,0);
console.log('MOBILITY_SEPARATION_OK');

const {mobilityKind,mobilityMuscleRole}=await import('../www/mysportdairy.ru/muscle-classification.js');
assert.equal(mobilityKind(stretch),'stretch');assert.equal(mobilityKind(mob),'mobility');assert.equal(mobilityMuscleRole(stretch,'rectus_femoris','primary'),'stretch');assert.equal(mobilityMuscleRole(mob,'rectus_abdominis','primary'),'motion');assert.equal(mobilityMuscleRole(personal,'rectus_abdominis','primary'),'mobilityTarget');assert.equal(mobilityKind({...stretch,muscleDetail:[]}),null);assert.equal(mobilityKind({...stretch,name:'Другое упражнение'}),null);
console.log('MOBILITY_OVERRIDE_OK');

const shrug={id:'ext-7c8c33e3902e99890f88',name:'Шраги с гантелями',group:'Плечи'};
const shugResult=calculate([{id:shrug.id,sets:[{kg:15,reps:10}]}],()=>shrug);
assert.equal(shugResult.groups.get('Спина').score,1);assert(!shugResult.groups.has('Плечи'),'legacy category must not create artificial shoulder score');assert.equal(shugResult.groups.get('Руки').score,.25);
const historic={id:'9c615910-c25f-4b15-b67f-bc01baac756d',name:'Разгибание рук в кроссовере с канатной рукоятью',group:'Спина'};
const historicResult=calculate([{id:historic.id,sets:[{}]}],()=>historic);assert.equal(historicResult.groups.get('Руки').score,1);assert(!historicResult.groups.has('Спина'));
console.log('NO_FALSE_CATEGORY_SCORE_OK');

const {zoneArea,anatomicalAreaByMuscle,anatomicalAreas}=await import('../www/mysportdairy.ru/plan-map-engine.js?v=2-anatomy2');
assert.equal(Object.keys(anatomicalAreas).length,10);
assert.equal(r.areas.get('chest').score,2);assert.equal(r.areas.get('arms').score,1);assert.equal(r.areas.get('chest').sets,2);
assert.equal(shugResult.areas.get('back').score,1);assert.equal(shugResult.areas.get('forearms').score,.25);assert(!shugResult.areas.has('shoulders'));assert.equal(unknown.areas.size,0);
assert.deepEqual(mixed.areas,r.areas);assert.deepEqual(withMobility.areas,r.areas);assert(mixed.cardio.areas.has('thighs'));assert(withMobility.mobility.stretchAreas.has('thighs'));assert(withMobility.mobility.motionAreas.has('core'));
for(const [zone,[,,keys]] of Object.entries(zones)){assert(Object.hasOwn(anatomicalAreas,zoneArea[zone]));assert(keys.every(k=>anatomicalAreaByMuscle[k]===zoneArea[zone]),zone);}
console.log('TEN_AREA_LOAD_MAP_OK');

const {projectMuscleLoad,calculatePeriodLoad,loadColor,loadMax,loadColors,activityLines,baseMuscleId}=await import('../www/mysportdairy.ru/plan-map-engine.js?v=3-anatomy2');
const {calculatePlanLoad}=await import('../www/mysportdairy.ru/plan-load.js');
const {trainingLoad}=await import('../www/mysportdairy.ru/avatar/settings.js');
const {generatedLoad,summarize}=await import('../www/mysportdairy.ru/workout-generator-engine.js');
const {classification}=await import('../www/mysportdairy.ru/muscle-classification.js');
const sample=[item,{id:walk.id,sets:[{seconds:600,meters:800}]},{id:stretch.id,sets:[{seconds:30}]}];
const resolve=id=>[walk,stretch].find(x=>x.id===id)??get(id);
const expected=projectMuscleLoad(calculate(sample,resolve));
assert.deepEqual(calculatePlanLoad(sample,resolve),expected);
const history=[{date:'2026-12-20',items:sample},{date:'2026-12-13',items:[item]},{date:'2026-12-21',items:[item]}];
assert.deepEqual(trainingLoad(history,resolve,'2026-12-20',7),expected);
assert.equal(calculatePeriodLoad(history,resolve,'2026-12-20',8).total.sets,4);
assert.equal(trainingLoad(history,resolve,'bad',7).total,0);
assert.deepEqual(expected.scores,projectMuscleLoad(r).scores);
assert.equal(expected.detail.triceps_long.secondary,2);assert.equal(expected.detail.triceps_long.score,1);
assert.equal(expected.cardio.seconds,600);assert.equal(expected.mobility.seconds,30);assert.equal(activityLines(expected).length,2);
assert.equal(baseMuscleId('triceps_long_left'),'triceps_long');assert.equal(loadMax([]),1);assert.deepEqual([0,.25,.5,.75,1].map(n=>loadColor(n,1)),loadColors);
const generated=sample.map(i=>({...i,name:resolve(i.id).name,group:resolve(i.id).group,links:classification(resolve(i.id))}));
assert.deepEqual(generatedLoad(generated).scores,expected.scores);assert.equal(generatedLoad(generated).cardio.intervals,1);assert.equal(generatedLoad(generated).mobility.sets,1);assert.equal(summarize(generated).triceps_long.indirect,1);
console.log('UNIFIED_2D_3D_PERIOD_AND_GENERATOR_LOAD_OK');
