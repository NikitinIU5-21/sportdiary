import assert from 'node:assert/strict';
import {createLayoutAutosave} from '../www/mysportdairy.ru/layout-autosave.js';
const queue=new Map(),updates=[],statuses=[],requests=[];
let current='a',online=true,release,server=['overview'],fail=null;
const client=createLayoutAutosave({read:id=>queue.get(id),write:(id,v)=>queue.set(id,v),clear:id=>queue.delete(id),clean:v=>Array.isArray(v)?[...v]:null,valid:id=>id===current,online:()=>online,
 send:async(id,p)=>{requests.push({id,...p});await new Promise(r=>release=r);if(fail)throw fail;assert.deepEqual(p.base,server);server=p.items;return server;},
 onUpdate:(...x)=>updates.push(x),onStatus:(...x)=>statuses.push(x),schedule:()=>0,cancel:()=>{}});
client.stage('a',['overview'],['gym']);assert.deepEqual(queue.get('a').items,['gym']);assert.equal(requests.length,0);
const first=client.flush('a');client.stage('a',['overview'],['body']);client.stage('a',['overview'],['history']);assert.equal(requests.length,1);release();await Promise.resolve();await Promise.resolve();
assert.deepEqual(requests[1].base,['gym']);assert.deepEqual(requests[1].items,['history']);release();await first;assert.equal(queue.has('a'),false);assert.deepEqual(server,['history']);
online=false;client.stage('a',server,['plan']);await client.flush('a');assert.deepEqual(queue.get('a').items,['plan']);assert.equal(requests.length,2);
online=true;const retry=client.flush('a');release();await retry;assert.deepEqual(server,['plan']);
client.stage('a',server,['gym']);const bad=client.flush('a');fail=new Error('network');release();await bad;assert.deepEqual(queue.get('a').items,['gym']);
fail=Object.assign(new Error('conflict'),{status:409,result:['body']});const conflict=client.flush('a');release();await conflict;assert.equal(queue.has('a'),false);assert.equal(updates.at(-1)[3],true);
current='b';assert.throws(()=>client.stage('a',['body'],['gym']));assert.equal(queue.has('b'),false);
console.log('LAYOUT_AUTOSAVE_QUEUE_OK');
