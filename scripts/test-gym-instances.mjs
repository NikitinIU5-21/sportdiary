import assert from 'node:assert/strict';import {registryCount,registryQrMarkup} from '../www/mysportdairy.ru/gym-instances.js';
assert.deepEqual(registryCount(3,1),{missing:2,excess:0});assert.deepEqual(registryCount(1,3),{missing:0,excess:2});assert.deepEqual(registryCount(2,2),{missing:0,excess:0});const qrMarkup=registryQrMarkup({id:'a'.repeat(32),code:'MSD-000001'},'b'.repeat(32),'Жим ногами');
assert(qrMarkup.includes('<svg')&&qrMarkup.includes('MSD-000001'));
assert(qrMarkup.includes('Скачать PNG')&&qrMarkup.includes('Печать наклейки'));
assert(!qrMarkup.includes('b'.repeat(32)),'QR token must not be printed as visible text');
console.log('GYM_REGISTRY_COUNTS_AND_QR_PREVIEW_OK');
