import assert from 'node:assert/strict';
import {actions,phrases,defaults,normalizeSettings,createMotivation,isWeightRecord,greetingEvent,returnGapDays,weeklyPlanComplete,completionEvent,priorities,reactionMood,reactionScene,reactionPlacement,pendingAfterEvent} from '../www/mysportdairy.ru/motivator-engine.js';
assert.equal(Object.keys(actions).length,12);
assert.equal(Object.keys(phrases).length,12);
assert(Object.values(phrases).flat().length>=100);
assert(new Set(Object.values(actions).flat()).size>=25);
for(const name of ["dumbbell","barbell","kettlebell","press","box","squat","pushup"])assert(!Object.values(actions).flat().includes(name),name+" must remain preview-only");
import {motions} from '../www/mysportdairy.ru/character/motions.js';
for(const key of Object.values(actions).flat())assert(Object.hasOwn(motions,key));
assert.deepEqual(normalizeSettings({enabled:false,side:'bad',frequency:'bad',size:'medium'}),{...defaults,enabled:false});
let t=0;const e=createMotivation({random:()=>0,now:()=>t});
assert.equal(e.next('start').event,'start');assert.equal(e.next('rest').event,'rest');assert.equal(e.next('set').event,'set');assert.equal(e.next('exercise').event,'exercise');assert.equal(e.next('idle'),null);t=45000;
const a=e.next('set');t+=45000;const b=e.next('set');assert.notEqual(a.phrase,b.phrase);assert.notEqual(a.action,b.action);
assert.equal(e.next('rest').event,'rest');assert.equal(e.next('ready').event,'ready');assert.equal(e.next('record').event,'record');assert.equal(e.next('finish').event,'finish');assert.equal(e.next('start',{...defaults,enabled:false}),null);
const history=[{id:'a',items:[{id:'bench',sets:[{kg:50,reps:5}]}]}];
assert(isWeightRecord(history,'bench',{kg:51,reps:1},'b'));assert(!isWeightRecord(history,'bench',{kg:50,reps:9},'b'));assert(!isWeightRecord(history,'bench',{kg:51,reps:1},'a'));assert(!isWeightRecord([],'bench',{kg:51,reps:1},'b'));
console.log('MOTIVATOR_EVENTS_COOLDOWN_VARIETY_AND_RECORDS_OK');

const calendarHistory=[{id:'one',date:'2026-11-28'},{id:'future',date:'2026-12-20'}];assert.equal(returnGapDays(calendarHistory,'2026-12-12','current'),14);assert.equal(greetingEvent(calendarHistory,'2026-12-12','current'),'return');assert.equal(greetingEvent(calendarHistory,'2026-12-11','current'),'start');assert.equal(greetingEvent([],'2026-12-12','current'),'start');assert.equal(greetingEvent([{id:'current',date:'2026-11-01'}],'2026-12-12','current'),'start');
const week={plans:[{id:'a',date:'2026-12-08'},{id:'b',date:'2026-12-12'}],workouts:[{planId:'a',planDate:'2026-12-08',date:'2026-12-08'}]};assert(!weeklyPlanComplete(week,'2026-12-12'));assert(!weeklyPlanComplete({plans:[],workouts:week.workouts},'2026-12-12'));week.workouts.push({planId:'b',planDate:'2026-12-12',date:'2026-12-12'});assert(weeklyPlanComplete(week,'2026-12-12'));assert(!weeklyPlanComplete(week,'2026-12-11'));assert(!weeklyPlanComplete(week,'2026-12-19'));
const previous={level:{number:1},medals:[{key:'a',earned:false}]},earned={level:{number:1},medals:[{key:'a',earned:true}]},level={...earned,level:{number:2}};
assert.equal(completionEvent(previous,level,{weekAfter:true}),'level');assert.equal(completionEvent(previous,earned,{weekAfter:true}),'medal');assert.equal(completionEvent(previous,previous,{weekAfter:true}),'week');assert.equal(completionEvent(previous,previous,{weekBefore:true,weekAfter:true}),'finish');assert.equal(completionEvent(previous,level,{offline:true}),'finish');
assert(priorities.level>priorities.medal&&priorities.medal>priorities.week&&priorities.record>priorities.ready);for(const event of Object.keys(actions)){const reaction=e.next(event,{...defaults,frequency:'often'});if(reaction)assert.equal(reaction.mood,reactionMood[event]);}
console.log('CHARACTER_CONTEXT_REACTIONS_OK');

