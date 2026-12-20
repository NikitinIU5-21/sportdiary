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
