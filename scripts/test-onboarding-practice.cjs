'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createSession,createDraftStore,steps}=require('../www/mysportdairy.ru/onboarding-practice.js');
const e={id:'bench',name:'Жим штанги лёжа',tracking:'strength'};
const inputs=[undefined,undefined,e,{kg:40,reps:12},{kg:42.5,reps:10},undefined,undefined,undefined];
function advance(s,n=8){for(let i=0;i<n;i++)s.dispatch(steps[i],inputs[i]);return s;}
function storage(){
  const m=new Map([['lift-diary.draft.v1.alice:real','real-workout'],['offline-queue','real-queue']]);
  return {m,getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
}
test('all eight steps create only tutorial summary',()=>{
 const s=advance(createSession({now:()=>1000}));
 assert.equal(s.view().completed,true);
 assert.deepEqual(s.summary(),{mode:'tutorial',exercises:1,sets:2,reps:22,volume:905});
 assert.equal(s.view().workout.finished,true);
});
test('out-of-order and unknown actions cannot alter session',()=>{
 const s=createSession();const before=s.serialize();
 assert.throws(()=>s.dispatch('finish'));assert.throws(()=>s.dispatch('save-real'));
 assert.deepEqual(s.serialize(),before);
});
test('repeat/back navigation cannot duplicate sets or restart timer',()=>{
 const s=advance(createSession({now:()=>1000}),6);
 const before=s.serialize();
 assert.equal(s.dispatch('record-set',{kg:100,reps:10}).applied,false);
 assert.equal(s.dispatch('rest').applied,false);
 assert.deepEqual(s.serialize(),before);
});
test('numeric validation is atomic and accepts decimal weights',()=>{
 const s=advance(createSession(),3);
 for(const kg of ['',null,false,-1,Infinity,1001])assert.throws(()=>s.dispatch('record-set',{kg,reps:12}));
 for(const reps of [0,1.5,null,1001])assert.throws(()=>s.dispatch('record-set',{kg:40,reps}));
 assert.equal(s.view().stage,3);
 s.dispatch('record-set',{kg:'42.5',reps:'12'});
 assert.equal(s.view().workout.items[0].sets[0].kg,42.5);
});
test('external objects and returned snapshots cannot mutate session',()=>{
 const s=advance(createSession(),2);const input={...e};
 s.dispatch('choose-exercise',input);input.name='wrong';
 const snapshot=s.serialize();snapshot.workout.items[0].name='wrong';
 assert.equal(s.view().workout.items[0].name,e.name);
});
test('restore mid-session; timer is local and stops at finish',()=>{
 const s=advance(createSession({now:()=>1000}),6);
 const r=createSession({snapshot:s.serialize(),now:()=>32000});
 assert.equal(r.restRemaining(),59);assert.equal(r.restRemaining(100000),0);
 assert.equal(r.restRemaining(0),90);
 r.dispatch('finish');assert.equal(r.restRemaining(),0);
 assert.equal(r.summary().volume,905);
});
test('malformed snapshots and incompatible exercises rejected',()=>{
 const s=advance(createSession(),2);
 assert.throws(()=>s.dispatch('choose-exercise',{...e,tracking:'time'}));
 const snap=advance(createSession(),4).serialize();
 snap.workout.items[0].sets=[];assert.throws(()=>createSession({snapshot:snap}));
 assert.throws(()=>createSession({snapshot:{version:2,mode:'tutorial',stage:0}}));
});
test('storage scope isolates accounts and leaves real records untouched',()=>{
 const db=storage(),a=createDraftStore(db,'alice'),b=createDraftStore(db,'bob');
 const snap=advance(createSession(),5).serialize();
 assert.equal(a.save(snap),true);assert.deepEqual(a.load(),{ok:true,snapshot:snap});
 assert.deepEqual(b.load(),{ok:true,snapshot:null});assert.equal(b.clear(),true);
 assert.equal(a.clear(),true);assert.equal(db.m.size,2);
 assert.equal(db.m.get('lift-diary.draft.v1.alice:real'),'real-workout');
 assert.equal(db.m.get('offline-queue'),'real-queue');
});
test('storage failure and corrupt JSON never restore other records',()=>{
 const db=storage(),a=createDraftStore(db,'alice');
 db.m.set('lift-diary.onboarding.practice.v1.alice','bad');
 assert.deepEqual(a.load(),{ok:false,snapshot:null});
 const blocked=createDraftStore({getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}},'alice');
 assert.deepEqual(blocked.load(),{ok:false,snapshot:null});
 assert.equal(blocked.save(createSession().serialize()),false);assert.equal(blocked.clear(),false);
});
