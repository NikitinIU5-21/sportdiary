/* Tutorial-only model. No real diary, storage, network, or notification imports. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.LiftOnboardingPractice=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const VERSION=1;
  const steps=Object.freeze(['create','add-exercise','choose-exercise','record-set','add-set','rest','finish','summary']);
  const copy=x=>JSON.parse(JSON.stringify(x));
  const fail=message=>{throw new TypeError(message);};
  function nonempty(value,max){
    if(typeof value!=='string'||!value.trim()||value.length>max)fail('Invalid text');
    return value.trim();
  }
  function num(value,min,max,integer=false){
    if(typeof value==='string'&&value.trim()!=='')value=Number(value);
    if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))fail('Invalid numeric value');
    return value;
  }
  function exercise(value){
    if(!value||value.tracking!=='strength')fail('Choose a strength exercise');
    return {id:nonempty(value.id,160),name:nonempty(value.name,200),tracking:'strength'};
  }
  function set(value){
    if(!value||typeof value!=='object')fail('Invalid set');
    return {kg:num(value.kg,0,1000),reps:num(value.reps,1,1000,true),completed:true};
  }
  const fresh=()=>({version:VERSION,mode:'tutorial',stage:0,workout:null,rest:null});
  function normalize(raw){
    if(!raw||raw.version!==VERSION||raw.mode!=='tutorial'||!Number.isInteger(raw.stage)||raw.stage<0||raw.stage>steps.length)fail('Invalid tutorial snapshot');
    const stage=raw.stage;
    const out={...fresh(),stage};
    if(stage>=1){
      if(!raw.workout||raw.workout.id!=='tutorial-workout'||!Array.isArray(raw.workout.items))fail('Invalid tutorial workout');
      const items=raw.workout.items;
      if(items.length!==(stage>=3?1:0))fail('Invalid exercise count');
      out.workout={id:'tutorial-workout',name:'Учебная тренировка',items:[],finished:stage>=7};
      if(stage>=3){
        const item=items[0], e=exercise(item);
        if(!Array.isArray(item.sets)||item.sets.length!==(stage>=5?2:stage>=4?1:0))fail('Invalid set count');
        out.workout.items.push({...e,sets:item.sets.map(set)});
      }
    }
    if(stage>=6){
      if(!raw.rest||typeof raw.rest.startedAt!=='number'||!Number.isFinite(raw.rest.startedAt)||raw.rest.startedAt<0||raw.rest.durationSeconds!==90)fail('Invalid rest timer');
      out.rest={startedAt:raw.rest.startedAt,durationSeconds:90};
    }
    return out;
  }
  function createSession({snapshot,now=()=>Date.now()}={}){
    let state=snapshot===undefined?fresh():normalize(snapshot);
    function view(){
      return {...copy(state),nextStep:steps[state.stage]||null,completed:state.stage===steps.length};
    }
    // A previous step is a no-op, allowing the guide to revisit completed screens.
    // Unknown/future commands are rejected without changing state.
    function dispatch(id,payload){
      const index=steps.indexOf(id);
      if(index<0)fail('Unknown tutorial step');
      if(index<state.stage)return {applied:false,reason:'already_completed',state:view()};
      if(index!==state.stage)fail('Tutorial step out of order');
      const next=copy(state);
      switch(id){
        case 'create':
          next.workout={id:'tutorial-workout',name:'Учебная тренировка',items:[],finished:false};break;
        case 'add-exercise':break;
        case 'choose-exercise':
          next.workout.items=[{...exercise(payload),sets:[]}];break;
        case 'record-set':
          next.workout.items[0].sets=[set(payload)];break;
        case 'add-set':
          next.workout.items[0].sets.push(set(payload));break;
        case 'rest':
          next.rest={startedAt:num(now(),0,Number.MAX_SAFE_INTEGER),durationSeconds:90};break;
        case 'finish':
          next.workout.finished=true;break;
        case 'summary':break;
      }
      next.stage++;
      state=normalize(next);
      return {applied:true,state:view()};
    }
    function summary(){
      if(state.stage<7)return null;
      const sets=state.workout.items.flatMap(i=>i.sets);
      return {mode:'tutorial',exercises:state.workout.items.length,sets:sets.length,reps:sets.reduce((n,s)=>n+s.reps,0),volume:sets.reduce((n,s)=>n+s.kg*s.reps,0)};
    }
    function restRemaining(at=now()){
      if(!state.rest||state.stage>=7)return 0;
      const elapsed=Math.max(0,num(at,0,Number.MAX_SAFE_INTEGER)-state.rest.startedAt);
      return Math.max(0,state.rest.durationSeconds-Math.floor(elapsed/1000));
    }
    return Object.freeze({view,dispatch,summary,restRemaining,serialize:()=>copy(state)});
  }
  // Explicit account/version scope. Storage is provided by the caller, never global.
  // No fallback to a different account; no access to real draft or offline queue keys.
  function createDraftStore(storage,accountId){
    if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function')fail('Storage required');
    const id=nonempty(accountId,200);
    if(id!==accountId)fail('Account id must be canonical');
    const key='lift-diary.onboarding.practice.v1.'+encodeURIComponent(id);
    return Object.freeze({
      load(){
        try{
          const raw=storage.getItem(key);
          if(raw===null)return {ok:true,snapshot:null};
          return {ok:true,snapshot:normalize(JSON.parse(raw))};
        }catch{return {ok:false,snapshot:null};}
      },
      save(snapshot){
        const value=normalize(snapshot);
        try{storage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
      },
      clear(){try{storage.removeItem(key);return true;}catch{return false;}}
    });
  }
  return Object.freeze({VERSION,steps,createSession,createDraftStore});
});
