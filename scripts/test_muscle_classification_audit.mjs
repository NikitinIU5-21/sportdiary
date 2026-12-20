import assert from 'node:assert/strict';
import {commonMap,muscles} from '../www/mysportdairy.ru/muscle-classification-data.js';
import {audited} from '../www/mysportdairy.ru/smart-catalog.js';

const row = 'ext-b83cf564c094bb854bfa';
assert.equal(audited[row].movement,'row');
assert.equal(audited[row].type,'reps');
for (const key of ['latissimus_dorsi','trapezius_middle','rhomboid_major','rhomboid_minor'])
  assert.equal(commonMap[row].muscles[key],'primary',key);
assert.equal(commonMap[row].muscles.biceps_brachii_long,'secondary');
assert.equal(commonMap[row].muscles.rectus_abdominis,'stabilizer');
for (const key of ['external_oblique','internal_oblique','transversus_abdominis']) {
  assert.equal(commonMap['default-pallof-press'].muscles[key],'primary',key);
  assert.equal(commonMap['ext-90ba7b81310203173d66'].muscles[key],'primary',key);
}
assert.equal(commonMap['ext-90ba7b81310203173d66'].muscles.rectus_abdominis,'primary');
assert.equal(commonMap['ext-ab7a7e38ec8f8afae641'].muscles.flexor_digitorum_profundus,'primary');
for (const entry of Object.values(commonMap)) {
  for (const [key,role] of Object.entries(entry.muscles)) {
    assert(Object.hasOwn(muscles,key),key);
    assert(['primary','secondary','stabilizer'].includes(role),role);
  }
}
// Batch 2: static and dynamic stability work must not be reduced to incidental stabilizers.
const batch2 = {
  "default-kneeling-rollout": [
    "rectus_abdominis",
    "external_oblique",
    "internal_oblique",
    "transversus_abdominis"
  ],
  "ext-46dfc44b7eb5f0b43b87": [
    "rectus_abdominis",
    "external_oblique",
    "internal_oblique",
    "transversus_abdominis"
  ],
  "ext-03a848f33fe191756b57": [
    "rectus_abdominis",
    "external_oblique",
    "internal_oblique",
    "transversus_abdominis"
  ],
  "ext-fe3d2b6e1543aaa9e995": [
    "external_oblique",
    "internal_oblique",
    "transversus_abdominis",
    "multifidus_lumborum",
    "gluteus_maximus"
  ],
  "ext-756357caed3a3ef454fd": [
    "flexor_digitorum_profundus",
    "trapezius_upper"
  ],
  "ext-3ca967daa3b7cb2ddc33": [
    "rectus_abdominis",
    "external_oblique",
    "internal_oblique",
    "transversus_abdominis"
  ],
  "ext-715e3803840a8c9a818a": [
    "rectus_abdominis",
    "external_oblique",
    "internal_oblique",
    "transversus_abdominis"
  ],
  "ext-798024213352d8752267": [
    "rectus_abdominis",
    "external_oblique",
    "internal_oblique",
    "transversus_abdominis"
  ],
  "ext-ada8e137a6da9cead3a1": [
    "pronator_quadratus",
    "supinator"
  ],
  "ext-2f683ab348dce69f60b1": [
    "rectus_abdominis",
    "external_oblique",
    "internal_oblique",
    "transversus_abdominis"
  ]
};
for (const [id,keys] of Object.entries(batch2)) {
  for (const key of keys) assert.equal(commonMap[id].muscles[key],'primary',id+': '+key);
}
assert.equal(commonMap['ext-fe3d2b6e1543aaa9e995'].muscles.gluteus_maximus,'primary');
assert.equal(commonMap['ext-798024213352d8752267'].muscles.triceps_long,'secondary');
assert.equal(commonMap['ext-ada8e137a6da9cead3a1'].muscles.biceps_brachii_long,'secondary');
console.log('MUSCLE_CLASSIFICATION_AUDIT_172_OK');

