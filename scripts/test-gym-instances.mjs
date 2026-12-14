import assert from 'node:assert/strict';import {registryCount} from '../www/mysportdairy.ru/gym-instances.js';
assert.deepEqual(registryCount(3,1),{missing:2,excess:0});assert.deepEqual(registryCount(1,3),{missing:0,excess:2});assert.deepEqual(registryCount(2,2),{missing:0,excess:0});console.log('GYM_REGISTRY_COUNTS_OK');
