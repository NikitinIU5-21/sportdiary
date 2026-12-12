import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../www/mysportdairy.ru/onboarding-report.js',import.meta.url),'utf8');
const {ratio,percent}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('missing denominator is not zero retention',()=>{assert.equal(ratio(0,0),null);assert.equal(percent(null),'—')});
test('true zero and full conversion are distinguished',()=>{assert.equal(ratio(0,10),0);assert.equal(ratio(10,10),1);assert.notEqual(percent(0),'—');assert.notEqual(percent(1),'—')});
test('inconsistent counts do not display invalid rates',()=>{assert.equal(ratio(12,10),null);assert.equal(percent(1.2),'—');assert.equal(percent(NaN),'—')});
