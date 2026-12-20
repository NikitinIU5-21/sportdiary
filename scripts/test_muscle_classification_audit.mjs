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
console.log('MUSCLE_CLASSIFICATION_AUDIT_172_OK');
