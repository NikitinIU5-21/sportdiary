import test from 'node:test';
import assert from 'node:assert/strict';
import {setTableHead,setMetricInput} from '../www/mysportdairy.ru/workout-set-ui.js';
test('same metric contract for real and tutorial editor',()=>{
 assert.match(setTableHead(['kg','reps']),/Вес, кг.*Повторы/);
 const input=setMetricInput('kg','0-1',42.5,'Жим',2,{required:true});
 assert.match(input,/name="kg-0-1"/);assert.match(input,/step="any" min="0"/);assert.match(input,/value="42.5" required/);
 assert.match(setMetricInput('reps','tutorial-2',10,'Жим',2,{required:true,max:1000}),/step="1" min="1".*required max="1000"/);
});
test('escape names, values and keys; reject unknown metrics',()=>{
 const input=setMetricInput('kg','"><script>', '" onfocus="evil', '<img>',1);
 assert.ok(!input.includes('<script>')&&!input.includes('<img>')&&!input.includes('" onfocus="'));
 assert.throws(()=>setMetricInput('password','x','secret','x',1));
});
