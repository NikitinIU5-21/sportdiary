'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createState,clippedHole,masks,placement}=require('../www/mysportdairy.ru/onboarding-engine.js');
const steps=[{id:'create',target:'create-workout',advance:'action',title:'Создай',text:'Нажми'},{id:'summary',advance:'manual',title:'Итог',text:'Посмотри'}];
test('action requires matching confirmed id; manual does not bypass it',()=>{
  const s=createState(steps);
  assert.equal(s.next('create'),false);
  assert.equal(s.complete('wrong'),false);
  assert.equal(s.complete('create'),true);
  assert.equal(s.complete('create'),false);
  assert.equal(s.complete('summary'),false);
  assert.equal(s.next('summary'),true);
  assert.equal(s.snapshot().status,'completed');
  assert.equal(s.back(),false);
});
test('resume, back, pause and skip',()=>{
  const s=createState(steps,'summary');
  assert.equal(s.snapshot().index,1);
  assert.equal(s.back(),true);
  assert.equal(s.back(),false);
  assert.equal(s.exit('paused'),true);
  assert.equal(s.complete('create'),false);
  const t=createState(steps);
  assert.equal(t.exit('skipped'),true);
  assert.equal(t.snapshot().status,'skipped');
});
test('reject invalid and duplicate steps',()=>{
  assert.throws(()=>createState([]));
  assert.throws(()=>createState([steps[0],steps[0]]));
  assert.throws(()=>createState([{...steps[0],target:null}]));
});
const v={left:0,top:0,right:390,bottom:844};
test('clipped hole and masks cover exactly the complement',()=>{
  const h=clippedHole({left:10,top:5,right:110,bottom:49,width:100,height:44},v);
  assert.deepEqual(h,{left:2,top:0,right:118,bottom:57,width:116,height:57});
  const total=masks(v,h).reduce((a,r)=>a+r.width*r.height,0);
  assert.equal(total+h.width*h.height,390*844);
  assert.equal(clippedHole({left:0,top:900,right:10,bottom:920,width:10,height:20},v),null);
  assert.equal(masks(v,null)[0].height,844);
});
test('mobile card chooses side away from target',()=>{
  const a=placement(v,{left:20,top:40,right:360,bottom:100},200,true);
  assert.ok(a.top>=112);
  const b=placement(v,{left:20,top:730,right:360,bottom:800},200,true);
  assert.ok(b.top+200<=718);
  assert.equal(b.width,366);
});
test('desktop card uses available horizontal space',()=>{
  const d={left:0,top:0,right:1200,bottom:800};
  const p=placement(d,{left:50,top:100,right:250,bottom:160},220,false);
  assert.equal(p.left,262);assert.equal(p.width,360);
});
