import assert from 'node:assert/strict';
import fs from 'node:fs';
import {audited} from '../www/mysportdairy.ru/smart-catalog.js';
import {fields} from '../www/mysportdairy.ru/smart-editor.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../lift-diary-private/'+p,import.meta.url),'utf8'));
const catalog=new Map([...read('catalog.json'),...read('catalog-expansion.json')].map(e=>[e.id,e]));
const rows=read('shared-templates.json'),newRows=rows.filter(t=>t.id.startsWith('9f5b5a41-e605-4c33-8ec4-20261215'));
assert.equal(rows.length,55);assert.equal(newRows.length,44);
assert.equal(new Set(rows.map(t=>t.id)).size,55);assert.equal(new Set(rows.map(t=>t.name)).size,55);
assert.equal(new Set(rows.map(t=>t.items.map(i=>i.id).sort().join('|'))).size,55);
for(const t of rows){
 assert.match(t.id,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
 assert(t.name.length<=120&&t.items.length>=1&&t.items.length<=50);
 assert.equal(new Set(t.items.map(i=>i.id)).size,t.items.length);
 for(const i of t.items){
  assert(catalog.has(i.id),'Unknown exercise '+i.id);
  if(!newRows.includes(t))continue;
  assert.equal(i.tracking,audited[i.id].type);
  assert(i.sets.length>=1&&i.sets.length<=100);
  for(const s of i.sets){
   assert.deepEqual(Object.keys(s),fields[i.tracking]);
   for(const [k,v] of Object.entries(s)){
    if(k==='kg'||k==='meters')assert.equal(v,null);
    else assert(Number.isInteger(v)&&v>=1&&v<=(k==='seconds'?86400:100000));
   }
  }
 }
}
assert.equal(newRows.filter(t=>t.name.startsWith('Кардио')).length,3);
console.log('WORKOUT_LIBRARY_50_IDS_TRACKING_AND_DURATION_OK');
