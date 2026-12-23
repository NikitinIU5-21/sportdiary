import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fitGyms,workoutFit,adaptedWorkout} from '../www/mysportdairy.ru/gym-workout-fit.js';
import {formatDuration,parseDuration} from '../www/mysportdairy.ru/workout-set-ui.js';
import {typeOf} from '../www/mysportdairy.ru/smart-editor.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../lift-diary-private/'+p,import.meta.url),'utf8'));
const catalog=[...read('catalog.json'),...read('catalog-expansion.json')];
const rows=read('shared-templates.json');
assert.equal(rows.length,55);
const stretch=rows.filter(t=>t.items.every(i=>i.id.startsWith('stretch-')));
assert.equal(stretch.length,5);
const [gym]=fitGyms({gyms:[{id:'empty',name:'Зал без описанного оборудования'}],machines:[]},catalog);
for(const record of stretch){
 const original=JSON.stringify(record),result=workoutFit(record,catalog,gym);
 assert.equal(result.status,'fit',record.name);
 assert.equal(result.counts.fit,record.items.length);
 const adapted=adaptedWorkout(record,result);
 assert.equal(JSON.stringify(record),original);
 for(const item of adapted.items){
  assert.equal(typeOf(catalog.find(e=>e.id===item.id)),item.tracking);
  if(item.tracking==='time')for(const s of item.sets)assert.equal(parseDuration(formatDuration(s.seconds)),s.seconds);
 }
}
for(const record of rows)assert.equal(workoutFit(record,catalog,gym).total,record.items.length);
assert.equal(workoutFit(rows.find(r=>r.name.startsWith('Кардио')),catalog,gym).status,'unknown');
console.log('INTEGRATED_LIBRARY_GYM_FIT_AND_DURATION_OK');


 // Exercise the actual delegated category handler with a controlled render/scroll fixture.
const ui=fs.readFileSync(new URL('../www/mysportdairy.ru/workout-library-ui.js',import.meta.url),'utf8');
const handler=ui.match(/if\(d\.wlCategory\)\{[\s\S]*?\n  \}/)?.[0];
assert.ok(handler,'common category handler');
for(const reduced of [false,true]){
 const f={category:''},calls=[],frames=[];
 const host={querySelector(selector){assert.equal(selector,'[data-wl-results]');return {scrollIntoView(options){calls.push(options);}};}};
 const run=new Function('d','f','shell','requestAnimationFrame','live','host','window',handler);
 for(const category of ['full-body','muscles','beginner','home','future-category','future-category']){
  const expected=f.category===category?'':category;
  run({wlCategory:category},f,()=>calls.push('render'),cb=>frames.push(cb),()=>true,host,{matchMedia:()=>({matches:reduced})});
  assert.equal(f.category,expected);
  assert.equal(calls.pop(),'render');
  frames.shift()();
  assert.deepEqual(calls.pop(),{behavior:reduced?'instant':'smooth',block:'start'});
 }
}
console.log('WORKOUT_CATEGORY_SCROLL_OK');
