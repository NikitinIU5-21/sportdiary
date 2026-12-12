import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// Load the ES module as source regardless of package type.
const src=await readFile(new URL('../www/mysportdairy.ru/onboarding-guide.js',import.meta.url),'utf8');
const {createTutorialGuide,motionForStep,stepMotions}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const flush=()=>Promise.resolve().then(()=>Promise.resolve());
function fixture({enabled=true,ok=true}={}){
 const calls=[],host={hidden:false,replaceChildren(){calls.push('clear')}},settings={name:'Мой герой',enabled,hero:1,outfit:0};
 const timers=new Map();let seq=0;
 const clock={setTimeout(fn){timers.set(++seq,fn);return seq},clearTimeout(id){timers.delete(id)}};
 const api={loadSettings(owner){calls.push(owner);return settings},mountSprite(h,s){calls.push(s);return {ready:Promise.resolve(ok),play(a){calls.push(a)},destroy(){calls.push('destroy')}}},motions:Object.fromEntries([...Object.values(stepMotions),'idle'].map(x=>[x,{period:1000}]))};
 return {calls,host,settings,clock,api,timers};
}
test('eight mapped actions and safe default',()=>{assert.equal(Object.keys(stepMotions).length,8);assert.equal(motionForStep('create'),'wave');assert.equal(motionForStep('rest'),'watch');assert.equal(motionForStep('summary'),'victory');assert.equal(motionForStep('unknown'),'idle')});
test('uses existing account settings and latest step, then settles to idle',async()=>{
 const x=fixture();const g=createTutorialGuide(x.host,{owner:'owner',load:async()=>x.api,clock:x.clock});
 g.showStep('create');g.showStep('rest');assert.equal(await g.ready,true);await flush();
 assert.deepEqual(x.calls.slice(0,3),['owner',x.settings,'watch']);assert.equal(x.host.hidden,false);
 const fn=[...x.timers.values()][0];fn();await flush();assert.equal(x.calls.at(-1),'idle');g.destroy();assert.equal(x.host.hidden,true);
});
test('disabled settings and missing assets do not block teaching',async()=>{
 const x=fixture({enabled:false});const g=createTutorialGuide(x.host,{owner:'owner',load:async()=>x.api,clock:x.clock});assert.equal(await g.ready,false);assert.deepEqual(x.calls,['owner']);assert.equal(x.host.hidden,true);
 const h=createTutorialGuide(x.host,{owner:'owner',load:async()=>{throw Error('missing')},clock:x.clock});assert.equal(await h.ready,false);assert.equal(x.host.hidden,true);
});
test('destroy before async load prevents late mount',async()=>{
 const x=fixture();let resolve;const pending=new Promise(r=>resolve=r);const g=createTutorialGuide(x.host,{owner:'owner',load:()=>pending,clock:x.clock});await flush();g.destroy();resolve(x.api);assert.equal(await g.ready,false);assert.deepEqual(x.calls,['clear']);
});
test('failed renderer initialization falls back and destroys renderer',async()=>{
 const x=fixture({ok:false});const g=createTutorialGuide(x.host,{owner:'owner',load:async()=>x.api,clock:x.clock});assert.equal(await g.ready,false);assert.equal(x.host.hidden,true);assert.ok(x.calls.includes('destroy'));
});
