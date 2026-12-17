import test from 'node:test';
import assert from 'node:assert/strict';
import {filterPicker,pickerRow,pickerSearch,tutorialPickerAction} from '../www/mysportdairy.ru/workout-picker-ui.js';
import {formatTime,restMarkup} from '../www/mysportdairy.ru/rest-ui.js';
test('same picker search aliases, group and scope; source unchanged',()=>{
 const rows=[{id:'bench',name:'Жим штанги лёжа',group:'Грудь'},{id:'squat',name:'Приседания',group:'Ноги'},{id:'custom',name:'Жим гантелей',group:'Грудь',personal:true}];
 assert.deepEqual(filterPicker(rows,{search:'bench press'}).map(x=>x.id),['bench']);
 assert.deepEqual(filterPicker(rows,{group:'Грудь',scope:'personal'}).map(x=>x.id),['custom']);
 assert.equal(rows.length,3);
});
test('picker markup escapes catalog fields; tutorial has no production action',()=>{
 const row={id:'"><script>',name:'<img>',group:'<b>'};
 const output=pickerRow(row,{action:tutorialPickerAction(row)});
 assert.ok(!output.includes('<script>')&&!output.includes('<img>')&&!output.includes('data-action='));
 assert.match(pickerSearch('tutorial-picker-search'),/type="search"/);
});
test('timer pure markup and rounding for actual and tutorial views',()=>{
 const html=restMarkup({mode:'timer'},true);
 assert.match(html,/data-rest-clock/);assert.match(html,/data-rest="start"/);
 assert.match(html,/data-seconds="-30"/);assert.match(restMarkup({mode:'stopwatch'},false),/Секундомер/);
 assert.equal(formatTime(90000,'timer'),'01:30');assert.equal(formatTime(89999,'timer'),'01:30');assert.equal(formatTime(89999,'stopwatch'),'01:29');
});

test('compact timer controls retain ordered symmetric adjustments, start/reset and both modes',()=>{
 const html=restMarkup({mode:'timer'},true);
 assert.match(html,/rest-adjust-column[\s\S]*data-seconds="-30"[\s\S]*data-seconds="-15"[\s\S]*data-seconds="-5"[\s\S]*rest-main-actions[\s\S]*data-rest="start"[\s\S]*data-rest="reset"[\s\S]*rest-adjust-column[\s\S]*data-seconds="30"[\s\S]*data-seconds="15"[\s\S]*data-seconds="5"/);
 const sw=restMarkup({mode:'stopwatch'},true);assert.match(sw,/rest-stopwatch/);assert.doesNotMatch(sw,/data-rest="adjust"/);assert.match(sw,/data-rest="timer"/);assert.match(sw,/data-rest="stopwatch"/);
});