assert.equal(reactionScene('record').style,'pop');assert.equal(reactionScene('ready').anchor,'timer');assert.equal(reactionScene('idle','funny','peek').style,'peek');assert.equal(reactionScene('return','calm').arrival,'walk');assert.equal(reactionScene('rest').arrival,'walk');
for(const [w,h] of [[320,400],[390,844],[1280,720]])for(const event of Object.keys(actions)){const box={w:132,h:200};const p=reactionPlacement(w,h,box,reactionScene(event,'funny','peek'),'right',{left:-100,right:500,top:60,bottom:300});assert(p.x>=0&&p.x+box.w<=w&&p.y>=0&&p.y+box.h<=h,event);}
assert.equal(pendingAfterEvent({reaction:{event:'rest'}},'ready'),null);assert.equal(pendingAfterEvent({reaction:{event:'set'}},'ready').reaction.event,'set');
console.log('CHARACTER_CONTEXT_CHOREOGRAPHY_OK');

import {visibleReactionAction} from '../www/mysportdairy.ru/motivator-engine.js';
for(const event of Object.keys(actions))for(const action of actions[event])assert(['idle','wave','thumb','victory','clap','watch','water','nod','breathe'].includes(visibleReactionAction(event,action)));
assert.equal(visibleReactionAction('rest','water'),'water');assert.equal(visibleReactionAction('record','trophy'),'victory');assert.equal(visibleReactionAction('start','salute'),'wave');assert.equal(visibleReactionAction('set','clap'),'clap');

import {walkTravelPlan} from '../www/mysportdairy.ru/motivator-engine.js';
import {walkPhaseDistances,walkGroundContacts,registeredWalkScale} from '../www/mysportdairy.ru/character/pose-atlas-manifest.js';
for(const hero of [0,1,2])for(const viewportWidth of [320,390,1280,2560])for(const spriteHeight of [70,140,210])for(const behavior of ['calm','lively','funny'])for(const side of ['left','right'])for(const phase of ['arrival','departure']){
 const boxWidth=Math.min(viewportWidth-16,Math.max(132,Math.round(spriteHeight*.78))),laneX=(viewportWidth-boxWidth)/2;
 const p=walkTravelPlan({viewportWidth,boxWidth,laneX,spriteHeight,hero,behavior,side,phase});
 const segments=walkPhaseDistances(hero,phase),scale=registeredWalkScale(hero,Math.round(spriteHeight*.78),spriteHeight);
 assert(p.walking);assert(segments.every(v=>v>0));assert(Math.abs(p.distance-segments.reduce((a,b)=>a+b,0)*scale)<1e-6);
 assert.equal(p.progress.length,5);assert.equal(p.progress[0],0);assert.equal(p.progress[4],1);
 // The movement of the container cancels local displacement of the planted shoe
 // at each measured phase boundary (also when mirrored).
 const [a,b,s,d,q]=walkGroundContacts[hero],other=phase==='departure'?d:b;
 const anchors=[[a[1],q[0]],[q[0],other[0]],[other[1],s[0]],[s[0],a[0]]];
 for(let i=0;i<4;i++){const travel=(p.progress[i+1]-p.progress[i])*p.distance;assert(Math.abs(travel+(anchors[i][1]-anchors[i][0])*scale)<1e-6);}

 assert.equal(p.duration*p.rate,800,'Movement and frame cycle must have the same duration');assert.equal(p.startMs,phase==='departure'?800:0);assert.equal(p.segmentMs,800);
 assert(Math.abs(Math.abs(p.to-p.from)-p.distance)<1e-6);
 assert(p.from>=-boxWidth&&p.from<=viewportWidth&&p.to>=-boxWidth&&p.to<=viewportWidth);
 assert.equal(phase==='arrival'?p.to:p.from,laneX);
 assert.equal(Math.sign(p.to-p.from),side==='left'?(phase==='arrival'?1:-1):(phase==='arrival'?-1:1));
}
assert.equal(walkTravelPlan({viewportWidth:320,boxWidth:20,laneX:0,spriteHeight:140,side:'left'}).walking,false);
console.log('CHARACTER_V51_GAIT_TRAVEL_ONE_CYCLE_OK');

