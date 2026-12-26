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
