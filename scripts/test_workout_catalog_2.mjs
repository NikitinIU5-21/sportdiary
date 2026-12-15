import assert from 'node:assert/strict';
import fs from 'node:fs';
import {categoryOf,describe,filterLibrary,readLibrary,saveLibrary,estimateMinutes} from '../www/mysportdairy.ru/workout-library.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../lift-diary-private/'+p,import.meta.url),'utf8'));
const catalog=new Map([...read('catalog.json'),...read('catalog-expansion.json')].map(e=>[e.id,e]));
const rows=read('shared-templates.json').map(record=>describe({record,origin:'shared'},catalog));
const counts={};for(const e of rows)counts[e.category]=(counts[e.category]??0)+1;
assert.deepEqual(counts,{muscle:18,full:6,beginner:5,home:5,upper:4,express:4,cardio:3,core:3,functional:2,stretch:5});
assert.equal(rows.filter(e=>e.category==='stretch'&&e.noGear).length,5);
const prefs={favorites:[rows[0].key],recent:[rows[1].key],view:'showcase'};
assert.equal(filterLibrary(rows,{favorite:true},prefs).length,1);
assert.equal(filterLibrary(rows,{recent:true},prefs)[0].key,rows[1].key);
assert.equal(filterLibrary(rows,{category:'stretch'},prefs).length,5);
assert(filterLibrary(rows,{search:'квадрицепс'},prefs).length>0);
assert(filterLibrary(rows,{home:true},prefs).every(e=>e.noGear));
assert.equal(categoryOf({origin:'personal',record:rows[0].record}),'other');
assert.equal(estimateMinutes({items:[{id:'missing',sets:[{kg:2,reps:2}]}]},catalog),null);
const cardio=rows.find(e=>e.record.name.startsWith('Кардио — ходьба'));
assert.equal(cardio.minutes,25);
assert.equal(filterLibrary([{...rows[0],fit:{status:'unknown'}},{...rows[1],fit:{status:'fit'}}],{fit:'ready'},prefs).length,1);
const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
assert(saveLibrary('one',prefs,storage));assert.deepEqual(readLibrary('one',storage),prefs);assert.equal(readLibrary('two',storage).favorites.length,0);
console.log('WORKOUT_CATALOG_2_CATEGORIES_FILTERS_AND_LOCAL_SCOPE_OK');

const uiSource=fs.readFileSync(new URL('../www/mysportdairy.ru/workout-library-ui.js',import.meta.url),'utf8');
assert(!/style=/.test(uiSource),'Inline styles are blocked by production CSP');

const coverCss=fs.readFileSync(new URL('../www/mysportdairy.ru/workout-library.css',import.meta.url),'utf8');
for(const category of Object.keys(counts)){assert(coverCss.includes('data-wl-category="'+category+'"'),'Missing category art '+category);}
assert(uiSource.includes('wl-cover-athlete')&&uiSource.includes('aria-hidden="true"'));
for(const file of ["flex","jump","pushup","squat","stretch","thumb","warmup"]){const data=fs.readFileSync(new URL('../www/mysportdairy.ru/catalog-covers/'+file+'.webp',import.meta.url));assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');}