import {smileAfterGestureMs,neutralAfterGestureMs} from '../www/mysportdairy.ru/motivator-engine.js';
for(const hero of [0,1,2]){
 assert.equal(smileAfterGestureMs('set','clap',hero,3000),1900);
 assert.equal(neutralAfterGestureMs('clap',hero,3000),1900);
 assert.equal(neutralAfterGestureMs('clap',hero,2200),null);
 assert.equal(smileAfterGestureMs('exercise','nod',hero,3000),1650);
 assert.equal(smileAfterGestureMs('rest','nod',hero,3000),null);
 assert.equal(smileAfterGestureMs('record','victory',hero,4800),1750);
 assert.equal(smileAfterGestureMs('set','clap',hero,1800),null);
}

for(const hero of [0,1,2]){
 assert.equal(neutralAfterGestureMs('water',hero,3000),2150);
 assert.equal(neutralAfterGestureMs('watch',hero,3000),1750);
 assert.equal(neutralAfterGestureMs('walk',hero,3000),null);
 assert.equal(neutralAfterGestureMs('unknown',hero,3000),null);
 assert.equal(neutralAfterGestureMs('water',hero,2200),null);
 assert.equal(neutralAfterGestureMs('thumb',hero,2600),1900);
 assert.equal(smileAfterGestureMs('set','thumb',hero,2600),null);
 assert.equal(smileAfterGestureMs('set','thumb',hero,3000),1900);
 assert.equal(smileAfterGestureMs('rest','water',hero,3000),null);
 assert.equal(smileAfterGestureMs('ready','thumb',hero,3000),null);
 assert.equal(smileAfterGestureMs('start','wave',hero,3000),1950);
}
console.log('CHARACTER_V5118_NEUTRAL_TAIL_AND_CONTEXTUAL_SMILE_OK');

// Distinct names such as fist and highfive must not count as distinct art.
for(const behavior of ['calm','lively','funny'])for(const random of [()=>0,()=>.999]){
 let now=0;const engine=createMotivation({random,now:()=>now});
 const settings={...defaults,behavior,frequency:'often'};
 for(const event of ['set','exercise','rest','ready','idle','finish']){
  const sequence=[];
  for(let i=0;i<12;i++){now+=60000;const r=engine.next(event,settings);sequence.push(visibleReactionAction(event,r.action));}
  const unique=new Set(sequence);
  assert(unique.size>=2,'Expected visible variety '+behavior+'/'+event);
  for(let i=1;i<sequence.length;i++)assert.notEqual(sequence[i],sequence[i-1],'Repeated visible art '+behavior+'/'+event);
  for(let i=unique.size;i<sequence.length;i++)assert.equal(new Set(sequence.slice(i-unique.size+1,i+1)).size,unique.size);
 }
 for(const event of ['start','return','record','week','medal','level']){
  now+=60000;const r=engine.next(event,settings);
  assert.equal(visibleReactionAction(event,r.action),['start','return'].includes(event)?'wave':'victory');
 }
}
console.log('CHARACTER_V5119_VISIBLE_GESTURE_ROTATION_OK');

assert.equal(visibleReactionAction('rest','breathe'),'breathe');assert.equal(visibleReactionAction('idle','breathe'),'breathe');
for(const hero of [0,1,2]){assert.equal(neutralAfterGestureMs('breathe',hero,3000),2550);assert.equal(neutralAfterGestureMs('breathe',hero,2600),null);assert.equal(smileAfterGestureMs('rest','breathe',hero,4000),null);}
