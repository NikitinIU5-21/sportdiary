import assert from 'node:assert/strict';import {registryCount} from '../www/mysportdairy.ru/gym-instances.js';
assert.deepEqual(registryCount(3,1),{missing:2,excess:0});assert.deepEqual(registryCount(1,3),{missing:0,excess:2});assert.deepEqual(registryCount(2,2),{missing:0,excess:0});console.log('GYM_REGISTRY_COUNTS_OK');

// Render the real presence component with the production-shaped one-unit fixture.
// A complete model must never initiate an ensure-instances request on mount.
import {mountSimplePresence} from '../www/mysportdairy.ru/gym.js';
const machine={id:'fixture-001',gymId:'fixture'};
const unit={id:'fixture-unit',code:'MSD-FIXTURE-001',confirmed:true,archived:false,revision:1};
const fixture={equipmentId:machine.id,quantity:1,activeCount:1,confirmedCount:1,pendingCount:0,missingCount:0,archived:false,revision:1,instances:[unit]};
const host={isConnected:true,innerHTML:'',textContent:'',onclick:null};
await mountSimplePresence(host,machine,fixture);
assert.equal(host.presenceModel,fixture);
assert.match(host.innerHTML,/Подтверждено 1 из 1/);
assert.match(host.innerHTML,/<details><summary>Экземпляры \(1\)<\/summary>/);
assert.match(host.innerHTML,/MSD-FIXTURE-001/);
assert.match(host.innerHTML,/data-add-one/);
assert.match(host.innerHTML,/data-add-count-input/);
assert.match(host.innerHTML,/data-add-count>/);
assert.match(host.innerHTML,/data-presence="fixture-unit" aria-pressed="true"/);
assert.equal(typeof host.onclick,'function');
console.log('GYM_SINGLE_INSTANCE_AND_ADD_CONTROLS_OK');

import {athleteEquipmentGroups,matchingEquipment} from '../www/mysportdairy.ru/gym.js';
import {gymChoices,availableCatalog} from '../www/mysportdairy.ru/generator-wizard.js';
import {fitGyms,workoutFit} from '../www/mysportdairy.ru/gym-workout-fit.js';
const eq=(id,gymId,displayClass,weight,quantity,exerciseIds,displayExerciseIds=[])=>({id,gymId,displayClass,characteristics:{weight_kg:weight},quantity,exerciseIds,displayExerciseIds,verified:true,archived:false,name:id,groups:[]});
const rows=[eq('d1','g1','dumbbell',10,2,['curl']),eq('d2','g1','dumbbell',10,1,['curl','press']),eq('d3','g1','dumbbell',15,1,['curl']),eq('p1','g1','standard_loadable_plate',20,2,['loaded','plate'],['plate']),eq('p2','g1','standard_loadable_plate',5,4,['loaded']),eq('bench','g1',null,0,1,['loaded']),eq('other','g2','dumbbell',25,1,['curl']),eq('absent','g1','dumbbell',30,0,[])];
const snapshot=structuredClone(rows);const grouped=athleteEquipmentGroups(rows);
assert.deepEqual(grouped.map(x=>x.id),['g1|dumbbell','g1|standard_loadable_plate','bench','g2|dumbbell']);
assert.equal(grouped[0].quantity,4);assert.deepEqual([...grouped[0].weights],[[10,3],[15,1]]);assert.deepEqual(grouped[0].exerciseIds,['curl','press']);assert.deepEqual(grouped[1].exerciseIds,['plate']);assert.equal(grouped[1].quantity,6);
assert.equal(athleteEquipmentGroups(rows,true)[0].members.length,4);
assert.equal(matchingEquipment(rows,{search:'блины'}).length,2);
assert.deepEqual(rows,snapshot);
const catalog=['curl','press','loaded','plate'].map(id=>({id,name:id}));
const data={gyms:[{id:'g1',name:'Club 1'},{id:'g2',name:'Club 2'}],machines:rows};
const [gym,other]=gymChoices(data,catalog);
assert.deepEqual(gym.links.get('curl'),['Гантели (10, 15 кг)']);
assert.deepEqual(gym.links.get('loaded'),['bench']);
assert.deepEqual(gym.links.get('plate'),['Диски (блины) (20 кг)']);
assert.deepEqual(other.links.get('curl'),['Гантели (25 кг)']);
assert.equal(availableCatalog(catalog,'gym',gym).length,4);
const execution=workoutFit({items:[{id:'curl',sets:[{kg:10,reps:12}]},{id:'loaded',sets:[{kg:20,reps:8}]}]},catalog,fitGyms(data,catalog)[0]);
assert.equal(execution.status,'fit');assert.deepEqual(execution.rows[0].machines,['Гантели (10, 15 кг)']);assert.deepEqual(execution.rows[1].machines,['bench']);assert.deepEqual(execution.rows[0].item.sets,[{kg:10,reps:12}]);
console.log('EQUIPMENT_CATEGORY_GROUPING_GENERATOR_EXECUTION_OK');

import {readFileSync} from 'node:fs';
const sourceFile=name=>readFileSync(new URL('../www/mysportdairy.ru/'+name,import.meta.url),'utf8');
const shell=sourceFile('sw.js');
for(const [parent,child] of [['app.js','gym-workout-fit-ui.js?v=6-category258'],['gym-workout-fit-ui.js','gym-workout-fit.js?v=3-category258'],['gym-workout-fit.js','generator-wizard.js?v=2-category258']]){
 assert.ok(sourceFile(parent).includes(child),parent+' must import current '+child);
 assert.ok(shell.includes('/'+child),'Service Worker must precache '+child);
}
const appUrl=sourceFile('index.html').match(/src="\.\/(app\.js\?[^"]+)"/)?.[1];
assert.ok(appUrl?.endsWith('-category258-equipment257'));
assert.ok(shell.includes('/'+appUrl));
assert.ok(shell.split(';')[0].includes('-category258-fit1'));
const manyPlates=Array.from({length:105},(_,i)=>eq('Диск №'+i,'g1','standard_loadable_plate',5,1,['loaded']));
const fit105=workoutFit({items:[{id:'loaded',sets:[{kg:20,reps:8}]}]},catalog,fitGyms({...data,machines:[...rows,...manyPlates]},catalog)[0]);
assert.deepEqual(fit105.rows[0].machines,['bench']);
console.log('WORKOUT_FIT_CATEGORY_CACHE_CHAIN_OK');
