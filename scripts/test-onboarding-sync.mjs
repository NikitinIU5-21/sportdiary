import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../www/mysportdairy.ru/onboarding-sync.js',import.meta.url),'utf8');
const {createProgressSync}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
function fixture(){
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 let server={tours:{}},cached={tours:{}},online=true,lose=false,valid=true,calls=0;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const make=owner=>createProgressSync({owner,storage,valid:()=>valid,get:()=>cached,refresh:async()=>{if(!online)return false;cached=copy(server);return true;},send:async change=>{
  calls++;if(!online)throw Error('offline');
  server.tours[change.tour]=copy(change);
  if(lose){lose=false;throw Error('response lost');}
  cached=copy(server);return cached;
 }});
 return {m,make,server,online:x=>{online=x},lose:()=>{lose=true},valid:x=>{valid=x},calls:()=>calls};
}
const row=(stepId='plan-create',status='in_progress')=>({status,stepId});
test('offline outbox restores on reload and flushes once',async()=>{
 const x=fixture();x.online(false);let a=x.make('a');
 a.record('plan',row(),'start');a.record('plan',row(),'step_view');await a.flush();assert.equal(x.calls(),0);
 a=x.make('a');assert.equal(a.pending('plan'),true);x.online(true);await a.flush();
 assert.equal(a.pending('plan'),false);assert.equal(x.calls(),1);assert.deepEqual(x.server.tours.plan.events,{'plan-create':{start:1,step_view:1}});
});
test('remote same-tour update wins without overwrite',async()=>{
 const x=fixture(),a=x.make('a');a.record('plan',row(),'start');
 x.server.tours.plan={...row('plan-load','completed'),op:'remote-123456789012'};
 await a.flush();assert.equal(x.calls(),0);assert.equal(a.conflicted('plan'),true);assert.equal(a.read('plan').status,'completed');
});
test('other tour changes do not discard independent queued updates',async()=>{
 const x=fixture(),a=x.make('a');a.record('plan',row(),'start');
 x.server.tours.body={status:'completed',stepId:'body-avatar',op:'remote-123456789012'};
 await a.flush();assert.equal(x.calls(),1);assert.equal(x.server.tours.body.status,'completed');
});
test('lost response retains operation and does not duplicate its event',async()=>{
 const x=fixture(),a=x.make('a');a.record('plan',row(),'start');x.lose();await a.flush();
 assert.equal(a.pending('plan'),true);assert.equal(x.calls(),1);
 a.record('plan',row('plan-calendar'),'step_view');await a.flush();
 assert.equal(x.calls(),2);assert.equal(a.pending('plan'),false);
 assert.deepEqual(x.server.tours.plan.events,{'plan-calendar':{step_view:1}});
});
test('account-scoped outbox and invalidated account guard',async()=>{
 const x=fixture(),a=x.make('a');a.record('plan',row(),'start');
 const b=x.make('b');assert.equal(b.pending('plan'),false);x.valid(false);
 assert.equal(a.record('plan',row(),'resume'),false);await a.flush();assert.equal(x.calls(),0);
});
test('updates while send is pending preserve predecessor',async()=>{
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 let state={tours:{}},release,started;const began=new Promise(r=>started=r),gate=new Promise(r=>release=r),sent=[];
 const a=createProgressSync({owner:'a',storage,get:()=>state,refresh:async()=>true,send:async change=>{sent.push(change);if(sent.length===1){started();await gate;}state={tours:{plan:change}};}});
 a.record('plan',row(),'start');const running=a.flush();await began;
 a.record('plan',row('plan-calendar'),'step_view');release();await running;
 assert.equal(sent.length,2);assert.equal(a.pending('plan'),false);assert.deepEqual(sent[0].events,{'plan-create':{start:1}});assert.deepEqual(sent[1].events,{'plan-calendar':{step_view:1}});
});

test('step timing travels with operation, excludes other events and survives offline',async()=>{
 const x=fixture();x.online(false);let a=x.make('a');
 a.record('plan',row(),'step_view','plan-create',500);
 a.record('plan',row('plan-calendar'),'step_complete','plan-create',2400);
 a.record('plan',row('plan-calendar'),'step_complete','plan-create',1800001);
 await a.flush();a=x.make('a');x.online(true);await a.flush();
 assert.deepEqual(x.server.tours.plan.timing,{'plan-create':{samples:1,totalMs:2400}});
});
