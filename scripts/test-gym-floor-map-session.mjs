import assert from 'node:assert/strict';
import {FloorMapEditorSession} from '../www/mysportdairy.ru/gym-floor-map-editor-session.mjs';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const html=readFileSync(new URL('../www/mysportdairy.ru/boomerang-floor-plan-v8-5-club-equipment-photos.html',import.meta.url),'utf8');
assert.match(html, /<script src="\.\/gym-floor-map-editor\.js"><\/script>/);
new Script(readFileSync(new URL('../www/mysportdairy.ru/gym-floor-map-editor.js',import.meta.url),'utf8'));
let revision=1,publication=null,layout=null,placements=[],conflict=false;
const calls=[];
const fetcher=async(url,opts)=>{
 const body=opts.body?JSON.parse(opts.body):null;calls.push({url,body});
 if(body){
  if(conflict||body.expectedRevision!==revision)return {ok:false,status:409,json:async()=>({error:'Conflict'})};
  if(body.action==='saveRoom'){layout=body.layout;placements=body.placements;revision++;}
  if(body.action==='publish')publication=revision;
  return {ok:true,json:async()=>({revision,publishedRevision:publication})};
 }
 return {ok:true,json:async()=>({draftRevision:revision,publishedRevision:publication,map:{floors:[{id:'f'}],rooms:[{id:'r',floor_id:'f'},{id:'r2',floor_id:'f'}],plans:layout?[{room_id:'r',layout}]:[],placements:placements.map(p=>({...p,room_id:'r'}))}})};
};
const session=new FloorMapEditorSession('club',fetcher);
await session.load();
assert.equal(session.selectRoom('r').items.length,0);
const room={polygon:[{x:0,y:0},{x:4,y:0},{x:4,y:5},{x:0,y:5}]};
const item={kind:'machine',instanceId:'a'.repeat(32),x:2,y:2,w:1,d:1,rot:0};
session.markDirty();
assert.throws(()=>session.selectRoom('r2'));
await assert.rejects(session.publish());
await session.save(room,[item]);
assert.equal(revision,2);assert.equal(publication,null);
assert.equal(session.selectRoom('r').items[0].instanceId,item.instanceId);
await session.publish();assert.equal(publication,2);
session.markDirty();conflict=true;
await assert.rejects(session.save(room,[item]),/Conflict/);
assert.equal(session.dirty,true);assert.equal(session.client.revision,null);
assert.equal(calls.filter(c=>c.body?.action==='saveRoom').length,2);
session.discard();assert.equal(session.roomId,null);
console.log('GYM_FLOOR_MAP_EDITOR_SESSION_OK');
