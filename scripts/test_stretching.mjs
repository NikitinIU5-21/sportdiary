import assert from 'node:assert/strict';
import fs from 'node:fs';
import {audited} from '../www/mysportdairy.ru/smart-catalog.js';
import {classification} from '../www/mysportdairy.ru/muscle-classification.js';
import {equipment} from '../www/mysportdairy.ru/catalog-enhance.js';
import {typeOf} from '../www/mysportdairy.ru/smart-editor.js';
import {createGenerator} from '../www/mysportdairy.ru/workout-generator-engine.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../lift-diary-private/'+p,import.meta.url),'utf8'));
const rows=read('catalog-expansion.json').filter(e=>e.id.startsWith('stretch-'));
const routines=read('shared-templates.json').filter(t=>t.id.startsWith('9f5b5a41-e605-4c33-8ec4-20261216'));
assert.equal(rows.length,20);assert.equal(routines.length,5);
const byId=new Map(rows.map(e=>[e.id,e]));
assert.equal(new Set(routines.flatMap(t=>t.items.map(i=>i.id))).size,20);
for(const e of rows){assert.equal(e.group,'Растяжка и мобильность');assert(['time','reps'].includes(typeOf(e)));assert.equal(equipment(e),'Собственный вес');assert.equal(audited[e.id].equipment,'bodyweight');assert(classification(e).length>0);}
for(const t of routines)for(const i of t.items){assert(byId.has(i.id));assert.equal(i.tracking,typeOf(byId.get(i.id)));for(const set of i.sets){assert.equal(Object.keys(set).length,1);const value=set[i.tracking==='time'?'seconds':'reps'];assert(Number.isInteger(value)&&value>0&&value<=60);}}
const strength=read('catalog.json').find(e=>e.id==='bench');
const settings={goal:'muscle',level:'beginner',type:'strength',intensity:'medium',minutes:30,rest:60,warmup:5,count:4,equipment:[],history:false,strict:false,autoWarmup:true};
const generated=createGenerator([strength,...rows],[],'2026-12-15',settings,[{group:'Грудь',priority:2}],[]).generate();
assert(generated.items.length>0);assert(generated.items.every(i=>i.id===strength.id));
console.log('STRETCH_MOBILITY_20_AND_5_ROUTINES_OK');

for(const exercise of rows){const links=exercise.description.split(/\r?\n/).filter(line=>/^https?:\/\//.test(line));assert.equal(links.length,1,exercise.id);assert.match(links[0],/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/);assert(exercise.description.length<=600);}
console.log('STRETCH_VIDEO_LINK_FORMAT_20_OK');