// Batch 3: cardio catalog coverage and exact name/category matching.
const cardioEntries=[
  {
    "id": "ext-06148991f0c4d263c4a3",
    "name": "Ходьба на беговой дорожке",
    "group": "Кардио"
  },
  {
    "id": "ext-c23681e0fca6653c438f",
    "name": "Ходьба в гору на дорожке",
    "group": "Кардио"
  },
  {
    "id": "ext-f0bb18efc5a66e7eef22",
    "name": "Бег на дорожке",
    "group": "Кардио"
  },
  {
    "id": "ext-21f104ceb9a5283f8b66",
    "name": "Велотренажёр",
    "group": "Кардио"
  },
  {
    "id": "ext-4754e78c0c21101e4e87",
    "name": "Эллиптический тренажёр",
    "group": "Кардио"
  },
  {
    "id": "ext-98cb76e1bb28df1a82b3",
    "name": "Гребной тренажёр",
    "group": "Кардио"
  },
  {
    "id": "ext-7094ce11fdc74ce2a25d",
    "name": "Степпер",
    "group": "Кардио"
  },
  {
    "id": "ext-c5238c958b6e8dff2878",
    "name": "Прыжки со скакалкой",
    "group": "Кардио"
  },
  {
    "id": "ext-55429f297de9dc8f20e0",
    "name": "Ходьба по лестнице",
    "group": "Кардио"
  },
  {
    "id": "ext-e29e6905e21b1d39b2d4",
    "name": "Гребля на лыжном тренажёре",
    "group": "Кардио"
  },
  {
    "id": "ext-1fe73ef1183221a12a0d",
    "name": "Велотренажёр с воздушным сопротивлением",
    "group": "Кардио"
  },
  {
    "id": "ext-a1847397377b84544b52",
    "name": "Ходьба на месте",
    "group": "Кардио"
  },
  {
    "id": "ext-c4373d80a6ee9f8f6893",
    "name": "Шаги на степ-платформу",
    "group": "Кардио"
  },
  {
    "id": "ext-96adfec299a0f8cc1f5c",
    "name": "Бег на месте",
    "group": "Кардио"
  },
  {
    "id": "ext-2cbb79c65c74a323dafc",
    "name": "Прыжки на месте",
    "group": "Кардио"
  },
  {
    "id": "ext-f486167464aa6339bb95",
    "name": "Боксирование с тенью",
    "group": "Кардио"
  },
  {
    "id": "ext-f41303ec70ab996e27c5",
    "name": "Прыжки через линию",
    "group": "Кардио"
  },
  {
    "id": "ext-7e8db0142dcbb956c5ac",
    "name": "Удары канатами попеременно",
    "group": "Кардио"
  },
  {
    "id": "ext-f4e0d21f3273713c2255",
    "name": "Удары канатами одновременно",
    "group": "Кардио"
  }
];
for(const exercise of cardioEntries){const entry=commonMap[exercise.id];assert.equal(entry.name,exercise.name);assert.equal(entry.group,exercise.group);assert(Object.values(entry.muscles).includes('primary'),exercise.id);}
assert.equal(new Set(cardioEntries.map(e=>e.id)).size,19);
console.log('CARDIO_CLASSIFICATION_19_OK');

// Batch 4: distinct activity roles, compatible with the legacy muscle map.
const mobilityEntries=Object.entries(commonMap).filter(([id,e])=>e.group==='Растяжка и мобильность');
assert.equal(mobilityEntries.length,20);
assert.equal(mobilityEntries.filter(([id,e])=>e.mobilityKind==='stretch').length,15);
assert.equal(mobilityEntries.filter(([id,e])=>e.mobilityKind==='mobility').length,5);
for(const [id,e] of mobilityEntries){assert.deepEqual(Object.keys(e.mobilityRoles),Object.keys(e.muscles));for(const [key,role] of Object.entries(e.mobilityRoles)){assert(['stretch','motion','stabilizer'].includes(role),id);assert.equal(e.muscles[key],role==='stabilizer'?'stabilizer':'primary');}}
assert.equal(commonMap['stretch-quad-standing'].mobilityRoles.vastus_intermedius,'stretch');
assert.equal(commonMap['stretch-shoulder-circles'].mobilityRoles.serratus_anterior,'motion');
assert(!Object.hasOwn(commonMap['stretch-shoulder-circles'].muscles,'deltoid_anterior'));
console.log('MOBILITY_CLASSIFICATION_20_OK');

// Batch 5: exact anatomy must not be forced into legacy exercise categories.
const {anatomicalAreas,anatomicalAreaByMuscle}=await import('../www/mysportdairy.ru/muscle-classification-data.js');
assert.equal(Object.keys(anatomicalAreas).length,10);assert.deepEqual(Object.keys(anatomicalAreaByMuscle).sort(),Object.keys(muscles).sort());assert.equal(new Set(Object.values(anatomicalAreaByMuscle)).size,10);
assert.equal(anatomicalAreaByMuscle.brachioradialis_muscle,'forearms');assert.equal(anatomicalAreaByMuscle.psoas_major,'hips');assert.equal(anatomicalAreaByMuscle.sternocleidomastoid,'neck');assert.equal(anatomicalAreaByMuscle.gastrocnemius_medial,'lowerLegs');
assert.equal(commonMap['default-deadlift'].muscles.vastus_lateralis,'primary');assert.equal(commonMap['default-deadlift'].muscles.longissimus_thoracis,'stabilizer');assert.equal(commonMap['default-weighted-back-extension'].muscles.longissimus_thoracis,'stabilizer');assert.equal(commonMap['default-supported-knee-raise'].muscles.rectus_abdominis,'primary');assert.equal(commonMap['ext-1c846a539a70d5b6bed6'].muscles.pectoralis_major_sternocostal,'primary');
for(const id of ['ext-40356dc760b80cae37b9','ext-7c8c33e3902e99890f88','ext-558d3207307258ddc04c','ext-3623e4419a6d0a60bdb5']){assert.equal(commonMap[id].group,'Плечи');assert.equal(commonMap[id].muscles.trapezius_upper,'primary');}
const {exerciseAnatomicalAreas}=await import('../www/mysportdairy.ru/muscle-classification.js');
const exercise={id:'default-deadlift',name:commonMap['default-deadlift'].name,group:commonMap['default-deadlift'].group};assert.deepEqual(new Set(exerciseAnatomicalAreas(exercise,'primary')),new Set(['hips','thighs']));assert.deepEqual(exerciseAnatomicalAreas({...exercise,personal:true}),[]);
console.log('ANATOMICAL_REGIONS_10_OK');

