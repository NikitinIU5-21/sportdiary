import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=(await readFile(new URL('../www/mysportdairy.ru/onboarding-context.js',import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'');
const {contextTours,normalizeContextState,createContextStore,canOfferContext}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('nine contextual tours, two to five unique manual steps',()=>{
 assert.equal(Object.keys(contextTours).length,9);
 for(const steps of Object.values(contextTours)){
  assert.ok(steps.length>=2&&steps.length<=5);
  assert.equal(new Set(steps.map(s=>s.id)).size,steps.length);
  assert.ok(steps.every(s=>s.advance==='manual'&&s.selector&&s.text));
 }
});
test('role and active editor guards',()=>{
 assert.equal(canOfferContext('coach'),false);assert.equal(canOfferContext('coach',{coach:true}),true);
 assert.equal(canOfferContext('body',{own:false}),false);assert.equal(canOfferContext('plan',{editing:true}),false);
 assert.equal(canOfferContext('admin'),false);
});
test('invalid status and cross-tour step rejected',()=>{
 assert.equal(normalizeContextState({status:'fake',stepId:'plan-create'},'plan'),null);
 assert.equal(normalizeContextState({status:'completed',stepId:'plan-create'},'body'),null);
 assert.deepEqual(normalizeContextState({status:'in_progress',stepId:'plan-create',extra:'x'},'plan'),{status:'in_progress',stepId:'plan-create'});
});
test('account and page isolation, no writes to diary',()=>{
 const map=new Map([['real-diary','unchanged']]);
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const a=createContextStore(storage,'a'),b=createContextStore(storage,'b');
 const state={status:'completed',stepId:'plan-load'};
 assert.equal(a.save('plan',state),true);assert.deepEqual(a.load('plan'),state);
 assert.equal(a.load('body'),null);assert.equal(b.load('plan'),null);
 assert.equal(a.save('body',state),false);assert.equal(map.get('real-diary'),'unchanged');
});
test('storage errors do not break tour',()=>{
 const s=createContextStore({getItem(){throw Error()},setItem(){throw Error()}},'a');
 assert.equal(s.load('plan'),null);assert.equal(s.save('plan',{status:'skipped',stepId:'plan-create'}),false);
});

 test('every contextual target uses an explicit semantic identifier',()=>{for(const steps of Object.values(contextTours))for(const step of steps)assert.equal(step.selector,'[data-tour-id~="'+step.id+'"]');});
