import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRecoveryState} from '../www/mysportdairy.ru/recovery-state.mjs';
import {markup,monthDays,dayKey,selectRecoveryArea,mapMarkup} from '../www/mysportdairy.ru/recovery-ui.mjs';
const read=name=>fs.readFileSync(new URL('../www/mysportdairy.ru/'+name,import.meta.url),'utf8');
test('original map has all ten selectable areas, neutral load and both models',()=>{
 const s=createRecoveryState();const front=mapMarkup(s.areas,0,'m','front'),back=mapMarkup(s.areas,0,'m','back');
 const ids=new Set([...`${front}${back}`.matchAll(/data-zone="(\d+)"/g)].map(m=>Number(m[1])));assert.equal(ids.size,10);assert.match(front,/aria-pressed="true"/);assert.match(back,/нет данных/);assert.notEqual(front,mapMarkup(s.areas,0,'f','front'));assert.equal(selectRecoveryArea(s,9).selectedArea,9);assert.equal(s.selectedArea,null);assert.throws(()=>selectRecoveryArea(s,10),RangeError);
});
test('calendar handles leap years and local dates',()=>{assert.equal(monthDays(new Date(2028,1,1,12)).days.length,29);assert.equal(monthDays(new Date(2027,1,1,12)).offset,0);assert.equal(dayKey(new Date(2026,11,21,12)),'2026-12-21');});
test('no seeded values or enabled journal controls',()=>{assert.doesNotMatch(markup,/82%|7:42|7 ч 42|синтетическая запись|Демо-индекс/);for(const id of ['logBtn','sleepBtn','editLog'])assert.match(markup,new RegExp(`id="${id}"[^>]* disabled`));assert.match(markup,/Недостаточно данных/);assert.doesNotMatch(read('recovery-ui.mjs'),/localStorage|sessionStorage|fetch\(/);});
test('shell and offline assets use matching recovery versions',()=>{const app=read('app.js'),sw=read('sw.js'),idx=read('index.html');for(const asset of ['recovery-ui.mjs?v=1','recovery-load.mjs?v=1','recovery-map.mjs?v=1','recovery-state.mjs?v=1','recovery.css?v=1','navigation-ui.js?v=6-recovery'])assert.ok(sw.includes('/'+asset),asset);assert.ok(sw.includes(idx.match(/src="\.\/(app\.js\?[^"]+)"/)[1]));assert.match(app,/id==="recovery"&&\(!account\|\|account\.temporary\|\|account\.admin\|\|clubAdmin/);assert.match(app,/readOnly:!!getAthlete\(\)/);});