const {readFileSync}=await import('node:fs');
const staticCatalog=['catalog.json','catalog-expansion.json'].flatMap(n=>JSON.parse(readFileSync(new URL('../lift-diary-private/'+n,import.meta.url),'utf8')));
assert.equal(staticCatalog.length,270);assert.equal(new Set(staticCatalog.map(e=>e.id)).size,270);
for(const exercise of staticCatalog){const entry=commonMap[exercise.id];assert(entry,exercise.id);assert.equal(entry.group,exercise.group,exercise.id);assert.equal(entry.name,exercise.name,exercise.id);assert(exerciseAnatomicalAreas(exercise,'primary').length>0,exercise.id);}
console.log('STATIC_CATALOG_270_REGRESSION_OK');

const {matchesAnatomyFilter,areaLabels,areaOptions,classificationFilter}=await import('../www/mysportdairy.ru/muscle-classification.js');
const {filterPicker}=await import('../www/mysportdairy.ru/workout-picker-ui.js');
const dead=staticCatalog.find(e=>e.id==='default-deadlift');
const sh=staticCatalog.find(e=>e.id==='ext-7c8c33e3902e99890f88');
const cardio=staticCatalog.find(e=>e.group==='Кардио');
const stretching=staticCatalog.find(e=>e.id==='stretch-quad-standing');
assert.equal(areaOptions.length,10);assert(matchesAnatomyFilter(dead,{area:'hips',role:'primary'}));assert(!matchesAnatomyFilter(dead,{area:'back',role:'primary'}));assert(matchesAnatomyFilter(dead,{area:'back',role:'stabilizer'}));
assert(matchesAnatomyFilter(sh,{area:'back',role:'primary'}));assert(!matchesAnatomyFilter(sh,{area:'shoulders'}));assert(!matchesAnatomyFilter(dead,{area:'hips',muscle:'longissimus_thoracis'}));
assert(matchesAnatomyFilter(cardio,{activity:'cardio'}));assert(!matchesAnatomyFilter(cardio,{activity:'strength'}));assert(matchesAnatomyFilter(stretching,{activity:'mobility',area:'thighs'}));
assert(areaLabels(dead).includes('Ягодицы и таз'));assert(!areaLabels(dead).includes('Спина'));assert(!matchesAnatomyFilter({...dead,personal:true},{area:'hips'}));
assert.deepEqual(filterPicker([dead,sh,cardio,stretching],{area:'back',role:'primary',activity:'strength'}).map(e=>e.id),[sh.id]);
const html=classificationFilter({group:'Ноги',area:'forearms',subgroup:'',muscle:''});assert(html.includes('Сгибатели кисти и пальцев'));assert(!html.includes('Квадрицепс'));
console.log('ANATOMY_FILTER_PICKER_OK');

const {match,candidates}=await import('../www/mysportdairy.ru/smart-editor.js');
const {machineAnatomicalAreas,matchingEquipment}=await import('../www/mysportdairy.ru/gym-anatomy.js');
const machine={id:'a',gymId:'1',name:'Тренажёр',groups:['Спина'],verified:true,exerciseIds:[dead.id,sh.id,'missing'],archived:false};
assert.deepEqual(new Set(machineAnatomicalAreas(machine,staticCatalog)),new Set(['hips','thighs','back']));
assert.deepEqual(machineAnatomicalAreas({...machine,verified:false},staticCatalog),[]);
assert.deepEqual(machineAnatomicalAreas({...machine,archived:true},staticCatalog),[]);
assert.deepEqual(machineAnatomicalAreas(machine,staticCatalog.map(e=>({...e,personal:true}))),[]);
assert.equal(matchingEquipment([machine],{area:'hips',catalog:staticCatalog}).length,1);
assert.equal(matchingEquipment([machine],{area:'shoulders',catalog:staticCatalog}).length,0);
assert.equal(matchingEquipment([machine],{area:'hips',catalog:staticCatalog,exerciseId:'missing-other'}).length,0);
assert.equal(match(dead,stretching).level,'none');
assert.equal(match(dead,cardio).level,'none');
assert.equal(candidates(dead,[stretching,cardio],{level:'recommended'}).length,0);
assert.deepEqual(candidates(dead,[sh,stretching],{level:'all',area:'back',role:'primary',activity:'strength'}).map(x=>x.exercise.id),[sh.id]);
console.log('SMART_GYM_ANATOMY_OK');
const bench=staticCatalog.find(e=>e.id==='bench'),dumbbellBench=staticCatalog.find(e=>e.id==='default-dumbbell-bench');
assert.equal(match(bench,dumbbellBench).level,'high');
assert.equal(match(bench,{...dumbbellBench,tracking:'time'}).level,'medium');
